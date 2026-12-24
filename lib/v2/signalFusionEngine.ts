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

export interface FusionReversalEvent {
  eventId: string;
  targetSignalId: string;
  action: "REVERSAL" | "REINSTATE";
  recordedAtIso: string;
  reasonCode?: string;
}

export interface FieldFusionSignal {
  signalId: string;
  zoneRef: string;
  signalType: FusionSignalType;
  recordedAtIso: string;
  /** Optional explicit shift bucket (e.g. "2026-12-24-DAY"); defaults to IST (UTC+05:30) date */
  shiftKey?: string;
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
    slipCleared?: boolean;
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
  shiftKey?: string;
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
  deduplicatedSignalCount: number;
  reversedSignalCount: number;
  shiftBucketsEvaluated: string[];
  isolatedShiftConflictKey: string | null;
  supersededConflictCount: number;
  postCertificationConflict: boolean;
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
  cycleDetected: boolean;
  cycleTaskIds: string[];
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

function parseIsoMs(iso: string | undefined): number {
  const ms = Date.parse(String(iso || ""));
  return Number.isFinite(ms) ? ms : 0;
}

const IST_OFFSET_MS = 330 * 60 * 1000;

export function deriveShiftBucketKey(
  recordedAtIso: string | undefined,
  explicitShiftKey?: string
): string {
  const explicit = String(explicitShiftKey || "").trim();
  if (explicit) return explicit.toUpperCase();
  const ms = Date.parse(String(recordedAtIso || ""));
  if (!Number.isFinite(ms)) return "UNKNOWN-SHIFT";
  const ist = new Date(ms + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeEffectiveReversedSignalIds(
  events?: FusionReversalEvent[],
  explicitReversedIds?: string[]
): Set<string> {
  const reversed = new Set<string>();
  for (const id of explicitReversedIds || []) {
    const clean = String(id || "").trim();
    if (clean) reversed.add(clean);
  }
  const ordered = [...(events || [])].sort((a, b) => {
    const dt = parseIsoMs(a.recordedAtIso) - parseIsoMs(b.recordedAtIso);
    if (dt !== 0) return dt;
    return String(a.eventId || "").localeCompare(String(b.eventId || ""));
  });
  for (const ev of ordered) {
    const target = String(ev?.targetSignalId || "").trim();
    if (!target) continue;
    if (ev.action === "REVERSAL") reversed.add(target);
    else if (ev.action === "REINSTATE") reversed.delete(target);
  }
  return reversed;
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

function deduplicateAndSortZoneSignals(
  zoneRef: string,
  rawSignals: FieldFusionSignal[]
): { signals: FieldFusionSignal[]; deduplicatedSignalCount: number } {
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const unique: FieldFusionSignal[] = [];

  for (const sig of rawSignals || []) {
    if (!sig) continue;
    const idKey = String(sig.signalId || "").trim();
    const fp = sha256Canonical({
      zoneRef: normalizeZone(sig.zoneRef || zoneRef),
      signalType: sig.signalType,
      recordedAtIso: String(sig.recordedAtIso || "").trim(),
      deviceId: sig.deviceId ? String(sig.deviceId).trim() : null,
      actorId: sig.actorId ? String(sig.actorId).trim() : null,
      actorRole: sig.actorRole ? String(sig.actorRole).trim().toUpperCase() : null,
      summary: String(sig.summary || "").trim().replace(/\s+/g, " "),
      metrics: sig.metrics || {},
    });

    if ((idKey && seenIds.has(idKey)) || seenFingerprints.has(fp)) {
      continue;
    }
    if (idKey) seenIds.add(idKey);
    seenFingerprints.add(fp);
    unique.push(sig);
  }

  unique.sort((a, b) => {
    const dt = parseIsoMs(a.recordedAtIso) - parseIsoMs(b.recordedAtIso);
    if (dt !== 0) return dt;
    return String(a.signalId || "").localeCompare(String(b.signalId || ""));
  });

  return {
    signals: unique,
    deduplicatedSignalCount: Math.max(0, (rawSignals || []).length - unique.length),
  };
}

function evaluateConflictRules(
  subset: FieldFusionSignal[],
  zoneRef: string,
  roleDirectory?: Record<string, string>,
  zoneHasAnyPlc?: boolean
): { openQuestion: SingleDiscrepancyQuestion | null; conflictCount: number } {
  const byShift = new Map<string, FieldFusionSignal[]>();
  for (const s of subset) {
    const key = deriveShiftBucketKey(s.recordedAtIso, s.shiftKey);
    const list = byShift.get(key) || [];
    list.push(s);
    byShift.set(key, list);
  }

  // Evaluate newest shift first so the freshest unresolved discrepancy surfaces first
  const shiftKeysDesc = Array.from(byShift.keys()).sort((a, b) => b.localeCompare(a));
  const hasPlcAnywhereInZone =
    Boolean(zoneHasAnyPlc) ||
    subset.some((s) => s.signalType === "BATCHING_PLC" || s.signalType === "WEIGHBRIDGE_TICKET");

  const candidates: SingleDiscrepancyQuestion[] = [];

  for (const shiftKey of shiftKeysDesc) {
    const bucket = byShift.get(shiftKey) || [];
    const chokeSignals = bucket.filter((s) => CHOKE_POINT_TYPES.has(s.signalType));
    const voiceSignals = bucket.filter((s) => s.signalType === "FOREMAN_VOICE_DPR");

    const plcSignals = chokeSignals.filter(
      (s) => s.signalType === "BATCHING_PLC" || s.signalType === "WEIGHBRIDGE_TICKET"
    );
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

    // 1A. Shift-isolated Batching PLC / Weighbridge vs Foreman DPR concrete volume mismatch (> 8%)
    if (plcSignals.length > 0 && dprClaimedCum > 0 && plcVolumeCum > 0) {
      const gap = Math.abs(dprClaimedCum - plcVolumeCum);
      const variancePct = round1((gap / Math.max(plcVolumeCum, 1)) * 100);
      if (variancePct > 8) {
        const targetRole = "SITE_ENGINEER";
        const targetPersonName = resolveNamedPerson(roleDirectory, targetRole, "Assigned Site Engineer");
        candidates.push({
          questionId: `Q-${zoneRef}-PLC-GAP`,
          zoneRef,
          discrepancyCode: "PLC_VS_DPR_VOLUME_GAP",
          targetRole,
          targetPersonName,
          question: `Batching PLC/Weighbridge logged ${round1(plcVolumeCum)} cum at ${zoneRef} (shift ${shiftKey}), while Foreman DPR claims ${round1(dprClaimedCum)} cum (${variancePct}% gap). Upload missing TM challan or correct DPR qty?`,
          expectedEvidence: "Signed Transit Mixer challan photo or corrected DPR measurement",
          sensorValue: `${round1(plcVolumeCum)} cum (PLC/Weighbridge)`,
          humanValue: `${round1(dprClaimedCum)} cum (Foreman DPR)`,
          variancePct,
          shiftKey,
        });
      }
    } else if (dprClaimedCum > 0 && plcVolumeCum === 0 && hasPlcAnywhereInZone) {
      // 1B. Cross-shift bleed guard: prior-day PLC volume cannot corroborate a newer shift's DPR with 0 shift PLC
      const targetRole = "SITE_ENGINEER";
      const targetPersonName = resolveNamedPerson(roleDirectory, targetRole, "Assigned Site Engineer");
      candidates.push({
        questionId: `Q-${zoneRef}-PLC-GAP`,
        zoneRef,
        discrepancyCode: "PLC_VS_DPR_VOLUME_GAP",
        targetRole,
        targetPersonName,
        question: `Batching PLC/Weighbridge logged 0 cum at ${zoneRef} in shift ${shiftKey}, while Foreman DPR claims ${round1(dprClaimedCum)} cum (100% unbacked by this shift's PLC). Upload shift TM challan or correct DPR?`,
        expectedEvidence: "Shift-matched Transit Mixer challan photo or corrected DPR measurement",
        sensorValue: `0 cum (PLC/Weighbridge in shift ${shiftKey})`,
        humanValue: `${round1(dprClaimedCum)} cum (Foreman DPR)`,
        variancePct: 100,
        shiftKey,
      });
    }

    // 2. Claimed blockwork/masonry/material-heavy finish with zero hoist trips in shift
    if (
      dprClaimsComplete &&
      /\b(BRICK|BLOCK|MASONRY|TILE|PLASTER|WALL)\b/i.test(dprText) &&
      hoistSignals.length > 0 &&
      hoistTrips === 0
    ) {
      const targetRole = "STORE_LOGISTICS_INCHARGE";
      const targetPersonName = resolveNamedPerson(roleDirectory, targetRole, "Floor Logistics Supervisor");
      candidates.push({
        questionId: `Q-${zoneRef}-HOIST-GAP`,
        zoneRef,
        discrepancyCode: "HOIST_VS_CLAIMED_WORK_GAP",
        targetRole,
        targetPersonName,
        question: `Foreman marked ${zoneRef} masonry complete (shift ${shiftKey}), but Material Hoist recorded 0 brick/block trips to this zone. Was material pre-staged earlier or logged under another hoist?`,
        expectedEvidence: "Pre-staging transfer slip or photo of completed wall front",
        sensorValue: "0 hoist trips",
        humanValue: "Masonry/wall marked complete",
        variancePct: 100,
        shiftKey,
      });
    }

    // 3. Concrete pour / cutting claimed while equipment power clamp stayed idle (0A) in shift
    if (dprClaimedCum > 0 && powerSignals.length > 0 && maxPowerAmps < 1) {
      const targetRole = "MEP_PLANT_ENGINEER";
      const targetPersonName = resolveNamedPerson(roleDirectory, targetRole, "Plant & Machinery Engineer");
      candidates.push({
        questionId: `Q-${zoneRef}-POWER-GAP`,
        zoneRef,
        discrepancyCode: "POWER_VS_POUR_ACTIVITY_GAP",
        targetRole,
        targetPersonName,
        question: `Foreman logged ${round1(dprClaimedCum)} cum pour at ${zoneRef} (shift ${shiftKey}), but mixer/pump power clamp read ${round1(maxPowerAmps)}A. Was an external RMC boom pump used or is the clamp disconnected?`,
        expectedEvidence: "RMC boom-pump log or power-clamp photo",
        sensorValue: `${round1(maxPowerAmps)}A active draw`,
        humanValue: `${round1(dprClaimedCum)} cum pour logged`,
        variancePct: 100,
        shiftKey,
      });
    }

    // 4. High wind lockout while crane/exterior work claimed in shift
    if (maxWindMs >= 15 && voiceSignals.length > 0) {
      const targetRole = "HSE_OFFICER";
      const targetPersonName = resolveNamedPerson(roleDirectory, targetRole, "Site HSE Officer");
      candidates.push({
        questionId: `Q-${zoneRef}-WIND-CONFLICT`,
        zoneRef,
        discrepancyCode: "WIND_VS_WORK_CONFLICT",
        targetRole,
        targetPersonName,
        question: `Anemometer logged ${round1(maxWindMs)} m/s (>=15 m/s lockout) at ${zoneRef} during reported work (shift ${shiftKey}). Confirm crane/height PTW suspension and safe stand-down?`,
        expectedEvidence: "Signed PTW suspension acknowledgement",
        sensorValue: `${round1(maxWindMs)} m/s gust`,
        humanValue: "Active work reported in zone",
        variancePct: 100,
        shiftKey,
      });
    }
  }

  return {
    openQuestion: candidates[0] || null,
    conflictCount: candidates.length,
  };
}

function postSignalsParticipateInCode(
  postSignals: FieldFusionSignal[],
  code: SingleDiscrepancyQuestion["discrepancyCode"]
): boolean {
  const types = new Set(postSignals.map((s) => s.signalType));
  if (code === "PLC_VS_DPR_VOLUME_GAP") {
    return types.has("BATCHING_PLC") || types.has("WEIGHBRIDGE_TICKET") || types.has("FOREMAN_VOICE_DPR");
  }
  if (code === "HOIST_VS_CLAIMED_WORK_GAP") {
    return types.has("HOIST_TRIP") || types.has("FOREMAN_VOICE_DPR");
  }
  if (code === "POWER_VS_POUR_ACTIVITY_GAP") {
    return types.has("POWER_CLAMP") || types.has("FOREMAN_VOICE_DPR");
  }
  return types.has("ANEMOMETER_WIND") || types.has("FOREMAN_VOICE_DPR");
}

export function evaluateZoneFusion(params: {
  zoneRef: string;
  signals: FieldFusionSignal[];
  roleDirectory?: Record<string, string>;
  reversedSignalIds?: string[];
  reversalEvents?: FusionReversalEvent[];
}): ZoneFusionAssessment {
  const zoneRef = normalizeZone(params.zoneRef);
  const effectiveReversed = computeEffectiveReversedSignalIds(
    params.reversalEvents,
    params.reversedSignalIds
  );
  const matchedReversedIds = new Set<string>();
  const activeRawSignals = (params.signals || []).filter((s) => {
    const id = String(s?.signalId || "").trim();
    if (id && effectiveReversed.has(id)) {
      matchedReversedIds.add(id);
      return false;
    }
    return true;
  });
  const reversedSignalCount = matchedReversedIds.size;

  const { signals, deduplicatedSignalCount } = deduplicateAndSortZoneSignals(
    zoneRef,
    activeRawSignals
  );
  const shiftBucketsEvaluated = Array.from(
    new Set(signals.map((s) => deriveShiftBucketKey(s.recordedAtIso, s.shiftKey)))
  ).sort();

  const chokeSignals = signals.filter((s) => CHOKE_POINT_TYPES.has(s.signalType));
  const voiceSignals = signals.filter((s) => s.signalType === "FOREMAN_VOICE_DPR");
  const certSignals = signals.filter((s) => s.signalType === "ENGINEER_CERTIFICATION");

  const isStructural =
    signals.some((s) => Boolean(s.metrics?.isStructural)) ||
    /\b(D-WALL|SLAB|COLUMN|GIRDER|BEAM|PILE|RAFT|M[3-9]0|STRUCTURAL)\b/i.test(
      `${zoneRef} ${signals.map((s) => s.summary).join(" ")}`
    );

  const signalBreakdown: string[] = [];
  if (reversedSignalCount > 0) {
    signalBreakdown.push(`Reverse-ripple: ${reversedSignalCount} reversed signal(s) unwound`);
  }
  if (deduplicatedSignalCount > 0) {
    signalBreakdown.push(`Replay-deduplicated: ${deduplicatedSignalCount} duplicate signal(s) dropped`);
  }

  // Chronological slip tracking: newer slipCleared clears older reported slips
  let inferredSlipDays = 0;
  for (const s of signals) {
    if (s.metrics?.slipCleared) {
      inferredSlipDays = 0;
    }
    const reported = Math.max(0, Number(s.metrics?.slipDaysReported) || 0);
    if (reported > 0) {
      inferredSlipDays = Math.max(inferredSlipDays, reported);
    }
  }

  if (chokeSignals.length > 0) {
    signalBreakdown.push(
      `Choke-points: ${chokeSignals.map((s) => s.signalType).join(", ")}`
    );
  }
  if (voiceSignals.length > 0) {
    signalBreakdown.push(`Foreman Voice/DPR: ${voiceSignals.length} entry(s)`);
  }

  // Check Engineer / SEOR certification with hard Life-Safety Lock on structural zones
  let validEngineerCert = false;
  let latestValidCertMs: number | null = null;
  let lifeSafetyMissingReason: string | null = null;
  for (const cert of certSignals) {
    const role = String(cert.actorRole || "").trim().toUpperCase();
    const hasNabl = Boolean(cert.metrics?.nablCubeRef && String(cert.metrics.nablCubeRef).trim());
    const hasSeorRef = Boolean(cert.metrics?.seorSignoffRef && String(cert.metrics.seorSignoffRef).trim());
    const certMs = parseIsoMs(cert.recordedAtIso);
    if (isStructural) {
      if (role === "SEOR" && (hasNabl || hasSeorRef)) {
        validEngineerCert = true;
        latestValidCertMs = latestValidCertMs === null ? certMs : Math.max(latestValidCertMs, certMs);
        signalBreakdown.push(
          `SEOR Structural Certification (${cert.metrics?.nablCubeRef || cert.metrics?.seorSignoffRef})`
        );
      } else {
        lifeSafetyMissingReason =
          "LIFE_SAFETY_LOCK: Structural zone requires SEOR certification with NABL cube/core test or SEOR sign-off reference before payment eligibility.";
      }
    } else if (["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE"].includes(role)) {
      validEngineerCert = true;
      latestValidCertMs = latestValidCertMs === null ? certMs : Math.max(latestValidCertMs, certMs);
      signalBreakdown.push(`Engineer Certification (${role})`);
    }
  }

  // Temporal Discrepancy Router:
  // - Delayed offline conflicts recorded BEFORE a valid certification are superseded.
  // - New conflicts recorded AFTER certification invalidate the stale cert and re-lock payment.
  let openQuestion: SingleDiscrepancyQuestion | null = null;
  let supersededConflictCount = 0;
  let postCertificationConflict = false;

  const zoneHasAnyPlc = signals.some(
    (s) => s.signalType === "BATCHING_PLC" || s.signalType === "WEIGHBRIDGE_TICKET"
  );

  if (validEngineerCert && latestValidCertMs !== null) {
    const nonCertSignals = signals.filter((s) => s.signalType !== "ENGINEER_CERTIFICATION");
    const preCertSignals = nonCertSignals.filter((s) => parseIsoMs(s.recordedAtIso) <= latestValidCertMs!);
    const postCertSignals = nonCertSignals.filter((s) => parseIsoMs(s.recordedAtIso) > latestValidCertMs!);

    const preResult = evaluateConflictRules(preCertSignals, zoneRef, params.roleDirectory, zoneHasAnyPlc);
    supersededConflictCount = preResult.conflictCount;
    if (supersededConflictCount > 0) {
      signalBreakdown.push(
        `Temporal superseding: ${supersededConflictCount} pre-certification conflict(s) cleared by newer certification`
      );
    }

    const postResult = evaluateConflictRules(postCertSignals, zoneRef, params.roleDirectory, zoneHasAnyPlc);
    if (postResult.openQuestion) {
      openQuestion = postResult.openQuestion;
      postCertificationConflict = true;
      validEngineerCert = false;
    } else if (postCertSignals.length > 0 && preResult.conflictCount === 0) {
      const combinedResult = evaluateConflictRules(nonCertSignals, zoneRef, params.roleDirectory, zoneHasAnyPlc);
      if (
        combinedResult.openQuestion &&
        postSignalsParticipateInCode(postCertSignals, combinedResult.openQuestion.discrepancyCode)
      ) {
        openQuestion = combinedResult.openQuestion;
        postCertificationConflict = true;
        validEngineerCert = false;
      }
    }
  } else {
    const res = evaluateConflictRules(signals, zoneRef, params.roleDirectory, zoneHasAnyPlc);
    openQuestion = res.openQuestion;
  }

  const isolatedShiftConflictKey = openQuestion?.shiftKey || null;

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
      deduplicatedSignalCount,
      reversedSignalCount,
      shiftBucketsEvaluated,
      isolatedShiftConflictKey,
      supersededConflictCount: 0,
      postCertificationConflict: false,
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
      paymentBlockReason: postCertificationConflict
        ? `Post-certification signal conflict (${openQuestion.discrepancyCode}) invalidated prior certification: awaiting answer from ${openQuestion.targetPersonName} (${openQuestion.targetRole}).`
        : `Signal conflict (${openQuestion.discrepancyCode}): awaiting answer from ${openQuestion.targetPersonName} (${openQuestion.targetRole}).`,
      chokePointSignalCount: chokeSignals.length,
      humanSignalCount: voiceSignals.length + certSignals.length,
      deduplicatedSignalCount,
      reversedSignalCount,
      shiftBucketsEvaluated,
      isolatedShiftConflictKey,
      supersededConflictCount,
      postCertificationConflict,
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
      deduplicatedSignalCount,
      reversedSignalCount,
      shiftBucketsEvaluated,
      isolatedShiftConflictKey,
      supersededConflictCount,
      postCertificationConflict: false,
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
      deduplicatedSignalCount,
      reversedSignalCount,
      shiftBucketsEvaluated,
      isolatedShiftConflictKey,
      supersededConflictCount,
      postCertificationConflict: false,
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
      "Activity sensed via choke-point telemetry/voice only \u2014 activity is not completion or quality.",
    chokePointSignalCount: chokeSignals.length,
    humanSignalCount: voiceSignals.length + certSignals.length,
    deduplicatedSignalCount,
    reversedSignalCount,
    shiftBucketsEvaluated,
    isolatedShiftConflictKey,
    supersededConflictCount,
    postCertificationConflict: false,
    engineerCertified: false,
    openQuestion: null,
    inferredSlipDays,
    signalBreakdown,
  };
}

export function detectSubcontractCycle(tasks: SubcontractScheduleTask[]): {
  hasCycle: boolean;
  cycleTaskIds: string[];
} {
  const idSet = new Set<string>();
  const inDegree = new Map<string, number>();
  const outAdj = new Map<string, Set<string>>();
  const inAdj = new Map<string, Set<string>>();

  for (const t of tasks || []) {
    if (!t || !t.id) continue;
    idSet.add(t.id);
    inDegree.set(t.id, 0);
    outAdj.set(t.id, new Set());
    inAdj.set(t.id, new Set());
  }

  for (const t of tasks || []) {
    if (!t || !t.id) continue;
    for (const p of t.predecessors || []) {
      const pid = String(p?.predId || "").trim();
      if (!pid || !idSet.has(pid)) continue;
      if (!outAdj.get(pid)!.has(t.id)) {
        outAdj.get(pid)!.add(t.id);
        inAdj.get(t.id)!.add(pid);
        inDegree.set(t.id, (inDegree.get(t.id) || 0) + 1);
      }
    }
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const visited = new Set<string>();
  while (queue.length > 0) {
    const cur = queue.shift()!;
    visited.add(cur);
    for (const nxt of outAdj.get(cur) || []) {
      const nd = (inDegree.get(nxt) || 0) - 1;
      inDegree.set(nxt, nd);
      if (nd === 0) queue.push(nxt);
    }
  }

  if (visited.size === idSet.size) {
    return { hasCycle: false, cycleTaskIds: [] };
  }

  // Prune pure downstream tails outside actual cycle(s)
  const remaining = new Set<string>(Array.from(idSet).filter((id) => !visited.has(id)));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of Array.from(remaining)) {
      const hasRemainingOut = Array.from(outAdj.get(id) || []).some((n) => remaining.has(n));
      if (!hasRemainingOut) {
        remaining.delete(id);
        changed = true;
      }
    }
  }

  const cycleTaskIds = Array.from(remaining.size > 0 ? remaining : Array.from(idSet).filter((id) => !visited.has(id))).sort();
  return { hasCycle: true, cycleTaskIds };
}

export function computeSelectiveSubcontractReplan(
  baselineTasks: SubcontractScheduleTask[],
  zoneSlips: Array<{ zoneRef: string; slipDays: number }>
): SelectiveReplanResult {
  const cycle = detectSubcontractCycle(baselineTasks);
  if (cycle.hasCycle) {
    return {
      baselineDurationDays: 0,
      revisedDurationDays: 0,
      projectSlipDays: 0,
      affectedSubcontracts: [],
      unaffectedSubcontracts: [],
      cycleDetected: true,
      cycleTaskIds: cycle.cycleTaskIds,
    };
  }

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
    cycleDetected: false,
    cycleTaskIds: [],
  };
}

export function evaluateFieldSignalFusion(input: {
  projectId: string;
  signals: FieldFusionSignal[];
  roleDirectory?: Record<string, string>;
  reversedSignalIds?: string[];
  reversalEvents?: FusionReversalEvent[];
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
      evaluateZoneFusion({
        zoneRef,
        signals,
        roleDirectory: input.roleDirectory,
        reversedSignalIds: input.reversedSignalIds,
        reversalEvents: input.reversalEvents,
      })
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
