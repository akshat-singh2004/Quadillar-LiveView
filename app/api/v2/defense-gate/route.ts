import { NextRequest, NextResponse } from "next/server";
import { deriveProjectPulseTopic } from "@/lib/v2/realtimePush";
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

    const causalEdges: Array<{ edgeId: string; hop: 1 | 2 | 3 | 4; sourceDomain: string; targetDomain: string; severity: "CRITICAL" | "HIGH" | "ADVISORY"; code: string; summary: string; financialImpactInr?: number }> = [];
    for (const lien of snapshot.activeLiens.slice(0, 4)) {
      causalEdges.push({
        edgeId: `DG-LIEN-${lien.holdId}`,
        hop: lien.source === "OFFLINE_FIELD_NCR" ? 2 : 1,
        sourceDomain: lien.source === "CLAUSE42_LEDGER" ? "MATERIAL_CLAUSE42" : lien.source === "OFFLINE_FIELD_NCR" ? "FIELD_INGRESS" : "QUALITY_NCR",
        targetDomain: "COMMERCIAL_BILLING",
        severity: "CRITICAL",
        code: lien.source,
        summary: lien.reason,
        financialImpactInr: lien.amountInr,
      });
    }
    if (defense.excludedExtraItemsInr > 0) {
      causalEdges.push({ edgeId: "DG-EXTRA-ITEM-QUARANTINE", hop: 3, sourceDomain: "COMMERCIAL_BILLING", targetDomain: "DEFENSE_GATE", severity: "HIGH", code: "UNAPPROVED_EXTRA_ITEM_QUARANTINED", summary: "Unsanctioned / pending Extra Items quarantined prior to RTGS release.", financialImpactInr: defense.excludedExtraItemsInr });
    }
    if (defense.boqOverrunCount > 0) {
      causalEdges.push({ edgeId: "DG-BOQ-OVERRUN", hop: 3, sourceDomain: "COMMERCIAL_BILLING", targetDomain: "DEFENSE_GATE", severity: "HIGH", code: "BOQ_QUANTITY_OVERRUN", summary: `${defense.boqOverrunCount} BOQ line(s) exceeded sanctioned contract quantity.` });
    }
    if (!defense.chainValid) {
      causalEdges.push({ edgeId: "DG-CHAIN-FREEZE", hop: 3, sourceDomain: "DEFENSE_GATE", targetDomain: "COMMERCIAL_BILLING", severity: "CRITICAL", code: "HARD_FREEZE_TAMPER_OR_HOLD", summary: "SHA-256 ledger chain verification failed — payout hard-frozen." });
    }
    for (const r of crossSiteRipples.slice(0, 3)) {
      causalEdges.push({ edgeId: `DG-X-${r.rippleId}`, hop: 4, sourceDomain: "DEFENSE_GATE", targetDomain: "PORTFOLIO_CONTAGION", severity: r.severity, code: r.code, summary: `${r.sourceProjectName} → ${r.targetProjectName}: ${r.summary}`, financialImpactInr: r.exposureInr > 0 ? r.exposureInr : undefined });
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
        reversedEntryIds: snapshot.reversedEntryIds || [],
        pendingCreditAdjustmentsInr: snapshot.pendingCreditAdjustmentsInr || 0,
        reversalChurnAlert: Boolean(snapshot.reversalChurnAlert),
        pulseTopic: deriveProjectPulseTopic(session.projectId),
        crossSiteRipples,
        causalEdges,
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
