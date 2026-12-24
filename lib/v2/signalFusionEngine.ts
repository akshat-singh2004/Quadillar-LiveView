import crypto from "node:crypto";
import {
  computeDeterministicCpmAndEvm,
  type RawScheduleTask,
} from "@/lib/v2/deterministicCpmEngine";

export type ChokePointSignalType =
  | "HOIST_TRIP"
  | "WEIGHBRIDGE_TICKET"
  | "BATCHING_PLC"
  | "GATE_RFID"
  | "POWER_CLAMP"
  | "ANEMOMETER_WIND";

export type FusionSignalType =
  | ChokePointSignalType
  | "FOREMAN_VOICE_DPR"
  | "ENGINEER_CERTIFICATION";

export type ZoneConfidenceTier =
  | "NO_SIGNAL"
  | "ACTIVITY_SENSED"
  | "CONFLICT_PENDING_QUESTION"
  | "CORROBORATED"
  | "ENGINEER_CERTIFIED";

export interface FieldFusionSignal {
  signalId: string;
  zoneRef: string;
  signalType: FusionSignalType;
  recordedAtIso: string;
  deviceId?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  summary: string;
  /** Structured numeric readings depending on signalType */
  metrics: {
    tripCount?: number;
    targetFloor?: number;
    payloadKg?: number;
    materialType?: string;
    volumeCum?: number;
    claimedQtyCum?: number;
    currentAmps?: number;
    activeMinutes?: number;
    workerCount?: number;
    windSpeedMs?: number;
    isStructural?: boolean;
    nablCubeRef?: string;
    seorSignoffRef?: string;
    claimedComplete?: boolean;
    slipDaysReported?: number;
  };
}

export interface SingleDiscrepancyQuestion {
  questionId: string;
  zoneRef: string;
  discrepancyCode:
    | "PLC_VS_DPR_VOLUME_GAP"
    | "HOIST_VS_CLAIMED_WORK_GAP"
    | "POWER_VS_POUR_ACTIVITY_GAP"
    | "WIND_VS_WORK_CONFLICT";
  targetRole: string;
  targetPersonName: string;
  question: string;
  expectedEvidence: string;
  sensorValue: string;
  humanValue: string;
  variancePct: number;
}

export interface ZoneFusionAssessment {
  zoneRef: string;
  isStructural: boolean;
  confidenceScore: number; // 0..100
  tier: ZoneConfidenceTier;
  paymentEligible: boolean;
  paymentBlockReason: string | null;
  chokePointSignalCount: number;
  humanSignalCount: number;
  engineerCertified: boolean;
  openQuestion: SingleDiscrepancyQuestion | null;
  inferredSlipDays: number;
  signalBreakdown: string[];
}

export interface SubcontractScheduleTask extends RawScheduleTask {
  zoneRef?: string;
  subcontractorName?: string;
  trade?: string;
}

export interface SubcontractReplanDelta {
  taskId: string;
  taskCode: string;
  taskName: string;
  zoneRef: string;
  subcontractorName: string;
  trade: string;
  baselineStartDay: number;
  revisedStartDay: number;
  baselineFinishDay: number;
  revisedFinishDay: number;
  deltaStartDays: number;
  deltaFinishDays: number;
  isCriticalAfter: boolean;
  cause: "DIRECT_ZONE_SLIP" | "DOWNSTREAM_CASCADE" | "UNAFFECTED";
}

export interface SelectiveReplanResult {
  baselineDurationDays: number;
  revisedDurationDays: number;
  projectSlipDays: number;
  affectedSubcontracts: SubcontractReplanDelta[];
  unaffectedSubcontracts: SubcontractReplanDelta[];
}

export interface FieldSignalFusionResult {
  engine: "QUADILLAR_SIGNAL_FUSION_V1";
  projectId: string;
  evaluatedAtIso: string;
  zones: ZoneFusionAssessment[];
  openQuestions: SingleDiscrepancyQuestion[];
  replan: SelectiveReplanResult | null;
  fusionDigestSha256: string;
}

const CHOKE_POINT_TYPES = new Set<FusionSignalType>([
  "HOIST_TRIP",
  "WEIGHBRIDGE_TICKET",
  "BATCHING_PLC",
  "GATE_RFID",
  "POWER_CLAMP",
  "ANEMOMETER_WIND",
]);

function normalizeZone(z: string): string {
  return String(z || "GENERAL").trim().toUpperCase();
}

function round1(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;
}

