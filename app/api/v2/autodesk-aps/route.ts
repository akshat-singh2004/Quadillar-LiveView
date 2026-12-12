import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  getApsAccessToken,
  getApsConfig,
  getApsManifest,
  getApsMetadataAndProperties,
  uploadAndTranslateApsModel,
} from "@/lib/v2/autodeskAps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);
const MAX_APS_UPLOAD_BYTES = 4 * 1024 * 1024;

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
          engine: "AUTODESK_APS_OAUTH2_V2",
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
    { ok: true, status: "LIVE", configured: true, bucketKey: cfg.bucketKey },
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
      if (file.size > MAX_APS_UPLOAD_BYTES) {
        return NextResponse.json({ ok: false, error: "Direct APS upload exceeds 4 MB proxy cap." }, { status: 400 });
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
