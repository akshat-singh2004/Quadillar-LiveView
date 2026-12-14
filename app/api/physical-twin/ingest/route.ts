import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { ensureProjectRowExists } from "@/lib/agents/hermes";
import { computeCanonical65BDigest } from "@/lib/grounding/sha256Vault";
import { appendGovernorEvent } from "@/lib/repositories/eventLedgerRepo";
import {
  DEFAULT_EVIDENCE_BUCKET,
  MAX_INLINE_IMAGE_CHARS,
  buildEvidenceObjectPath,
  parseImageDataUrl,
} from "@/lib/repositories/fieldEvidenceRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type PhysicalTwinSourceMode = "IMAGE_AUDIT" | "LIVE_STREAM";
export type PhysicalTwinGateDecision = "HOLD_ESCROW_NCR" | "RELEASE_MILESTONE";

export interface WallInspectionPayload {
  delta_mm: number;
  abs_delta_mm: number;
  site_delta_m: number;
  status: string;
  tolerance_mm?: number;
  anchor_3d?: number[];
  actual_3d?: number[];
}

export interface PhysicalTwinIngestPayload {
  project_id: string;
  timestamp_utc: string;
  source_mode: PhysicalTwinSourceMode;
  scale: string;
  tolerance_mm: number;
  markers_locked: number;
  gate_decision: PhysicalTwinGateDecision;
  failed_elements: string[];
  wall_inspections: Record<string, WallInspectionPayload>;
  snapshot_data_url?: string;
}

interface MilestoneRow {
  id: string;
  project_id: string;
  sequence_number: number;
  sequence_label: string;
  title: string;
  status: "IN_PROGRESS" | "READY_FOR_SUBMISSION" | "SUBMITTED" | "CERTIFIED_RELEASED";
  hold_gates?: Array<Record<string, unknown>> | null;
  financial_condition_cleared?: boolean;
}

const DEFAULT_PHYSICAL_TWIN_LIEN_INR = 450000;
const PHYSICAL_TWIN_GATE_ID = "physical-twin-aruco-gate";

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST204" ||
    err.code === "42703" ||
    /column .* does not exist|schema cache/i.test(err.message || "")
  );
}

function formatNumberTrimmed(value: number, minDecimals: number, maxDecimals: number): string {
  const fixedMax = value.toFixed(maxDecimals);
  const fixedMin = value.toFixed(minDecimals);
  return Number(fixedMax) === Number(fixedMin) ? fixedMin : fixedMax;
}

function formatElementDeviation(
  element: string,
  inspection: WallInspectionPayload | undefined,
  scale: string
): string {
  if (!inspection) {
    return `${element} (out-of-tolerance @ ${scale})`;
  }
  const sign = inspection.delta_mm >= 0 ? "+" : "-";
  const modelAbs = formatNumberTrimmed(Math.abs(inspection.delta_mm), 1, 2);
  const siteAbs = formatNumberTrimmed(Math.abs(inspection.site_delta_m), 2, 3);
  return `${element} ${sign}${modelAbs}mm model / ${siteAbs}m site @ ${scale}`;
}

