import {
  computeEffectiveReversedEntryIds,
  type FieldOfflineCapturePayload,
  type ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";
import {
  evaluateDynamicRippleCascade,
  type DynamicRippleCascadeResult,
} from "@/lib/v2/dynamicRippleOrchestrator";
import type { CommercialInterlockContext } from "@/lib/v2/dossierBundleEngine";
import type { FieldFusionSignal } from "@/lib/v2/signalFusionEngine";

export interface HotTelemetryRow {
  id?: string;
  device_id?: string;
  telemetry_category?: string;
  raw_payload?: Record<string, unknown>;
  created_at?: string;
}

export function extractLiveFusionSignals(
  snapshot: ProjectLedgerSnapshot,
  hotRows: HotTelemetryRow[]
): FieldFusionSignal[] {
  const out: FieldFusionSignal[] = [];

  for (const row of hotRows || []) {
    const p = row.raw_payload || {};
    const cat = String(row.telemetry_category || "").toUpperCase();
    const zoneRef = String(
      p.zoneId ||
        p.bimZoneId ||
        (p.targetFloor !== undefined ? `FLOOR-${p.targetFloor}` : row.device_id || "SITE")
    ).toUpperCase();
    const ts = row.created_at || new Date().toISOString();

    if (cat === "MATERIAL_HOIST_COUNTER") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "HOIST_TRIP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Hoist trips=${p.tripCount ?? p.trips ?? 1}`,
        metrics: {
          tripCount: Number(p.tripCount ?? p.trips ?? 1),
          targetFloor: Number(p.targetFloor ?? p.floor ?? 1),
          payloadKg: Number(p.payloadKg ?? p.weightKg ?? 0),
        },
      });
    } else if (cat === "POWER_CLAMP_SENSOR") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "POWER_CLAMP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Power draw ${p.currentAmps ?? p.amps ?? 0}A`,
        metrics: {
          currentAmps: Number(p.currentAmps ?? p.amps ?? 0),
          activeMinutes: Number(p.activeMinutes ?? p.runtimeMin ?? 0),
        },
      });
    } else if (cat === "BATCHING_PLANT_PLC" || cat === "WEIGHBRIDGE_ANPR") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: cat === "BATCHING_PLANT_PLC" ? "BATCHING_PLC" : "WEIGHBRIDGE_TICKET",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `${cat} batch volume`,
        metrics: {
          volumeCum: Number(p.plcBatchVolumeM3 ?? p.batchVolumeM3 ?? p.challanVolumeM3 ?? 0),
        },
      });
    } else if (cat === "WEATHER_ANEMOMETER" || cat === "CRANE_LMI") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "ANEMOMETER_WIND",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Wind reading ${p.windSpeedMs ?? 0} m/s`,
        metrics: { windSpeedMs: Number(p.windSpeedMs ?? 0) },
      });
    }
  }

  const reversedEntryIds = computeEffectiveReversedEntryIds(snapshot.entries);
  for (const rid of snapshot.reversedEntryIds || []) {
    if (rid) reversedEntryIds.add(rid);
  }
  for (const e of snapshot.entries) {
    if (e.entryType !== "FIELD_OFFLINE_CAPTURE") continue;
    if (reversedEntryIds.has(e.entryId)) continue;
    const cap = e.payload as Partial<FieldOfflineCapturePayload>;
    if (!cap?.zoneRef) continue;
    const isCert = Boolean(
      cap.metrics?.engineerCertified === true || cap.metrics?.nablCubeRef || cap.metrics?.seorSignoffRef
    );
    out.push({
      signalId: e.entryId,
      zoneRef: cap.zoneRef,
      signalType: isCert ? "ENGINEER_CERTIFICATION" : "FOREMAN_VOICE_DPR",
      recordedAtIso: e.recordedAt,
      actorId: e.recordedByActorId,
      actorRole: e.recordedByRole,
      summary: cap.summary || "Field DPR",
      metrics: {
        claimedQtyCum: Number(cap.metrics?.measuredQtyCum ?? cap.metrics?.claimedQtyCum ?? 0) || undefined,
        claimedComplete: Boolean(cap.metrics?.claimedComplete),
        nablCubeRef: typeof cap.metrics?.nablCubeRef === "string" ? cap.metrics.nablCubeRef : undefined,
        seorSignoffRef: typeof cap.metrics?.seorSignoffRef === "string" ? cap.metrics.seorSignoffRef : undefined,
        slipDaysReported: Number(cap.metrics?.slipDaysReported ?? 0) || undefined,
      },
    });
  }

  return out;
}

export function buildInterlockContextFromCascade(
  cascade: DynamicRippleCascadeResult
): CommercialInterlockContext {
  return {
    craneLockoutCauses: cascade.autoInterventions.craneLockoutCauses || [],
    strippingLockoutCauses: cascade.autoInterventions.strippingLockoutCauses || [],
    excavationLockoutCauses: cascade.autoInterventions.excavationLockoutCauses || [],
    unresolvedFusionConflicts: cascade.autoInterventions.unresolvedFusionConflicts || 0,
    cpmCycleDetected: Boolean(cascade.artifacts.signalFusion?.replan?.cycleDetected),
    cpmCycleTaskIds: cascade.artifacts.signalFusion?.replan?.cycleTaskIds || [],
  };
}

export function evaluateLiveProjectInterlocks(
  projectId: string,
  snapshot: ProjectLedgerSnapshot,
  hotRows: HotTelemetryRow[]
): {
  cascade: DynamicRippleCascadeResult;
  interlocks: CommercialInterlockContext;
  signalCount: number;
} {
  const fusionSignals = extractLiveFusionSignals(snapshot, hotRows);
  const maxWindMs = fusionSignals
    .filter((s) => s.signalType === "ANEMOMETER_WIND")
    .reduce((m, s) => Math.max(m, Number(s.metrics?.windSpeedMs) || 0), 0);

  const cascade = evaluateDynamicRippleCascade({
    projectId,
    contractValueInr: 0,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    existingLiens: snapshot.activeLiens,
    fusionSignals: fusionSignals.length > 0 ? fusionSignals : undefined,
    windInput:
      maxWindMs > 0
        ? { basicWindSpeedMs: 47, siteGustSpeedMs: maxWindMs, siteLabel: projectId }
        : undefined,
  });

  return {
    cascade,
    interlocks: buildInterlockContextFromCascade(cascade),
    signalCount: fusionSignals.length,
  };
}
