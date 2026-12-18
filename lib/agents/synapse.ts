import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { HermesAgent } from "./hermes";

export type CouncilEventType =
  | "STRUCTURAL_NCR_ISSUED"
  | "WEATHER_CUTOFF_TRIGGERED"
  | "GHOST_WORKERS_DETECTED"
  | "ASSET_GROUNDED_SAFETY_HOLD"
  | "CRITICAL_PATH_SLIPPAGE"
  | "CROSS_TALLY_VARIANCE_DETECTED"
  | "DATA_QUARANTINE_FLAGGED";

export interface CouncilEventPayload {
  projectId: string;
  eventType: CouncilEventType;
  sourceAgent: string;
  targetAgent: string;
  payload: Record<string, unknown>;
  actionTaken: string;
  autoAcknowledge?: boolean;
  [key: string]: unknown;
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Missing Supabase credentials for Council Synapse.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export class CouncilSynapse {
  /**
   * Broadcasts an inter-agent reactive directive into the event bus (acknowledged=false by default so SynapseDaemon executes interlocks).
   */
  static async dispatch(event: CouncilEventPayload): Promise<void> {
    try {
      const supabase = getSupabase();
      const integrityHash = createHash("sha256")
        .update(
          JSON.stringify({
            projectId: event.projectId,
            eventType: event.eventType,
            sourceAgent: event.sourceAgent,
            targetAgent: event.targetAgent,
            payload: event.payload,
          })
        )
        .digest("hex");

      const enrichedPayload = {
        ...(event.payload || {}),
        _integrityHash: integrityHash,
      };

      await supabase.from("council_interagent_events").insert({
        project_id: event.projectId,
        event_type: event.eventType,
        source_agent: event.sourceAgent,
        target_agent: event.targetAgent,
        payload: enrichedPayload,
        action_taken: event.actionTaken,
        acknowledged: Boolean(event.autoAcknowledge),
      });

      await HermesAgent.notarizeTransaction({
        projectId: event.projectId,
        actionTitle: `Council Synapse: ${event.sourceAgent} -> ${event.targetAgent} [${event.eventType}]`,
        actionCategory: "COUNCIL_A2A_COMMUNICATION",
        moduleRef: event.eventType,
        details: { ...event, integrityHash } as unknown as Record<string, unknown>,
        signatoryName: `Autonomous Council Synapse (${event.sourceAgent})`,
        signatoryRole: "AI Inter-Agent Event Broker",
        severity:
          event.eventType === "DATA_QUARANTINE_FLAGGED" ||
          event.eventType === "CROSS_TALLY_VARIANCE_DETECTED"
            ? "warning"
            : "info",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("[Council Synapse Notice]: Failed to dispatch reactive event:", msg);
    }
  }
}
