import { NextRequest, NextResponse } from "next/server";
import { publishProjectLedgerPulse } from "@/lib/v2/realtimePush";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  appendProjectLedgerEntry,
  loadProjectLedgerSnapshot,
  type ReversalReasonCode,
} from "@/lib/v2/projectLedger";
import { evaluateCommercialDefenseGate } from "@/lib/v2/dossierBundleEngine";
import {
  evaluateLedgerReversal,
  evaluateReinstateRequest,
  type ReversalActorInput,
} from "@/lib/v2/reversalEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REVERSAL_QUEUE_NS = "v2_reversal_requests";

interface PendingReversalRequest {
  requestId: string;
  projectId: string;
  action: "REVERSE" | "REINSTATE";
  status: "PENDING_APPROVAL" | "COMMITTED";
  targetEntryId: string;
  targetReversalEntryId?: string | null;
  reasonCode: ReversalReasonCode;
  justification: string;
  evidenceRefs: string[];
  duplicateOfEntryId?: string | null;
  requester: ReversalActorInput;
  verifiedApprovers: ReversalActorInput[];
  createdAtIso: string;
  committedEntryId?: string | null;
}

async function resolveSessionActor(projectId: string, actorId: string, fallbackRole: string): Promise<ReversalActorInput> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return { actorId, role: fallbackRole, designationLabel: null };
    const { data } = await supabase
      .from("v2_project_members")
      .select("actor_id, role, designation_label, active")
      .ilike("project_id", projectId)
      .eq("actor_id", actorId)
      .eq("active", true)
      .maybeSingle();
    if (data) {
      return {
        actorId: String(data.actor_id || actorId),
        role: String(data.role || fallbackRole),
        designationLabel: (data.designation_label as string | null) || null,
      };
    }
  } catch {
    // Fallback to verified HMAC session claims if member roster lookup is unavailable
  }
  return { actorId, role: fallbackRole, designationLabel: null };
}

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active project session required." }, { status: 401 });
  }
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, code: "DB_UNAVAILABLE", error: "Database service unavailable." }, { status: 503 });
    }
    const prefix = `${session.projectId.toLowerCase()}:revreq:%`;
    const [{ snapshot }, { data: reqRows }] = await Promise.all([
      loadProjectLedgerSnapshot(session.projectId),
      supabase
        .from("v2_document_claims")
        .select("claim_key, metadata")
        .eq("namespace", REVERSAL_QUEUE_NS)
        .like("claim_key", prefix)
        .order("claim_key", { ascending: false })
        .limit(30),
    ]);

    const pendingRequests: PendingReversalRequest[] = (reqRows || [])
      .map((r: { metadata?: unknown }) => r?.metadata as PendingReversalRequest)
      .filter((m): m is PendingReversalRequest => Boolean(m && m.requestId && m.status === "PENDING_APPROVAL"));

    return NextResponse.json(
      {
        ok: true,
        projectId: session.projectId,
        viewerActorId: session.actorId,
        viewerRole: session.role,
        reversedEntryIds: snapshot.reversedEntryIds || [],
        pendingCreditAdjustmentsInr: snapshot.pendingCreditAdjustmentsInr || 0,
        reversalChurnAlert: Boolean(snapshot.reversalChurnAlert),
        pendingRequests,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Failed to load ledger reversals." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active project session required." }, { status: 401 });
  }
  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  try {
    const body = parsed.data as {
      mode?: "PREVIEW" | "REQUEST" | "COSIGN";
      action?: "REVERSE" | "REINSTATE";
      requestId?: string;
      targetEntryId?: string;
      targetReversalEntryId?: string;
      reasonCode?: ReversalReasonCode;
      justification?: string;
      evidenceRefs?: string[];
      duplicateOfEntryId?: string | null;
    };

    const mode = body.mode || "PREVIEW";
    const sessionActor = await resolveSessionActor(session.projectId, session.actorId, session.role);
    const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, code: "DB_UNAVAILABLE", error: "Database service unavailable." }, { status: 503 });
    }

    // 1. DRY-RUN REVERSE-RIPPLE PREVIEW (read-only, never mutates ledger)
    if (mode === "PREVIEW") {
      const evaluation = evaluateLedgerReversal({
        snapshot,
        targetEntryId: String(body.targetEntryId || ""),
        reasonCode: (body.reasonCode || "INPUT_OR_VOICE_MISPARSE") as ReversalReasonCode,
        justification: String(body.justification || ""),
        evidenceRefs: body.evidenceRefs || [],
        duplicateOfEntryId: body.duplicateOfEntryId || null,
        requester: sessionActor,
        approvers: [],
      });
      return NextResponse.json(
        {
          ok: true,
          mode: "PREVIEW",
          rejectionCode: evaluation.rejectionCode || null,
          rejectionMessage: evaluation.rejectionMessage || null,
          policy: evaluation.policy,
          preview: evaluation.preview,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // 2. SUBMIT MAKER REQUEST (stores PENDING_APPROVAL in v2_document_claims; never commits without independent checker)
    if (mode === "REQUEST") {
      const action = body.action === "REINSTATE" ? "REINSTATE" : "REVERSE";
      const justification = String(body.justification || "").trim();
      const evidenceRefs = (body.evidenceRefs || []).map((r) => String(r || "").trim()).filter(Boolean);

      if (action === "REVERSE") {
        const precheck = evaluateLedgerReversal({
          snapshot,
          targetEntryId: String(body.targetEntryId || ""),
          reasonCode: (body.reasonCode || "INPUT_OR_VOICE_MISPARSE") as ReversalReasonCode,
          justification,
          evidenceRefs,
          duplicateOfEntryId: body.duplicateOfEntryId || null,
          requester: sessionActor,
          approvers: [],
        });
        if (precheck.rejectionCode && precheck.rejectionCode !== "INSUFFICIENT_APPROVERS") {
          return NextResponse.json(
            { ok: false, code: precheck.rejectionCode, error: precheck.rejectionMessage, policy: precheck.policy, preview: precheck.preview },
            { status: 403 }
          );
        }
      } else if (justification.length < 12) {
        return NextResponse.json({ ok: false, code: "INVALID_JUSTIFICATION", error: "Justification (>= 12 characters) is mandatory." }, { status: 400 });
      }

      const requestId = `REVREQ-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const record: PendingReversalRequest = {
        requestId,
        projectId: session.projectId,
        action,
        status: "PENDING_APPROVAL",
        targetEntryId: String(body.targetEntryId || ""),
        targetReversalEntryId: body.targetReversalEntryId || null,
        reasonCode: (body.reasonCode || "INPUT_OR_VOICE_MISPARSE") as ReversalReasonCode,
        justification,
        evidenceRefs,
        duplicateOfEntryId: body.duplicateOfEntryId || null,
        requester: sessionActor,
        verifiedApprovers: [],
        createdAtIso: new Date().toISOString(),
        committedEntryId: null,
      };

      const claimKey = `${session.projectId.toLowerCase()}:revreq:${requestId}`;
      const { error } = await supabase.from("v2_document_claims").insert({
        namespace: REVERSAL_QUEUE_NS,
        claim_key: claimKey,
        owner_signature: `${sessionActor.actorId}:${sessionActor.role}`,
        metadata: record,
      });
      if (error) throw new Error(`Failed to queue reversal request: ${error.message}`);

      await publishProjectLedgerPulse(session.projectId, { kind: "REVERSAL_REQUEST", entryId: record.targetEntryId });
      return NextResponse.json({ ok: true, mode: "REQUEST", request: record }, { headers: { "Cache-Control": "no-store" } });
    }

    // 3. SERVER-AUTHENTICATED CHECKER CO-SIGN (identity strictly from verified session cookie; client cannot spoof approvers)
    const requestId = String(body.requestId || "").trim();
    if (!requestId) {
      return NextResponse.json({ ok: false, code: "MISSING_REQUEST_ID", error: "requestId is required for COSIGN." }, { status: 400 });
    }
    const claimKey = `${session.projectId.toLowerCase()}:revreq:${requestId}`;
    const { data: row, error: fetchErr } = await supabase
      .from("v2_document_claims")
      .select("claim_key, metadata")
      .eq("namespace", REVERSAL_QUEUE_NS)
      .eq("claim_key", claimKey)
      .maybeSingle();

    if (fetchErr || !row?.metadata) {
      return NextResponse.json({ ok: false, code: "REQUEST_NOT_FOUND", error: "Pending reversal request not found." }, { status: 404 });
    }
    const pending = row.metadata as PendingReversalRequest;
    if (pending.status !== "PENDING_APPROVAL") {
      return NextResponse.json({ ok: false, code: "ALREADY_COMMITTED", error: "This reversal request is already committed." }, { status: 409 });
    }
    if (pending.verifiedApprovers.some((a) => a.actorId === sessionActor.actorId)) {
      return NextResponse.json({ ok: false, code: "DUPLICATE_SIGNER", error: "You have already co-signed this request." }, { status: 409 });
    }

    const nextApprovers = [...pending.verifiedApprovers, sessionActor];

    if (pending.action === "REINSTATE") {
      const check = evaluateReinstateRequest({
        snapshot,
        targetReversalEntryId: String(pending.targetReversalEntryId || pending.targetEntryId),
        justification: pending.justification,
        evidenceRefs: pending.evidenceRefs,
        requester: pending.requester,
        approvers: nextApprovers,
      });
      if (!check.allowed || !check.proposedPayload) {
        return NextResponse.json({ ok: false, code: check.rejectionCode, error: check.rejectionMessage }, { status: 403 });
      }
      const { entry, conflict } = await appendProjectLedgerEntry({
        projectId: session.projectId,
        actorId: sessionActor.actorId,
        actorRole: String(sessionActor.role),
        entryType: "REINSTATE_ENTRY",
        payload: check.proposedPayload,
      });
      if (conflict) return NextResponse.json({ ok: false, code: "SEQUENCE_CONFLICT", error: "Concurrent ledger write; retry." }, { status: 409 });
      await supabase
        .from("v2_document_claims")
        .update({ metadata: { ...pending, verifiedApprovers: nextApprovers, status: "COMMITTED", committedEntryId: entry.entryId } })
        .eq("namespace", REVERSAL_QUEUE_NS)
        .eq("claim_key", claimKey);
      const { snapshot: updated } = await loadProjectLedgerSnapshot(session.projectId);
      return NextResponse.json({ ok: true, mode: "COSIGN", status: "COMMITTED", entry, defense: evaluateCommercialDefenseGate(updated) });
    }

    const evaluation = evaluateLedgerReversal({
      snapshot,
      targetEntryId: pending.targetEntryId,
      reasonCode: pending.reasonCode,
      justification: pending.justification,
      evidenceRefs: pending.evidenceRefs,
      duplicateOfEntryId: pending.duplicateOfEntryId || null,
      requester: pending.requester,
      approvers: nextApprovers,
    });

    // For Dual-Sign (QS_FINANCE + HOMEOWNER): if signer #1 is valid & holds one required role, save signature and await signer #2
    if (
      !evaluation.allowed &&
      evaluation.rejectionCode === "INSUFFICIENT_APPROVERS" &&
      evaluation.policy?.requiresDualSign &&
      evaluation.policy.requiredApproverRoles.includes(String(sessionActor.role).toUpperCase() as never)
    ) {
      const updatedReq: PendingReversalRequest = { ...pending, verifiedApprovers: nextApprovers };
      await supabase
        .from("v2_document_claims")
        .update({ metadata: updatedReq })
        .eq("namespace", REVERSAL_QUEUE_NS)
        .eq("claim_key", claimKey);
      await publishProjectLedgerPulse(session.projectId, { kind: "REVERSAL_COSIGN", entryId: pending.targetEntryId });
      return NextResponse.json(
        { ok: true, mode: "COSIGN", status: "AWAITING_SECOND_SIGNER", request: updatedReq, policy: evaluation.policy, preview: evaluation.preview },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!evaluation.allowed || !evaluation.proposedPayload) {
      return NextResponse.json(
        { ok: false, code: evaluation.rejectionCode, error: evaluation.rejectionMessage, policy: evaluation.policy, preview: evaluation.preview },
        { status: 403 }
      );
    }

    const { entry, conflict } = await appendProjectLedgerEntry({
      projectId: session.projectId,
      actorId: sessionActor.actorId,
      actorRole: String(sessionActor.role),
      entryType: "REVERSAL_ENTRY",
      payload: evaluation.proposedPayload,
    });
    if (conflict) return NextResponse.json({ ok: false, code: "SEQUENCE_CONFLICT", error: "Concurrent ledger write; retry." }, { status: 409 });

    await supabase
      .from("v2_document_claims")
      .update({ metadata: { ...pending, verifiedApprovers: nextApprovers, status: "COMMITTED", committedEntryId: entry.entryId } })
      .eq("namespace", REVERSAL_QUEUE_NS)
      .eq("claim_key", claimKey);

    const { snapshot: updated } = await loadProjectLedgerSnapshot(session.projectId);
    return NextResponse.json(
      { ok: true, mode: "COSIGN", status: "COMMITTED", entry, preview: evaluation.preview, defense: evaluateCommercialDefenseGate(updated) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Could not process ledger reversal." }, { status: 400 });
  }
}
