import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { buildSandboxProjectLedgerSnapshot, buildSandboxRippleCascadeData, handleSandboxLedgerPost, isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { authorizeProjectMemberCapability, resolveLiveProjectMemberAuthority, type ProjectCapability } from "@/lib/v2/rbacEngine";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { computeClause42Reconciliation, type Clause42ItemInput } from "@/lib/v2/clause42EotEngine";
import {
  computeCpwdEscalation,
  computeIs1200MbAndRaBill,
  type Clause10CaItemInput,
  type Clause10CcInput,
  type MbLineInput,
  type RaBillCascadeInput,
} from "@/lib/v2/cpwdBillingEngine";
import { computeIs2502Bbs, type RawBbsItem } from "@/lib/v2/is2502BbsEngine";
import { appendProjectLedgerEntry, loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  buildInterlockContextFromCascade,
  evaluateLiveProjectInterlocks,
  evaluateRaBillWriteGate,
  type HotTelemetryRow,
} from "@/lib/v2/liveInterlockBridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function GET(req: NextRequest) {
  if (isServerSandboxMode() && !readV2SessionFromRequest(req)) {
    const sbxSnapshot = buildSandboxProjectLedgerSnapshot();
    const sbxInterlocks = buildInterlockContextFromCascade(buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE"));
    const writeGate = evaluateRaBillWriteGate(sbxSnapshot, sbxInterlocks);
    return NextResponse.json(
      {
        ok: true,
        viewerRole: "SANDBOX_DIRECTOR",
        dbQueryLatencyMs: 2,
        ...sbxSnapshot,
        writeGate,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const live = await resolveLiveProjectMemberAuthority(req);
  if (!live.ok) return live.response;
  const session = live.authority.session;

  try {
    const { snapshot, dbQueryLatencyMs } = await loadProjectLedgerSnapshot(session.projectId);
    let hotRows: HotTelemetryRow[] = [];
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb
        .from("iot_raw_telemetry_stream")
        .select("id, device_id, telemetry_category, raw_payload, created_at")
        .eq("project_id", session.projectId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (Array.isArray(data)) hotRows = data as HotTelemetryRow[];
    }
    const { interlocks } = evaluateLiveProjectInterlocks(session.projectId, snapshot, hotRows);
    const writeGate = evaluateRaBillWriteGate(snapshot, interlocks);
    return NextResponse.json(
      {
        ok: true,
        viewerRole: session.role,
        dbQueryLatencyMs,
        ...snapshot,
        writeGate,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not load project ledger." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session && isServerSandboxMode()) {
    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    return handleSandboxLedgerPost(parsed.data);
  }
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "").trim().toUpperCase();
  const requiredCap: ProjectCapability =
    action === "PERSIST_CLAUSE42"
      ? "ISSUE_NCR_AND_LIEN"
      : action === "RESOLVE_HOLD"
      ? "RESOLVE_NCR_LIEN"
      : "CERTIFY_EMB_AND_RABILL";
  const authz = await authorizeProjectMemberCapability(req, requiredCap, "LEDGER_WRITE_FORBIDDEN");
  if (!authz.ok) return authz.response;

  try {
    if (action === "PERSIST_CLAUSE42") {
      const items = Array.isArray(parsed.data.items) ? (parsed.data.items as Clause42ItemInput[]) : [];
      const calc = computeClause42Reconciliation(items);
      const { entry, conflict } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: session.actorId,
        actorRole: session.role,
        entryType: "CLAUSE42_AUDIT",
        payload: calc,
      });
      if (conflict) {
        return NextResponse.json({ ok: false, code: "LEDGER_SEQUENCE_CONFLICT", error: "Concurrent write detected; retry." }, { status: 409 });
      }
      return NextResponse.json({ ok: true, entry, activeLienCreatedInr: calc.totals.totalCommercialRecoveryInr });
    }

    if (action === "PERSIST_ESCALATION") {
      const items = Array.isArray(parsed.data.clause10CaItems) ? (parsed.data.clause10CaItems as Clause10CaItemInput[]) : [];
      const cc = parsed.data.clause10Cc && typeof parsed.data.clause10Cc === "object" ? (parsed.data.clause10Cc as Clause10CcInput) : null;
      const calc = computeCpwdEscalation(items, cc);
      const { entry, conflict } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: session.actorId,
        actorRole: session.role,
        entryType: "ESCALATION_CERT",
        payload: calc,
      });
      if (conflict) {
        return NextResponse.json({ ok: false, code: "LEDGER_SEQUENCE_CONFLICT", error: "Concurrent write detected; retry." }, { status: 409 });
      }
      return NextResponse.json({ ok: true, entry });
    }

    if (action === "PERSIST_BBS") {
      const items = Array.isArray(parsed.data.items) ? (parsed.data.items as RawBbsItem[]) : [];
      const calc = computeIs2502Bbs(items, {
        wastagePct: typeof parsed.data.wastagePct === "number" ? parsed.data.wastagePct : 3,
        ratePerMtInr: typeof parsed.data.ratePerMtInr === "number" ? parsed.data.ratePerMtInr : undefined,
      });
      const { entry, conflict } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: session.actorId,
        actorRole: session.role,
        entryType: "REBAR_BBS",
        payload: calc,
      });
      if (conflict) {
        return NextResponse.json({ ok: false, code: "LEDGER_SEQUENCE_CONFLICT", error: "Concurrent write detected; retry." }, { status: 409 });
      }
      return NextResponse.json({ ok: true, entry });
    }

    if (action === "RESOLVE_HOLD") {
      const resolvedHoldEntryId = String(parsed.data.holdEntryId || "").trim();
      const reason = String(parsed.data.reason || "Remediation verified by engineering sign-off.").trim();
      if (!resolvedHoldEntryId) {
        return NextResponse.json({ ok: false, error: "Provide holdEntryId to resolve." }, { status: 400 });
      }
      const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
      const target = snapshot.activeLiens.find((l) => l.holdId === resolvedHoldEntryId);
      if (!target) {
        return NextResponse.json({ ok: false, error: `No active ledger hold found with id '${resolvedHoldEntryId}'.` }, { status: 404 });
      }
      const { entry } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: session.actorId,
        actorRole: session.role,
        entryType: "HOLD_RESOLUTION",
        payload: { resolvedHoldEntryId, reason, releasedAmountInr: target.amountInr },
      });
      return NextResponse.json({ ok: true, entry, releasedAmountInr: target.amountInr });
    }

    if (action === "PERSIST_RA_BILL") {
      // KPI-1 & KPI-2: Atomic write-time physics/fusion interlock + Zero-Drift Cumulative BOQ Enforcement
      const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
      const tInterlockStart = Date.now();

      let hotRows: HotTelemetryRow[] = [];
      const sb = getSupabaseAdmin();
      if (sb) {
        const { data } = await sb
          .from("iot_raw_telemetry_stream")
          .select("id, device_id, telemetry_category, raw_payload, created_at")
          .eq("project_id", session.projectId)
          .order("created_at", { ascending: false })
          .limit(100);
        if (Array.isArray(data)) hotRows = data as HotTelemetryRow[];
      }

      const { interlocks } = evaluateLiveProjectInterlocks(session.projectId, snapshot, hotRows);
      const writeGate = evaluateRaBillWriteGate(snapshot, interlocks);
      if (!writeGate.allowed) {
        return NextResponse.json(
          {
            ok: false,
            code: writeGate.code,
            error: writeGate.error,
            effectiveReleaseDecision: writeGate.effectiveReleaseDecision,
            defenseScore: writeGate.defenseScore,
            blockingInterlocks: writeGate.blockingInterlocks,
          },
          { status: writeGate.httpStatus }
        );
      }

      const rawEntries = Array.isArray(parsed.data.mbEntries) ? (parsed.data.mbEntries as MbLineInput[]) : [];
      if (rawEntries.length === 0) {
        return NextResponse.json({ ok: false, error: "Provide non-empty mbEntries[] array." }, { status: 400 });
      }

      const hydratedEntries: MbLineInput[] = [];
      for (const line of rawEntries) {
        const code = String(line.boqCode || "").trim().toUpperCase();
        const certifiedPrevQty = snapshot.cumulativeBoqQty[code] || 0;

        // If caller explicitly supplied a previousBilledQty LESS than certified cumulative qty -> reject double-billing drift!
        if (
          line.previousBilledQty !== undefined &&
          line.previousBilledQty !== null &&
          Number(line.previousBilledQty) + 0.0001 < certifiedPrevQty
        ) {
          return NextResponse.json(
            {
              ok: false,
              code: "CUMULATIVE_BILLING_DRIFT_BLOCKED",
              boqCode: code,
              submittedPreviousQty: Number(line.previousBilledQty),
              certifiedCumulativeQty: certifiedPrevQty,
              error: `Billing drift blocked on ${code}: submitted previousBilledQty (${line.previousBilledQty}) is below certified prior RA Bill cumulative quantity (${certifiedPrevQty}).`,
            },
            { status: 409 }
          );
        }

        hydratedEntries.push({
          ...line,
          previousBilledQty:
            line.previousBilledQty !== undefined && line.previousBilledQty !== null
              ? Math.max(Number(line.previousBilledQty), certifiedPrevQty)
              : certifiedPrevQty,
        });
      }

      const requestedNcrHoldInr = Math.max(0, Number(parsed.data.ncrHoldInr) || 0);
      const autoDetectedLienInr = snapshot.totalActiveLienInr;
      const enforcedLienInr = Math.max(requestedNcrHoldInr, autoDetectedLienInr);
      const autoLienApplied = autoDetectedLienInr > 0 && enforcedLienInr >= autoDetectedLienInr;

      const hasSignedNcr = typeof parsed.data.ncrHoldNetInr === "number";
      const rawSeorRef = typeof parsed.data.seorReleaseRef === "string" ? parsed.data.seorReleaseRef.trim() : "";
      const canReleaseNcrHold =
        hasSignedNcr &&
        Number(parsed.data.ncrHoldNetInr) < 0 &&
        rawSeorRef.length >= 4 &&
        autoDetectedLienInr === 0;
      const calcInput: RaBillCascadeInput = {
        raBillNumber: String(parsed.data.raBillNumber || `RA-BILL-${String(snapshot.entryCount + 1).padStart(2, "0")}`),
        mbEntries: hydratedEntries,
        extraItems: Array.isArray(parsed.data.extraItems) ? (parsed.data.extraItems as RaBillCascadeInput["extraItems"]) : undefined,
        escalationAddedInr: Number(parsed.data.escalationAddedInr) || 0,
        gstPct: typeof parsed.data.gstPct === "number" ? parsed.data.gstPct : 18,
        securedAdvanceNetInr: Number(parsed.data.securedAdvanceNetInr) || 0,
        retentionPct: typeof parsed.data.retentionPct === "number" ? parsed.data.retentionPct : 5,
        retentionCapInr: typeof parsed.data.retentionCapInr === "number" ? parsed.data.retentionCapInr : undefined,
        previousRetentionCumulativeInr: Number(parsed.data.previousRetentionCumulativeInr) || 0,
        tdsPct: typeof parsed.data.tdsPct === "number" ? parsed.data.tdsPct : 2,
        gstTdsPct: typeof parsed.data.gstTdsPct === "number" ? parsed.data.gstTdsPct : 0,
        labourCessPct: typeof parsed.data.labourCessPct === "number" ? parsed.data.labourCessPct : 1,
        mobilizationRecoveryInr: Number(parsed.data.mobilizationRecoveryInr) || 0,
        mobilizationInterestInr: Number(parsed.data.mobilizationInterestInr) || 0,
        materialPenalRecoveryInr: Number(parsed.data.materialPenalRecoveryInr) || 0,
        weighbridgeDebitNoteInr: Number(parsed.data.weighbridgeDebitNoteInr) || 0,
        weighbridgeDebitRef: typeof parsed.data.weighbridgeDebitRef === "string" ? parsed.data.weighbridgeDebitRef : undefined,
        adhocPaymentRecoveryInr: Number(parsed.data.adhocPaymentRecoveryInr) || 0,
        statutoryHoldNetInr: Number(parsed.data.statutoryHoldNetInr) || 0,
        ncrHoldInr: enforcedLienInr,
        ncrHoldNetInr: hasSignedNcr
          ? canReleaseNcrHold
            ? Number(parsed.data.ncrHoldNetInr)
            : Math.max(Number(parsed.data.ncrHoldNetInr), autoDetectedLienInr)
          : undefined,
        seorReleaseRef: rawSeorRef || undefined,
        priorPeriodReversalCreditInr: snapshot.pendingCreditAdjustmentsInr || 0,
        settledReversalEntryIds: snapshot.unsettledCreditReversalIds || [],
      };

      const bill = computeIs1200MbAndRaBill(calcInput);
      const causalityGateLatencyMs = Math.max(1, Date.now() - tInterlockStart);

      const { entry, conflict } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: session.actorId,
        actorRole: session.role,
        entryType: "RA_BILL",
        payload: bill,
        interlockSummary: {
          requestedNcrHoldInr,
          autoDetectedLienInr,
          enforcedLienInr,
          autoLienApplied,
          linkedHoldIds: snapshot.activeLiens.map((l) => l.holdId),
          causalityGateLatencyMs,
          cumulativeDriftPct: 0,
        },
      });

      if (conflict) {
        return NextResponse.json({ ok: false, code: "LEDGER_SEQUENCE_CONFLICT", error: "Concurrent RA Bill sequence collision; retry." }, { status: 409 });
      }

      return NextResponse.json({
        ok: true,
        entry,
        interlock: entry.interlockSummary,
        writeGate,
        exportUrls: {
          pdf: `/api/v2/project-ledger/export?entryId=${encodeURIComponent(entry.entryId)}&format=pdf`,
          xlsx: `/api/v2/project-ledger/export?entryId=${encodeURIComponent(entry.entryId)}&format=xlsx`,
          tallyXml: `/api/v2/project-ledger/export?entryId=${encodeURIComponent(entry.entryId)}&format=tally-xml`,
        },
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action. Use PERSIST_CLAUSE42, PERSIST_ESCALATION, PERSIST_BBS, PERSIST_RA_BILL, or RESOLVE_HOLD." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Project ledger operation failed." },
      { status: 400 }
    );
  }
}