function sha256Canonical(obj: unknown): string {
  const canonicalize = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(canonicalize);
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const val = (v as Record<string, unknown>)[k];
      if (val !== undefined) out[k] = canonicalize(val);
    }
    return out;
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(canonicalize(obj)) ?? "null", "utf8")
    .digest("hex");
}

function resolveNamedPerson(
  roleDirectory: Record<string, string> | undefined,
  role: string,
  fallback: string
): string {
  if (!roleDirectory) return fallback;
  return roleDirectory[role] || roleDirectory[role.toUpperCase()] || fallback;
}

export function evaluateZoneFusion(params: {
  zoneRef: string;
  signals: FieldFusionSignal[];
  roleDirectory?: Record<string, string>;
}): ZoneFusionAssessment {
  const zoneRef = normalizeZone(params.zoneRef);
  const signals = params.signals || [];

  const chokeSignals = signals.filter((s) => CHOKE_POINT_TYPES.has(s.signalType));
  const voiceSignals = signals.filter((s) => s.signalType === "FOREMAN_VOICE_DPR");
  const certSignals = signals.filter((s) => s.signalType === "ENGINEER_CERTIFICATION");

  const isStructural =
    signals.some((s) => Boolean(s.metrics?.isStructural)) ||
    /\b(D-WALL|SLAB|COLUMN|GIRDER|BEAM|PILE|RAFT|M[3-9]0|STRUCTURAL)\b/i.test(
      `${zoneRef} ${signals.map((s) => s.summary).join(" ")}`
    );

  const signalBreakdown: string[] = [];
  const plcSignals = chokeSignals.filter((s) => s.signalType === "BATCHING_PLC" || s.signalType === "WEIGHBRIDGE_TICKET");
  const hoistSignals = chokeSignals.filter((s) => s.signalType === "HOIST_TRIP");
  const powerSignals = chokeSignals.filter((s) => s.signalType === "POWER_CLAMP");
  const windSignals = chokeSignals.filter((s) => s.signalType === "ANEMOMETER_WIND");

  const plcVolumeCum = plcSignals.reduce((s, x) => s + Math.max(0, Number(x.metrics?.volumeCum) || 0), 0);
  const hoistTrips = hoistSignals.reduce((s, x) => s + Math.max(0, Number(x.metrics?.tripCount) || 0), 0);
  const maxPowerAmps = powerSignals.reduce((m, x) => Math.max(m, Number(x.metrics?.currentAmps) || 0), 0);
  const maxWindMs = windSignals.reduce((m, x) => Math.max(m, Number(x.metrics?.windSpeedMs) || 0), 0);

  const dprClaimedCum = voiceSignals.reduce((s, x) => s + Math.max(0, Number(x.metrics?.claimedQtyCum) || 0), 0);
  const dprClaimsComplete = voiceSignals.some((s) => Boolean(s.metrics?.claimedComplete));
  const dprText = voiceSignals.map((s) => s.summary).join(" ");
  const inferredSlipDays = signals.reduce((m, s) => Math.max(m, Math.max(0, Number(s.metrics?.slipDaysReported) || 0)), 0);

  if (chokeSignals.length > 0) {
    signalBreakdown.push(
      `Choke-points: ${chokeSignals.map((s) => s.signalType).join(", ")}`
    );
  }
  if (voiceSignals.length > 0) {
    signalBreakdown.push(`Foreman Voice/DPR: ${voiceSignals.length} entry(s)`);
  }

  // Single-Question Discrepancy Router: pick the highest-impact conflict (1 question, 1 named person)
  let openQuestion: SingleDiscrepancyQuestion | null = null;

  // 1. Batching PLC / Weighbridge vs Foreman DPR concrete volume mismatch (> 8% variance)
  if (plcSignals.length > 0 && dprClaimedCum > 0 && plcVolumeCum > 0) {
    const gap = Math.abs(dprClaimedCum - plcVolumeCum);
    const variancePct = round1((gap / Math.max(plcVolumeCum, 1)) * 100);
    if (variancePct > 8) {
      const targetRole = "SITE_ENGINEER";
      const targetPersonName = resolveNamedPerson(params.roleDirectory, targetRole, "Assigned Site Engineer");
      openQuestion = {
        questionId: `Q-${zoneRef}-PLC-GAP`,
        zoneRef,
        discrepancyCode: "PLC_VS_DPR_VOLUME_GAP",
        targetRole,
        targetPersonName,
        question: `Batching PLC/Weighbridge logged ${round1(plcVolumeCum)} cum at ${zoneRef}, while Foreman DPR claims ${round1(dprClaimedCum)} cum (${variancePct}% gap). Upload missing TM challan or correct DPR qty?`,
        expectedEvidence: "Signed Transit Mixer challan photo or corrected DPR measurement",
        sensorValue: `${round1(plcVolumeCum)} cum (PLC/Weighbridge)`,
        humanValue: `${round1(dprClaimedCum)} cum (Foreman DPR)`,
        variancePct,
      };
    }
  }

  // 2. Claimed blockwork/masonry/material-heavy finish with zero hoist trips to that floor
  if (
    !openQuestion &&
    dprClaimsComplete &&
    /\b(BRICK|BLOCK|MASONRY|TILE|PLASTER|WALL)\b/i.test(dprText) &&
    hoistSignals.length > 0 &&
    hoistTrips === 0
  ) {
    const targetRole = "STORE_LOGISTICS_INCHARGE";
    const targetPersonName = resolveNamedPerson(params.roleDirectory, targetRole, "Floor Logistics Supervisor");
    openQuestion = {
      questionId: `Q-${zoneRef}-HOIST-GAP`,
      zoneRef,
      discrepancyCode: "HOIST_VS_CLAIMED_WORK_GAP",
      targetRole,
      targetPersonName,
      question: `Foreman marked ${zoneRef} masonry complete, but Material Hoist recorded 0 brick/block trips to this zone. Was material pre-staged earlier or logged under another hoist?`,
      expectedEvidence: "Pre-staging transfer slip or photo of completed wall front",
      sensorValue: "0 hoist trips",
      humanValue: "Masonry/wall marked complete",
      variancePct: 100,
    };
  }

  // 3. Concrete pour / cutting claimed while equipment power clamp stayed idle (0A)
  if (
    !openQuestion &&
    dprClaimedCum > 0 &&
    powerSignals.length > 0 &&
    maxPowerAmps < 1
  ) {
    const targetRole = "MEP_PLANT_ENGINEER";
    const targetPersonName = resolveNamedPerson(params.roleDirectory, targetRole, "Plant & Machinery Engineer");
    openQuestion = {
      questionId: `Q-${zoneRef}-POWER-GAP`,
      zoneRef,
      discrepancyCode: "POWER_VS_POUR_ACTIVITY_GAP",
      targetRole,
      targetPersonName,
      question: `Foreman logged ${round1(dprClaimedCum)} cum pour at ${zoneRef}, but mixer/pump power clamp read ${round1(maxPowerAmps)}A. Was an external RMC boom pump used or is the clamp disconnected?`,
      expectedEvidence: "RMC boom-pump log or power-clamp photo",
      sensorValue: `${round1(maxPowerAmps)}A active draw`,
      humanValue: `${round1(dprClaimedCum)} cum pour logged`,
      variancePct: 100,
    };
  }

  // 4. High wind lockout while crane/exterior work claimed
  if (!openQuestion && maxWindMs >= 15 && voiceSignals.length > 0) {
    const targetRole = "HSE_OFFICER";
    const targetPersonName = resolveNamedPerson(params.roleDirectory, targetRole, "Site HSE Officer");
    openQuestion = {
      questionId: `Q-${zoneRef}-WIND-CONFLICT`,
      zoneRef,
      discrepancyCode: "WIND_VS_WORK_CONFLICT",
      targetRole,
      targetPersonName,
      question: `Anemometer logged ${round1(maxWindMs)} m/s (>=15 m/s lockout) at ${zoneRef} during reported work. Confirm crane/height PTW suspension and safe stand-down?`,
      expectedEvidence: "Signed PTW suspension acknowledgement",
      sensorValue: `${round1(maxWindMs)} m/s gust`,
      humanValue: "Active work reported in zone",
      variancePct: 100,
    };
  }

  // Check Engineer / SEOR certification with hard Life-Safety Lock on structural zones
  let validEngineerCert = false;
  let lifeSafetyMissingReason: string | null = null;
  for (const cert of certSignals) {
    const role = String(cert.actorRole || "").trim().toUpperCase();
    const hasNabl = Boolean(cert.metrics?.nablCubeRef && String(cert.metrics.nablCubeRef).trim());
    const hasSeorRef = Boolean(cert.metrics?.seorSignoffRef && String(cert.metrics.seorSignoffRef).trim());
    if (isStructural) {
      if (role === "SEOR" && (hasNabl || hasSeorRef)) {
        validEngineerCert = true;
        signalBreakdown.push(`SEOR Structural Certification (${cert.metrics?.nablCubeRef || cert.metrics?.seorSignoffRef})`);
        break;
      } else {
        lifeSafetyMissingReason =
          "LIFE_SAFETY_LOCK: Structural zone requires SEOR certification with NABL cube/core test or SEOR sign-off reference before payment eligibility.";
      }
    } else if (["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE"].includes(role)) {
      validEngineerCert = true;
      signalBreakdown.push(`Engineer Certification (${role})`);
      break;
    }
  }

  // Compute confidence tier & strict payment eligibility
  if (signals.length === 0) {
    return {
      zoneRef,
      isStructural,
      confidenceScore: 0,
      tier: "NO_SIGNAL",
      paymentEligible: false,
      paymentBlockReason: "No telemetry or field signal recorded for this zone.",
      chokePointSignalCount: 0,
      humanSignalCount: 0,
      engineerCertified: false,
      openQuestion: null,
      inferredSlipDays,
      signalBreakdown,
    };
  }

  if (openQuestion) {
    return {
      zoneRef,
      isStructural,
      confidenceScore: 35,
      tier: "CONFLICT_PENDING_QUESTION",
      paymentEligible: false,
      paymentBlockReason: `Signal conflict (${openQuestion.discrepancyCode}): awaiting answer from ${openQuestion.targetPersonName} (${openQuestion.targetRole}).`,
      chokePointSignalCount: chokeSignals.length,
      humanSignalCount: voiceSignals.length + certSignals.length,
      engineerCertified: false,
      openQuestion,
      inferredSlipDays,
      signalBreakdown,
    };
  }

  if (validEngineerCert) {
    const score = chokeSignals.length > 0 && voiceSignals.length > 0 ? 100 : 92;
    return {
      zoneRef,
      isStructural,
      confidenceScore: score,
      tier: "ENGINEER_CERTIFIED",
      paymentEligible: true,
      paymentBlockReason: null,
      chokePointSignalCount: chokeSignals.length,
      humanSignalCount: voiceSignals.length + certSignals.length,
      engineerCertified: true,
      openQuestion: null,
      inferredSlipDays,
      signalBreakdown,
    };
  }

  if (chokeSignals.length > 0 && voiceSignals.length > 0) {
    const uniqueChokeTypes = new Set(chokeSignals.map((s) => s.signalType)).size;
    const score = Math.min(82, 65 + uniqueChokeTypes * 6);
    return {
      zoneRef,
      isStructural,
      confidenceScore: score,
      tier: "CORROBORATED",
      paymentEligible: false,
      paymentBlockReason:
        lifeSafetyMissingReason ||
        "Corroborated field activity cannot unlock RA Bill payment without Engineer/SEOR verification.",
      chokePointSignalCount: chokeSignals.length,
      humanSignalCount: voiceSignals.length + certSignals.length,
      engineerCertified: false,
      openQuestion: null,
      inferredSlipDays,
      signalBreakdown,
    };
  }

  // Only choke-point telemetry (or uncorroborated voice note) -> ACTIVITY_SENSED (hard-capped, never payment-eligible)
  const uniqueTypes = new Set(chokeSignals.map((s) => s.signalType)).size;
  const score = Math.min(52, 25 + uniqueTypes * 10 + (voiceSignals.length > 0 ? 12 : 0));
  return {
    zoneRef,
    isStructural,
    confidenceScore: score,
    tier: "ACTIVITY_SENSED",
    paymentEligible: false,
    paymentBlockReason:
      lifeSafetyMissingReason ||
      "Activity sensed via choke-point telemetry/voice only — activity is not completion or quality.",
    chokePointSignalCount: chokeSignals.length,
    humanSignalCount: voiceSignals.length + certSignals.length,
    engineerCertified: false,
    openQuestion: null,
    inferredSlipDays,
    signalBreakdown,
  };
}

