import { NextRequest, NextResponse } from "next/server";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadLivePortfolioRipple } from "@/lib/v2/portfolioRippleEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const [account, projectSession] = await Promise.all([
    readAccountSessionFromRequest(req),
    Promise.resolve(readV2SessionFromRequest(req)),
  ]);

  if (!account && !projectSession) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active account or project session required." },
      { status: 401 }
    );
  }

  try {
    const portfolio = await loadLivePortfolioRipple({
      userId: account?.userId || null,
      email: account?.email || null,
      fallbackProjectId: projectSession?.projectId || null,
    });

    return NextResponse.json(
      {
        ok: true,
        activeProjectId: projectSession?.projectId || null,
        ...portfolio,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not compute multi-project portfolio rollup.",
      },
      { status: 500 }
    );
  }
}
