import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { getApsAccessToken, getApsConfig } from "@/lib/v2/autodeskAps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required to view 3D BIM models." },
      { status: 401 }
    );
  }

  const cfg = getApsConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      { ok: false, code: "APS_STANDBY", error: "Autodesk APS credentials not configured." },
      { status: 503 }
    );
  }

  try {
    // Strictly read-only scope: browser can only stream translated viewables, never upload or mutate buckets
    const tok = await getApsAccessToken("viewables:read");
    return NextResponse.json(
      {
        ok: true,
        accessToken: tok.accessToken,
        tokenType: tok.tokenType,
        expiresIn: tok.expiresIn,
        scope: "viewables:read",
        projectId: session.projectId,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not mint APS viewer token." },
      { status: 502 }
    );
  }
}
