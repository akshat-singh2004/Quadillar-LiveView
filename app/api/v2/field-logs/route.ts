import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import {
  authorizeProjectMemberCapability,
  resolveLiveProjectMemberAuthority,
  type ProjectCapability,
} from "@/lib/v2/rbacEngine";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { isServerSandboxMode } from "@/lib/sandbox/serverEngines";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type FieldRegisterDomain =
  | "NCR"
  | "POUR_CARD"
  | "PTW"
  | "WEIGHBRIDGE"
  | "NDT";

const VALID_DOMAINS = new Set<FieldRegisterDomain>([
  "NCR",
  "POUR_CARD",
  "PTW",
  "WEIGHBRIDGE",
  "NDT",
]);

const FIELD_REGISTER_NAMESPACE = "v2_field_register";

function normalizeDomain(raw: unknown): FieldRegisterDomain | null {
  const val = String(raw || "").trim().toUpperCase() as FieldRegisterDomain;
  return VALID_DOMAINS.has(val) ? val : null;
}

function sanitizeRecordId(raw: unknown): string {
  return String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
}

function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function buildScopedNcrGateId(projectId: string, ncrNoOrId: string): string {
  const cleanProj = projectId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const cleanRef = ncrNoOrId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (cleanRef.startsWith(`${cleanProj}-`)) return cleanRef.slice(0, 96);
  return `${cleanProj}-${cleanRef}`.slice(0, 96);
}

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session && isServerSandboxMode()) {
    return NextResponse.json(
      { ok: true, sandbox: true, records: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const live = await resolveLiveProjectMemberAuthority(req);
  if (!live.ok) return live.response;
  const activeSession = live.authority.session;

  const domainParam = req.nextUrl.searchParams.get("domain");
  const domain = domainParam ? normalizeDomain(domainParam) : null;
  if (domainParam && !domain) {
    return NextResponse.json(
      { ok: false, error: "Invalid field register domain." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase admin client unavailable." },
      { status: 503 }
    );
  }

  const prefix = domain
    ? `${activeSession.projectId.toLowerCase()}:field:${domain.toLowerCase()}:%`
    : `${activeSession.projectId.toLowerCase()}:field:%`;

  const { data, error } = await supabase
    .from("v2_document_claims")
    .select("claim_key, metadata")
    .eq("namespace", FIELD_REGISTER_NAMESPACE)
    .ilike("claim_key", prefix);

  if (error) {
    return NextResponse.json(
      { ok: false, error: `Failed to load field register: ${error.message}` },
      { status: 500 }
    );
  }

  const records = (data || [])
    .map((row: { metadata?: Record<string, unknown> }) => row?.metadata)
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
    .sort((a, b) => {
      const ta = String(a.createdAt || a._persistedAt || "");
      const tb = String(b.createdAt || b._persistedAt || "");
      return tb.localeCompare(ta);
    });

  return NextResponse.json(
    {
      ok: true,
      projectId: activeSession.projectId,
      domain: domain || "ALL",
      viewerRole: activeSession.role,
      records,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session && isServerSandboxMode()) {
    return NextResponse.json({ ok: true, sandbox: true, persisted: false });
  }
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "UPSERT").trim().toUpperCase();
  const domain = normalizeDomain(parsed.data.domain);
  if (!domain) {
    return NextResponse.json(
      { ok: false, error: "Valid domain (NCR, POUR_CARD, PTW, WEIGHBRIDGE, NDT) required." },
      { status: 400 }
    );
  }

  const rawRecord =
    parsed.data.record && typeof parsed.data.record === "object"
      ? (parsed.data.record as Record<string, unknown>)
      : null;

  const statusUpper = String(rawRecord?.status || "").trim().toUpperCase();
  const requiredCapability: ProjectCapability =
    domain === "NCR" &&
    action === "UPSERT" &&
    (statusUpper === "VERIFIED_CLOSED" || statusUpper === "REMEDIATED")
      ? "RESOLVE_NCR_LIEN"
      : domain === "NCR"
      ? "ISSUE_NCR_AND_LIEN"
      : "LOG_FIELD_DPR_WHATSAPP";

  const authz = await authorizeProjectMemberCapability(
    req,
    requiredCapability,
    "FIELD_REGISTER_FORBIDDEN"
  );
  if (!authz.ok) return authz.response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase admin client unavailable." },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();

  if (action === "DELETE") {
    const recordId = sanitizeRecordId(parsed.data.recordId || rawRecord?.id);
    if (!recordId) {
      return NextResponse.json(
        { ok: false, error: "Provide valid recordId to delete." },
        { status: 400 }
      );
    }

    const claimKey = `${session.projectId.toLowerCase()}:field:${domain.toLowerCase()}:${recordId}`;

    if (domain === "NCR") {
      const { data: existingRow } = await supabase
        .from("v2_document_claims")
        .select("metadata")
        .eq("namespace", FIELD_REGISTER_NAMESPACE)
        .eq("claim_key", claimKey)
        .maybeSingle();

      const existingMeta = existingRow?.metadata as Record<string, unknown> | undefined;
      const ncrRef = String(existingMeta?.ncrNo || recordId);
      const scopedNcrId = buildScopedNcrGateId(session.projectId, ncrRef);

      await supabase
        .from("ncr_escrow_gates")
        .update({
          gate_status: "RELEASED",
          withholding_lien_inr: 0,
          updated_at: nowIso,
        })
        .eq("project_id", session.projectId)
        .eq("ncr_id", scopedNcrId);
    }

    const { error: delErr } = await supabase
      .from("v2_document_claims")
      .delete()
      .eq("namespace", FIELD_REGISTER_NAMESPACE)
      .eq("claim_key", claimKey);

    if (delErr) {
      return NextResponse.json(
        { ok: false, error: `Delete failed: ${delErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, deletedId: recordId, escrowSynced: domain === "NCR" });
  }

  if (!rawRecord) {
    return NextResponse.json(
      { ok: false, error: "Provide record object for UPSERT." },
      { status: 400 }
    );
  }

  const recordId =
    sanitizeRecordId(rawRecord.id) || `${domain.toLowerCase()}_${Date.now().toString(36)}`;
  const claimKey = `${session.projectId.toLowerCase()}:field:${domain.toLowerCase()}:${recordId}`;

  const serverSeal = sha256Hex(
    JSON.stringify({
      projectId: session.projectId,
      domain,
      recordId,
      actorId: session.actorId,
      role: session.role,
      rawRecord,
    })
  );

  const persistedRecord: Record<string, unknown> = {
    ...rawRecord,
    id: recordId,
    createdAt: String(rawRecord.createdAt || nowIso),
    _projectId: session.projectId,
    _domain: domain,
    _persistedAt: nowIso,
    _persistedByActorId: session.actorId,
    _persistedByRole: session.role,
    _serverSha256: serverSeal,
  };

  const ownerSignature = `${session.actorId}:${session.role}:${serverSeal.slice(0, 16)}`;

  // Update-then-insert avoids Postgres ON CONFLICT index-column mismatches across environments
  const { data: updatedRows, error: updateErr } = await supabase
    .from("v2_document_claims")
    .update({
      owner_signature: ownerSignature,
      metadata: persistedRecord,
    })
    .eq("namespace", FIELD_REGISTER_NAMESPACE)
    .eq("claim_key", claimKey)
    .select("claim_key");

  if (updateErr) {
    return NextResponse.json(
      { ok: false, error: `Supabase update failed: ${updateErr.message}` },
      { status: 500 }
    );
  }

  if (!updatedRows || updatedRows.length === 0) {
    const { error: insertErr } = await supabase.from("v2_document_claims").insert({
      namespace: FIELD_REGISTER_NAMESPACE,
      claim_key: claimKey,
      owner_signature: ownerSignature,
      metadata: persistedRecord,
    });
    if (insertErr) {
      return NextResponse.json(
        { ok: false, error: `Supabase insert failed: ${insertErr.message}` },
        { status: 500 }
      );
    }
  }

  // Primary NCR Escrow Interlock is persisted atomically in v2_document_claims (read live by projectLedger.ts)
  // Legacy ncr_escrow_gates & section_65b_audit_ledger receive best-effort mirrors if present.
  let escrowSynced = false;
  let escrowGateStatus: "LOCKED" | "RELEASED" | null = null;
  let legacyMirrorSynced = false;

  if (domain === "NCR") {
    const ncrNo = String(rawRecord.ncrNo || recordId).trim();
    const scopedNcrId = buildScopedNcrGateId(session.projectId, ncrNo);
    const withholdingInr = Math.max(0, Number(rawRecord.withholdingInr) || 0);
    const isOpenHold =
      (statusUpper === "OPEN" || statusUpper === "") && withholdingInr > 0;
    const gateHash = String(rawRecord.sha256 || serverSeal);

    escrowSynced = true;
    escrowGateStatus = isOpenHold ? "LOCKED" : "RELEASED";

    try {
      if (isOpenHold) {
        const { error: gateErr } = await supabase.from("ncr_escrow_gates").upsert(
          {
            ncr_id: scopedNcrId,
            project_id: session.projectId,
            bim_zone_id: String(rawRecord.zoneOrElement || "FIELD-ZONE"),
            bit_id: "FIELD-NCR",
            structural_element: String(rawRecord.zoneOrElement || "Site Structural Element"),
            concrete_grade: "IS-456-GOVERNED",
            is_code_clause: "IS 456:2000 / ISO 9001",
            gate_status: "LOCKED",
            withholding_lien_inr: withholdingInr,
            blocking_reason: String(rawRecord.summary || "Active NCR commercial withholding hold"),
            core_readings_mpa: null,
            verified_mean_mpa: null,
            lab_certificate_ref: null,
            remediation_65b_hash: gateHash,
            updated_at: nowIso,
          },
          { onConflict: "ncr_id" }
        );
        legacyMirrorSynced = !gateErr;

        await supabase.from("section_65b_audit_ledger").insert({
          project_id: session.projectId,
          primary_governor: "MIDAS-ESCROW-LOCK",
          synthesis_report: `[${ncrNo}] ESCROW LOCKED - INR ${withholdingInr.toLocaleString("en-IN")} withholding enforced on ${String(rawRecord.zoneOrElement || "Site Element")}`,
          merkle_root_hash: gateHash,
          timestamp: nowIso,
          notarized_by: `${session.actorId} (${session.role})`,
        });
      } else {
        const { error: relErr } = await supabase
          .from("ncr_escrow_gates")
          .update({
            gate_status: "RELEASED",
            withholding_lien_inr: 0,
            remediation_65b_hash: gateHash,
            updated_at: nowIso,
          })
          .eq("project_id", session.projectId)
          .eq("ncr_id", scopedNcrId);
        legacyMirrorSynced = !relErr;

        if (statusUpper === "VERIFIED_CLOSED" || statusUpper === "REMEDIATED") {
          await supabase.from("section_65b_audit_ledger").insert({
            project_id: session.projectId,
            primary_governor: "AEGIS-QUALITY-CLEARANCE",
            synthesis_report: `[${ncrNo}] NCR ${statusUpper} - Commercial escrow hold released to INR 0`,
            merkle_root_hash: gateHash,
            timestamp: nowIso,
            notarized_by: `${session.actorId} (${session.role})`,
          });
        }
      }
    } catch {
      legacyMirrorSynced = false;
    }
  }

  return NextResponse.json({
    ok: true,
    record: persistedRecord,
    escrowSynced,
    escrowGateStatus,
    legacyMirrorSynced,
  });
}
