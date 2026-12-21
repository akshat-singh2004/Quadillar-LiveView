import crypto from "node:crypto";

export type Clause42Category = "CEMENT" | "REBAR_STEEL" | "STRUCTURAL_STEEL" | "BITUMEN" | "OTHER";

export interface Clause42ItemInput {
  material: string;
  category?: Clause42Category;
  unit: string;
  theoreticalQty: number;
  actualIssuedQty: number;
  issueRateInr: number;
  permissibleVarPct?: number;
  penalMultiplier?: number; // Default 2.0 per CPWD Clause 42 double-rate penal recovery
}

export interface Clause42ItemResult {
  material: string;
  category: Clause42Category;
  unit: string;
  theoreticalQty: number;
  actualIssuedQty: number;
  issueRateInr: number;
  permissibleVarPct: number;
  minAllowedQty: number;
  maxAllowedQty: number;
  varianceQty: number;
  variancePct: number;
  excessBeyondLimitQty: number;
  shortBeyondLimitQty: number;
  penalRecoveryInr: number;
  shortageDeductionInr: number;
  qualityHoldRisk: boolean;
  status: "WITHIN_CPWD_TOLERANCE" | "EXCESS_PENAL_RECOVERY" | "SHORT_CONSUMPTION_QUALITY_HOLD";
}

export interface Clause42ReconciliationResult {
  engine: "QUADILLAR_CPWD_CLAUSE42_V1";
  standards: ["CPWD GCC Clause 42", "CPWD Works Manual", "IS 456:2000 Quality Assurance"];
  items: Clause42ItemResult[];
  totals: {
    totalItems: number;
    compliantCount: number;
    excessRecoveryCount: number;
    qualityHoldCount: number;
    totalPenalRecoveryInr: number;
    totalShortageDeductionInr: number;
    totalCommercialRecoveryInr: number;
    overallVerdict: "COMPLIANT" | "PENAL_RECOVERY_REQUIRED" | "QUALITY_HOLD_IS456_AUDIT";
  };
  certificateSha256: string;
}

export type HindranceAttribution =
  | "EMPLOYER_COMPENSABLE"
  | "FORCE_MAJEURE_EXCUSABLE"
  | "CONTRACTOR_CULPABLE";

export interface HindranceEventInput {
  id: string;
  title: string;
  startDay: number;
  endDay: number;
  attribution: HindranceAttribution;
  onCriticalPath: boolean;
  weightageFactor?: number; // 0.0 to 1.0 (default 1.0)
}

export interface EotCalculationInput {
  contractValueInr: number;
  originalDurationDays: number;
  actualOrForecastDurationDays: number;
  ldRatePerDayPct?: number; // Default 0.05% per day
  maxLdPct?: number; // Default 10% CPWD Clause 2 cap
  prolongationCostPerDayInr?: number;
  hindrances: HindranceEventInput[];
}

export interface EotCalculationResult {
  engine: "QUADILLAR_SCL_HINDRANCE_EOT_V1";
  standards: ["SCL Delay & Disruption Protocol (2nd Ed.)", "CPWD GCC Clause 5 (EOT)", "CPWD GCC Clause 2 (LD)"];
  contractValueInr: number;
  originalDurationDays: number;
  actualOrForecastDurationDays: number;
  totalSlippageDays: number;
  hindranceCount: number;
  criticalHindranceCount: number;
  rawCriticalHindranceDays: number;
  concurrencyBreakdown: {
    employerCompensableDays: number;
    forceMajeureExcusableDays: number;
    concurrentDelayDays: number;
    contractorCulpableDays: number;
  };
  justifiedEotDays: number;
  revisedContractDurationDays: number;
  netCulpableOverrunDays: number;
  commercialImpact: {
    ldRatePerDayPct: number;
    maxLdPct: number;
    maxLdCapInr: number;
    uncappedLdInr: number;
    applicableLdInr: number;
    prolongationCostPerDayInr: number;
    prolongationClaimInr: number;
    netCommercialAdjustmentInr: number; // prolongationClaimInr - applicableLdInr
  };
  gateVerdict: "ON_TIME_NO_LD" | "EOT_GRANTED_NO_LD" | "LD_RECOVERY_TRIGGERED";
  certificateSha256: string;
}

