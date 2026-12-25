import {
  computeEffectiveReversedEntryIds,
  type FieldOfflineCapturePayload,
  type ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";
import {
  evaluateDynamicRippleCascade,
  type DynamicRippleCascadeResult,
} from "@/lib/v2/dynamicRippleOrchestrator";
import {
  evaluateCommercialDefenseGate,
  type CommercialBlockingInterlock,
  type CommercialInterlockContext,
} from "@/lib/v2/dossierBundleEngine";
import type { FieldFusionSignal } from "@/lib/v2/signalFusionEngine";
import type { ConcreteMaturityInput, GeotechSbcInput } from "@/lib/v2/sitePhysicsEngine";

export interface HotTelemetryRow {
  id?: string;
  device_id?: string;
  telemetry_category?: string;
  raw_payload?: Record<string, unknown>;
  created_at?: string;
}

export interface LivePhysicsSupplement {
  maturityInputs?: ConcreteMaturityInput[];
  geotechInputs?: GeotechSbcInput[];
}

export interface RaBillWriteGateResult {
  allowed: boolean;
  httpStatus: 200 | 423;
  code:
    | "CLEAR_TO_CERTIFY"
    | "LEDGER_TAMPER_FREEZE_BLOCKED"
    | "RA_BILL_WRITE_INTERLOCK_FROZEN";
  effectiveReleaseDecision: string;
  defenseScore: number;
  blockingInterlocks: CommercialBlockingInterlock[];
  error?: string;
}

export function extractLiveMaturityInputs(hotRows: HotTelemetryRow[]): ConcreteMaturityInput[] {
  const out: ConcreteMaturityInput[] = [];
  for (const row of hotRows || []) {
    const cat = String(row.telemetry_category || "").toUpperCase();
    if (cat !== "CONCRETE_MATURITY_WIRE") continue;
    const p = row.raw_payload || {};
    const elementRef = String(p.elementRef || p.zoneId || p.bimZoneId || row.device_id || "RCC-ELEMENT").trim();
    const targetGradeMpa = Number(p.targetGradeMpa ?? p.gradeMpa ?? 40);

    if (Array.isArray(p.intervals) && p.intervals.length > 0) {
      const intervals = (p.intervals as Array<Record<string, unknown>>)
        .map((iv) => ({
          tempC: Number(iv?.tempC ?? iv?.temperatureC ?? 0),
          durationHours: Number(iv?.durationHours ?? iv?.hours ?? 0),
        }))
        .filter((iv) => Number.isFinite(iv.tempC) && Number.isFinite(iv.durationHours) && iv.durationHours > 0);
      if (intervals.length > 0) {
        out.push({ elementRef, targetGradeMpa, intervals });
      }
      continue;
    }

    const tempC = Number(p.tempC ?? p.temperatureC ?? p.coreTempC);
    const durationHours = Number(p.durationHours ?? p.ageHours ?? p.curingHours);
    if (Number.isFinite(tempC) && Number.isFinite(durationHours) && durationHours > 0) {
      out.push({
        elementRef,
        targetGradeMpa,
        intervals: [{ tempC, durationHours }],
      });
    }
  }
  return out;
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
  hotRows: HotTelemetryRow[],
  extraPhysics?: LivePhysicsSupplement
): {
  cascade: DynamicRippleCascadeResult;
  interlocks: CommercialInterlockContext;
  signalCount: number;
  maturityCount: number;
} {
  const fusionSignals = extractLiveFusionSignals(snapshot, hotRows);
  const maturityInputs = [
    ...extractLiveMaturityInputs(hotRows),
    ...(extraPhysics?.maturityInputs || []),
  ];
  const geotechInputs = extraPhysics?.geotechInputs || [];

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
    maturityInputs: maturityInputs.length > 0 ? maturityInputs : undefined,
    geotechInputs: geotechInputs.length > 0 ? geotechInputs : undefined,
  });

  return {
    cascade,
    interlocks: buildInterlockContextFromCascade(cascade),
    signalCount: fusionSignals.length,
    maturityCount: maturityInputs.length,
  };
}

export function evaluateRaBillWriteGate(
  snapshot: ProjectLedgerSnapshot,
  interlocks?: CommercialInterlockContext | null
): RaBillWriteGateResult {
  const defense = evaluateCommercialDefenseGate(snapshot, interlocks);
  const effectiveReleaseDecision = defense.effectiveReleaseDecision || defense.releaseDecision;
  const blockingInterlocks = defense.blockingInterlocks || [];

  if (!snapshot.chainVerification.valid) {
    return {
      allowed: false,
      httpStatus: 423,
      code: "LEDGER_TAMPER_FREEZE_BLOCKED",
      effectiveReleaseDecision: "HARD_FREEZE_TAMPER_OR_HOLD",
      defenseScore: defense.defenseScore,
      blockingInterlocks,
      error: `RA Bill certification hard-frozen: SHA-256 ledger integrity break at sequence #${snapshot.chainVerification.brokenAtSeq ?? "unknown"}.`,
    };
  }

  if (defense.rtgsReleaseBlocked && blockingInterlocks.length > 0) {
    return {
      allowed: false,
      httpStatus: 423,
      code: "RA_BILL_WRITE_INTERLOCK_FROZEN",
      effectiveReleaseDecision,
      defenseScore: defense.defenseScore,
      blockingInterlocks,
      error: `RA Bill certification blocked by ${blockingInterlocks.length} active site-physics or Signal Fusion interlock(s): ${blockingInterlocks.map((b) => b.code).join(", ")}.`,
    };
  }

  return {
    allowed: true,
    httpStatus: 200,
    code: "CLEAR_TO_CERTIFY",
    effectiveReleaseDecision,
    defenseScore: defense.defenseScore,
    blockingInterlocks: [],
  };
}
