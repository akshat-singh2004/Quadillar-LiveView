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

type SupabaseAdminClient = NonNullable<ReturnType<typeof getSupabaseOrNull>>;

async function fetchPaginatedRows(
  supabase: SupabaseAdminClient,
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

/**
 * Queries a primary canonical table and falls back to secondary alias tables if empty/unavailable.
 */
async function fetchFirstAvailable(
  supabase: SupabaseAdminClient,
  tables: string[],
  projectId: string
): Promise<{ table: string; rows: Record<string, unknown>[]; tableAvailable: boolean }> {
  let lastResult = { table: tables[0], rows: [] as Record<string, unknown>[], tableAvailable: false };
  for (const tbl of tables) {
    const res = await fetchPaginatedRows(supabase, tbl, projectId);
    if (res.tableAvailable && res.rows.length > 0) {
      return { table: tbl, ...res };
    }
    if (res.tableAvailable && !lastResult.tableAvailable) {
      lastResult = { table: tbl, ...res };
    }
  }
  return lastResult;
}

export interface LiveGridRunResult {
  report: ReconciliationGridReport;
  sourceMode: "LIVE_SUPABASE" | "OFFLINE_EMPTY";
  tablesChecked: Record<string, { table: string; available: boolean; fetched: number }>;
  persistedAuditRun: boolean;
}

/**
 * Pulls bounded, paginated domain shards from canonical Production Supabase tables,
 * runs all 4 deterministic cross-agent tallies, quarantines malformed rows,
 * dispatches reactive Synapse alerts, and seals the run via Hermes.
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

  const [ncrRes, billsRes, gateRes, bbsRes, turnstileRes, dprRes, weatherRes, ptwRes] =
    await Promise.all([
      fetchFirstAvailable(supabase, ["quality_ncr_register", "ncr_escrow_gates"], projectId),
      fetchFirstAvailable(supabase, ["running_account_bills", "ra_bills"], projectId),
      fetchFirstAvailable(
        supabase,
        ["material_weighbridge_inward", "gate_inward_records", "material_gate_entries"],
        projectId
      ),
      fetchFirstAvailable(supabase, ["bar_bending_schedules", "structural_bbs_schedules"], projectId),
      fetchFirstAvailable(supabase, ["biometric_turnstile_events", "turnstile_access_logs"], projectId),
      fetchFirstAvailable(
        supabase,
        ["daily_labor_muster_rolls", "dpr_workforce_logs", "daily_progress_reports"],
        projectId
      ),
      fetchFirstAvailable(supabase, ["site_weather_telemetry"], projectId),
      fetchFirstAvailable(supabase, ["digital_permits_to_work", "safety_permits_to_work"], projectId),
    ]);

  const weighbridgeRows: SteelWeighbridgeRow[] = gateRes.rows.map((r, i) => ({
    id: String(r.id || `wb-${i}`),
    netKg: Number(r.net_weight_kg ?? r.net_kg ?? r.quantity_kg ?? r.weight_kg ?? 0),
    recordedAt: typeof r.created_at === "string" ? r.created_at : undefined,
  }));

  const rebarBbsRows: RebarBbsRow[] = bbsRes.rows.map((r, i) => ({
    id: String(r.id || `bbs-${i}`),
    tiedKg: Number(r.total_weight_kg ?? r.steel_weight_kg ?? r.tied_kg ?? r.weight_kg ?? 0),
    zone: typeof r.zone === "string" ? r.zone : typeof r.element_ref === "string" ? r.element_ref : undefined,
  }));

  const raBillRows: RaBillRow[] = billsRes.rows.map((r, i) => ({
    id: String(r.id || `bill-${i}`),
    billNumber: String(r.bill_number || r.ra_bill_no || r.code || `RA-${i + 1}`),
    claimedSteelKg:
      r.claimed_steel_kg !== undefined && r.claimed_steel_kg !== null
        ? Number(r.claimed_steel_kg)
        : undefined,
    amountInr: Number(r.net_payable_inr ?? r.net_amount_inr ?? r.amount_inr ?? r.gross_amount ?? 0),
    status: String(r.status || r.payment_status || "DRAFT"),
  }));

  const qualityNcrRows: QualityNcrRow[] = ncrRes.rows.map((r, i) => ({
    id: String(r.id || `ncr-${i}`),
    gridLocation: typeof r.grid_location === "string" ? r.grid_location : undefined,
    status: String(r.status || r.gate_status || "OPEN"),
    holdAmountInr: Number(
      r.withholding_lien_inr ?? r.hold_amount_inr ?? r.escrow_hold_inr ?? 0
    ),
  }));

  const turnstileRows: LaborTurnstileRow[] = turnstileRes.rows
    .filter((r) => r.shift_date || r.event_date || r.created_at)
    .map((r, i) => ({
      id: String(r.id || `ts-${i}`),
      shiftDate: String(r.shift_date ?? r.event_date ?? r.created_at).slice(0, 10),
      biometricHeadcount: Number(r.biometric_headcount ?? r.headcount ?? r.worker_count ?? 1),
    }));

  const dprLaborRows: LaborDprRow[] = dprRes.rows
    .filter((r) => (r.shift_date || r.dpr_date || r.created_at) && (r.claimed_headcount !== undefined || r.labor_count !== undefined || r.total_workers !== undefined))
    .map((r, i) => ({
      id: String(r.id || `dpr-${i}`),
      shiftDate: String(r.shift_date ?? r.dpr_date ?? r.created_at).slice(0, 10),
      claimedHeadcount: Number(r.claimed_headcount ?? r.labor_count ?? r.total_workers ?? 0),
    }));

  const weatherRows: WeatherSensorRow[] = weatherRes.rows.map((r, i) => ({
    id: String(r.id || `wx-${i}`),
    windSpeedMs:
      r.wind_speed_ms !== undefined && r.wind_speed_ms !== null
        ? Number(r.wind_speed_ms)
        : undefined,
    windSpeedKmh:
      r.wind_speed_kmh !== undefined && r.wind_speed_kmh !== null
        ? Number(r.wind_speed_kmh)
        : undefined,
    recordedAt: typeof r.recorded_at === "string" ? r.recorded_at : typeof r.created_at === "string" ? r.created_at : undefined,
  }));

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
      // Non-fatal if tables are not yet migrated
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
      quality_ncr: { table: ncrRes.table, available: ncrRes.tableAvailable, fetched: ncrRes.rows.length },
      ra_bills: { table: billsRes.table, available: billsRes.tableAvailable, fetched: billsRes.rows.length },
      weighbridge_steel: { table: gateRes.table, available: gateRes.tableAvailable, fetched: gateRes.rows.length },
      rebar_bbs: { table: bbsRes.table, available: bbsRes.tableAvailable, fetched: bbsRes.rows.length },
      labor_turnstile: { table: turnstileRes.table, available: turnstileRes.tableAvailable, fetched: turnstileRes.rows.length },
      labor_dpr: { table: dprRes.table, available: dprRes.tableAvailable, fetched: dprRes.rows.length },
      weather_sensors: { table: weatherRes.table, available: weatherRes.tableAvailable, fetched: weatherRes.rows.length },
      safety_permits: { table: ptwRes.table, available: ptwRes.tableAvailable, fetched: ptwRes.rows.length },
    },
    persistedAuditRun,
  };
}