function validatePayload(raw: unknown):
  | { ok: true; data: PhysicalTwinIngestPayload }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.project_id !== "string" || !obj.project_id.trim()) {
    return { ok: false, error: "project_id must be a non-empty string." };
  }

  if (typeof obj.timestamp_utc !== "string" || Number.isNaN(Date.parse(obj.timestamp_utc))) {
    return { ok: false, error: "timestamp_utc must be a valid ISO-8601 timestamp string." };
  }

  if (obj.source_mode !== "IMAGE_AUDIT" && obj.source_mode !== "LIVE_STREAM") {
    return { ok: false, error: "source_mode must be 'IMAGE_AUDIT' or 'LIVE_STREAM'." };
  }

  if (typeof obj.scale !== "string" || !obj.scale.trim()) {
    return { ok: false, error: "scale must be a non-empty string (e.g. '1:100')." };
  }

  if (typeof obj.tolerance_mm !== "number" || !Number.isFinite(obj.tolerance_mm) || obj.tolerance_mm < 0) {
    return { ok: false, error: "tolerance_mm must be a non-negative finite number." };
  }

  if (typeof obj.markers_locked !== "number" || !Number.isFinite(obj.markers_locked) || obj.markers_locked < 0) {
    return { ok: false, error: "markers_locked must be a non-negative finite number." };
  }

  if (obj.gate_decision !== "HOLD_ESCROW_NCR" && obj.gate_decision !== "RELEASE_MILESTONE") {
    return { ok: false, error: "gate_decision must be 'HOLD_ESCROW_NCR' or 'RELEASE_MILESTONE'." };
  }

  if (!Array.isArray(obj.failed_elements) || !obj.failed_elements.every((e) => typeof e === "string")) {
    return { ok: false, error: "failed_elements must be an array of strings." };
  }

  if (!obj.wall_inspections || typeof obj.wall_inspections !== "object" || Array.isArray(obj.wall_inspections)) {
    return { ok: false, error: "wall_inspections must be an object keyed by wall element." };
  }

  const normalizedInspections: Record<string, WallInspectionPayload> = {};
  for (const [wallKey, val] of Object.entries(obj.wall_inspections as Record<string, unknown>)) {
    if (!val || typeof val !== "object" || Array.isArray(val)) {
      return { ok: false, error: `wall_inspections['${wallKey}'] must be an object.` };
    }
    const w = val as Record<string, unknown>;
    if (typeof w.delta_mm !== "number" || !Number.isFinite(w.delta_mm)) {
      return { ok: false, error: `wall_inspections['${wallKey}'].delta_mm must be a finite number.` };
    }
    const absDelta =
      w.abs_delta_mm === undefined
        ? Math.abs(w.delta_mm)
        : typeof w.abs_delta_mm === "number" && Number.isFinite(w.abs_delta_mm)
        ? w.abs_delta_mm
        : NaN;
    if (Number.isNaN(absDelta)) {
      return { ok: false, error: `wall_inspections['${wallKey}'].abs_delta_mm must be a finite number.` };
    }
    if (typeof w.site_delta_m !== "number" || !Number.isFinite(w.site_delta_m)) {
      return { ok: false, error: `wall_inspections['${wallKey}'].site_delta_m must be a finite number.` };
    }
    if (typeof w.status !== "string" || !w.status.trim()) {
      return { ok: false, error: `wall_inspections['${wallKey}'].status must be a non-empty string.` };
    }
    normalizedInspections[wallKey] = {
      delta_mm: w.delta_mm,
      abs_delta_mm: absDelta,
      site_delta_m: w.site_delta_m,
      status: w.status.trim(),
      tolerance_mm: typeof w.tolerance_mm === "number" ? w.tolerance_mm : undefined,
      anchor_3d: Array.isArray(w.anchor_3d) ? (w.anchor_3d as number[]) : undefined,
      actual_3d: Array.isArray(w.actual_3d) ? (w.actual_3d as number[]) : undefined,
    };
  }

  if (obj.snapshot_data_url !== undefined && obj.snapshot_data_url !== null) {
    if (typeof obj.snapshot_data_url !== "string") {
      return { ok: false, error: "snapshot_data_url must be a string if provided." };
    }
    const trimmed = obj.snapshot_data_url.trim();
    if (trimmed && !/^https?:\/\/\S+$/i.test(trimmed)) {
      const parsedImg = parseImageDataUrl(trimmed);
      if (!parsedImg.ok) {
        return { ok: false, error: `Invalid snapshot_data_url: ${parsedImg.error}` };
      }
    }
  }

  return {
    ok: true,
    data: {
      project_id: obj.project_id.trim(),
      timestamp_utc: obj.timestamp_utc,
      source_mode: obj.source_mode,
      scale: obj.scale.trim(),
      tolerance_mm: obj.tolerance_mm,
      markers_locked: obj.markers_locked,
      gate_decision: obj.gate_decision,
      failed_elements: obj.failed_elements.map((e) => e.trim()).filter(Boolean),
      wall_inspections: normalizedInspections,
      snapshot_data_url:
        typeof obj.snapshot_data_url === "string" && obj.snapshot_data_url.trim()
          ? obj.snapshot_data_url.trim()
          : undefined,
    },
  };
}

