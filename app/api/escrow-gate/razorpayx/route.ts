import { NextRequest, NextResponse } from "next/server";
import { authorizeProjectMemberCapability } from "@/lib/v2/rbacEngine";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import {
  evaluateLiveProjectInterlocks,
  evaluateRaBillWriteGate,
  type HotTelemetryRow,
} from "@/lib/v2/liveInterlockBridge";
import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  EscrowPayoutGateInput,
  executeGovernedRazorpayXPayout,
} from "@/lib/governance/razorpayxEscrow";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { claimAtomicLock } from "@/lib/governance/atomicClaimLock";
import { FLAGS } from "@/lib/flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAYOUT_AUTHORIZED_ROLES = new Set(["HOMEOWNER", "QS_FINANCE"]);

export async function POST(req: NextRequest) {
  try {
    // 1) Mandatory live DB-verified session + AUTHORIZE_PAYOUT capability check
    const authz = await authorizeProjectMemberCapability(req, "AUTHORIZE_PAYOUT", "PAYOUT_ROLE_FORBIDDEN");
    if (!authz.ok) return authz.response;
    const session = authz.authority.session;

    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data as Partial<EscrowPayoutGateInput> & { raBillEntryId?: string };

    if (body.openNcrIds !== undefined && !Array.isArray(body.openNcrIds)) {
      return NextResponse.json({ ok: false, error: "openNcrIds must be a string array." }, { status: 400 });
    }
    const requestedProjectId = String(body.projectId || session.projectId).trim().toLowerCase();
    if (requestedProjectId !== session.projectId.toLowerCase()) {
      return NextResponse.json(
        { ok: false, code: "CROSS_TENANT_PAYOUT_FORBIDDEN", decision: "BLOCKED_TENANT_ISOLATION", error: "Cannot execute payout for a project outside your active session." },
        { status: 403 }
      );
    }
    const projectId = session.projectId.toLowerCase();

    const milestoneId = String(body.milestoneId || "").trim();
    if (!milestoneId) {
      return NextResponse.json({ ok: false, code: "MILESTONE_ID_REQUIRED", error: "Explicit milestoneId is required." }, { status: 400 });
    }
    const milestoneLabel = String(body.milestoneLabel || "Milestone Payout Gate Release").trim();
    const contractorName = String(body.contractorName || "Contractor").trim();
    const fundAccountId = String(body.fundAccountId || "").trim();
    if (!fundAccountId || /demo/i.test(fundAccountId) || !/^fa_[a-zA-Z0-9_]{6,}$/.test(fundAccountId)) {
      return NextResponse.json(
        { ok: false, code: "INVALID_OR_DEMO_BENEFICIARY", error: "A valid non-demo RazorpayX fundAccountId (fa_...) is required." },
        { status: 400 }
      );
    }
    const mode = body.mode === "IMPS" || body.mode === "RTGS" || body.mode === "UPI" ? body.mode : "NEFT";

    // 2) Server-side verification against persisted canonical SHA-256 project ledger (never trust client amount/hash)
    const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
    if (!snapshot.chainVerification.valid) {
      return NextResponse.json(
        { ok: false, code: "LEDGER_CHAIN_TAMPERED", decision: "BLOCKED_BY_INTEGRITY_GATE", error: "Canonical SHA-256 ledger integrity check failed; payout frozen." },
        { status: 409 }
      );
    }
    if (snapshot.totalActiveLienInr > 0) {
      return NextResponse.json(
        {
          ok: false,
          code: "BLOCKED_BY_ACTIVE_LEDGER_LIEN",
          decision: "BLOCKED_BY_PAYOUT_GATE",
          totalActiveLienInr: snapshot.totalActiveLienInr,
          activeLienIds: snapshot.activeLiens.map((l) => l.holdId),
          error: `Active Clause 42 / Offline / WhatsApp NCR lien (INR ${snapshot.totalActiveLienInr}) blocks milestone disbursement.`,
        },
        { status: 409 }
      );
    }

    // 2B) Live Triple-Physics + Signal Fusion Disbursement Interlock (blocks payout on post-cert site shocks)
    const interlockSb = getSupabaseAdmin();
    let hotRows: HotTelemetryRow[] = [];
    if (interlockSb) {
      const { data: telRows } = await interlockSb
        .from("iot_raw_telemetry_stream")
        .select("id, device_id, telemetry_category, raw_payload, created_at")
        .eq("project_id", session.projectId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (Array.isArray(telRows)) hotRows = telRows as HotTelemetryRow[];
    }
    const { interlocks } = evaluateLiveProjectInterlocks(session.projectId, snapshot, hotRows);
    const disbursementGate = evaluateRaBillWriteGate(snapshot, interlocks);
    if (!disbursementGate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          code: disbursementGate.code,
          decision: "BLOCKED_BY_LIVE_INTERLOCK",
          effectiveReleaseDecision: disbursementGate.effectiveReleaseDecision,
          defenseScore: disbursementGate.defenseScore,
          blockingInterlocks: disbursementGate.blockingInterlocks,
          error: disbursementGate.error || "Active life-safety or Signal Fusion interlock freezes disbursement.",
        },
        { status: disbursementGate.httpStatus }
      );
    }

    // 2C) Exclude reversed RA Bills so cancelled ledger entries can never be replayed for payout
    const reversedIdSet = new Set(snapshot.reversedEntryIds || []);
    const requestedBillId = body.raBillEntryId ? String(body.raBillEntryId).trim() : "";
    if (requestedBillId && reversedIdSet.has(requestedBillId)) {
      return NextResponse.json(
        {
          ok: false,
          code: "RA_BILL_REVERSED_BLOCKED",
          decision: "BLOCKED_REVERSED_BILL",
          error: `RA Bill '${requestedBillId}' has been reversed in the append-only ledger and cannot be disbursed.`,
        },
        { status: 409 }
      );
    }
    const raEntries = snapshot.entries.filter(
      (e) => e.entryType === "RA_BILL" && !reversedIdSet.has(e.entryId)
    );
    const targetEntry = requestedBillId
      ? raEntries.find((e) => e.entryId === requestedBillId)
      : raEntries[raEntries.length - 1];

    if (!targetEntry) {
      return NextResponse.json(
        { ok: false, code: "CERTIFIED_RA_BILL_REQUIRED", decision: "BLOCKED_NO_CERTIFIED_BILL", error: "A persisted, certified RA Bill in the project ledger is required before payout release." },
        { status: 409 }
      );
    }
    const certifiedBill = targetEntry.payload as RaBillCascadeResult;
    if (certifiedBill.summary.paymentGateStatus !== "RELEASE_ELIGIBLE") {
      return NextResponse.json(
        {
          ok: false,
          code: "RA_BILL_NOT_RELEASE_ELIGIBLE",
          decision: "BLOCKED_BY_BILL_GATE",
          paymentGateStatus: certifiedBill.summary.paymentGateStatus,
          error: `RA Bill '${certifiedBill.raBillNumber}' status is '${certifiedBill.summary.paymentGateStatus}', not RELEASE_ELIGIBLE.`,
        },
        { status: 409 }
      );
    }

    const certifiedNetInr = certifiedBill.summary.netPayableRtgsInr;
    const requestedAmountInr = body.amountInr !== undefined ? Number(body.amountInr) : certifiedNetInr;
    if (!Number.isFinite(requestedAmountInr) || Math.abs(requestedAmountInr - certifiedNetInr) > 1) {
      return NextResponse.json(
        {
          ok: false,
          code: "PAYOUT_AMOUNT_MISMATCH",
          decision: "BLOCKED_AMOUNT_TAMPER",
          requestedAmountInr,
          certifiedAmountInr: certifiedNetInr,
          error: `Requested payout (INR ${requestedAmountInr}) does not match server-certified RA Bill net payable (INR ${certifiedNetInr}).`,
        },
        { status: 409 }
      );
    }

    const amountInr = certifiedNetInr;
    // Bind evidenceSha256 strictly from the server-verified canonical SHA-256 ledger chain
    body.evidenceSha256 = targetEntry.chainSha256;

    let gateStatus: "LOCKED" | "CLEARED" = "CLEARED";
    let withholdingLienInr = 0;
    let openNcrIds: string[] = [];

    // Strict Fail-Closed: ALWAYS enforce live Supabase ncr_escrow_gates check
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, decision: "BLOCKED_BY_ESCROW_GATE", error: "Supabase escrow authority unavailable; failing closed." },
        { status: 503 }
      );
    }
    const { data, error: dbErr } = await supabase
      .from("ncr_escrow_gates")
      .select("ncr_id, gate_status, withholding_lien_inr")
      .ilike("project_id", projectId)
      .eq("gate_status", "LOCKED");

    if (dbErr) {
      return NextResponse.json(
        { ok: false, decision: "BLOCKED_BY_ESCROW_GATE", error: `Escrow gate lookup failed: ${dbErr.message}` },
        { status: 503 }
      );
    }

    if (Array.isArray(data) && data.length > 0) {
      gateStatus = "LOCKED";
      withholdingLienInr = data.reduce((sum, r) => sum + Number(r.withholding_lien_inr || 0), 0);
      openNcrIds = Array.from(new Set([...openNcrIds, ...data.map((r) => String(r.ncr_id))]));
    }

    // Bible S-07 / MNY-03 Kill Switch: Live payout execution stays disabled while MONEY_ACTIONS=false
    if (!FLAGS.MONEY_ACTIONS) {
      return NextResponse.json(
        {
          ok: false,
          code: "MONEY_ACTIONS_DISABLED",
          decision: "BLOCKED_BY_KILL_SWITCH",
          executionMode: "DISABLED",
          projectId,
          milestoneId,
          certifiedAmountInr: amountInr,
          error:
            "Automated payout execution is disabled (MONEY_ACTIONS=false). LiveView prepares certified evidence packs; payment release is performed externally by authorised finance/bank personnel.",
        },
        { status: 403 }
      );
    }

    // N6 Atomic Single-Spend Milestone Guard (claimed only when pre-flight would clear)
    const preflightValid =
      gateStatus === "CLEARED" &&
      Number.isFinite(withholdingLienInr) &&
      withholdingLienInr === 0 &&
      openNcrIds.length === 0 &&
      Number.isFinite(amountInr) &&
      Math.round(amountInr * 100) >= 100 &&
      Number.isSafeInteger(Math.round(amountInr * 100)) &&
      amountInr <= 500_000_000 &&
      /^fa_[a-zA-Z0-9_]{6,}$/.test(fundAccountId) &&
      /^[0-9a-f]{64}$/i.test(String(body.evidenceSha256 || "")) &&
      !/^0{64}$/.test(String(body.evidenceSha256 || ""));

    if (preflightValid) {
      const claim = await claimAtomicLock({
        namespace: "payout",
        key: `${projectId}:${milestoneId}`,
        ownerSignature: `${projectId}|${milestoneId}|${Math.round(amountInr * 100)}`,
        metadata: { projectId, milestoneId, amountInr, fundAccountId, contractorName },
        allowSameOwner: false,
      });
      if (claim.status === "CONFLICT_FOREIGN_OWNER") {
        return NextResponse.json(
          {
            ok: false,
            decision: "ALREADY_DISBURSED_IDEMPOTENT",
            executionMode: "BLOCKED",
            projectId,
            milestoneId,
            amountInr,
            blockingReasons: [
              `Double-spend blocked: milestone '${milestoneId}' on '${projectId}' was already disbursed (atomic payout lock).`,
            ],
            priorDisbursement: claim.existingMetadata,
          },
          { status: 409 }
        );
      }
    }

    const receipt = await executeGovernedRazorpayXPayout({
      projectId,
      milestoneId,
      milestoneLabel,
      contractorName,
      fundAccountId,
      amountInr,
      mode,
      gateStatus,
      withholdingLienInr,
      openNcrIds,
      evidenceSha256: String(body.evidenceSha256 || ""),
      rfc3161TokenSha256: body.rfc3161TokenSha256 ?? null,
    });

    const persistence = await persistGovernanceEvent({
      projectId,
      governor: "MIDAS-RAZORPAYX-ESCROW",
      summary: `[${receipt.decision}] ${milestoneLabel} • INR ${amountInr.toLocaleString("en-IN")} (${receipt.executionMode}) • Payout=${receipt.payoutId || "BLOCKED"}`,
      evidenceSha256: receipt.auditReceiptSha256,
      lockEscrow: false,
      bimZoneId: milestoneId,
      bitId: "BIT-8",
      structuralElement: milestoneLabel,
      isCodeClause: "FIDIC / RazorpayX Fail-Closed Escrow Gate",
    });

    return NextResponse.json({ ...receipt, persistence }, { status: receipt.ok ? 200 : 409 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "RazorpayX escrow execution failed." },
      { status: 500 }
    );
  }
}
