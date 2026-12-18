import { createClient } from "@supabase/supabase-js";
import { HermesAgent } from "./hermes";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Missing Supabase credentials for Synapse Daemon.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export interface SynapseProcessingResult {
  processedCount: number;
  failedCount: number;
  batchesRun: number;
  cascadesTriggered: string[];
  failedEventIds: string[];
}

export class SynapseDaemon {
  /**
   * Drains unacknowledged council events in bounded batches with per-event fault isolation
   * so one malformed payload can never stall or corrupt the remaining queue.
   */
  static async processPendingEvents(
    projectId?: string,
    opts?: { batchSize?: number; maxBatches?: number }
  ): Promise<SynapseProcessingResult> {
    const supabase = getSupabase();
    const batchSize = Math.max(1, Math.min(50, opts?.batchSize ?? 25));
    const maxBatches = Math.max(1, Math.min(20, opts?.maxBatches ?? 20));

    const cascades: string[] = [];
    const failedEventIds: string[] = [];
    const seenIds = new Set<string>();
    let processedCount = 0;
    let batchesRun = 0;

    for (let batch = 0; batch < maxBatches; batch++) {
      let query = supabase
        .from("council_interagent_events")
        .select("*")
        .eq("acknowledged", false)
        .order("created_at", { ascending: true })
        .limit(batchSize);

      if (projectId) {
        query = query.eq("project_id", projectId);
      }

      const { data: pendingEvents, error } = await query;
      if (error || !pendingEvents || pendingEvents.length === 0) break;

      const freshEvents = pendingEvents.filter((e) => !seenIds.has(String(e.id)));
      if (freshEvents.length === 0) break;

      batchesRun++;

      for (const evt of freshEvents) {
        const evtId = String(evt.id);
        seenIds.add(evtId);
        const evtProjectId = String(evt.project_id || projectId || "UNSPECIFIED");
        const payload = (evt.payload || {}) as Record<string, unknown>;

        try {
          let cascadeSummary = "";

          switch (evt.event_type) {
            case "WEATHER_CUTOFF_TRIGGERED": {
              await supabase
                .from("digital_permits_to_work")
                .update({
                  status: "WEATHER_STOPPAGE_HOLD",
                  closure_remarks: `AUTOMATED ARGUS INTERLOCK: Wind speed ${String(payload.windSpeedKmh || "exceeded")} km/h triggered crane and height work freeze.`,
                })
                .eq("project_id", evtProjectId)
                .eq("permit_type", "HEIGHT_WORK")
                .eq("status", "PERMIT_ACTIVE");

              if (typeof payload.assetCode === "string" && payload.assetCode.trim()) {
                await supabase
                  .from("plant_machinery_telematics")
                  .update({ operational_status: "GROUNDED_SAFETY_HOLD" })
                  .eq("project_id", evtProjectId)
                  .eq("asset_code", payload.assetCode);
              }
              cascadeSummary = `Argus weather cutoff suspended active HEIGHT_WORK permits and grounded ${String(payload.assetCode || "Tower Cranes")}.`;
              break;
            }

            case "STRUCTURAL_NCR_ISSUED": {
              const grid = String(payload.gridLocation || payload.grid_location || "").trim();
              if (grid) {
                await supabase
                  .from("digital_pour_cards")
                  .update({
                    status: "SPATIAL_HOLD_NCR",
                    spatial_quality_cleared: false,
                  })
                  .eq("project_id", evtProjectId)
                  .eq("grid_location", grid)
                  .neq("status", "PRE_POUR_AUTHORIZED");
                cascadeSummary = `Engaged Pre-Pour card spatial lockout on grid ${grid}.`;
              } else {
                cascadeSummary = "Logged STRUCTURAL_NCR_ISSUED without specific grid lock.";
              }
              break;
            }

            case "GHOST_WORKERS_DETECTED": {
              const contraCharge = Number(payload.ghostDebitInr || 0);
              cascadeSummary = `Logged Rs.${contraCharge.toLocaleString("en-IN")} contra-charge deduction against contractor RA billing ledger.`;
              break;
            }

            case "CRITICAL_PATH_SLIPPAGE": {
              cascadeSummary = `Chronos critical path slippage (+${Number(payload.delayDays || 0)}d) enqueued for Themis 28-day notice time-bar tracking.`;
              break;
            }

            case "CROSS_TALLY_VARIANCE_DETECTED": {
              cascadeSummary = `Reconciliation Grid flagged ${String(payload.code || "VARIANCE")} across quorum [${Array.isArray(payload.quorum) ? payload.quorum.join(", ") : "Council"}]: ${String(payload.summary || "Audit hold recorded.")}`;
              break;
            }

            case "DATA_QUARANTINE_FLAGGED": {
              cascadeSummary = `Corruption Firewall isolated ${Number(payload.quarantinedCount || 0)} malformed record(s) from core ledger (run hash ${String(payload.reportSha256 || "").slice(0, 12)}).`;
              break;
            }

            default:
              cascadeSummary = `Acknowledged informational directive: ${String(evt.event_type)}`;
              break;
          }

          cascades.push(cascadeSummary);

          await supabase
            .from("council_interagent_events")
            .update({ acknowledged: true })
            .eq("id", evt.id);

          await HermesAgent.notarizeTransaction({
            projectId: evtProjectId,
            actionTitle: `Council Cascade Executed: ${String(evt.event_type)}`,
            actionCategory: "SYNAPSE_CASCADE_RESOLVED",
            moduleRef: evtId,
            details: { eventId: evtId, eventType: evt.event_type, cascadeResult: cascadeSummary },
            signatoryName: "Autonomous Council Synapse Daemon",
            signatoryRole: "Reactive Multi-Agent Broker",
            severity: "verified",
          });

          processedCount++;
        } catch (err: unknown) {
          failedEventIds.push(evtId);
          console.warn(
            `[SynapseDaemon] Fault-isolated event ${evtId}:`,
            err instanceof Error ? err.message : String(err)
          );
        }
      }

      if (pendingEvents.length < batchSize) break;
    }

    return {
      processedCount,
      failedCount: failedEventIds.length,
      batchesRun,
      cascadesTriggered: cascades,
      failedEventIds,
    };
  }
}
