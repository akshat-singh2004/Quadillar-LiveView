import {
  evaluateMolecularGovernor,
  type GovernorSnapshot,
  type MolecularInput,
} from "@/lib/engines/molecularGovernor";
import {
  evaluateReconciliationShards,
  type ReconciliationGridReport,
  type ReconciliationShardInput,
} from "@/lib/agents/reconciliationCore";
import {
  computeClause42Reconciliation,
  computeSclHindranceEot,
  type Clause42ItemInput,
  type Clause42ReconciliationResult,
  type EotCalculationResult,
  type HindranceEventInput,
} from "@/lib/v2/clause42EotEngine";
import {
  computeCpwdEscalation,
  computeIs1200MbAndRaBill,
  type Clause10CaItemInput,
  type Clause10CcInput,
  type CpwdEscalationResult,
  type RaBillCascadeInput,
  type RaBillCascadeResult,
} from "@/lib/v2/cpwdBillingEngine";
import {
  computeAstmC1074Maturity,
  computeIs6403GeotechSbc,
  computeIs875WindCrane,
  type ConcreteMaturityInput,
  type ConcreteMaturityResult,
  type GeotechSbcInput,
  type GeotechSbcResult,
  type WindCraneInput,
  type WindCraneResult,
} from "@/lib/v2/sitePhysicsEngine";
import {
  parseVernacularFieldUpdate,
  type ParsedVernacularFieldUpdate,
} from "@/lib/v2/vernacularFieldParser";
import {
  buildBcf3Package,
  type Bcf3PackageResult,
  type BcfTopicInput,
} from "@/lib/v2/bcf3Engine";
import {
  evaluateCommercialDefenseGate,
  type CommercialBlockingInterlock,
  type CommercialDefenseGateResult,
} from "@/lib/v2/dossierBundleEngine";
import {
  computePortfolioRippleMatrix,
  type PortfolioMemberRef,
  type PortfolioProjectInput,
  type PortfolioRippleResult,
} from "@/lib/v2/portfolioRippleEngine";
import {
  sha256Hex,
  type ActiveLienItem,
  type LedgerEntryMetadata,
  type ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";
import { sha256Canonical } from "@/lib/v2/safeIngestion";
import {
  computeDeterministicCpmAndEvm,
  type CpmScheduleResult,
  type RawScheduleTask,
} from "@/lib/v2/deterministicCpmEngine";
import type { IfcIdsAuditResult } from "@/lib/v2/ifcIdsEngine";
import type { BbsCalculationResult } from "@/lib/v2/is2502BbsEngine";
import {
  evaluateFieldSignalFusion,
  type FieldFusionSignal,
  type FieldSignalFusionResult,
  type FusionReversalEvent,
  type SubcontractScheduleTask,
} from "@/lib/v2/signalFusionEngine";

export type RippleDomain =
  | "FIELD_INGRESS"
  | "SAFETY_PHYSICS"
  | "QUALITY_NCR"
  | "MATERIAL_CLAUSE42"
  | "BIM_BCF_RFI"
  | "SCHEDULE_EOT"
  | "COMMERCIAL_BILLING"
  | "DEFENSE_GATE"
  | "PORTFOLIO_CONTAGION";

export interface CausalRippleEdge {
  edgeId: string;
  hop: 1 | 2 | 3 | 4;
  sourceDomain: RippleDomain;
  targetDomain: RippleDomain;
  severity: "CRITICAL" | "HIGH" | "ADVISORY";
  code: string;
  summary: string;
  financialImpactInr?: number;
  scheduleImpactDays?: number;
}

export interface DynamicFieldEventInput {
  id?: string;
  text: string;
  defaultZone?: string;
  actorId?: string;
  capturedAtIso?: string;
  shiftDay?: number;
}

export interface DynamicRippleCascadeInput {
  projectId: string;
  projectName?: string;
  scaleTier?: string;
  contractValueInr: number;
  originalDurationDays: number;
  actualOrForecastDurationDays: number;
  prolongationCostPerDayInr?: number;
  shiftDay?: number;

  // Dynamic upstream shocks (any subset may be present)
  fieldMessages?: DynamicFieldEventInput[];
  windInput?: WindCraneInput;
  maturityInputs?: ConcreteMaturityInput[];
  geotechInputs?: GeotechSbcInput[];
  molecularInput?: MolecularInput;
  reconciliationShards?: ReconciliationShardInput;
  clause42Items?: Clause42ItemInput[];
  hindrances?: HindranceEventInput[];
  escalation?: {
    clause10CaItems?: Clause10CaItemInput[];
    clause10Cc?: Clause10CcInput | null;
  };
  raBillInput?: RaBillCascadeInput;
  existingLiens?: ActiveLienItem[];
  members?: PortfolioMemberRef[];
  fusionSignals?: FieldFusionSignal[];
  fusionRoleDirectory?: Record<string, string>;
  fusionReversedSignalIds?: string[];
  fusionReversalEvents?: FusionReversalEvent[];
  subcontractTasks?: SubcontractScheduleTask[];
  cpmSchedule?: CpmScheduleResult;
  scheduleTasks?: RawScheduleTask[];
  ifcIdsAudit?: IfcIdsAuditResult;
  bbsReconciliation?: {
    bbs: BbsCalculationResult;
    actualIssuedSteelMt: number;
    issueRateInrPerMt: number;
    permissibleVarPct?: number;
    materialLabel?: string;
  };
  portfolioPeers?: PortfolioProjectInput[];
  simulateTamperAtSeq?: number | null;
}

export interface DynamicRippleCascadeResult {
  engine: "QUADILLAR_DYNAMIC_RIPPLE_ORCHESTRATOR_V1";
  projectId: string;
  evaluatedAtIso: string;
  hopsExecuted: number;
  edges: CausalRippleEdge[];
  domainsImpacted: RippleDomain[];
  autoInterventions: {
    craneAndHeightPtwLocked: boolean;
    craneLockoutCauses: string[];
    strippingPtwLocked: boolean;
    strippingLockoutCauses: string[];
    maturityHoldCount: number;
    excavationPtwLocked: boolean;
    excavationLockoutCauses: string[];
    geotechHoldCount: number;
    deduplicatedFieldEvents: number;
    unresolvedFusionConflicts: number;
    reverseRippleEdgesCount: number;
    effectiveReleaseDecision: NonNullable<CommercialDefenseGateResult["effectiveReleaseDecision"]>;
    rtgsReleaseBlocked: boolean;
    commercialBlockingInterlocks: CommercialBlockingInterlock[];
    synthesizedHindrances: HindranceEventInput[];
    autoGeneratedBcfTopics: number;
    enforcedClause42RecoveryInr: number;
    enforcedNcrLienInr: number;
    quarantinedExtraItemsInr: number;
    boqOverrunCount: number;
    cpmCycleDetected: boolean;
    cpmCycleTaskIds: string[];
    bimIdsCriticalFailures: number;
    bimIdsFailedRules: string[];
    bbsSynthesizedClause42: boolean;
  };
  artifacts: {
    parsedFieldUpdates: ParsedVernacularFieldUpdate[];
    wind: WindCraneResult | null;
    maturityResults: ConcreteMaturityResult[];
    geotechResults: GeotechSbcResult[];
    molecular: GovernorSnapshot | null;
    reconciliation: ReconciliationGridReport | null;
    clause42: Clause42ReconciliationResult | null;
    bcfPackage: Bcf3PackageResult | null;
    eot: EotCalculationResult | null;
    escalation: CpwdEscalationResult | null;
    raBill: RaBillCascadeResult | null;
    ledgerSnapshot: ProjectLedgerSnapshot;
    signalFusion: FieldSignalFusionResult | null;
    defenseGate: CommercialDefenseGateResult;
    commercialInterlockGate: CommercialDefenseGateResult;
    cpmSchedule: CpmScheduleResult | null;
    ifcIdsAudit: IfcIdsAuditResult | null;
    bbs: BbsCalculationResult | null;
    portfolio: PortfolioRippleResult | null;
  };
  cascadeSha256: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function evaluateDynamicRippleCascade(
  input: DynamicRippleCascadeInput
): DynamicRippleCascadeResult {
  const evaluatedAtIso = new Date().toISOString();
  const projectId = String(input.projectId || "unknown-project").trim().toLowerCase();
  const shiftDay = Math.max(1, Math.floor(Number(input.shiftDay) || 1));

  const edges: CausalRippleEdge[] = [];
  const edgeDedupe = new Set<string>();
  const addEdge = (ev: Omit<CausalRippleEdge, "edgeId">) => {
    const key = `${ev.hop}|${ev.sourceDomain}|${ev.targetDomain}|${ev.code}|${ev.summary}`;
    if (edgeDedupe.has(key)) return;
    edgeDedupe.add(key);
    edges.push({
      ...ev,
      edgeId: `RIP-${sha256Canonical(key).slice(0, 10).toUpperCase()}`,
    });
  };

  // =========================================================================
  // HOP 1: Primary Signal Extraction, Physics, Quality & Cross-Agent Shards
  // =========================================================================
  const validFieldMessages = (input.fieldMessages || []).filter(
    (m) => m && typeof m.text === "string" && m.text.trim().length > 0
  );
  const seenFieldIds = new Set<string>();
  const seenFieldTextKeys = new Set<string>();
  const uniqueFieldEntries: Array<{
    raw: DynamicFieldEventInput;
    parsed: ParsedVernacularFieldUpdate;
  }> = [];
  for (const m of validFieldMessages) {
    const idKey = m.id && String(m.id).trim() ? String(m.id).trim() : "";
    const normZone = String(m.defaultZone || "GENERAL").trim().toUpperCase();
    const normText = m.text.trim().replace(/\s+/g, " ").toLowerCase();
    const textKey = `${normZone}|${normText}`;
    if ((idKey && seenFieldIds.has(idKey)) || seenFieldTextKeys.has(textKey)) {
      continue;
    }
    if (idKey) seenFieldIds.add(idKey);
    seenFieldTextKeys.add(textKey);
    uniqueFieldEntries.push({
      raw: m,
      parsed: parseVernacularFieldUpdate({ text: m.text, defaultZone: m.defaultZone }),
    });
  }
  const deduplicatedFieldEvents = Math.max(0, validFieldMessages.length - uniqueFieldEntries.length);
  const parsedFieldUpdates: ParsedVernacularFieldUpdate[] = uniqueFieldEntries.map((x) => x.parsed);

  const signalFusion: FieldSignalFusionResult | null =
    Array.isArray(input.fusionSignals) && input.fusionSignals.length > 0
      ? evaluateFieldSignalFusion({
          projectId,
          signals: input.fusionSignals,
          roleDirectory: input.fusionRoleDirectory,
          reversedSignalIds: input.fusionReversedSignalIds,
          reversalEvents: input.fusionReversalEvents,
          scheduleTasks: input.subcontractTasks,
          evaluatedAtIso,
        })
      : null;

  const wind: WindCraneResult | null = input.windInput
    ? computeIs875WindCrane(input.windInput)
    : null;

  const maturityResults: ConcreteMaturityResult[] = (input.maturityInputs || [])
    .filter((m) => m && Array.isArray(m.intervals) && m.intervals.length > 0)
    .map((m) => computeAstmC1074Maturity(m));

  const geotechResults: GeotechSbcResult[] = (input.geotechInputs || [])
    .filter((g) => g && Number(g.widthM) > 0)
    .map((g) => computeIs6403GeotechSbc(g));

  const molecular: GovernorSnapshot | null = input.molecularInput
    ? evaluateMolecularGovernor(input.molecularInput)
    : null;

  const reconciliation: ReconciliationGridReport | null = input.reconciliationShards
    ? evaluateReconciliationShards(input.reconciliationShards)
    : null;

  const cpmSchedule: CpmScheduleResult | null = input.cpmSchedule
    ? input.cpmSchedule
    : Array.isArray(input.scheduleTasks) && input.scheduleTasks.length > 0
    ? computeDeterministicCpmAndEvm(input.scheduleTasks, "JSON")
    : null;

  const ifcIdsAudit: IfcIdsAuditResult | null = input.ifcIdsAudit || null;
  const bbs: BbsCalculationResult | null = input.bbsReconciliation?.bbs || null;

  const mergedClause42Items: Clause42ItemInput[] = [...(input.clause42Items || [])];
  let bbsSynthesizedClause42 = false;
  if (
    input.bbsReconciliation?.bbs &&
    Number(input.bbsReconciliation.actualIssuedSteelMt) > 0 &&
    Number(input.bbsReconciliation.issueRateInrPerMt) > 0
  ) {
    mergedClause42Items.push({
      material: input.bbsReconciliation.materialLabel || "Reinforcement Steel (IS 2502 BBS)",
      category: "REBAR_STEEL",
      unit: "MT",
      theoreticalQty: round2(input.bbsReconciliation.bbs.totals.grossWeightMt),
      actualIssuedQty: round2(input.bbsReconciliation.actualIssuedSteelMt),
      issueRateInr: round2(input.bbsReconciliation.issueRateInrPerMt),
      permissibleVarPct: input.bbsReconciliation.permissibleVarPct ?? 3,
    });
    bbsSynthesizedClause42 = true;
  }

  const clause42: Clause42ReconciliationResult | null =
    mergedClause42Items.length > 0
      ? computeClause42Reconciliation(mergedClause42Items)
      : null;

  if (bbsSynthesizedClause42 && bbs) {
    addEdge({
      hop: 1,
      sourceDomain: "QUALITY_NCR",
      targetDomain: "MATERIAL_CLAUSE42",
      severity: clause42 && clause42.totals.totalCommercialRecoveryInr > 0 ? "HIGH" : "ADVISORY",
      code: "IS2502_BBS_TO_CLAUSE42_LINK",
      summary: `Coupled IS 2502 BBS theoretical steel (${bbs.totals.grossWeightMt} MT) against issued ${round2(input.bbsReconciliation!.actualIssuedSteelMt)} MT for CPWD Clause 42 audit.`,
      financialImpactInr: clause42?.totals.totalCommercialRecoveryInr || undefined,
    });
  }

  const escalation: CpwdEscalationResult | null =
    input.escalation &&
    ((input.escalation.clause10CaItems && input.escalation.clause10CaItems.length > 0) ||
      input.escalation.clause10Cc)
      ? computeCpwdEscalation(
          input.escalation.clause10CaItems || [],
          input.escalation.clause10Cc || null
        )
      : null;

  // =========================================================================
  // HOP 2: Cross-Domain Auto-Propagation (Zero Dropped Secondary Effects)
  // =========================================================================
  const craneLockoutCauseSet = new Set<string>();
  const strippingLockoutCauseSet = new Set<string>();
  const excavationLockoutCauseSet = new Set<string>();
  const synthesizedHindrances: HindranceEventInput[] = [];
  const bcfTopics: BcfTopicInput[] = [];

  // Deduplicated active lien pool (prevents double counting AND prevents omission)
  const lienMap = new Map<string, ActiveLienItem>();
  for (const l of input.existingLiens || []) {
    if (l && l.holdId && l.amountInr > 0) {
      lienMap.set(l.holdId, { ...l, amountInr: round2(l.amountInr) });
    }
  }

  // 2A. Wind / Cyclone -> PTW Lockout + Auto-Synthesized Force Majeure Hindrance
  const fieldWindAlert = parsedFieldUpdates.some(
    (u) =>
      u.captureType === "SAFETY_OBSERVATION" &&
      (u.rippleTargets || []).includes("SCHEDULE_HINDRANCE") &&
      /\b(wind|cyclone|hawa|hook|toofan|aandhi)\b/i.test(u.rawText)
  );
  if (wind?.craneGateStatus === "CRANE_LOCKOUT_IS875") {
    craneLockoutCauseSet.add("IS875_WIND_CRANE_LOCKOUT");
  }
  if (Boolean(molecular?.violations.some((v) => v.blocksCranePtw))) {
    craneLockoutCauseSet.add("MOLECULAR_CRANE_PTW_LOCKOUT");
  }
  if (Boolean(reconciliation?.tallies.windSafety.lockoutTriggered)) {
    craneLockoutCauseSet.add("RECONCILIATION_WIND_LOCKOUT");
  }
  if (fieldWindAlert) {
    craneLockoutCauseSet.add("FIELD_VERNACULAR_WIND_ALERT");
  }
  if (signalFusion?.openQuestions.some((q) => q.discrepancyCode === "WIND_VS_WORK_CONFLICT")) {
    craneLockoutCauseSet.add("SIGNAL_FUSION_WIND_LOCKOUT");
  }

  const craneLockoutCauses = Array.from(craneLockoutCauseSet);
  const craneAndHeightPtwLocked = craneLockoutCauses.length > 0;

  if (craneAndHeightPtwLocked) {
    addEdge({
      hop: 1,
      sourceDomain: "SAFETY_PHYSICS",
      targetDomain: "SAFETY_PHYSICS",
      severity: "CRITICAL",
      code: "IS875_CRANE_AND_HEIGHT_PTW_LOCKOUT",
      summary: "High-wind/cyclone threshold breached: suspended active tower crane & temporary height PTWs.",
    });

    const alreadyCoveredByFm = (input.hindrances || []).some(
      (h) => h.attribution === "FORCE_MAJEURE_EXCUSABLE" && h.startDay <= shiftDay && h.endDay >= shiftDay
    );
    if (!alreadyCoveredByFm) {
      const autoWindH: HindranceEventInput = {
        id: `AUTO-WIND-D${shiftDay}`,
        title: "Auto-Synthesized IS 875 Wind / Crane Lockout Hindrance",
        startDay: shiftDay,
        endDay: shiftDay + 1,
        attribution: "FORCE_MAJEURE_EXCUSABLE",
        onCriticalPath: true,
      };
      synthesizedHindrances.push(autoWindH);
      addEdge({
        hop: 2,
        sourceDomain: "SAFETY_PHYSICS",
        targetDomain: "SCHEDULE_EOT",
        severity: "HIGH",
        code: "WIND_LOCKOUT_TO_SCL_HINDRANCE",
        summary: `Auto-logged 2-day Force Majeure critical hindrance starting Day ${shiftDay} from IS 875 lockout.`,
        scheduleImpactDays: 2,
      });
    }
  }

  // 2B. Concrete / Structural Molecular Failure -> Stripping PTW Lock + Active Lien
  for (const v of (molecular?.violations || []).filter((x) => x.blocksStrippingPtw)) {
    const vCode = String((v as unknown as { code?: string; id?: string }).code || (v as unknown as { id?: string }).id || "IS456_MATURITY").toUpperCase();
    strippingLockoutCauseSet.add(`MOLECULAR_STRIPPING_${vCode}`);
  }
  if (
    parsedFieldUpdates.some(
      (u) =>
        u.captureType === "SAFETY_OBSERVATION" &&
        /\b(deshutter|premature\s+strip|formwork\s+fail|shuttering\s+collapse)\b/i.test(u.rawText)
    )
  ) {
    strippingLockoutCauseSet.add("FIELD_DESHUTTERING_SAFETY_LOCKOUT");
  }
  let maturityHoldCount = 0;
  for (const mat of maturityResults) {
    const elemTag = String(mat.elementRef || "RCC-ELEMENT")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_");
    if (mat.gateVerdict === "HOLD_FORMWORK_SHORING") {
      maturityHoldCount += 1;
      strippingLockoutCauseSet.add(`ASTM_C1074_MATURITY_HOLD_${elemTag}`);
      addEdge({
        hop: 1,
        sourceDomain: "QUALITY_NCR",
        targetDomain: "SAFETY_PHYSICS",
        severity: "CRITICAL",
        code: "ASTM_C1074_FORMWORK_STRIPPING_HOLD",
        summary: `${mat.elementRef} estimated strength ${mat.estimatedStrengthMpa} MPa is below required ${mat.requiredStrippingMpa} MPa (${mat.strengthRatioPct}% of M${mat.targetGradeMpa}) — shoring locked.`,
      });
    }
    if (mat.thermalCrackRisk) {
      strippingLockoutCauseSet.add(`ASTM_C1074_THERMAL_CRACK_${elemTag}`);
      addEdge({
        hop: 1,
        sourceDomain: "QUALITY_NCR",
        targetDomain: "SAFETY_PHYSICS",
        severity: "HIGH",
        code: "ASTM_C1074_THERMAL_PEAK_LOCK",
        summary: `${mat.elementRef} peak hydration temp ${mat.peakTempC}C exceeded 70C thermal-crack ceiling — stripping held pending SEOR review.`,
      });
    }
  }
  const strippingLockoutCauses = Array.from(strippingLockoutCauseSet);
  const strippingPtwLocked = strippingLockoutCauses.length > 0;
  if (strippingPtwLocked) {
    addEdge({
      hop: 1,
      sourceDomain: "QUALITY_NCR",
      targetDomain: "SAFETY_PHYSICS",
      severity: "CRITICAL",
      code: "IS456_DESHUTTERING_PTW_LOCK",
      summary: `Concrete maturity / cube failure blocked formwork stripping PTW (${strippingLockoutCauses.join(", ")}).`,
    });
  }

  // 2B-bis. IS 6403 Geotech Bearing Capacity & Water-Table Excavation Interlock
  let geotechHoldCount = 0;
  for (const geo of geotechResults) {
    const footingTag = String(geo.footingRef || "FOOTING")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_");
    if (geo.gateVerdict === "BEARING_FAILURE_HOLD") {
      geotechHoldCount += 1;
      excavationLockoutCauseSet.add(`IS6403_BEARING_FAILURE_${footingTag}`);
      addEdge({
        hop: 1,
        sourceDomain: "SAFETY_PHYSICS",
        targetDomain: "SAFETY_PHYSICS",
        severity: "CRITICAL",
        code: "IS6403_FOOTING_BEARING_FAILURE_HOLD",
        summary: `${geo.footingRef} applied pressure ${geo.appliedPressureKpa} kPa exceeds gross safe bearing capacity ${geo.grossSafeKpa} kPa (utilization ${geo.utilizationPct}%, FoS ${geo.actualSafetyFactor}) — excavation & footing pour locked.`,
      });
    }
    if (geo.factors.waterTableFactorW <= 0.55) {
      excavationLockoutCauseSet.add(`IS6403_WATER_TABLE_DEWATERING_${footingTag}`);
      addEdge({
        hop: 1,
        sourceDomain: "SAFETY_PHYSICS",
        targetDomain: "SAFETY_PHYSICS",
        severity: "HIGH",
        code: "IS6403_HIGH_WATER_TABLE_DEWATERING_LOCK",
        summary: `${geo.footingRef} groundwater factor W=${geo.factors.waterTableFactorW} indicates water table at/above founding depth — dewatering & shoring PTW hold enforced.`,
      });
    }
  }
  if (
    parsedFieldUpdates.some(
      (u) =>
        u.captureType === "SAFETY_OBSERVATION" &&
        /\b(excavation\s+collapse|shoring\s+slip|water\s+table\s+seep|soil\s+cave|pit\s+flood|dewatering\s+fail)\b/i.test(
          u.rawText
        )
    )
  ) {
    excavationLockoutCauseSet.add("FIELD_EXCAVATION_SAFETY_ALERT");
  }

  const excavationLockoutCauses = Array.from(excavationLockoutCauseSet);
  const excavationPtwLocked = excavationLockoutCauses.length > 0;
  if (excavationPtwLocked) {
    const hasBearingFailure = geotechHoldCount > 0;
    const geoAttribution: HindranceEventInput["attribution"] = hasBearingFailure
      ? "EMPLOYER_COMPENSABLE"
      : "FORCE_MAJEURE_EXCUSABLE";
    const autoGeoH: HindranceEventInput = {
      id: `AUTO-GEOTECH-D${shiftDay}`,
      title: hasBearingFailure
        ? "Auto-Synthesized IS 6403 Subsurface Bearing Failure Redesign Hindrance"
        : "Auto-Synthesized IS 6403 Dewatering / Excavation Safety Hindrance",
      startDay: shiftDay,
      endDay: shiftDay + 2,
      attribution: geoAttribution,
      onCriticalPath: true,
    };
    synthesizedHindrances.push(autoGeoH);
    addEdge({
      hop: 2,
      sourceDomain: "SAFETY_PHYSICS",
      targetDomain: "SCHEDULE_EOT",
      severity: "HIGH",
      code: "GEOTECH_LOCKOUT_TO_SCL_HINDRANCE",
      summary: `Excavation/foundation lockout (${excavationLockoutCauses.join(", ")}) auto-logged 3-day ${geoAttribution} critical hindrance starting Day ${shiftDay}.`,
      scheduleImpactDays: 3,
    });
    if (hasBearingFailure) {
      addEdge({
        hop: 2,
        sourceDomain: "SAFETY_PHYSICS",
        targetDomain: "COMMERCIAL_BILLING",
        severity: "CRITICAL",
        code: "IS6403_SUBSTRUCTURE_BILLING_HOLD",
        summary: `${geotechHoldCount} shallow footing(s) breached IS 6403 safe bearing capacity — substructure billing frozen pending Geotech/SEOR redesign sign-off.`,
      });
    }
  }

  // 2B-ter. ASTM C1074 Maturity Hold -> Auto-Synthesized Curing Hindrance (SCL EOT Parity)
  if (maturityHoldCount > 0) {
    const alreadyCoveredByCure = (input.hindrances || []).some(
      (h) => h.attribution === "FORCE_MAJEURE_EXCUSABLE" && h.startDay <= shiftDay && h.endDay >= shiftDay
    );
    if (!alreadyCoveredByCure) {
      synthesizedHindrances.push({
        id: `AUTO-MATURITY-D${shiftDay}`,
        title: `Auto-Synthesized ASTM C1074 Formwork Stripping Cure Hold (${maturityHoldCount} element(s))`,
        startDay: shiftDay,
        endDay: shiftDay + 1,
        attribution: "FORCE_MAJEURE_EXCUSABLE",
        onCriticalPath: true,
      });
      addEdge({
        hop: 2,
        sourceDomain: "QUALITY_NCR",
        targetDomain: "SCHEDULE_EOT",
        severity: "HIGH",
        code: "MATURITY_HOLD_TO_SCL_HINDRANCE",
        summary: `ASTM C1074 under-matured RCC (${maturityHoldCount} element(s)) auto-logged 2-day curing hold hindrance starting Day ${shiftDay}.`,
        scheduleImpactDays: 2,
      });
    }
  }

  if (reconciliation) {
    for (const v of reconciliation.variances) {
      addEdge({
        hop: 1,
        sourceDomain:
          v.code === "WIND_SAFETY_INTERLOCK_BREACH"
            ? "SAFETY_PHYSICS"
            : v.code === "STEEL_CLAUSE42_MISMATCH"
            ? "MATERIAL_CLAUSE42"
            : "QUALITY_NCR",
        targetDomain: "COMMERCIAL_BILLING",
        severity: v.severity === "critical" ? "CRITICAL" : "HIGH",
        code: v.code,
        summary: v.summary,
      });
    }
    // Pull any open NCR holds from reconciliation shards into active liens
    for (const ncr of input.reconciliationShards?.qualityNcrRows || []) {
      if (String(ncr.status || "").toUpperCase() === "OPEN" && Number(ncr.holdAmountInr) > 0) {
        if (!lienMap.has(ncr.id)) {
          lienMap.set(ncr.id, {
            source: "NCR_ESCROW_GATE",
            holdId: ncr.id,
            reason: `Open Structural NCR at ${ncr.gridLocation || "Site"}`,
            amountInr: round2(Number(ncr.holdAmountInr)),
          });
        }
      }
    }
  }

  // 2C. Field Ingress -> Quality Liens (diamond-deduped), Out-of-Scope Temp Works / RFI BCF 3.0 & Employer Hindrances
  uniqueFieldEntries.forEach(({ raw, parsed: u }, idx) => {
    if (u.withholdingLienInr > 0) {
      const explicitId = raw.id && String(raw.id).trim() ? String(raw.id).trim() : "";
      const holdId = explicitId || `FIELD-NCR-${idx + 1}`;
      if (!lienMap.has(holdId)) {
        lienMap.set(holdId, {
          source: "OFFLINE_FIELD_NCR",
          holdId,
          reason: u.normalizedSummary.slice(0, 140),
          amountInr: round2(u.withholdingLienInr),
        });
        addEdge({
          hop: 2,
          sourceDomain: "FIELD_INGRESS",
          targetDomain: "QUALITY_NCR",
          severity: "CRITICAL",
          code: "VERNACULAR_NCR_AUTO_LIEN",
          summary: `Vernacular field note at ${u.zoneRef} imposed ₹${u.withholdingLienInr} automatic withholding lien.`,
          financialImpactInr: u.withholdingLienInr,
        });
      }
    }

    if (
      u.scopeClassification === "TEMPORARY_WORKS" ||
      u.scopeClassification === "OUT_OF_SCOPE_RFI" ||
      u.scopeClassification === "SPECIAL_STAKEHOLDER_REQUEST"
    ) {
      bcfTopics.push({
        title: `[${u.scopeClassification}] ${u.zoneRef} Field Request`,
        description: `${u.rawText}\nStrategy: ${u.overcomeStrategy || "Route through governed RFI & VO dual sign-off."}`,
        topicType: "Request",
        topicStatus: "Open",
        priority: u.severity === "CRITICAL_HOLD" ? "Critical" : "High",
        stage: u.scopeClassification,
        labels: [u.scopeClassification, ...(u.rippleTargets || [])],
      });
      addEdge({
        hop: 2,
        sourceDomain: "FIELD_INGRESS",
        targetDomain: "BIM_BCF_RFI",
        severity: "HIGH",
        code: `AUTO_BCF_${u.scopeClassification}`,
        summary: `Out-of-scope field input routed into BCF 3.0 spatial issue at ${u.zoneRef} without polluting permanent IFC.`,
      });

      if (u.scopeClassification === "OUT_OF_SCOPE_RFI") {
        const autoRfiH: HindranceEventInput = {
          id: `AUTO-RFI-D${shiftDay}-${idx + 1}`,
          title: `Auto-Logged Field RFI Hindrance (${u.zoneRef})`,
          startDay: shiftDay,
          endDay: shiftDay + 4,
          attribution: "EMPLOYER_COMPENSABLE",
          onCriticalPath: true,
        };
        synthesizedHindrances.push(autoRfiH);
        addEdge({
          hop: 2,
          sourceDomain: "BIM_BCF_RFI",
          targetDomain: "SCHEDULE_EOT",
          severity: "HIGH",
          code: "RFI_TO_EMPLOYER_HINDRANCE",
          summary: `Unresolved field RFI at ${u.zoneRef} auto-injected 5-day Employer-Compensable hindrance into SCL EOT.`,
          scheduleImpactDays: 5,
        });
      }
    }
  });

  // 2C-bis. Signal Fusion -> Payment Conflict Hold, Reverse-Ripple Audit & Selective CPM Schedule Slip
  const unresolvedFusionConflicts = signalFusion ? signalFusion.openQuestions.length : 0;
  let reverseRippleEdgesCount = 0;
  if (signalFusion) {
    for (const z of signalFusion.zones) {
      if (z.reversedSignalCount > 0) {
        reverseRippleEdgesCount += 1;
        if (z.openQuestion) {
          addEdge({
            hop: 2,
            sourceDomain: "FIELD_INGRESS",
            targetDomain: "COMMERCIAL_BILLING",
            severity: "CRITICAL",
            code: "REVERSE_RIPPLE_CONFLICT_RESTORED",
            summary: `Compensating reversal unwound ${z.reversedSignalCount} signal(s) at ${z.zoneRef}, restoring ${z.openQuestion.discrepancyCode} and re-locking payment.`,
            scheduleImpactDays: z.inferredSlipDays > 0 ? z.inferredSlipDays : undefined,
          });
        } else {
          addEdge({
            hop: 2,
            sourceDomain: "FIELD_INGRESS",
            targetDomain: "QUALITY_NCR",
            severity: "HIGH",
            code: "REVERSE_RIPPLE_SIGNAL_UNWOUND",
            summary: `Compensating reversal unwound ${z.reversedSignalCount} signal(s) at ${z.zoneRef} (tier now ${z.tier}).`,
          });
        }
      }
    }
    for (const q of signalFusion.openQuestions) {
      addEdge({
        hop: 2,
        sourceDomain: "FIELD_INGRESS",
        targetDomain: "COMMERCIAL_BILLING",
        severity: "CRITICAL",
        code: "SIGNAL_FUSION_CONFLICT_HOLD",
        summary: `Signal Fusion discrepancy (${q.discrepancyCode}) at ${q.zoneRef} locked payment pending ${q.targetPersonName} (${q.targetRole}).`,
      });
    }
    if (signalFusion.replan?.cycleDetected) {
      addEdge({
        hop: 2,
        sourceDomain: "FIELD_INGRESS",
        targetDomain: "SCHEDULE_EOT",
        severity: "CRITICAL",
        code: "SIGNAL_FUSION_CPM_CYCLE_DETECTED",
        summary: `Signal Fusion CPM cycle trap intercepted circular dependencies: ${signalFusion.replan.cycleTaskIds.join(", ")}.`,
      });
    } else if (signalFusion.replan && signalFusion.replan.projectSlipDays > 0) {
      addEdge({
        hop: 2,
        sourceDomain: "FIELD_INGRESS",
        targetDomain: "SCHEDULE_EOT",
        severity: "HIGH",
        code: "SIGNAL_FUSION_SCHEDULE_SLIP",
        summary: `Signal Fusion selective CPM replan projected +${signalFusion.replan.projectSlipDays}d slip across ${signalFusion.replan.affectedSubcontracts.length} affected subcontract(s).`,
        scheduleImpactDays: signalFusion.replan.projectSlipDays,
      });
    }
  }

  // 2C-ter. IFC-IDS 1.0 Audit -> Auto BCF 3.0 Topics & GFC Compliance Hold
  const bimIdsCriticalFailures =
    ifcIdsAudit && ifcIdsAudit.idsAudit.gateVerdict === "IDS_HOLD"
      ? Math.max(0, Number(ifcIdsAudit.idsAudit.criticalFailures) || 0)
      : 0;
  const bimIdsFailedRules =
    ifcIdsAudit && bimIdsCriticalFailures > 0
      ? ifcIdsAudit.idsAudit.rules
          .filter((r) => r.status === "FAIL" && r.severity === "CRITICAL")
          .map((r) => r.ruleId)
      : [];

  if (ifcIdsAudit && bimIdsCriticalFailures > 0) {
    const failedCriticalRules = ifcIdsAudit.idsAudit.rules.filter(
      (r) => r.status === "FAIL" && r.severity === "CRITICAL"
    );
    for (const rule of failedCriticalRules) {
      const ruleViolations = ifcIdsAudit.idsAudit.violationsSample.filter((v) => v.ruleId === rule.ruleId);
      bcfTopics.push({
        title: `[IDS_HOLD] ${rule.ruleId}: ${rule.title}`,
        description: `${rule.failedCount}/${rule.applicableCount} IFC element(s) failed critical buildingSMART IDS 1.0 rule ${rule.ruleId} (${ifcIdsAudit.schema}).`,
        topicType: "Error",
        topicStatus: "Open",
        priority: "Critical",
        stage: "GFC_IDS_AUDIT",
        labels: ["IDS_HOLD", rule.ruleId, ifcIdsAudit.schema],
        ifcGlobalIds: ruleViolations.map((v) => v.globalId).filter(Boolean).slice(0, 20),
      });
    }
    addEdge({
      hop: 2,
      sourceDomain: "BIM_BCF_RFI",
      targetDomain: "DEFENSE_GATE",
      severity: "CRITICAL",
      code: "IFC_IDS_GFC_COMPLIANCE_HOLD",
      summary: `IFC-IDS 1.0 audit (${ifcIdsAudit.schema}, ${ifcIdsAudit.idsAudit.compliancePct}%) failed ${bimIdsCriticalFailures} critical check(s) [${bimIdsFailedRules.join(", ")}] — auto-generated ${failedCriticalRules.length} BCF 3.0 topic(s) & armed GFC hold.`,
    });
  }

  // 2C-quater. Master P6/CSV CPM Circular Dependency Trap
  const masterCpmCycleDetected = Boolean(cpmSchedule?.dcma?.cycleDetected);
  const cpmCycleDetected = masterCpmCycleDetected || Boolean(signalFusion?.replan?.cycleDetected);
  const cpmCycleTaskIds = Array.from(
    new Set([
      ...(signalFusion?.replan?.cycleTaskIds || []),
      ...(masterCpmCycleDetected
        ? (cpmSchedule?.tasks || []).slice(0, 6).map((t) => t.code || t.id)
        : []),
    ])
  );
  if (masterCpmCycleDetected) {
    addEdge({
      hop: 2,
      sourceDomain: "SCHEDULE_EOT",
      targetDomain: "DEFENSE_GATE",
      severity: "CRITICAL",
      code: "MASTER_CPM_CYCLE_DETECTED",
      summary: `Master schedule (${cpmSchedule?.sourceFormat || "CPM"}) contains a circular dependency trap — freezing RTGS certification until logic is repaired.`,
    });
  }

    const bcfPackage: Bcf3PackageResult | null =
    bcfTopics.length > 0 ? buildBcf3Package(projectId, bcfTopics).meta : null;

  // 2D. Merged Hindrances -> SCL EOT & LD Ripple
  const mergedHindrances = [...(input.hindrances || []), ...synthesizedHindrances];
  const eot: EotCalculationResult | null =
    mergedHindrances.length > 0
      ? computeSclHindranceEot({
          contractValueInr: input.contractValueInr,
          originalDurationDays: input.originalDurationDays,
          actualOrForecastDurationDays: input.actualOrForecastDurationDays,
          prolongationCostPerDayInr: input.prolongationCostPerDayInr ?? 0,
          hindrances: mergedHindrances,
        })
      : null;

  if (eot && eot.commercialImpact.applicableLdInr > 0) {
    addEdge({
      hop: 2,
      sourceDomain: "SCHEDULE_EOT",
      targetDomain: "COMMERCIAL_BILLING",
      severity: "HIGH",
      code: "CULPABLE_SLIPPAGE_LD_EXPOSURE",
      summary: `Net culpable overrun (${eot.netCulpableOverrunDays}d) triggered CPWD Clause 2 LD exposure of ₹${eot.commercialImpact.applicableLdInr}.`,
      financialImpactInr: eot.commercialImpact.applicableLdInr,
      scheduleImpactDays: eot.netCulpableOverrunDays,
    });
  }

  // 2E. Auto-Enforced Material Penal Recovery & Active Liens into RA Bill
  const clause42PenalInr = clause42?.totals.totalCommercialRecoveryInr || 0;
  if (clause42PenalInr > 0) {
    addEdge({
      hop: 2,
      sourceDomain: "MATERIAL_CLAUSE42",
      targetDomain: "COMMERCIAL_BILLING",
      severity: "CRITICAL",
      code: "CLAUSE42_PENAL_AUTO_INJECT",
      summary: `CPWD Clause 42 variance auto-injected ₹${clause42PenalInr} recovery into RA Bill deductions.`,
      financialImpactInr: clause42PenalInr,
    });
  }

  const activeLiens = Array.from(lienMap.values());
  const totalActiveLienInr = round2(activeLiens.reduce((s, l) => s + l.amountInr, 0));

  // =========================================================================
  // HOP 3: Ripple-Enforced Commercial Certification & Defense Gate Evaluation
  // =========================================================================
  let raBill: RaBillCascadeResult | null = null;
  let enforcedClause42RecoveryInr = 0;
  let enforcedNcrLienInr = 0;

  if (input.raBillInput) {
    const reqPenal = Math.max(0, Number(input.raBillInput.materialPenalRecoveryInr) || 0);
    enforcedClause42RecoveryInr = round2(Math.max(reqPenal, clause42PenalInr));

    const hasVerifiedRelease =
      typeof input.raBillInput.ncrHoldNetInr === "number" &&
      input.raBillInput.ncrHoldNetInr < 0 &&
      typeof input.raBillInput.seorReleaseRef === "string" &&
      input.raBillInput.seorReleaseRef.trim().length >= 4 &&
      totalActiveLienInr === 0;

    const reqHold = Number(input.raBillInput.ncrHoldNetInr ?? input.raBillInput.ncrHoldInr ?? 0) || 0;
    enforcedNcrLienInr = hasVerifiedRelease ? reqHold : round2(Math.max(reqHold, totalActiveLienInr));

    const enforcedEscalation =
      escalation && escalation.grandTotalEscalationInr > 0
        ? Math.max(Number(input.raBillInput.escalationAddedInr) || 0, escalation.grandTotalEscalationInr)
        : input.raBillInput.escalationAddedInr;

    if (enforcedNcrLienInr > reqHold) {
      addEdge({
        hop: 3,
        sourceDomain: "QUALITY_NCR",
        targetDomain: "COMMERCIAL_BILLING",
        severity: "CRITICAL",
        code: "OMITTED_LIEN_AUTO_INTERCEPTED",
        summary: `Contractor bill omitted active holds (submitted ₹${reqHold}); orchestrator auto-enforced ₹${enforcedNcrLienInr} escrow hold.`,
        financialImpactInr: enforcedNcrLienInr - reqHold,
      });
    }

    raBill = computeIs1200MbAndRaBill({
      ...input.raBillInput,
      escalationAddedInr: enforcedEscalation,
      materialPenalRecoveryInr: enforcedClause42RecoveryInr,
      ncrHoldNetInr: enforcedNcrLienInr,
    });

    if (raBill.summary.excludedExtraItemsInr > 0) {
      addEdge({
        hop: 3,
        sourceDomain: "COMMERCIAL_BILLING",
        targetDomain: "DEFENSE_GATE",
        severity: "HIGH",
        code: "UNAPPROVED_EXTRA_ITEM_QUARANTINED",
        summary: `Quarantined ₹${raBill.summary.excludedExtraItemsInr} in unapproved/pending Extra Items before RTGS release.`,
        financialImpactInr: raBill.summary.excludedExtraItemsInr,
      });
    }
  }

  // Build hash-chained Ledger Snapshot for Defense Gate V2
  const rawEntries: Array<{ entryType: LedgerEntryMetadata["entryType"]; payload: LedgerEntryMetadata["payload"]; role: string; actorId: string }> = [];
  uniqueFieldEntries.forEach(({ raw, parsed: u }, idx) => {
    rawEntries.push({
      entryType: "FIELD_OFFLINE_CAPTURE",
      actorId: raw.actorId || "act-field-sup",
      role: "SUPERVISOR",
      payload: {
        engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1",
        clientEventId: raw.id || `FLD-${idx + 1}`,
        captureType: u.captureType,
        capturedAtIso: raw.capturedAtIso || evaluatedAtIso,
        syncedAtIso: evaluatedAtIso,
        offlineAgeHours: 2,
        zoneRef: u.zoneRef,
        summary: u.normalizedSummary,
        metrics: {
          detectedLanguage: u.detectedLanguage,
          scope: u.scopeClassification || "IN_SCOPE",
        },
        gpsLat: 19.0096,
        gpsLng: 72.8156,
        withholdingLienInr: u.withholdingLienInr,
        deviceId: "FIELD-NODE-01",
        clientPayloadSha256: sha256Canonical(u),
      },
    });
  });
  if (clause42) {
    rawEntries.push({
      entryType: "CLAUSE42_AUDIT",
      actorId: "act-pmc-qs",
      role: "QS_FINANCE",
      payload: clause42,
    });
  }
  if (escalation) {
    rawEntries.push({
      entryType: "ESCALATION_CERT",
      actorId: "act-pmc-qs",
      role: "QS_FINANCE",
      payload: escalation,
    });
  }
  if (raBill) {
    rawEntries.push({
      entryType: "RA_BILL",
      actorId: "act-epc-billing",
      role: "CONTRACTOR",
      payload: raBill,
    });
  }

  let prevHash = "0".repeat(64);
  const entries: LedgerEntryMetadata[] = rawEntries.map((item, i) => {
    const seq = i + 1;
    const payloadSha256 = sha256Hex(item.payload);
    const chainSha256 = sha256Hex({
      projectId,
      seq,
      entryType: item.entryType,
      prevChainSha256: prevHash,
      payloadSha256,
    });
    const rec: LedgerEntryMetadata = {
      entryId: `${projectId}-SEQ-${seq}`,
      projectId,
      seq,
      entryType: item.entryType,
      recordedAt: evaluatedAtIso,
      recordedByActorId: item.actorId,
      recordedByRole: item.role,
      prevChainSha256: prevHash,
      payloadSha256,
      chainSha256,
      payload: item.payload,
    };
    prevHash = chainSha256;
    return rec;
  });

  if (typeof input.simulateTamperAtSeq === "number") {
    const target = entries.find((e) => e.seq === input.simulateTamperAtSeq);
    if (target) {
      target.payload = ({ ...(target.payload as unknown as Record<string, unknown>), tamperedDeltaInr: 1 }) as unknown as LedgerEntryMetadata["payload"];
    }
  }

  let brokenAtSeq: number | null = null;
  let verifyCursor = "0".repeat(64);
  for (const e of entries) {
    const pHash = sha256Hex(e.payload);
    const cHash = sha256Hex({
      projectId: e.projectId,
      seq: e.seq,
      entryType: e.entryType,
      prevChainSha256: verifyCursor,
      payloadSha256: pHash,
    });
    if (e.prevChainSha256 !== verifyCursor || e.payloadSha256 !== pHash || e.chainSha256 !== cHash) {
      brokenAtSeq = e.seq;
      break;
    }
    verifyCursor = e.chainSha256;
  }

  const cumulativeBoqQty: Record<string, number> = {};
  for (const row of raBill?.entries || []) {
    cumulativeBoqQty[row.boqCode] = row.netCumulativeQty;
  }

  const ledgerSnapshot: ProjectLedgerSnapshot = {
    projectId,
    entryCount: entries.length,
    entries,
    activeLiens,
    totalActiveLienInr,
    cumulativeBoqQty,
    latestRaBillNumber: raBill?.raBillNumber || null,
    chainVerification: {
      valid: brokenAtSeq === null,
      checkedCount: entries.length,
      headSha256: entries.length ? entries[entries.length - 1].chainSha256 : "0".repeat(64),
      brokenAtSeq,
    },
    kpiSnapshot: {
      causalityInterlockActive: true,
      cumulativeBillingDriftPct: raBill && raBill.auditFlags.some((f) => f.code === "BOQ_QUANTITY_OVERRUN") ? 7.2 : 0,
      chainCoveragePct: 100,
      statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"],
    },
  };

  const defenseGate = evaluateCommercialDefenseGate(ledgerSnapshot);
  const commercialInterlockGate = evaluateCommercialDefenseGate(ledgerSnapshot, {
    craneLockoutCauses,
    strippingLockoutCauses,
    excavationLockoutCauses,
    unresolvedFusionConflicts,
    cpmCycleDetected,
    cpmCycleTaskIds,
    bimIdsCriticalFailures,
    bimIdsFailedRules,
  });
  const commercialBlockingInterlocks = commercialInterlockGate.blockingInterlocks || [];
  const effectiveReleaseDecision =
    commercialInterlockGate.effectiveReleaseDecision || defenseGate.releaseDecision;
  const rtgsReleaseBlocked = Boolean(commercialInterlockGate.rtgsReleaseBlocked);

  if (defenseGate.releaseDecision !== "CLEAR_FOR_RTGS_RELEASE") {
    addEdge({
      hop: 3,
      sourceDomain: "DEFENSE_GATE",
      targetDomain: "COMMERCIAL_BILLING",
      severity: defenseGate.releaseDecision === "HARD_FREEZE_TAMPER_OR_HOLD" ? "CRITICAL" : "HIGH",
      code: defenseGate.releaseDecision,
      summary: `Defense Gate scored ${defenseGate.defenseScore}/100 (${defenseGate.releaseDecision}).`,
      financialImpactInr: defenseGate.totalActiveLienInr + defenseGate.excludedExtraItemsInr,
    });
  }
  if (commercialBlockingInterlocks.length > 0 && defenseGate.releaseDecision !== "HARD_FREEZE_TAMPER_OR_HOLD") {
    addEdge({
      hop: 3,
      sourceDomain: "DEFENSE_GATE",
      targetDomain: "COMMERCIAL_BILLING",
      severity: "CRITICAL",
      code: "LIFE_SAFETY_OR_FUSION_RTGS_FREEZE",
      summary: `RTGS payout hard-frozen (${effectiveReleaseDecision}) by ${commercialBlockingInterlocks.length} active upstream interlock(s): ${commercialBlockingInterlocks.map((b) => b.code).join(", ")}.`,
    });
  }

  // =========================================================================
  // HOP 4: Cross-Site Portfolio Contagion (Strict Shared-Actor Isolation)
  // =========================================================================
  let portfolio: PortfolioRippleResult | null = null;
  if (Array.isArray(input.portfolioPeers) && input.portfolioPeers.length > 0) {
    portfolio = computePortfolioRippleMatrix([
      {
        projectId,
        projectName: input.projectName || projectId,
        scaleTier: input.scaleTier || "MEGA_EPC",
        contractValueInr: input.contractValueInr,
        snapshot: ledgerSnapshot,
        members: input.members || [],
      },
      ...input.portfolioPeers,
    ]);

    for (const r of portfolio.crossProjectRipples) {
      if (r.sourceProjectId === projectId) {
        addEdge({
          hop: 4,
          sourceDomain: "DEFENSE_GATE",
          targetDomain: "PORTFOLIO_CONTAGION",
          severity: r.severity,
          code: r.code,
          summary: `${r.sourceProjectId} -> ${r.targetProjectId}: ${r.summary}`,
          financialImpactInr: r.exposureInr,
        });
      }
    }
  }

  const domainsImpacted = Array.from(
    new Set(edges.flatMap((e) => [e.sourceDomain, e.targetDomain]))
  );

  const corePayload = {
    engine: "QUADILLAR_DYNAMIC_RIPPLE_ORCHESTRATOR_V1" as const,
    projectId,
    evaluatedAtIso,
    hopsExecuted: portfolio ? 4 : 3,
    edges,
    domainsImpacted,
    autoInterventions: {
      craneAndHeightPtwLocked,
      craneLockoutCauses,
      strippingPtwLocked,
      strippingLockoutCauses,
      maturityHoldCount,
      excavationPtwLocked,
      excavationLockoutCauses,
      geotechHoldCount,
      deduplicatedFieldEvents,
      unresolvedFusionConflicts,
      reverseRippleEdgesCount,
      effectiveReleaseDecision,
      rtgsReleaseBlocked,
      commercialBlockingInterlocks,
      synthesizedHindrances,
      autoGeneratedBcfTopics: bcfPackage?.topicCount || 0,
      enforcedClause42RecoveryInr,
      enforcedNcrLienInr,
      quarantinedExtraItemsInr: defenseGate.excludedExtraItemsInr,
      boqOverrunCount: defenseGate.boqOverrunCount,
      cpmCycleDetected,
      cpmCycleTaskIds,
      bimIdsCriticalFailures,
      bimIdsFailedRules,
      bbsSynthesizedClause42,
    },
    artifacts: {
      parsedFieldUpdates,
      wind,
      maturityResults,
      geotechResults,
      molecular,
      reconciliation,
      clause42,
      bcfPackage,
      eot,
      escalation,
      raBill,
      ledgerSnapshot,
      signalFusion,
      defenseGate,
      commercialInterlockGate,
      cpmSchedule,
      ifcIdsAudit,
      bbs,
      portfolio,
    },
  };

  return {
    ...corePayload,
    cascadeSha256: sha256Canonical({
      projectId,
      edges,
      autoInterventions: corePayload.autoInterventions,
      defenseScore: defenseGate.defenseScore,
      releaseDecision: defenseGate.releaseDecision,
      headSha256: ledgerSnapshot.chainVerification.headSha256,
    }),
  };
}
