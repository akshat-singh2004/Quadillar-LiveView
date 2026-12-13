import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  completeDirectS3ApsUpload,
  deleteApsObjectBestEffort,
  getApsAccessToken,
  getApsConfig,
  getApsManifest,
  getApsMetadataAndProperties,
  initDirectS3ApsUpload,
  MAX_DIRECT_S3_BIM_BYTES,
  signNextDirectS3PartBatch,
  uploadAndTranslateApsModel,
} from "@/lib/v2/autodeskAps";
import { appendProjectLedgerEntry } from "@/lib/v2/projectLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);
const MAX_LEGACY_PROXY_BYTES = 4 * 1024 * 1024;

function assertTenantObjectKey(projectId: string, objectKey: string): boolean {
  return Boolean(objectKey && objectKey.startsWith(`${projectId}-`));
}

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active project session required." }, { status: 401 });
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json({ ok: false, code: "APS_FORBIDDEN", error: `Role '${session.role}' cannot access Autodesk APS rails.` }, { status: 403 });
  }

  const cfg = getApsConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      {
        ok: true,
        status: "STANDBY",
        configured: false,
        detail: "Set valid APS_CLIENT_ID and APS_CLIENT_SECRET in Vercel to enable native .RVT/.DWG Model Derivative translation.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const probe = req.nextUrl.searchParams.get("probe") === "1";
  if (probe) {
    try {
      const tok = await getApsAccessToken("data:read bucket:read viewables:read");
      return NextResponse.json(
        {
          ok: true,
          status: "LIVE",
          configured: true,
          tokenType: tok.tokenType,
          expiresIn: tok.expiresIn,
          bucketKey: cfg.bucketKey,
          directS3Multipart: true,
          maxDirectUploadBytes: MAX_DIRECT_S3_BIM_BYTES,
          maxDirectUploadMb: Math.round(MAX_DIRECT_S3_BIM_BYTES / (1024 * 1024)),
          engine: "AUTODESK_APS_DIRECT_S3_MULTIPART_V2",
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          status: "AUTH_ERROR",
          configured: true,
          error: err instanceof Error ? err.message : "Autodesk APS OAuth2 probe failed.",
        },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  return NextResponse.json(
    {
      ok: true,
      status: "LIVE",
      configured: true,
      bucketKey: cfg.bucketKey,
      directS3Multipart: true,
      maxDirectUploadBytes: MAX_DIRECT_S3_BIM_BYTES,
      maxDirectUploadMb: Math.round(MAX_DIRECT_S3_BIM_BYTES / (1024 * 1024)),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active project session required." }, { status: 401 });
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json({ ok: false, code: "APS_FORBIDDEN", error: `Role '${session.role}' cannot invoke Autodesk APS.` }, { status: 403 });
  }

  const cfg = getApsConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      { ok: false, code: "APS_STANDBY", error: "Autodesk APS credentials not configured in Vercel." },
      { status: 503 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ ok: false, error: "Attach a .rvt, .dwg, .ifc, or .nwd file." }, { status: 400 });
      }
      if (file.size > MAX_LEGACY_PROXY_BYTES) {
        return NextResponse.json(
          {
            ok: false,
            code: "USE_DIRECT_S3_MULTIPART",
            error: "Files above 4 MB must use Direct-to-S3 multipart actions (INIT_DIRECT_S3_UPLOAD -> S3 PUT -> COMPLETE_DIRECT_S3_UPLOAD).",
          },
          { status: 413 }
        );
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const out = await uploadAndTranslateApsModel({
        projectId: session.projectId,
        fileName: file.name,
        fileBytes: bytes,
      });
      return NextResponse.json({ ok: true, projectId: session.projectId, ...out });
    }

    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const action = String(body.action || "").trim().toUpperCase();
    const urn = String(body.urn || "").trim();

    if (action === "INIT_DIRECT_S3_UPLOAD") {
      const fileName = String(body.fileName || "").trim();
      const fileSizeBytes = Number(body.fileSizeBytes || 0);
      const init = await initDirectS3ApsUpload({
        projectId: session.projectId,
        fileName,
        fileSizeBytes,
        minutesExpiration: Number(body.minutesExpiration) || 30,
      });
      return NextResponse.json({ ok: true, projectId: session.projectId, ...init });
    }

    if (action === "SIGN_PART_BATCH") {
      const objectKey = String(body.objectKey || "").trim();
      const uploadKey = String(body.uploadKey || "").trim();
      if (!assertTenantObjectKey(session.projectId, objectKey)) {
        return NextResponse.json(
          { ok: false, code: "TENANT_OBJECT_MISMATCH", error: "objectKey does not belong to the active project." },
          { status: 403 }
        );
      }
      if (!uploadKey) {
        return NextResponse.json({ ok: false, error: "uploadKey is required." }, { status: 400 });
      }
      const batch = await signNextDirectS3PartBatch({
        objectKey,
        uploadKey,
        firstPart: Number(body.firstPart || 1),
        parts: Number(body.parts || 1),
        minutesExpiration: Number(body.minutesExpiration) || 30,
      });
      return NextResponse.json({ ok: true, projectId: session.projectId, ...batch });
    }

    if (action === "COMPLETE_DIRECT_S3_UPLOAD") {
      const objectKey = String(body.objectKey || "").trim();
      const uploadKey = String(body.uploadKey || "").trim();
      if (!assertTenantObjectKey(session.projectId, objectKey)) {
        return NextResponse.json(
          { ok: false, code: "TENANT_OBJECT_MISMATCH", error: "objectKey does not belong to the active project." },
          { status: 403 }
        );
      }
      if (!uploadKey) {
        return NextResponse.json({ ok: false, error: "uploadKey is required." }, { status: 400 });
      }

      const completed = await completeDirectS3ApsUpload({
        objectKey,
        uploadKey,
        triggerSvf2: body.triggerSvf2 !== false,
      });

      let ledgerEntry = null;
      if (body.persistToLedger !== false) {
        const persisted = await appendProjectLedgerEntry({
          projectId: session.projectId,
          actorId: session.actorId,
          actorRole: session.role,
          entryType: "BIM_MODEL_UPLOAD",
          payload: {
            engine: "AUTODESK_APS_DIRECT_S3_MULTIPART_V2",
            fileName: String(body.fileName || objectKey),
            objectKey: completed.objectKey,
            objectId: completed.objectId,
            urn: completed.urn,
            assembledSizeBytes: completed.assembledSizeBytes,
            totalParts: Math.max(1, Number(body.totalParts) || 1),
            chunkSizeBytes: Math.max(1, Number(body.chunkSizeBytes) || completed.assembledSizeBytes),
            translationResult: completed.translationResult,
            ...(typeof body.fileSha256 === "string" && body.fileSha256 ? { fileSha256: body.fileSha256 } : {}),
          },
        });
        ledgerEntry = persisted.entry;
      }

      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        ...completed,
        ledgerEntry,
      });
    }

    if (action === "DELETE_OBJECT") {
      const objectKey = String(body.objectKey || "").trim();
      if (!assertTenantObjectKey(session.projectId, objectKey)) {
        return NextResponse.json(
          { ok: false, code: "TENANT_OBJECT_MISMATCH", error: "objectKey does not belong to the active project." },
          { status: 403 }
        );
      }
      const del = await deleteApsObjectBestEffort(objectKey);
      return NextResponse.json({ ok: true, objectKey, ...del });
    }

    if (action === "MANIFEST_STATUS") {
      if (!urn) return NextResponse.json({ ok: false, error: "urn is required." }, { status: 400 });
      const manifest = await getApsManifest(urn);
      return NextResponse.json({ ok: manifest.ok, urn, manifest: manifest.data }, { status: manifest.ok ? 200 : 502 });
    }

    if (action === "EXTRACT_PROPERTIES") {
      if (!urn) return NextResponse.json({ ok: false, error: "urn is required." }, { status: 400 });
      const props = await getApsMetadataAndProperties(urn);
      return NextResponse.json({ urn, ...props }, { status: props.ok ? 200 : 502 });
    }

    return NextResponse.json({ ok: false, error: `Unsupported APS action '${action}'.` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Autodesk APS request failed." },
      { status: 500 }
    );
  }
}
