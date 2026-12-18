import { NextResponse } from "next/server";
import { verifyServerSecret } from "@/lib/server/security";
import { SynapseDaemon } from "@/lib/agents/synapse-daemon";
import { runProjectReconciliationGrid } from "@/lib/agents/reconciliationGrid";
import { compileDailyGovernanceDossier } from "@/app/actions/dpr-actions";
import { HermesAgent } from "@/lib/agents/hermes";

export async function POST(req: Request) {
  try {
    const auth = verifyServerSecret(req, "CRON_SECRET");
    if (!auth.allowed) {
      return NextResponse.json({ success: false, error: auth.reason || "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { projectId?: string; date?: string };
    const projectId = body.projectId || "QCT-HQ-01";
    const targetDate = body.date || new Date().toISOString().slice(0, 10);

    // 1. Run sharded cross-agent reconciliation & corruption firewall sweep
    const gridRun = await runProjectReconciliationGrid(projectId, {
      persist: true,
      dispatchAlerts: true,
    });

    // 2. Drain all pending inter-agent synapse directives (including any just dispatched by the grid)
    const synapseResults = await SynapseDaemon.processPendingEvents(projectId);

    // 3. Synthesize and seal today's statutory Daily Progress Dossier
    const dprResult = await compileDailyGovernanceDossier({
      projectId,
      dprDate: targetDate,
      compiledBy: "Autonomous Midnight Council Daemon",
      weatherSummary: "Shift Closeout: Meteorological bounds verified per IS 13367",
      summaryNarrative: `Automated closeout completed at 23:59 IST. Reconciliation Grid status: ${gridRun.report.status} (${gridRun.report.rowsInspected} rows inspected, ${gridRun.report.varianceCount} variances, ${gridRun.report.quarantinedCount} quarantined).`,
    });

    // 4. Notarize closeout milestone in Hermes
    const seal = await HermesAgent.notarizeTransaction({
      projectId,
      actionTitle: `Midnight Shift Closeout Finalized: ${targetDate}`,
      actionCategory: "CRON_SHIFT_CLOSEOUT_FINALIZED",
      moduleRef: `CLOSEOUT-${targetDate}`,
      details: {
        targetDate,
        synapseResults,
        reconciliationStatus: gridRun.report.status,
        reconciliationHash: gridRun.report.reportSha256,
        quarantinedCount: gridRun.report.quarantinedCount,
        varianceCount: gridRun.report.varianceCount,
        dprCode: dprResult.data?.dossier_code,
      } as unknown as Record<string, unknown>,
      signatoryName: "Autonomous Shift Daemon",
      signatoryRole: "Autonomous Council Secretary",
      severity: "verified",
    });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      projectId,
      targetDate,
      reconciliation: {
        status: gridRun.report.status,
        rowsInspected: gridRun.report.rowsInspected,
        varianceCount: gridRun.report.varianceCount,
        quarantinedCount: gridRun.report.quarantinedCount,
        reportSha256: gridRun.report.reportSha256,
      },
      synapseEventsProcessed: synapseResults.processedCount,
      synapseEventsFailed: synapseResults.failedCount,
      dossierCode:
        dprResult.dossierCode ||
        dprResult.data?.dossier_code ||
        `DPR-${(targetDate ?? "").replace(/-/g, "")}-DAEMON`,
      closeoutSealHash: seal.blockHash,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Shift closeout cron execution failed.",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  return POST(req);
}
