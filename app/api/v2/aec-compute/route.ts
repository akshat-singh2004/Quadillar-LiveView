import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);
const ALLOWED_TASKS = new Set(["HEALTH", "IFC_AUDIT", "SCAN_DEVIATION", "TEXTRACT_PARSE", "S3_PRESIGN_UPLOAD"]);
const MAX_INLINE_FILE_BYTES = 4 * 1024 * 1024; // 4 MB direct proxy cap; larger files go via S3_PRESIGN_UPLOAD

const isLiveEnv = (v?: string) => Boolean(v && v.trim().length > 0 && v.trim() !== "[SENSITIVE]");

function getSidecarConfig() {
  const url = process.env.AWS_AEC_SIDECAR_URL?.trim() || "";
  const secret = process.env.AWS_AEC_SIDECAR_SECRET?.trim() || "";
  return {
    configured: isLiveEnv(url) && isLiveEnv(secret),
    url,
    secret,
  };
}

async function invokeSidecar(payload: Record<string, unknown>, timeoutMs = 45000) {
  const cfg = getSidecarConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      data: {
        ok: false,
        code: "AWS_SIDECAR_STANDBY",
        status: "STANDBY",
        error:
          "AWS Mumbai AEC Sidecar is pre-wired in STANDBY mode. Deploy aws-aec-worker to ap-south-1 and set AWS_AEC_SIDECAR_URL + AWS_AEC_SIDECAR_SECRET in Vercel to activate live IfcOpenShell, Scan-vs-BIM, Textract, and S3 Vault.",
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-quadillar-secret": cfg.secret,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({ ok: false, error: `Sidecar returned HTTP ${res.status}` }));
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    const timedOut = err?.name === "AbortError";
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      data: {
        ok: false,
        code: timedOut ? "AWS_SIDECAR_TIMEOUT" : "AWS_SIDECAR_UNREACHABLE",
        error: timedOut ? `AWS AEC sidecar timed out after ${timeoutMs}ms.` : String(err?.message || "Sidecar unreachable."),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fileToBase64(entry: FormDataEntryValue | null, label: string): Promise<string> {
  if (!(entry instanceof File)) {
    throw new Error(`Attach a valid file under '${label}'.`);
  }
  if (entry.size <= 0) {
    throw new Error(`File '${label}' is empty.`);
  }
  if (entry.size > MAX_INLINE_FILE_BYTES) {
    throw new Error(
      `File '${entry.name}' exceeds the 4 MB direct proxy limit. Use the S3 Vault Upload tab to push large files directly to Mumbai S3.`
    );
  }
  return Buffer.from(await entry.arrayBuffer()).toString("base64");
}

function fileExt(entry: FormDataEntryValue | null, fallback: string): string {
  if (!(entry instanceof File)) return fallback;
  const dot = entry.name.lastIndexOf(".");
  if (dot < 0) return fallback;
  return entry.name.slice(dot + 1).toLowerCase() || fallback;
}

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project role session required." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "AEC_COMPUTE_FORBIDDEN",
        error: `Role '${session.role}' cannot invoke engineering compute rails. Restricted to technical & commercial roles.`,
      },
      { status: 403 }
    );
  }

  const cfg = getSidecarConfig();
  const probe = req.nextUrl.searchParams.get("probe") === "1";

  if (!cfg.configured) {
    return NextResponse.json(
      {
        ok: true,
        status: "STANDBY",
        configured: false,
        region: "ap-south-1",
        projectId: session.projectId,
        supportedTasks: Array.from(ALLOWED_TASKS),
        detail: "Bridge ready — add AWS_AEC_SIDECAR_URL & AWS_AEC_SIDECAR_SECRET in Vercel once AWS account activation completes.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (probe) {
    const health = await invokeSidecar({ task: "HEALTH" }, 10000);
    return NextResponse.json(
      {
        ok: health.ok,
        status: health.ok ? "LIVE" : "DEGRADED",
        configured: true,
        region: "ap-south-1",
        projectId: session.projectId,
        health: health.data,
      },
      { status: health.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      status: "LIVE",
      configured: true,
      region: "ap-south-1",
      projectId: session.projectId,
      supportedTasks: Array.from(ALLOWED_TASKS),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project role session required." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "AEC_COMPUTE_FORBIDDEN",
        error: `Role '${session.role}' cannot invoke deterministic engineering compute. Restricted to SEOR / Architect / MEP / QS / Contractor.`,
      },
      { status: 403 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let sidecarPayload: Record<string, unknown> = {};

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const task = String(form.get("task") || "").trim().toUpperCase();
      if (!ALLOWED_TASKS.has(task)) {
        return NextResponse.json({ ok: false, error: `Unsupported task '${task}'.` }, { status: 400 });
      }

      if (task === "HEALTH") {
        sidecarPayload = { task: "HEALTH" };
      } else if (task === "IFC_AUDIT") {
        const ifc_b64 = await fileToBase64(form.get("file"), "file");
        const prevEntry = form.get("prevFile");
        const prev_ifc_b64 = prevEntry instanceof File && prevEntry.size > 0 ? await fileToBase64(prevEntry, "prevFile") : undefined;
        sidecarPayload = { task, ifc_b64, ...(prev_ifc_b64 ? { prev_ifc_b64 } : {}) };
      } else if (task === "SCAN_DEVIATION") {
        const scanEntry = form.get("scanFile");
        const refEntry = form.get("referenceFile");
        const scan_ply_b64 = await fileToBase64(scanEntry, "scanFile");
        const reference_ply_b64 = await fileToBase64(refEntry, "referenceFile");
        const tolerance_mm = Number(form.get("toleranceMm") || "10");
        const unit_scale_to_mm = Number(form.get("unitScaleToMm") || "1000");
        sidecarPayload = {
          task,
          scan_ply_b64,
          reference_ply_b64,
          scan_ext: fileExt(scanEntry, "ply"),
          reference_ext: fileExt(refEntry, "ply"),
          tolerance_mm: Number.isFinite(tolerance_mm) && tolerance_mm > 0 ? tolerance_mm : 10,
          unit_scale_to_mm: Number.isFinite(unit_scale_to_mm) && unit_scale_to_mm > 0 ? unit_scale_to_mm : 1000,
        };
      } else if (task === "TEXTRACT_PARSE") {
        const document_b64 = await fileToBase64(form.get("document"), "document");
        sidecarPayload = { task, document_b64 };
      } else if (task === "S3_PRESIGN_UPLOAD") {
        const fileName = String(form.get("fileName") || "").trim();
        const fileContentType = String(form.get("contentType") || "application/octet-stream").trim();
        if (!fileName) {
          return NextResponse.json({ ok: false, error: "fileName is required for S3 presigned upload." }, { status: 400 });
        }
        sidecarPayload = {
          task,
          project_id: session.projectId,
          file_name: fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120),
          content_type: fileContentType,
        };
      }
    } else {
      const parsed = await parseJsonObject(req);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const task = String(body.task || "HEALTH").trim().toUpperCase();
      if (!ALLOWED_TASKS.has(task)) {
        return NextResponse.json({ ok: false, error: `Unsupported task '${task}'.` }, { status: 400 });
      }
      sidecarPayload = {
        ...body,
        task,
        // Always lock S3 keys to the verified session project (prevents cross-tenant path injection)
        project_id: session.projectId,
      };
    }

    const result = await invokeSidecar(sidecarPayload);
    return NextResponse.json(
      {
        ...result.data,
        projectId: session.projectId,
        invokedByRole: session.role,
      },
      { status: result.status }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "AEC compute request failed." },
      { status: 400 }
    );
  }
}