export function computeSelectiveSubcontractReplan(
  baselineTasks: SubcontractScheduleTask[],
  zoneSlips: Array<{ zoneRef: string; slipDays: number }>
): SelectiveReplanResult {
  const slipByZone = new Map<string, number>();
  for (const s of zoneSlips) {
    const z = normalizeZone(s.zoneRef);
    const d = Math.max(0, Math.round(Number(s.slipDays) || 0));
    if (d > 0) slipByZone.set(z, Math.max(slipByZone.get(z) || 0, d));
  }

  const baselineCpm = computeDeterministicCpmAndEvm(baselineTasks, "JSON");
  const adjustedTasks: RawScheduleTask[] = baselineTasks.map((t) => {
    const z = normalizeZone(t.zoneRef || t.code || t.id);
    const slip = slipByZone.get(z) || 0;
    return slip > 0 ? { ...t, durationDays: t.durationDays + slip } : t;
  });
  const revisedCpm = computeDeterministicCpmAndEvm(adjustedTasks, "JSON");

  const baseById = new Map(baselineCpm.tasks.map((t) => [t.id, t]));
  const metaById = new Map(baselineTasks.map((t) => [t.id, t]));

  const affectedSubcontracts: SubcontractReplanDelta[] = [];
  const unaffectedSubcontracts: SubcontractReplanDelta[] = [];

  for (const rev of revisedCpm.tasks) {
    const base = baseById.get(rev.id);
    const meta = metaById.get(rev.id);
    if (!base) continue;

    const zoneRef = normalizeZone(meta?.zoneRef || rev.code || rev.id);
    const deltaStartDays = rev.earlyStart - base.earlyStart;
    const deltaFinishDays = rev.earlyFinish - base.earlyFinish;
    const directSlip = (slipByZone.get(zoneRef) || 0) > 0;
    const shifted = deltaStartDays !== 0 || deltaFinishDays !== 0;

    const row: SubcontractReplanDelta = {
      taskId: rev.id,
      taskCode: rev.code,
      taskName: rev.name,
      zoneRef,
      subcontractorName: meta?.subcontractorName || "General EPC Crew",
      trade: meta?.trade || "Civil / General",
      baselineStartDay: base.earlyStart,
      revisedStartDay: rev.earlyStart,
      baselineFinishDay: base.earlyFinish,
      revisedFinishDay: rev.earlyFinish,
      deltaStartDays,
      deltaFinishDays,
      isCriticalAfter: rev.isCritical,
      cause: directSlip ? "DIRECT_ZONE_SLIP" : shifted ? "DOWNSTREAM_CASCADE" : "UNAFFECTED",
    };

    if (shifted) affectedSubcontracts.push(row);
    else unaffectedSubcontracts.push(row);
  }

  return {
    baselineDurationDays: baselineCpm.dcma.projectDurationDays,
    revisedDurationDays: revisedCpm.dcma.projectDurationDays,
    projectSlipDays: revisedCpm.dcma.projectDurationDays - baselineCpm.dcma.projectDurationDays,
    affectedSubcontracts,
    unaffectedSubcontracts,
  };
}

