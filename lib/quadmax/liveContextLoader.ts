import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  evaluateLiveProjectInterlocks,
  type HotTelemetryRow,
} from "@/lib/v2/liveInterlockBridge";
import type { QuadmaxTier } from "@/lib/quadmax/entitlements";

export interface QuadmaxLiveProjectGroundTruth {
  projectId: string;
  summaryText: string;
  writeGateStatus: number | null;
  writeGateCode: string | null;
  defenseScore: number | null;
  blockingInterlockCodes: string[];
  ledgerEntryCount: number;
  chainVerified: boolean | null;
  planOverride: QuadmaxTier | null;
  sensorClusterSummary?: {
    onlineDevices: number;
    categories: string[];
    trippedCount: number;
    quarantinedCount: number;
    latestTrippedLabel: string | null;
  };
  portfolioProjectCount?: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export async function loadQuadmaxLiveProjectContext(
  projectId: string,
  timeoutMs = 2400
): Promise<QuadmaxLiveProjectGroundTruth | null> {
  const cleanId = String(projectId || "").trim();
  if (!cleanId) return null;

  const task = (async (): Promise<QuadmaxLiveProjectGroundTruth> => {
    const [{ snapshot }, sb] = await Promise.all([
      loadProjectLedgerSnapshot(cleanId),
      Promise.resolve(getSupabaseAdmin()),
    ]);

    let hotRows: HotTelemetryRow[] = [];
    let planOverride: QuadmaxTier | null = null;

    if (sb) {
      const [telemetryRes, projectRes] = await Promise.all([
        sb
          .from("iot_raw_telemetry_stream")
          .select("id, device_id, telemetry_category, raw_payload, interlock_tripped, processed_success, created_at")
          .eq("project_id", cleanId)
          .order("created_at", { ascending: false })
          .limit(40),
        sb
          .from("v2_projects")
          .select("project_id, name, metadata")
          .ilike("project_id", cleanId)
          .maybeSingle(),
      ]);

      if (Array.isArray(telemetryRes.data)) {
        hotRows = telemetryRes.data as HotTelemetryRow[];
      }

      const meta = asRecord(asRecord(projectRes.data)?.metadata);
      const rawTier = String(meta?.quadmaxTier || meta?.quadmax_tier || "").toLowerCase();
      if (rawTier === "autopilot" || rawTier === "core") {
        planOverride = rawTier;
      }
    }

    const { cascade } = evaluateLiveProjectInterlocks(cleanId, snapshot, hotRows);
    const snapRec = asRecord(snapshot);
    const chainRec = asRecord(snapRec?.chainVerification);
    const cascadeRec = asRecord(cascade);
    const writeGateRec = asRecord(cascadeRec?.writeGate);
    const blockingRaw = Array.isArray(writeGateRec?.blockingInterlocks)
      ? writeGateRec.blockingInterlocks
      : [];

    const blockingInterlockCodes = blockingRaw
      .map((item) => String(asRecord(item)?.code || ""))
      .filter(Boolean);

    const entriesRaw = Array.isArray(snapRec?.entries) ? snapRec.entries : [];
    const writeGateStatus =
      typeof writeGateRec?.httpStatus === "number" ? writeGateRec.httpStatus : null;
    const writeGateCode =
      typeof writeGateRec?.code === "string" ? writeGateRec.code : null;
    const defenseScore =
      typeof writeGateRec?.defenseScore === "number" ? writeGateRec.defenseScore : null;
    const chainVerified =
      typeof chainRec?.valid === "boolean"
        ? chainRec.valid
        : typeof chainRec?.ok === "boolean"
        ? chainRec.ok
        : null;
    const headSha =
      typeof chainRec?.headSha256 === "string" ? chainRec.headSha256.slice(0, 12) : "NONE";

    const rawRows = hotRows as Array<Record<string, unknown>>;
    const deviceSet = new Set<string>();
    const categorySet = new Set<string>();
    let trippedCount = 0;
    let quarantinedCount = 0;
    let latestTrippedLabel: string | null = null;
    for (const row of rawRows) {
      const dev = String(row.device_id || "").trim();
      const cat = String(row.telemetry_category || "").trim();
      if (dev) deviceSet.add(dev);
      if (cat) categorySet.add(cat);
      if (row.interlock_tripped === true) {
        trippedCount++;
        if (!latestTrippedLabel) latestTrippedLabel = `${dev || "EDGE-NODE"} [${cat || "SENSOR"}]`;
      }
      if (row.processed_success === false) quarantinedCount++;
    }
    const sensorClusterSummary = {
      onlineDevices: deviceSet.size,
      categories: Array.from(categorySet).slice(0, 8),
      trippedCount,
      quarantinedCount,
      latestTrippedLabel,
    };

    let portfolioProjectCount = 1;
    if (sb) {
      try {
        const { count } = await sb
          .from("v2_projects")
          .select("project_id", { count: "exact", head: true });
        if (typeof count === "number" && count > 0) portfolioProjectCount = count;
      } catch {
        // Non-blocking portfolio count
      }
    }

    const parts = [
      `SERVER_VERIFIED_PROJECT=${cleanId}`,
      `LEDGER_ENTRIES=${entriesRaw.length} (chainValid=${chainVerified ?? "unknown"}, headSha=${headSha})`,
      `HOT_IOT_FRAMES=${hotRows.length}`,
      `SENSOR_CLUSTER=devices:${sensorClusterSummary.onlineDevices} tripped:${sensorClusterSummary.trippedCount} quarantined:${sensorClusterSummary.quarantinedCount}${sensorClusterSummary.latestTrippedLabel ? ` latest:${sensorClusterSummary.latestTrippedLabel}` : ""}`,
      `PORTFOLIO_PROJECTS=${portfolioProjectCount}`,
      writeGateStatus !== null
        ? `WRITE_GATE=HTTP_${writeGateStatus} (${writeGateCode || "UNKNOWN"}, defenseScore=${defenseScore ?? "N/A"}/100)`
        : "WRITE_GATE=UNCOMPUTED",
      blockingInterlockCodes.length > 0
        ? `ACTIVE_BLOCKING_INTERLOCKS=${blockingInterlockCodes.join(", ")}`
        : "ACTIVE_BLOCKING_INTERLOCKS=NONE",
    ];

    return {
      projectId: cleanId,
      summaryText: parts.join(" | "),
      writeGateStatus,
      writeGateCode,
      defenseScore,
      blockingInterlockCodes,
      ledgerEntryCount: entriesRaw.length,
      chainVerified,
      planOverride,
      sensorClusterSummary,
      portfolioProjectCount,
    };
  })();

  try {
    return await Promise.race([
      task,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}