const DEFAULT_VARIATION_PCT: Record<Clause42Category, number> = {
  CEMENT: 3.0,
  REBAR_STEEL: 2.0,
  STRUCTURAL_STEEL: 2.0,
  BITUMEN: 2.5,
  OTHER: 3.0,
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

function inferCategory(rawCat?: string, material?: string): Clause42Category {
  const c = String(rawCat || "").toUpperCase();
  if (c === "CEMENT" || c === "REBAR_STEEL" || c === "STRUCTURAL_STEEL" || c === "BITUMEN" || c === "OTHER") {
    return c;
  }
  const m = String(material || "").toLowerCase();
  if (m.includes("cement") || m.includes("opc") || m.includes("ppc")) return "CEMENT";
  if (m.includes("rebar") || m.includes("tmt") || m.includes("fe-500") || m.includes("fe-550")) return "REBAR_STEEL";
  if (m.includes("structural") || m.includes("steel")) return "STRUCTURAL_STEEL";
  if (m.includes("bitumen") || m.includes("asphalt")) return "BITUMEN";
  return "OTHER";
}

export function computeClause42Reconciliation(rawItems: Clause42ItemInput[]): Clause42ReconciliationResult {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("Provide at least one material line under 'items[]' for CPWD Clause 42 reconciliation.");
  }

  const items: Clause42ItemResult[] = rawItems.map((raw, idx) => {
    const material = String(raw.material || `Material-${idx + 1}`).trim();
    const category = inferCategory(raw.category, material);
    const unit = String(raw.unit || "MT").trim();
    const theoreticalQty = round3(Math.max(0, Number(raw.theoreticalQty) || 0));
    const actualIssuedQty = round3(Math.max(0, Number(raw.actualIssuedQty) || 0));
    const issueRateInr = round2(Math.max(0, Number(raw.issueRateInr) || 0));
    const permissibleVarPct =
      typeof raw.permissibleVarPct === "number" && Number.isFinite(raw.permissibleVarPct) && raw.permissibleVarPct >= 0
        ? round2(raw.permissibleVarPct)
        : DEFAULT_VARIATION_PCT[category];
    const penalMultiplier =
      typeof raw.penalMultiplier === "number" && Number.isFinite(raw.penalMultiplier) && raw.penalMultiplier >= 1
        ? raw.penalMultiplier
        : 2.0;

    const minAllowedQty = round3(theoreticalQty * (1 - permissibleVarPct / 100));
    const maxAllowedQty = round3(theoreticalQty * (1 + permissibleVarPct / 100));
    const varianceQty = round3(actualIssuedQty - theoreticalQty);
    const variancePct = theoreticalQty > 0 ? round2((varianceQty / theoreticalQty) * 100) : 0;

    let excessBeyondLimitQty = 0;
    let shortBeyondLimitQty = 0;
    let penalRecoveryInr = 0;
    let shortageDeductionInr = 0;
    let qualityHoldRisk = false;
    let status: Clause42ItemResult["status"] = "WITHIN_CPWD_TOLERANCE";

    if (actualIssuedQty > maxAllowedQty) {
      excessBeyondLimitQty = round3(actualIssuedQty - maxAllowedQty);
      penalRecoveryInr = round2(excessBeyondLimitQty * issueRateInr * penalMultiplier);
      status = "EXCESS_PENAL_RECOVERY";
    } else if (actualIssuedQty < minAllowedQty) {
      shortBeyondLimitQty = round3(minAllowedQty - actualIssuedQty);
      shortageDeductionInr = round2(shortBeyondLimitQty * issueRateInr);
      qualityHoldRisk = true;
      status = "SHORT_CONSUMPTION_QUALITY_HOLD";
    }

    return {
      material,
      category,
      unit,
      theoreticalQty,
      actualIssuedQty,
      issueRateInr,
      permissibleVarPct,
      minAllowedQty,
      maxAllowedQty,
      varianceQty,
      variancePct,
      excessBeyondLimitQty,
      shortBeyondLimitQty,
      penalRecoveryInr,
      shortageDeductionInr,
      qualityHoldRisk,
      status,
    };
  });

  const compliantCount = items.filter((i) => i.status === "WITHIN_CPWD_TOLERANCE").length;
  const excessRecoveryCount = items.filter((i) => i.status === "EXCESS_PENAL_RECOVERY").length;
  const qualityHoldCount = items.filter((i) => i.status === "SHORT_CONSUMPTION_QUALITY_HOLD").length;
  const totalPenalRecoveryInr = round2(items.reduce((s, i) => s + i.penalRecoveryInr, 0));
  const totalShortageDeductionInr = round2(items.reduce((s, i) => s + i.shortageDeductionInr, 0));
  const totalCommercialRecoveryInr = round2(totalPenalRecoveryInr + totalShortageDeductionInr);

  const overallVerdict: Clause42ReconciliationResult["totals"]["overallVerdict"] =
    qualityHoldCount > 0
      ? "QUALITY_HOLD_IS456_AUDIT"
      : excessRecoveryCount > 0
      ? "PENAL_RECOVERY_REQUIRED"
      : "COMPLIANT";

  const payload = {
    engine: "QUADILLAR_CPWD_CLAUSE42_V1" as const,
    standards: ["CPWD GCC Clause 42", "CPWD Works Manual", "IS 456:2000 Quality Assurance"] as [
      "CPWD GCC Clause 42",
      "CPWD Works Manual",
      "IS 456:2000 Quality Assurance",
    ],
    items,
    totals: {
      totalItems: items.length,
      compliantCount,
      excessRecoveryCount,
      qualityHoldCount,
      totalPenalRecoveryInr,
      totalShortageDeductionInr,
      totalCommercialRecoveryInr,
      overallVerdict,
    },
  };

  const certificateSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");

  return { ...payload, certificateSha256 };
}

