import { createClient } from "@supabase/supabase-js";
import { CouncilSynapse } from "./synapse";
import { HermesAgent } from "./hermes";
import {
  evaluateReconciliationShards,
  GRID_LIMITS,
  type LaborDprRow,
  type LaborTurnstileRow,
  type PermitSafetyRow,
  type QualityNcrRow,
  type RaBillRow,
  type RebarBbsRow,
  type ReconciliationGridReport,
  type SteelWeighbridgeRow,
  type WeatherSensorRow,
} from "./reconciliationCore";

function getSupabaseOrNull() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function fetchPaginatedRows(
  supabase: NonNullable<ReturnType<typeof getSupabaseOrNull>>,
  table: string,
  projectId: string
): Promise<{ rows: Record<string, unknown>[]; tableAvailable: boolean }> {
  const collected: Record<string, unknown>[] = [];
  for (let page = 0; page < GRID_LIMITS.MAX_PAGES_PER_SHARD; page++) {
    const from = page * GRID_LIMITS.MAX_PAGE_SIZE;
    const to = from + GRID_LIMITS.MAX_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("project_id", projectId)
      .range(from, to);

    if (error) {
      return { rows: collected, tableAvailable: false };
    }
    if (!data || data.length === 0) break;
    collected.push(...(data as Record<string, unknown>[]));
    if (data.length < GRID_LIMITS.MAX_PAGE_SIZE) break;
  }
  return { rows: collected, tableAvailable: true };
}

export interface LiveGridRunResult {
  report: ReconciliationGridReport;
  sourceMode: "LIVE_SUPABASE" | "OFFLINE_EMPTY";
  tablesChecked: Record<string, { available: boolean; fetched: number }>;
  persistedAuditRun: boolean;
}

/**
 * Pulls bounded, paginated domain shards from Supabase, runs the 4 deterministic cross-agent tallies,
 * quarantines any malformed rows, dispatches reactive Synapse alerts, and seals the run via Hermes.
 */
