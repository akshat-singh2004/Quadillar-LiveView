import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  EscrowPayoutGateInput,
  executeGovernedRazorpayXPayout,
} from "@/lib/governance/razorpayxEscrow";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { claimAtomicLock } from "@/lib/governance/atomicClaimLock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data as Partial<EscrowPayoutGateInput>;

    if (body.openNcrIds !== undefined && !Array.isArray(body.openNcrIds)) {
      return NextResponse.json({ ok: false, error: "openNcrIds must be a string array." }, { status: 400 });
    }
    const projectId = String(body.projectId || "").trim().toLowerCase();
    if (!projectId) {
      return NextResponse.json({ ok: false, error: "projectId is required for escrow execution." }, { status: 400 });
    }
    const milestoneId = String(body.milestoneId || "MS-04-SLAB").trim();
    const milestoneLabel = String(body.milestoneLabel || "Milestone Escrow Release").trim();
    const contractorName = String(body.contractorName || "Contractor").trim();
    const fundAccountId = body.fundAccountId !== undefined ? String(body.fundAccountId).trim() : "fa_quadillar_demo_001";
    const amountInr = Number(body.amountInr ?? 0);
    const mode = body.mode === "IMPS" || body.mode === "RTGS" || body.mode === "UPI" ? body.mode : "NEFT";

    let gateStatus: "LOCKED" | "CLEARED" = body.gateStatus === "CLEARED" ? "CLEARED" : "LOCKED";
    let withholdingLienInr = Number(body.withholdingLienInr ?? (gateStatus === "LOCKED" ? 450000 : 0));
    let openNcrIds: string[] = Array.isArray(body.openNcrIds) ? body.openNcrIds.map(String) : [];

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