export function computeSclHindranceEot(input: EotCalculationInput): EotCalculationResult {
  const contractValueInr = round2(Math.max(0, Number(input.contractValueInr) || 0));
  const originalDurationDays = Math.max(1, Math.round(Number(input.originalDurationDays) || 0));
  const actualOrForecastDurationDays = Math.max(1, Math.round(Number(input.actualOrForecastDurationDays) || 0));
  const ldRatePerDayPct =
    typeof input.ldRatePerDayPct === "number" && Number.isFinite(input.ldRatePerDayPct) && input.ldRatePerDayPct >= 0
      ? input.ldRatePerDayPct
      : 0.05;
  const maxLdPct =
    typeof input.maxLdPct === "number" && Number.isFinite(input.maxLdPct) && input.maxLdPct >= 0
      ? input.maxLdPct
      : 10.0;
  const prolongationCostPerDayInr = round2(Math.max(0, Number(input.prolongationCostPerDayInr) || 0));
  const hindrances = Array.isArray(input.hindrances) ? input.hindrances : [];

  // Day-by-day SCL concurrency resolution map bounded to actual/contract project horizon
  const projectHorizonDay = Math.max(originalDurationDays, actualOrForecastDurationDays);
  const dayMap = new Map<number, { emp: number; fm: number; con: number }>();
  let criticalHindranceCount = 0;
  let rawCriticalHindranceDays = 0;

  for (const h of hindrances) {
    if (!h || !h.onCriticalPath) continue;
    const s = Math.max(1, Math.floor(Number(h.startDay) || 1));
    if (s > projectHorizonDay) continue;
    const e = Math.min(projectHorizonDay, s + 3650, Math.max(s, Math.floor(Number(h.endDay) || s)));
    const w =
      typeof h.weightageFactor === "number" && Number.isFinite(h.weightageFactor)
        ? Math.min(1, Math.max(0, h.weightageFactor))
        : 1;
    if (w <= 0) continue;

    criticalHindranceCount++;
    rawCriticalHindranceDays = round2(rawCriticalHindranceDays + (e - s + 1) * w);

    for (let d = s; d <= e; d++) {
      const slot = dayMap.get(d) || { emp: 0, fm: 0, con: 0 };
      if (h.attribution === "EMPLOYER_COMPENSABLE") slot.emp = Math.max(slot.emp, w);
      else if (h.attribution === "FORCE_MAJEURE_EXCUSABLE") slot.fm = Math.max(slot.fm, w);
      else if (h.attribution === "CONTRACTOR_CULPABLE") slot.con = Math.max(slot.con, w);
      dayMap.set(d, slot);
    }
  }

  let employerCompensableDays = 0;
  let forceMajeureExcusableDays = 0;
  let concurrentDelayDays = 0;
  let contractorCulpableDays = 0;

  for (const slot of Array.from(dayMap.values())) {
    const excusableWeight = Math.max(slot.emp, slot.fm);
    if (excusableWeight > 0 && slot.con > 0) {
      // SCL Protocol 2nd Ed.: Concurrent delay -> Time (EOT relieves LD), NO Prolongation Money
      concurrentDelayDays += Math.min(excusableWeight, slot.con);
      const residualExcusable = Math.max(0, excusableWeight - slot.con);
      if (residualExcusable > 0) {
        if (slot.emp >= slot.fm) employerCompensableDays += residualExcusable;
        else forceMajeureExcusableDays += residualExcusable;
      }
    } else if (slot.emp > 0) {
      employerCompensableDays += slot.emp;
    } else if (slot.fm > 0) {
      forceMajeureExcusableDays += slot.fm;
    } else if (slot.con > 0) {
      contractorCulpableDays += slot.con;
    }
  }

  employerCompensableDays = round2(employerCompensableDays);
  forceMajeureExcusableDays = round2(forceMajeureExcusableDays);
  concurrentDelayDays = round2(concurrentDelayDays);
  contractorCulpableDays = round2(contractorCulpableDays);

  const totalSlippageDays = round2(Math.max(0, actualOrForecastDurationDays - originalDurationDays));
  const rawJustifiedEotDays = round2(employerCompensableDays + forceMajeureExcusableDays + concurrentDelayDays);
  // SCL Protocol 2nd Ed. / CPWD Cl. 5: retrospective EOT & prolongation cannot exceed actual project slippage
  const justifiedEotDays = totalSlippageDays > 0 ? round2(Math.min(rawJustifiedEotDays, totalSlippageDays)) : rawJustifiedEotDays;
  const revisedContractDurationDays = round2(originalDurationDays + justifiedEotDays);
  const netCulpableOverrunDays = round2(Math.max(0, actualOrForecastDurationDays - revisedContractDurationDays));

  const uncappedLdInr = round2(netCulpableOverrunDays * contractValueInr * (ldRatePerDayPct / 100));
  const maxLdCapInr = round2(contractValueInr * (maxLdPct / 100));
  const applicableLdInr = round2(Math.min(uncappedLdInr, maxLdCapInr));
  const compensableProlongationDays = totalSlippageDays > 0 ? round2(Math.min(employerCompensableDays, justifiedEotDays)) : 0;
  const prolongationClaimInr = round2(compensableProlongationDays * prolongationCostPerDayInr);
  const netCommercialAdjustmentInr = round2(prolongationClaimInr - applicableLdInr);

  const gateVerdict: EotCalculationResult["gateVerdict"] =
    totalSlippageDays <= 0
      ? "ON_TIME_NO_LD"
      : netCulpableOverrunDays <= 0
      ? "EOT_GRANTED_NO_LD"
      : "LD_RECOVERY_TRIGGERED";

  const payload = {
    engine: "QUADILLAR_SCL_HINDRANCE_EOT_V1" as const,
    standards: ["SCL Delay & Disruption Protocol (2nd Ed.)", "CPWD GCC Clause 5 (EOT)", "CPWD GCC Clause 2 (LD)"] as [
      "SCL Delay & Disruption Protocol (2nd Ed.)",
      "CPWD GCC Clause 5 (EOT)",
      "CPWD GCC Clause 2 (LD)",
    ],
    contractValueInr,
    originalDurationDays,
    actualOrForecastDurationDays,
    totalSlippageDays,
    hindranceCount: hindrances.length,
    criticalHindranceCount,
    rawCriticalHindranceDays,
    concurrencyBreakdown: {
      employerCompensableDays,
      forceMajeureExcusableDays,
      concurrentDelayDays,
      contractorCulpableDays,
    },
    justifiedEotDays,
    revisedContractDurationDays,
    netCulpableOverrunDays,
    commercialImpact: {
      ldRatePerDayPct,
      maxLdPct,
      maxLdCapInr,
      uncappedLdInr,
      applicableLdInr,
      prolongationCostPerDayInr,
      prolongationClaimInr,
      netCommercialAdjustmentInr,
    },
    gateVerdict,
  };

  const certificateSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");

  return { ...payload, certificateSha256 };
}