async function storeSnapshotEvidence(params: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  projectId: string;
  ncrId: string;
  snapshotDataUrl?: string;
  timestampUtc: string;
  noteText: string;
}): Promise<{ evidenceUrl: string | null; sha256: string | null }> {
  if (!params.snapshotDataUrl) {
    return { evidenceUrl: null, sha256: null };
  }

  const trimmed = params.snapshotDataUrl.trim();
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return {
      evidenceUrl: trimmed,
      sha256: crypto.createHash("sha256").update(trimmed).digest("hex"),
    };
  }

  const parsed = parseImageDataUrl(trimmed);
  if (!parsed.ok) {
    return { evidenceUrl: null, sha256: null };
  }

  const imageSha256 = crypto.createHash("sha256").update(parsed.image.buffer).digest("hex");
  let evidenceUrl: string | null = null;
  let storageObjectPath: string | null = null;

  if (params.supabase) {
    const candidatePath = buildEvidenceObjectPath(
      params.projectId,
      imageSha256,
      parsed.image.ext
    );
    try {
      const { error: uploadErr } = await params.supabase.storage
        .from(DEFAULT_EVIDENCE_BUCKET)
        .upload(candidatePath, parsed.image.buffer, {
          contentType: parsed.image.mimeType,
          upsert: true,
          cacheControl: "31536000",
        });

      const alreadyExists =
        uploadErr && /already exists|duplicate|409/i.test(uploadErr.message || "");

      if (!uploadErr || alreadyExists) {
        const { data: pub } = params.supabase.storage
          .from(DEFAULT_EVIDENCE_BUCKET)
          .getPublicUrl(candidatePath);
        if (pub?.publicUrl) {
          evidenceUrl = pub.publicUrl;
          storageObjectPath = candidatePath;
        }
      }
    } catch {
      // Fall through to bounded inline fallback
    }

    if (!evidenceUrl && parsed.image.rawChars <= MAX_INLINE_IMAGE_CHARS) {
      evidenceUrl = trimmed;
    }

    // Best-effort persist packet in field_evidence_packets (ignore duplicate sha256)
    try {
      const packetHash = crypto
        .createHash("sha256")
        .update(`${imageSha256}:${params.ncrId}:${params.timestampUtc}`)
        .digest("hex");
      await params.supabase.from("field_evidence_packets").insert({
        id: `PTW-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        project_id: params.projectId,
        zone_id: "BIT-3-CORE",
        bim_global_id: "IfcWall-PhysicalTwin",
        sha256: packetHash,
        recorded_at_utc: params.timestampUtc,
        note_text: params.noteText.slice(0, 4000),
        bandwidth_profile: "physical_twin_aruco",
        media_uploaded: Boolean(evidenceUrl),
        thumb_data_url: evidenceUrl,
        storage_bucket: storageObjectPath ? DEFAULT_EVIDENCE_BUCKET : null,
        storage_object_path: storageObjectPath,
        media_bytes: parsed.image.byteLength,
      });
    } catch {
      // Non-fatal if field_evidence_packets differs or duplicate hash occurs
    }
  } else if (parsed.image.rawChars <= MAX_INLINE_IMAGE_CHARS) {
    evidenceUrl = trimmed;
  }

  return { evidenceUrl, sha256: imageSha256 };
}

async function locateActiveMilestone(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  candidateProjectIds: string[]
): Promise<MilestoneRow | null> {
  for (const pid of candidateProjectIds) {
    const { data, error } = await supabase
      .from("governed_milestone_ledger")
      .select(
        "id, project_id, sequence_number, sequence_label, title, status, hold_gates, financial_condition_cleared"
      )
      .eq("project_id", pid)
      .order("sequence_number", { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      const rows = data as MilestoneRow[];
      const active = rows.filter((r) => r.status !== "CERTIFIED_RELEASED");
      const pool = active.length > 0 ? active : rows;
      const wallOrSlabMatch = pool.find((r) =>
        /(wall|slab|superstructure|facade|ms-04|core)/i.test(`${r.sequence_label} ${r.title}`)
      );
      return wallOrSlabMatch || pool[pool.length - 1];
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  const projectId = (req.nextUrl.searchParams.get("project_id") || "").trim();
  const includeDefault = req.nextUrl.searchParams.get("include_default") !== "false";
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return NextResponse.json({
      ok: true,
      persisted: false,
      ncrs: [],
      gates: [],
    });
  }

  try {
    const filterIds =
      projectId && projectId.toUpperCase() !== "ALL_10"
        ? Array.from(new Set(includeDefault ? [projectId, "default-site"] : [projectId]))
        : null;

    let ncrQuery = supabase
      .from("quality_ncr_register")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40);

    let gateQuery = supabase
      .from("ncr_escrow_gates")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(25);

    if (filterIds) {
      ncrQuery = ncrQuery.in("project_id", filterIds);
      gateQuery = gateQuery.in("project_id", filterIds);
    }

    const [ncrRes, gateRes] = await Promise.all([ncrQuery, gateQuery]);

    return NextResponse.json({
      ok: true,
      persisted: true,
      ncrs: Array.isArray(ncrRes.data) ? ncrRes.data : [],
      gates: Array.isArray(gateRes.data) ? gateRes.data : [],
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to load NCR & escrow gates.";
    return NextResponse.json({ ok: false, error: msg, ncrs: [], gates: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req, { requireWriteRole: true });
  if (!__v1Auth.ok) return __v1Auth.response;
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const validation = validatePayload(rawBody);
  if (!validation.ok) {
    return NextResponse.json(
      { ok: false, error: validation.error, code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  const payload = validation.data;
  const nowIso = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  const effectiveFailedElements =
    payload.failed_elements.length > 0
      ? payload.failed_elements
      : Object.entries(payload.wall_inspections)
          .filter(
            ([, insp]) =>
              insp.status.toUpperCase() === "NCR_FAIL" ||
              insp.abs_delta_mm > payload.tolerance_mm
          )
          .map(([el]) => el);

  const deviationParts = effectiveFailedElements.map((el) =>
    formatElementDeviation(el, payload.wall_inspections[el], payload.scale)
  );

  const deviationSummary =
    deviationParts.length > 0
      ? deviationParts.join("; ")
      : `All inspected elements within ±${payload.tolerance_mm}mm tolerance @ ${payload.scale}`;

  let resolvedProjectId = payload.project_id;
  let activeMilestone: MilestoneRow | null = null;
  let activeGate: Record<string, unknown> | null = null;

  if (supabase) {
    resolvedProjectId = await ensureProjectRowExists(supabase, payload.project_id);

    const candidateProjectIds = Array.from(
      new Set([
        resolvedProjectId,
        payload.project_id,
        "ACTIVE-PROJECT",
        "GOMTI-NAGAR-PH1-FITOUT",
      ])
    );

    activeMilestone = await locateActiveMilestone(supabase, candidateProjectIds);

    const { data: existingGate } = await supabase
      .from("ncr_escrow_gates")
      .select("*")
      .eq("project_id", resolvedProjectId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingGate) {
      activeGate = existingGate as Record<string, unknown>;
    }
  }

  if (payload.gate_decision === "HOLD_ESCROW_NCR") {
    const ncrId = `NCR-PTW-${Date.now().toString().slice(-6)}`;
    const { evidenceUrl, sha256: snapshotSha256 } = await storeSnapshotEvidence({
      supabase,
      projectId: resolvedProjectId,
      ncrId,
      snapshotDataUrl: payload.snapshot_data_url,
      timestampUtc: payload.timestamp_utc,
      noteText: `ArUco Physical-Twin NCR: ${deviationSummary}`,
    });

    const fullDescription = [
      `Physical-Twin ArUco Edge Audit (${payload.source_mode}, ${payload.markers_locked} markers locked, tolerance ±${payload.tolerance_mm}mm): ${deviationSummary}.`,
      evidenceUrl ? `Evidence: ${evidenceUrl}` : null,
    ]
      .filter(Boolean)
      .join(" ");

    const hash65b = computeCanonical65BDigest({
      rawMediaSha256:
        snapshotSha256 ||
        `PTW:${resolvedProjectId}:${ncrId}:${payload.timestamp_utc}:${effectiveFailedElements.join(",")}`,
      vernacularTranscript: fullDescription,
      bimZoneId: String(activeGate?.bim_zone_id || "BIT-3-CORE"),
      utcTimestamp: nowIso,
      submitterId: "ARGUS-PHYSICAL-TWIN-SCANNER",
    });

    if (supabase) {
      const coreNcrRow = {
        project_id: resolvedProjectId,
        ncr_number: ncrId,
        title: `Physical-Twin Deviation NCR: ${effectiveFailedElements.join(", ") || "Wall Alignment"}`,
        severity: "CRITICAL",
        issue_description: fullDescription,
        grid_location: effectiveFailedElements.join(", ") || "Physical-Twin Perimeter",
        ifc_guid: "IfcWall-PhysicalTwin",
        clause_reference: "IS 456:2000 Cl. 11 / Physical-Twin ArUco",
        withholding_amount_inr: DEFAULT_PHYSICAL_TWIN_LIEN_INR,
        status: "OPEN_STRUCTURAL_HOLD",
        issued_by: "ARGUS Physical-Twin ArUco Scanner",
        created_at: nowIso,
      };

      const richNcrRow = evidenceUrl
        ? { ...coreNcrRow, evidence_url: evidenceUrl }
        : coreNcrRow;

      let { error: ncrErr } = await supabase
        .from("quality_ncr_register")
        .insert(richNcrRow);

      if (ncrErr && isMissingColumnError(ncrErr)) {
        ({ error: ncrErr } = await supabase
          .from("quality_ncr_register")
          .insert(coreNcrRow));
      }
      if (ncrErr) {
        console.error("[physical-twin/ingest] quality_ncr_register insert failed:", ncrErr.message);
      }

      const bimZoneId = String(activeGate?.bim_zone_id || "BIT-3-CORE");
      const bitId = String(activeGate?.bit_id || "BIT-3");
      const concreteGrade = String(activeGate?.concrete_grade || "M40");
      const structuralElement = `Physical-Twin Wall Audit: ${effectiveFailedElements.join(", ") || "Perimeter"}`;

      const coreGateRow = {
        ncr_id: ncrId,
        project_id: resolvedProjectId,
        bim_zone_id: bimZoneId,
        bit_id: bitId,
        structural_element: structuralElement,
        concrete_grade: concreteGrade,
        is_code_clause: "IS 456:2000 Cl. 11 / Physical-Twin ArUco",
        gate_status: "LOCKED",
        withholding_lien_inr: DEFAULT_PHYSICAL_TWIN_LIEN_INR,
        blocking_reason: fullDescription,
        core_readings_mpa: null,
        verified_mean_mpa: null,
        lab_certificate_ref: null,
        remediation_65b_hash: hash65b,
        updated_at: nowIso,
      };

      const richGateRow = evidenceUrl
        ? { ...coreGateRow, evidence_url: evidenceUrl }
        : coreGateRow;

      let { error: gateErr } = await supabase
        .from("ncr_escrow_gates")
        .upsert(richGateRow, { onConflict: "ncr_id" });

      if (gateErr && isMissingColumnError(gateErr)) {
        ({ error: gateErr } = await supabase
          .from("ncr_escrow_gates")
          .upsert(coreGateRow, { onConflict: "ncr_id" }));
      }
      if (gateErr) {
        console.error("[physical-twin/ingest] ncr_escrow_gates upsert failed:", gateErr.message);
      }

      if (activeMilestone) {
        const existingGates = Array.isArray(activeMilestone.hold_gates)
          ? [...activeMilestone.hold_gates]
          : [];
        const newHoldGate = {
          id: PHYSICAL_TWIN_GATE_ID,
          name: `Physical-Twin Hold (${ncrId}): ${deviationSummary}`,
          is_mandatory: true,
          status: "PENDING",
          verified_by: null,
          verified_at: null,
          spec_ref: `${payload.source_mode} · ${payload.scale} · BSA ${hash65b.slice(0, 12)}`,
        };
        const gateIdx = existingGates.findIndex(
          (g) => String(g?.id || "") === PHYSICAL_TWIN_GATE_ID
        );
        const updatedGates =
          gateIdx >= 0
            ? existingGates.map((g, idx) => (idx === gateIdx ? newHoldGate : g))
            : [...existingGates, newHoldGate];

        const nextStatus =
          activeMilestone.status === "SUBMITTED" ||
          activeMilestone.status === "READY_FOR_SUBMISSION"
            ? "IN_PROGRESS"
            : activeMilestone.status;

        const { error: msErr } = await supabase
          .from("governed_milestone_ledger")
          .update({
            hold_gates: updatedGates,
            financial_condition_cleared: false,
            status: nextStatus,
          })
          .eq("id", activeMilestone.id);

        if (msErr) {
          console.error("[physical-twin/ingest] governed_milestone_ledger update failed:", msErr.message);
        }
      }

      const { error: ledgerErr } = await supabase.from("section_65b_audit_ledger").insert({
        project_id: resolvedProjectId,
        primary_governor: "ARGUS-PHYSICAL-TWIN",
        synthesis_report: `[${ncrId}] ESCROW HOLD ENFORCED - ${fullDescription}`,
        merkle_root_hash: hash65b,
        timestamp: nowIso,
        notarized_by: "HERMES-CORE-V2",
      });
      if (ledgerErr) {
        console.error("[physical-twin/ingest] section_65b_audit_ledger insert failed:", ledgerErr.message);
      }

      await appendGovernorEvent({
        projectId: resolvedProjectId,
        eventType: "IOT_INTERLOCK",
        actor: "ARGUS Physical-Twin ArUco Scanner",
        source: "/api/physical-twin/ingest",
        mode: payload.source_mode,
        httpStatus: 422,
        frozenInr: DEFAULT_PHYSICAL_TWIN_LIEN_INR,
        netReleaseInr: 0,
        violationCount: effectiveFailedElements.length,
        diffJson: {
          ncr_id: ncrId,
          gate_decision: payload.gate_decision,
          failed_elements: effectiveFailedElements,
          deviation_summary: deviationSummary,
          scale: payload.scale,
          tolerance_mm: payload.tolerance_mm,
          markers_locked: payload.markers_locked,
          wall_inspections: payload.wall_inspections,
          evidence_url: evidenceUrl,
          milestone_id: activeMilestone?.id || null,
        },
        snapshotHash: hash65b,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        gate_decision: payload.gate_decision,
        ncr_id: ncrId,
        failed_elements: effectiveFailedElements,
        deviation_summary: deviationSummary,
        evidence_url: evidenceUrl,
        milestone_id: activeMilestone?.id || null,
      },
      { status: 200 }
    );
  }

  // gate_decision === "RELEASE_MILESTONE"
  let clearedNcrId: string | null = null;
  const { evidenceUrl, sha256: snapshotSha256 } = await storeSnapshotEvidence({
    supabase,
    projectId: resolvedProjectId,
    ncrId: "PTW-RELEASE",
    snapshotDataUrl: payload.snapshot_data_url,
    timestampUtc: payload.timestamp_utc,
    noteText: `ArUco Physical-Twin Clearance (${payload.scale}, tol ±${payload.tolerance_mm}mm)`,
  });

  const releaseReason = [
    `Cleared via Physical-Twin ArUco scan (${payload.source_mode}, ${payload.markers_locked} markers locked, tolerance ±${payload.tolerance_mm}mm @ ${payload.scale}).`,
    evidenceUrl ? `Evidence: ${evidenceUrl}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const hash65b = computeCanonical65BDigest({
    rawMediaSha256:
      snapshotSha256 || `PTW-RELEASE:${resolvedProjectId}:${payload.timestamp_utc}`,
    vernacularTranscript: releaseReason,
    bimZoneId: String(activeGate?.bim_zone_id || "BIT-3-CORE"),
    utcTimestamp: nowIso,
    submitterId: "ARGUS-PHYSICAL-TWIN-SCANNER",
  });

  if (supabase) {
    const { data: lockedPtwGates } = await supabase
      .from("ncr_escrow_gates")
      .select("ncr_id")
      .eq("project_id", resolvedProjectId)
      .eq("gate_status", "LOCKED")
      .ilike("ncr_id", "NCR-PTW-%")
      .order("updated_at", { ascending: false })
      .limit(1);

    if (Array.isArray(lockedPtwGates) && lockedPtwGates.length > 0) {
      clearedNcrId = String(lockedPtwGates[0].ncr_id);

      await supabase
        .from("ncr_escrow_gates")
        .update({
          gate_status: "CLEARED",
          withholding_lien_inr: 0,
          blocking_reason: releaseReason,
          remediation_65b_hash: hash65b,
          updated_at: nowIso,
        })
        .eq("ncr_id", clearedNcrId);

      await supabase
        .from("quality_ncr_register")
        .update({
          status: "CLOSED",
          withholding_amount_inr: 0,
          closed_at: nowIso,
          closure_remarks: releaseReason,
        })
        .eq("project_id", resolvedProjectId)
        .ilike("ncr_number", "NCR-PTW-%")
        .neq("status", "CLOSED");
    }

    if (activeMilestone) {
      const existingGates = Array.isArray(activeMilestone.hold_gates)
        ? [...activeMilestone.hold_gates]
        : [];
      const hasPtwGate = existingGates.some(
        (g) => String(g?.id || "") === PHYSICAL_TWIN_GATE_ID
      );
      if (hasPtwGate) {
        const updatedGates = existingGates.map((g) =>
          String(g?.id || "") === PHYSICAL_TWIN_GATE_ID
            ? {
                ...g,
                status: "VERIFIED",
                verified_by: "ARGUS Physical-Twin ArUco Scanner",
                verified_at: nowIso,
              }
            : g
        );
        const allVerified = updatedGates.every(
          (g) => String(g?.status || "") === "VERIFIED"
        );
        await supabase
          .from("governed_milestone_ledger")
          .update({
            hold_gates: updatedGates,
            financial_condition_cleared: allVerified,
            status:
              allVerified && activeMilestone.status === "IN_PROGRESS"
                ? "READY_FOR_SUBMISSION"
                : activeMilestone.status,
          })
          .eq("id", activeMilestone.id);
      }
    }

    await supabase.from("section_65b_audit_ledger").insert({
      project_id: resolvedProjectId,
      primary_governor: "ARGUS-PHYSICAL-TWIN",
      synthesis_report: `[${clearedNcrId || "PTW-PASS"}] MILESTONE RELEASE VERIFIED - ${releaseReason}`,
      merkle_root_hash: hash65b,
      timestamp: nowIso,
      notarized_by: "HERMES-CORE-V2",
    });

    await appendGovernorEvent({
      projectId: resolvedProjectId,
      eventType: "IOT_INTERLOCK",
      actor: "ARGUS Physical-Twin ArUco Scanner",
      source: "/api/physical-twin/ingest",
      mode: payload.source_mode,
      httpStatus: 200,
      frozenInr: 0,
      netReleaseInr: DEFAULT_PHYSICAL_TWIN_LIEN_INR,
      violationCount: 0,
      diffJson: {
        ncr_id: clearedNcrId,
        gate_decision: payload.gate_decision,
        failed_elements: [],
        scale: payload.scale,
        tolerance_mm: payload.tolerance_mm,
        markers_locked: payload.markers_locked,
        wall_inspections: payload.wall_inspections,
        evidence_url: evidenceUrl,
        milestone_id: activeMilestone?.id || null,
      },
      snapshotHash: hash65b,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      gate_decision: payload.gate_decision,
      ncr_id: clearedNcrId,
      failed_elements: [] as string[],
      evidence_url: evidenceUrl,
      milestone_id: activeMilestone?.id || null,
    },
    { status: 200 }
  );
}
