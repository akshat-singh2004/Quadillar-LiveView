import { NextRequest, NextResponse } from "next/server";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { evaluateCommercialDefenseGate } from "@/lib/v2/dossierBundleEngine";
import {
  loadLivePortfolioRipple,
  type CrossProjectRippleEvent,
} from "@/lib/v2/portfolioRippleEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  try {
    const [{ snapshot, dbQueryLatencyMs }, account] = await Promise.all([
      loadProjectLedgerSnapshot(session.projectId),
      readAccountSessionFromRequest(req),
    ]);
    const defense = evaluateCommercialDefenseGate(snapshot);

    let crossSiteRipples: CrossProjectRippleEvent[] = [];
    let portfolioContext: { projectCount: number; totalActiveLiensInr: number; totalCertifiedSpendInr: number } | null = null;
    if (account?.userId || account?.email) {
      try {
        const portfolio = await loadLivePortfolioRipple({
          userId: account.userId,
          email: account.email,
          fallbackProjectId: session.projectId,
        });
        crossSiteRipples = portfolio.crossProjectRipples.filter(
          (r) => r.targetProjectId === session.projectId || r.sourceProjectId === session.projectId
        );
        portfolioContext = {
          projectCount: portfolio.totals.projectCount,
          totalActiveLiensInr: portfolio.totals.totalActiveLiensInr,
          totalCertifiedSpendInr: portfolio.totals.totalCertifiedSpendInr,
        };
      } catch {
        // Never block single-project defense gate if cross-site aggregation encounters a transient error
      }
    }

    return NextResponse.json(
      {
        ok: true,
        viewerRole: session.role,
        dbQueryLatencyMs,
        defense,
        activeLiens: snapshot.activeLiens,
        cumulativeBoqQty: snapshot.cumulativeBoqQty,
        recentEntries: snapshot.entries.slice(-12).reverse(),
        crossSiteRipples,
        portfolioContext,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not evaluate commercial defense gate." },
      { status: 500 }
    );
  }
}
