import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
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

function isValidEncodedImage(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  const b64 = trimmed.includes(",") ? trimmed.split(",").slice(1).join(",") : trimmed;
  if (!b64 || b64.length < 40 || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) return false;
  try {
    const buf = Buffer.from(b64, "base64");
    if (buf.length < 64) return false;
    const isPng =
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf.includes(Buffer.from("IEND"));
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    return isPng || isJpeg || isWebp;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const __parsed = await parseJsonObject(req);
    if (!__parsed.ok) return __parsed.response;
    const body = __parsed.data as Record<string, unknown>;
    const task = body?.task === "RECONSTRUCT_3D" ? "RECONSTRUCT_3D" : "AUDIT_4K_DEFECTS";
    const projectId = String(body?.project_id || body?.projectId || "unassigned-project").trim().toLowerCase();

    // V3 Pre-Flight Validation: reject malformed image payloads BEFORE calling Modal GPU
    if (task === "RECONSTRUCT_3D") {
      const imgs = body?.images_b64;
      if (!Array.isArray(imgs) || imgs.length < 2 || imgs.length > 12 || !imgs.every(isValidEncodedImage)) {
        return NextResponse.json(
          { ok: false, code: "INVALID_VISION_INPUT", error: "RECONSTRUCT_3D requires images_b64 array of 2–12 valid PNG/JPEG/WEBP images." },
          { status: 400 }
        );
      }
      if (body?.max_points !== undefined) {
        const mp = Number(body.max_points);
        if (!Number.isFinite(mp) || mp < 1000 || mp > 250000) {
          return NextResponse.json(
            { ok: false, code: "INVALID_MAX_POINTS", error: "max_points must be between 1,000 and 250,000." },
            { status: 400 }
          );
        }
      }
    } else {
      if (!isValidEncodedImage(body?.image_b64)) {
        return NextResponse.json(
          { ok: false, code: "INVALID_VISION_INPUT", error: "AUDIT_4K_DEFECTS requires a valid base64 PNG/JPEG/WEBP image_b64." },
          { status: 400 }
        );
      }
    }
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
