import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import {
  QUADMAX_CAPABILITY_CATALOG,
  resolveQuadmaxEntitlement,
} from "@/lib/quadmax/entitlements";
import { loadQuadmaxLiveProjectContext } from "@/lib/quadmax/liveContextLoader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  const session = isSandbox ? null : readV2SessionFromRequest(req);

  if (!isSandbox && !session) {
    return NextResponse.json(
      {
        ok: false,
        code: "SESSION_REQUIRED",
        error: "Active project session required to resolve QuadMax entitlement.",
      },
      { status: 401 }
    );
  }

  const projectId = isSandbox ? "QCT-HQ-01" : session?.projectId || "";
  const liveCtx = !isSandbox && projectId ? await loadQuadmaxLiveProjectContext(projectId, 1600) : null;

  const entitlement = resolveQuadmaxEntitlement({
    projectId,
    role: session?.role || (isSandbox ? "DIRECTOR" : null),
    isSandbox,
    planOverride: liveCtx?.planOverride || null,
  });

  return NextResponse.json(
    {
      ok: true,
      projectId,
      isSandbox,
      entitlement,
      capabilities: QUADMAX_CAPABILITY_CATALOG,
      liveStatus: liveCtx
        ? {
            writeGateStatus: liveCtx.writeGateStatus,
            writeGateCode: liveCtx.writeGateCode,
            defenseScore: liveCtx.defenseScore,
            blockingInterlockCodes: liveCtx.blockingInterlockCodes,
            ledgerEntryCount: liveCtx.ledgerEntryCount,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
