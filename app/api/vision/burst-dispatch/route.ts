import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface VisionDetection {
  label?: string;
  score?: number;
  bbox_px?: number[];
}

interface ModalVisionPayload {
  ok?: boolean;
  error?: string;
  model?: string;
  frames_processed?: number;
  point_count?: number;
  tiles_processed?: number;
  detections_count?: number;
  detections?: VisionDetection[];
  runtime_sec?: number;
  evidence_sha256?: string;
  ply_b64?: string;
  [key: string]: unknown;
}

const SEVERE_DEFECT_RE =
  /(exposed\s*rebar|spalling|honeycomb|crack|corrosion|delamination|segregation|void)/i;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const task = body?.task === "RECONSTRUCT_3D" ? "RECONSTRUCT_3D" : "AUDIT_4K_DEFECTS";
    const projectId = String(body?.project_id || body?.projectId || "vanguard-tower-a");
    const unitId = String(body?.unit_id || "SITE-WIDE");
    const gpsLock = body?.gps_lock ? ` @ GPS(${String(body.gps_lock)})` : "";

    const envKey = task === "RECONSTRUCT_3D" ? "MODAL_RECONSTRUCT_3D_URL" : "MODAL_AUDIT_4K_URL";
    const endpoint = (process.env[envKey] || "").trim();

    if (!endpoint) {
      return NextResponse.json(
        {
          ok: false,
          code: "MODAL_ENDPOINT_NOT_CONFIGURED",
          error: `Set ${envKey} in .env.local after running: modal deploy gpu-vision-worker/modal_vision_worker.py`,
        },
        { status: 503 }
      );
    }

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(270_000),
    });

    const rawText = await upstream.text();
    let data: ModalVisionPayload;
    try {
      data = JSON.parse(rawText) as ModalVisionPayload;
    } catch {
      return NextResponse.json(
        {
          ok: false,
          code: "MODAL_UPSTREAM_NON_JSON",
          error: `Modal returned HTTP ${upstream.status}: ${rawText.slice(0, 300)}`,
        },
        { status: 502 }
      );
    }

    if (!upstream.ok || !data.ok) {
      return NextResponse.json(
        {
          ok: false,
          code: "MODAL_INFERENCE_ERROR",
          error: data.error || `Modal returned HTTP ${upstream.status}`,
        },
        { status: upstream.ok ? 502 : upstream.status }
      );
    }

    const evidenceSha256 =
      typeof data.evidence_sha256 === "string" && data.evidence_sha256.length >= 32
        ? data.evidence_sha256
        : crypto.createHash("sha256").update(rawText).digest("hex");

    const detections = Array.isArray(data.detections) ? data.detections : [];
    const severeHits =
      task === "AUDIT_4K_DEFECTS"
        ? detections.filter(
            (d) =>
              typeof d?.label === "string" &&
              SEVERE_DEFECT_RE.test(d.label) &&
              Number(d?.score ?? 0) >= 0.25
          )
        : [];

    const lockEscrow = task === "AUDIT_4K_DEFECTS" && severeHits.length > 0;
    const topSevereLabels = severeHits
      .slice(0, 3)
      .map((d) => `${d.label} (${Math.round(Number(d.score ?? 0) * 100)}%)`)
      .join(", ");

    const summary =
      task === "RECONSTRUCT_3D"
        ? `[MAPANYTHING-3D | ${unitId}${gpsLock}] Reconstructed ${Number(data.point_count ?? 0).toLocaleString("en-IN")} metric 3D points from ${Number(data.frames_processed ?? 0)} frames in ${data.runtime_sec ?? "?"}s (${data.model || "facebook/map-anything"})`
        : `[VISION-4K-AUDIT | ${unitId}${gpsLock}] ${lockEscrow ? "DEFECT HOLD" : "CLEARED"} • ${Number(data.detections_count ?? 0)} detections across ${Number(data.tiles_processed ?? 1)} tile(s) in ${data.runtime_sec ?? "?"}s${topSevereLabels ? " • Severe: " + topSevereLabels : ""}`;

    const persistence = await persistGovernanceEvent({
      projectId,
      governor: task === "RECONSTRUCT_3D" ? "MODAL-MAPANYTHING-3D" : "MODAL-VISION-4K-AUDIT",
      summary,
      evidenceSha256,
      lockEscrow,
      ncrId: lockEscrow ? `NCR-VIS4K-${evidenceSha256.slice(0, 8).toUpperCase()}` : undefined,
      bimZoneId: unitId,
      bitId: "BIT-5",
      structuralElement: "4K Surface Defect Inspection (OWL-ViT2)",
      concreteGrade: "M30",
      isCodeClause: "IS 456:2000 Surface Integrity / Vision Burst OS",
      withholdingLienInr: lockEscrow ? 275000 : 0,
      blockingReason: lockEscrow ? `High-confidence surface defects detected: ${topSevereLabels}` : undefined,
    });

    return NextResponse.json({ ...data, evidence_sha256: evidenceSha256, persistence }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        code: "VISION_DISPATCH_FAILED",
        error: err instanceof Error ? err.message : "Vision burst dispatch failed.",
      },
      { status: 500 }
    );
  }
}