export function evaluateFieldSignalFusion(input: {
  projectId: string;
  signals: FieldFusionSignal[];
  roleDirectory?: Record<string, string>;
  scheduleTasks?: SubcontractScheduleTask[];
  explicitZoneSlips?: Array<{ zoneRef: string; slipDays: number }>;
  evaluatedAtIso?: string;
}): FieldSignalFusionResult {
  const evaluatedAtIso = input.evaluatedAtIso || new Date().toISOString();
  const byZone = new Map<string, FieldFusionSignal[]>();
  for (const sig of input.signals || []) {
    const z = normalizeZone(sig.zoneRef);
    const list = byZone.get(z) || [];
    list.push(sig);
    byZone.set(z, list);
  }

  const zones: ZoneFusionAssessment[] = Array.from(byZone.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([zoneRef, signals]) =>
      evaluateZoneFusion({ zoneRef, signals, roleDirectory: input.roleDirectory })
    );

  const openQuestions = zones
    .map((z) => z.openQuestion)
    .filter((q): q is SingleDiscrepancyQuestion => q !== null);

  const combinedSlips: Array<{ zoneRef: string; slipDays: number }> = [
    ...(input.explicitZoneSlips || []),
    ...zones
      .filter((z) => z.inferredSlipDays > 0)
      .map((z) => ({ zoneRef: z.zoneRef, slipDays: z.inferredSlipDays })),
  ];

  const replan =
    Array.isArray(input.scheduleTasks) && input.scheduleTasks.length > 0
      ? computeSelectiveSubcontractReplan(input.scheduleTasks, combinedSlips)
      : null;

  const corePayload = {
    engine: "QUADILLAR_SIGNAL_FUSION_V1" as const,
    projectId: input.projectId,
    evaluatedAtIso,
    zones,
    openQuestions,
    replan,
  };

  return {
    ...corePayload,
    fusionDigestSha256: sha256Canonical(corePayload),
  };
}