export async function runProjectReconciliationGrid(
  projectId: string,
  opts?: { persist?: boolean; dispatchAlerts?: boolean }
): Promise<LiveGridRunResult> {
  const persist = opts?.persist !== false;
  const dispatchAlerts = opts?.dispatchAlerts !== false;
  const supabase = getSupabaseOrNull();

  if (!supabase) {
    const report = evaluateReconciliationShards({ projectId });
    return {
      report,
      sourceMode: "OFFLINE_EMPTY",
      tablesChecked: {},
      persistedAuditRun: false,
    };
  }

  const [ncrRes, ptwRes, billsRes, gateRes, dprRes] = await Promise.all([
    fetchPaginatedRows(supabase, "quality_ncrs", projectId),
    fetchPaginatedRows(supabase, "digital_permits_to_work", projectId),
    fetchPaginatedRows(supabase, "ra_bills", projectId),
    fetchPaginatedRows(supabase, "gate_inward_logs", projectId),
    fetchPaginatedRows(supabase, "daily_progress_reports", projectId),
  ]);

  const weighbridgeRows: SteelWeighbridgeRow[] = gateRes.rows.map((r, i) => ({
    id: String(r.id || `wb-${i}`),
    netKg: Number(r.net_weight_kg ?? r.net_kg ?? r.quantity_kg ?? 0),
    recordedAt: typeof r.created_at === "string" ? r.created_at : undefined,
  }));

  const rebarBbsRows: RebarBbsRow[] = [];

  const raBillRows: RaBillRow[] = billsRes.rows.map((r, i) => ({
    id: String(r.id || `bill-${i}`),
    billNumber: String(r.bill_number || r.code || `RA-${i + 1}`),
    claimedSteelKg:
      r.claimed_steel_kg !== undefined && r.claimed_steel_kg !== null
        ? Number(r.claimed_steel_kg)
        : undefined,
    amountInr: Number(r.net_payable_inr ?? r.amount_inr ?? r.gross_amount ?? 0),
    status: String(r.status || "DRAFT"),
  }));

  const qualityNcrRows: QualityNcrRow[] = ncrRes.rows.map((r, i) => ({
    id: String(r.id || `ncr-${i}`),
    gridLocation: typeof r.grid_location === "string" ? r.grid_location : undefined,
    status: String(r.status || "OPEN"),
    holdAmountInr:
      r.hold_amount_inr !== undefined && r.hold_amount_inr !== null
        ? Number(r.hold_amount_inr)
        : r.withholding_lien_inr !== undefined && r.withholding_lien_inr !== null
          ? Number(r.withholding_lien_inr)
          : 0,
  }));

  const turnstileRows: LaborTurnstileRow[] = [];
  const dprLaborRows: LaborDprRow[] = dprRes.rows
    .filter((r) => r.labor_count !== undefined && r.dpr_date)
    .map((r, i) => ({
      id: String(r.id || `dpr-${i}`),
      shiftDate: String(r.dpr_date),
      claimedHeadcount: Number(r.labor_count),
    }));

  const weatherRows: WeatherSensorRow[] = [];
  const permitRows: PermitSafetyRow[] = ptwRes.rows.map((r, i) => ({
    id: String(r.id || `ptw-${i}`),
    permitType: String(r.permit_type || "GENERAL"),
    status: String(r.status || "CLOSED"),
  }));

  const report = evaluateReconciliationShards({
    projectId,
    weighbridgeRows,
    rebarBbsRows,
    raBillRows,
    qualityNcrRows,
    turnstileRows,
    dprLaborRows,
    weatherRows,
    permitRows,
  });

  let persistedAuditRun = false;

  if (persist) {
    try {
      const { error } = await supabase.from("reconciliation_grid_runs").insert({
        project_id: projectId,
        grid_version: report.gridVersion,
        status: report.status,
        rows_inspected: report.rowsInspected,
        clean_rows_processed: report.cleanRowsProcessed,
        quarantined_count: report.quarantinedCount,
        variance_count: report.varianceCount,
        tallies_json: report.tallies,
        variances_json: report.variances,
        report_sha256: report.reportSha256,
      });
      if (!error) persistedAuditRun = true;

      if (report.quarantinedRecords.length > 0) {
        await supabase.from("data_quarantine_queue").insert(
          report.quarantinedRecords.map((q) => ({
            project_id: projectId,
            shard: q.shard,
            record_id: q.recordId,
            reason: q.reason,
            severity: q.severity,
            payload_sha256: q.payloadHash,
            report_sha256: report.reportSha256,
            review_status: "PENDING_REVIEW",
          }))
        );
      }
    } catch {
      // Tables may not be migrated in Supabase yet; continue cleanly with Hermes notarization
    }
  }

  if (dispatchAlerts) {
    for (const v of report.variances) {
      await CouncilSynapse.dispatch({
        projectId,
        eventType: "CROSS_TALLY_VARIANCE_DETECTED",
        sourceAgent: "ReconciliationGrid",
        targetAgent: "CouncilSynapseDaemon",
        payload: { ...v, reportSha256: report.reportSha256 },
        actionTaken: v.summary,
      });
    }
    if (report.quarantinedCount > 0) {
      await CouncilSynapse.dispatch({
        projectId,
        eventType: "DATA_QUARANTINE_FLAGGED",
        sourceAgent: "CorruptionFirewall",
        targetAgent: "CouncilSynapseDaemon",
        payload: {
          quarantinedCount: report.quarantinedCount,
          reportSha256: report.reportSha256,
          sampleReasons: report.quarantinedRecords.slice(0, 5).map((q) => `${q.shard}:${q.reason}`),
        },
        actionTaken: `Isolated ${report.quarantinedCount} malformed record(s) from core tally.`,
      });
    }
  }

  try {
    await HermesAgent.notarizeTransaction({
      projectId,
      actionTitle: `Autonomous Reconciliation Grid Sweep (${report.status})`,
      actionCategory: "RECONCILIATION_GRID_AUDIT",
      moduleRef: report.reportSha256.slice(0, 16),
      details: {
        status: report.status,
        rowsInspected: report.rowsInspected,
        quarantinedCount: report.quarantinedCount,
        varianceCount: report.varianceCount,
        reportSha256: report.reportSha256,
      },
      signatoryName: "Quadillar Reconciliation Grid",
      signatoryRole: "Deterministic Cross-Tally Arbiter",
      severity: report.status === "CLEAN" ? "verified" : "warning",
    });
  } catch {
    // Non-fatal in offline/sandbox contexts
  }

  return {
    report,
    sourceMode: "LIVE_SUPABASE",
    tablesChecked: {
      quality_ncrs: { available: ncrRes.tableAvailable, fetched: ncrRes.rows.length },
      digital_permits_to_work: { available: ptwRes.tableAvailable, fetched: ptwRes.rows.length },
      ra_bills: { available: billsRes.tableAvailable, fetched: billsRes.rows.length },
      gate_inward_logs: { available: gateRes.tableAvailable, fetched: gateRes.rows.length },
      daily_progress_reports: { available: dprRes.tableAvailable, fetched: dprRes.rows.length },
    },
    persistedAuditRun,
  };
}
