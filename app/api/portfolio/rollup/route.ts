import type { NextRequest } from "next/server";
import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { jsonOk } from "@/lib/server/http";
import { getGovernorState } from "@/lib/repositories/governorRepo";
import {
  computePortfolioRollup,
  hydratePortfolioGovernorState,
  listPortfolioProjects,
} from "@/lib/domain/portfolioRegistry";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadLivePortfolioRipple } from "@/lib/v2/portfolioRippleEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request | NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;

  const nextReq = "cookies" in req ? (req as NextRequest) : null;
  const roster = listPortfolioProjects();
  const [hydrated, account, projectSession] = await Promise.all([
    Promise.all(
      roster.map(async (item) => {
        const raw = await getGovernorState(item.projectId);
        const state = hydratePortfolioGovernorState(item.projectId, raw);
        return {
          project: state.project,
          snapshot: state.snapshot,
          storageMode: state.storageMode,
        };
      })
    ),
    nextReq ? readAccountSessionFromRequest(nextReq) : Promise.resolve(null),
    Promise.resolve(nextReq ? readV2SessionFromRequest(nextReq) : null),
  ]);

  const rollup = computePortfolioRollup(hydrated);
  let v2Portfolio = null;
  if (account?.userId || account?.email || projectSession?.projectId) {
    try {
      v2Portfolio = await loadLivePortfolioRipple({
        userId: account?.userId || null,
        email: account?.email || null,
        fallbackProjectId: projectSession?.projectId || null,
      });
    } catch {
      // Non-fatal fallback to legacy rollup
    }
  }

  return jsonOk({
    ok: true,
    apiVersion: "5.9.7",
    generatedAtUtc: new Date().toISOString(),
    rollup,
    v2Portfolio,
  });
}
