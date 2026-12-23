import { parseIndianNumber, sha256Canonical } from "@/lib/v2/safeIngestion";
import crypto from "node:crypto";

export interface Clause10CaItemInput {
  material: string;
  unit: string;
  quantity: number;
  baseRateInr: number;
  baseIndex: number;
  currentIndex: number;
}

export interface Clause10CaItemResult extends Clause10CaItemInput {
  baseValueInr: number;
  indexDeltaPct: number;
  escalationInr: number;
}

export interface Clause10CcInput {
  workValueInr: number;
  effectiveFactor?: number;
  materialPct: number;
  materialBaseIndex: number;
  materialCurrentIndex: number;
  labourPct: number;
  labourBaseIndex: number;
  labourCurrentIndex: number;
  polPct?: number;
  polBaseIndex?: number;
  polCurrentIndex?: number;
}

export interface Clause10CcResult {
  workValueInr: number;
  effectiveFactor: number;
  effectiveWorkValueInr: number;
  materialEscalationInr: number;
  labourEscalationInr: number;
  polEscalationInr: number;
  total10CcInr: number;
}

export interface CpwdEscalationResult {
  engine: "QUADILLAR_CPWD_ESCALATION_V1";
  standards: ["CPWD GCC Clause 10CA", "CPWD GCC Clause 10CC", "Office of Economic Adviser WPI"];
  clause10Ca: {
    items: Clause10CaItemResult[];
    total10CaInr: number;
  };
  clause10Cc: Clause10CcResult | null;
  grandTotalEscalationInr: number;
  certificateSha256: string;
}

export interface MbLineInput {
  boqCode: string;
  description: string;
  unit: string;
  nos: number;
  lengthM?: number;
  breadthM?: number;
  depthM?: number;
  deductionQty?: number;
  previousBilledQty?: number;
  previousAmountInr?: number;
  contractQty?: number;
  partRatePct?: number; // 0..100 (default 100)
  measurementMode?: "CUMULATIVE" | "INCREMENTAL";
  rateInr: number;
}

export interface ComputedMbLine extends MbLineInput {
  grossQty: number;
  netCumulativeQty: number;
  previousQty: number;
  currentBillQty: number;
  effectiveRateInr: number;
  boqUtilizationPct: number | null;
  isBoqOverrun: boolean;
  cumulativeAmountInr: number;
  previousAmountInr: number;
  currentAmountInr: number;
}

export interface ExtraItemInput {
  code: string;
  description: string;
  unit: string;
  rateInr: number;
  previousQty: number;
  currentQty: number;
  tsRef?: string;
  status: "APPROVED" | "REJECTED_NO_TS" | "PENDING_TS" | string;
}

export interface ComputedExtraItem extends ExtraItemInput {
  cumulativeQty: number;
  previousAmountInr: number;
  currentAmountInr: number;
  cumulativeAmountInr: number;
  excludedAmountInr: number;
}

export interface RaBillAuditFlag {
  code: string;
  severity: "info" | "warn" | "critical";
  message: string;
  amountInr?: number;
}

export interface RaBillCascadeInput {
  raBillNumber?: string;
  mbEntries: MbLineInput[];
  extraItems?: ExtraItemInput[];
  escalationAddedInr?: number;
  gstPct?: number;
  securedAdvanceNetInr?: number; // Post-GST non-taxable advance (+Pay / -Recovery)
  retentionPct?: number;
  retentionCapInr?: number;
  previousRetentionCumulativeInr?: number;
  tdsPct?: number;
  gstTdsPct?: number;
  labourCessPct?: number;
  mobilizationRecoveryInr?: number;
  mobilizationInterestInr?: number;
  materialPenalRecoveryInr?: number;
  weighbridgeDebitNoteInr?: number;
  weighbridgeDebitRef?: string;
  adhocPaymentRecoveryInr?: number;
  statutoryHoldNetInr?: number; // +Hold / -Release
  ncrHoldInr?: number;          // Legacy V1 positive-only field
  ncrHoldNetInr?: number;       // V2 signed field (+Hold / -SEOR Release)
  seorReleaseRef?: string;      // Mandatory reference whenever ncrHoldNetInr < 0
  priorPeriodReversalCreditInr?: number;
  settledReversalEntryIds?: string[];
}

export interface RaBillCascadeResult {
  engine: "QUADILLAR_IS1200_MB_RABILL_V2";
  standards: string[];
  raBillNumber: string;
  entries: ComputedMbLine[];
  extraItems: ComputedExtraItem[];
  auditFlags: RaBillAuditFlag[];
  summary: {
    cumulativeWorkDoneInr: number;
    previousBilledWorkInr: number;
    grossWorkDoneInr: number;
    approvedExtraItemsInr: number;
    excludedExtraItemsInr: number;
    escalationAddedInr: number;
    grossBillBeforeTaxInr: number;
    gstPct: number;
    cgstInr: number;
    sgstInr: number;
    gstInr: number;
    grossBillWithGstInr: number;
    securedAdvanceNetInr: number;
    priorPeriodReversalCreditInr?: number;
    settledReversalEntryIds?: string[];
    grossCreditBeforeRecoveriesInr: number;
    deductions: {
      securityDepositRetentionInr: number;
      incomeTaxTdsInr: number;
      gstTdsInr: number;
      labourCessInr: number;
      mobilizationAdvanceRecoveryInr: number;
      mobilizationInterestInr: number;
      materialPenalRecoveryInr: number;
      weighbridgeDebitNoteInr: number;
      adhocPaymentRecoveryInr: number;
      statutoryHoldNetInr: number;
      ncrEscrowHoldInr: number;
      totalDeductionsInr: number;
    };
    netPayableRtgsInr: number;
    paymentGateStatus: "RELEASE_ELIGIBLE" | "PARTIAL_HOLD_NCR" | "BLOCKED_ZERO_NET";
  };
  certificateSha256: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

export function computeCpwdEscalation(
  clause10CaItems: Clause10CaItemInput[],
  clause10Cc?: Clause10CcInput | null
): CpwdEscalationResult {
  const safe10Ca = Array.isArray(clause10CaItems) ? clause10CaItems : [];
  const computed10Ca: Clause10CaItemResult[] = safe10Ca.map((item) => {
    const qty = Math.max(0, parseIndianNumber(item?.quantity, 0));
    const baseRate = Math.max(0, parseIndianNumber(item?.baseRateInr, 0));
    const ci0 = parseIndianNumber(item?.baseIndex, 0);
    const ci = parseIndianNumber(item?.currentIndex, 0);
    const baseValueInr = round2(qty * baseRate);
    const ratio = ci0 > 0 ? (ci - ci0) / ci0 : 0;
    const escalationInr = round2(baseValueInr * ratio);
    return {
      material: String(item.material || "Material").trim(),
      unit: String(item.unit || "MT").trim(),
      quantity: round3(qty),
      baseRateInr: round2(baseRate),
      baseIndex: round2(ci0),
      currentIndex: round2(ci),
      baseValueInr,
      indexDeltaPct: round2(ratio * 100),
      escalationInr,
    };
  });

  const total10CaInr = round2(computed10Ca.reduce((s, r) => s + r.escalationInr, 0));

  let ccResult: Clause10CcResult | null = null;
  if (clause10Cc && Number(clause10Cc.workValueInr) > 0) {
    const workVal = Math.max(0, Number(clause10Cc.workValueInr) || 0);
    const factor =
      typeof clause10Cc.effectiveFactor === "number" && clause10Cc.effectiveFactor > 0 && clause10Cc.effectiveFactor <= 1
        ? clause10Cc.effectiveFactor
        : 0.85;
    const xm = Math.max(0, Number(clause10Cc.materialPct) || 0);
    const yl = Math.max(0, Number(clause10Cc.labourPct) || 0);
    const zp = Math.max(0, Number(clause10Cc.polPct) || 0);
    if (xm + yl + zp > 100.01) {
      throw new Error("CPWD Clause 10CC component weights (materialPct + labourPct + polPct) cannot exceed 100%.");
    }

    const effectiveWorkValueInr = round2(workVal * factor);
    const matRatio =
      clause10Cc.materialBaseIndex > 0
        ? (clause10Cc.materialCurrentIndex - clause10Cc.materialBaseIndex) / clause10Cc.materialBaseIndex
        : 0;
    const labRatio =
      clause10Cc.labourBaseIndex > 0
        ? (clause10Cc.labourCurrentIndex - clause10Cc.labourBaseIndex) / clause10Cc.labourBaseIndex
        : 0;
    const polRatio =
      clause10Cc.polBaseIndex && clause10Cc.polBaseIndex > 0 && typeof clause10Cc.polCurrentIndex === "number"
        ? (clause10Cc.polCurrentIndex - clause10Cc.polBaseIndex) / clause10Cc.polBaseIndex
        : 0;

    const materialEscalationInr = round2(effectiveWorkValueInr * (xm / 100) * matRatio);
    const labourEscalationInr = round2(effectiveWorkValueInr * (yl / 100) * labRatio);
    const polEscalationInr = round2(effectiveWorkValueInr * (zp / 100) * polRatio);
    const total10CcInr = round2(materialEscalationInr + labourEscalationInr + polEscalationInr);

    ccResult = {
      workValueInr: round2(workVal),
      effectiveFactor: factor,
      effectiveWorkValueInr,
      materialEscalationInr,
      labourEscalationInr,
      polEscalationInr,
      total10CcInr,
    };
  }

  const grandTotalEscalationInr = round2(total10CaInr + (ccResult ? ccResult.total10CcInr : 0));

  const payload = {
    engine: "QUADILLAR_CPWD_ESCALATION_V1" as const,
    standards: ["CPWD GCC Clause 10CA", "CPWD GCC Clause 10CC", "Office of Economic Adviser WPI"] as [
      "CPWD GCC Clause 10CA",
      "CPWD GCC Clause 10CC",
      "Office of Economic Adviser WPI",
    ],
    clause10Ca: {
      items: computed10Ca,
      total10CaInr,
    },
    clause10Cc: ccResult,
    grandTotalEscalationInr,
  };

  const certificateSha256 = sha256Canonical(payload);

  return { ...payload, certificateSha256 };
}

export function computeIs1200MbAndRaBill(input: RaBillCascadeInput): RaBillCascadeResult {
  const rawLines = Array.isArray(input.mbEntries) ? input.mbEntries : [];
  if (rawLines.length === 0) {
    throw new Error("Provide at least one IS 1200 Measurement Book entry under 'mbEntries[]'.");
  }

  const auditFlags: RaBillAuditFlag[] = [];

  const entries: ComputedMbLine[] = rawLines.map((line, idx) => {
    const nos = Math.max(0, Number(line.nos) || 0);
    const L = line.lengthM !== undefined && line.lengthM !== null && Number(line.lengthM) > 0 ? Number(line.lengthM) : 1;
    const B = line.breadthM !== undefined && line.breadthM !== null && Number(line.breadthM) > 0 ? Number(line.breadthM) : 1;
    const D = line.depthM !== undefined && line.depthM !== null && Number(line.depthM) > 0 ? Number(line.depthM) : 1;
    const ded = Math.max(0, Number(line.deductionQty) || 0);
    const prevQty = round3(Math.max(0, Number(line.previousBilledQty) || 0));
    const rate = Math.max(0, Number(line.rateInr) || 0);
    const partRatePct =
      typeof line.partRatePct === "number" && Number.isFinite(line.partRatePct)
        ? Math.max(0, Math.min(100, line.partRatePct))
        : 100;
    const effectiveRateInr = round2(rate * (partRatePct / 100));
    const mode = line.measurementMode === "INCREMENTAL" ? "INCREMENTAL" : "CUMULATIVE";

    const grossQty = round3(nos * L * B * D);
    const netMeasured = round3(Math.max(0, grossQty - ded));
    const netCumulativeQty = mode === "INCREMENTAL" ? round3(prevQty + netMeasured) : netMeasured;
    const currentBillQty = mode === "INCREMENTAL" ? netMeasured : round3(Math.max(0, netCumulativeQty - prevQty));

    const cumulativeAmountInr = round2(netCumulativeQty * effectiveRateInr);
    const previousAmountInr =
      typeof line.previousAmountInr === "number" && Number.isFinite(line.previousAmountInr)
        ? round2(line.previousAmountInr)
        : round2(prevQty * effectiveRateInr);
    const currentAmountInr = round2(cumulativeAmountInr - previousAmountInr);

    const contractQty = typeof line.contractQty === "number" && line.contractQty > 0 ? line.contractQty : undefined;
    const boqUtilizationPct = contractQty ? round2((netCumulativeQty / contractQty) * 100) : null;
    const isBoqOverrun = Boolean(contractQty && netCumulativeQty > contractQty + 0.001);
    const boqCode = String(line.boqCode || `BOQ-${idx + 1}`).trim();

    if (isBoqOverrun && contractQty) {
      auditFlags.push({
        code: "BOQ_QUANTITY_OVERRUN",
        severity: "warn",
        message: `${boqCode} cumulative qty (${netCumulativeQty}) exceeds contract BOQ (${contractQty}) at ${boqUtilizationPct}% — Variation Order required.`,
      });
    }
    if (partRatePct < 100 && netCumulativeQty > 0) {
      const withheld = round2(netCumulativeQty * rate - cumulativeAmountInr);
      auditFlags.push({
        code: "PART_RATE_WITHHELD",
        severity: "info",
        message: `${boqCode} billed at ${partRatePct}% part-rate (₹${withheld.toLocaleString("en-IN")} withheld pending test/clearance).`,
        amountInr: withheld,
      });
    }

    return {
      boqCode,
      description: String(line.description || `Measured Item ${idx + 1}`).trim(),
      unit: String(line.unit || "cum").trim(),
      nos,
      lengthM: L,
      breadthM: B,
      depthM: D,
      deductionQty: ded,
      previousBilledQty: prevQty,
      contractQty,
      partRatePct,
      measurementMode: mode,
      rateInr: round2(rate),
      effectiveRateInr,
      grossQty,
      netCumulativeQty,
      previousQty: prevQty,
      currentBillQty,
      boqUtilizationPct,
      isBoqOverrun,
      cumulativeAmountInr,
      previousAmountInr,
      currentAmountInr,
    };
  });

  const extraItems: ComputedExtraItem[] = (Array.isArray(input.extraItems) ? input.extraItems : []).map((ei) => {
    const rate = Math.max(0, Number(ei.rateInr) || 0);
    const prevQ = Math.max(0, Number(ei.previousQty) || 0);
    const curQ = Math.max(0, Number(ei.currentQty) || 0);
    const cumQ = round3(prevQ + curQ);
    const status = String(ei.status || "PENDING_TS").trim().toUpperCase();
    const approved = status === "APPROVED";
    const prevAmt = approved ? round2(prevQ * rate) : 0;
    const cumAmt = approved ? round2(cumQ * rate) : 0;
    const curAmt = approved ? round2(cumAmt - prevAmt) : 0;
    const excludedAmt = approved ? 0 : round2(curQ * rate);

    if (!approved && excludedAmt > 0) {
      auditFlags.push({
        code: "UNSANCTIONED_EXTRA_ITEM_EXCLUDED",
        severity: "warn",
        message: `Extra Item ${ei.code} (${status}, TS: ${ei.tsRef || "NONE"}) auto-excluded from certified payment (₹${excludedAmt.toLocaleString("en-IN")}).`,
        amountInr: excludedAmt,
      });
    }

    return {
      code: String(ei.code || "EI").trim(),
      description: String(ei.description || "Extra Item").trim(),
      unit: String(ei.unit || "LS").trim(),
      rateInr: round2(rate),
      previousQty: prevQ,
      currentQty: curQ,
      cumulativeQty: cumQ,
      tsRef: ei.tsRef,
      status,
      previousAmountInr: prevAmt,
      currentAmountInr: curAmt,
      cumulativeAmountInr: cumAmt,
      excludedAmountInr: excludedAmt,
    };
  });

  const cumulativeWorkDoneInr = round2(entries.reduce((s, e) => s + e.cumulativeAmountInr, 0));
  const previousBilledWorkInr = round2(entries.reduce((s, e) => s + e.previousAmountInr, 0));
  const grossWorkDoneInr = round2(entries.reduce((s, e) => s + e.currentAmountInr, 0));
  const approvedExtraItemsInr = round2(extraItems.reduce((s, e) => s + e.currentAmountInr, 0));
  const excludedExtraItemsInr = round2(extraItems.reduce((s, e) => s + e.excludedAmountInr, 0));
  const escalationAddedInr = round2(Number(input.escalationAddedInr) || 0);
  const grossBillBeforeTaxInr = round2(Math.max(0, grossWorkDoneInr + approvedExtraItemsInr + escalationAddedInr));

  const gstPct = typeof input.gstPct === "number" && Number.isFinite(input.gstPct) ? Math.max(0, input.gstPct) : 18;
  const retentionPct =
    typeof input.retentionPct === "number" && Number.isFinite(input.retentionPct) ? Math.max(0, input.retentionPct) : 5;
  const tdsPct = typeof input.tdsPct === "number" && Number.isFinite(input.tdsPct) ? Math.max(0, input.tdsPct) : 2;
  const gstTdsPct =
    typeof input.gstTdsPct === "number" && Number.isFinite(input.gstTdsPct) ? Math.max(0, input.gstTdsPct) : 0;
  const labourCessPct =
    typeof input.labourCessPct === "number" && Number.isFinite(input.labourCessPct) ? Math.max(0, input.labourCessPct) : 1;

  const cgstInr = round2(grossBillBeforeTaxInr * (gstPct / 200));
  const sgstInr = round2(grossBillBeforeTaxInr * (gstPct / 200));
  const gstInr = round2(cgstInr + sgstInr);
  const grossBillWithGstInr = round2(grossBillBeforeTaxInr + gstInr);

  // Post-GST Non-Taxable Secured Advance (Form 26A)
  const securedAdvanceNetInr = round2(Number(input.securedAdvanceNetInr) || 0);
  const priorPeriodReversalCreditInr = round2(Math.max(0, Number(input.priorPeriodReversalCreditInr) || 0));
  const settledReversalEntryIds = Array.isArray(input.settledReversalEntryIds) ? input.settledReversalEntryIds.map((s) => String(s).trim()).filter(Boolean) : [];
  if (priorPeriodReversalCreditInr > 0) {
    auditFlags.push({
      code: "PRIOR_PERIOD_REVERSAL_CREDIT",
      severity: "info",
      message: `Applied ₹${priorPeriodReversalCreditInr.toLocaleString("en-IN")} post-certification reversal credit carry-forward (${settledReversalEntryIds.length || 1} reversal ref(s)).`,
      amountInr: priorPeriodReversalCreditInr,
    });
  }
  const grossCreditBeforeRecoveriesInr = round2(grossBillWithGstInr + securedAdvanceNetInr + priorPeriodReversalCreditInr);

  const rawRetention = round2(grossBillBeforeTaxInr * (retentionPct / 100));
  const prevRetCum = round2(Math.max(0, Number(input.previousRetentionCumulativeInr) || 0));
  const retentionCap = typeof input.retentionCapInr === "number" && input.retentionCapInr > 0 ? input.retentionCapInr : Infinity;
  const securityDepositRetentionInr = round2(Math.max(0, Math.min(retentionCap - prevRetCum, rawRetention)));

  const incomeTaxTdsInr = round2(grossBillBeforeTaxInr * (tdsPct / 100));
  const gstTdsInr = round2(grossBillBeforeTaxInr * (gstTdsPct / 100));
  const labourCessInr = round2(grossBillBeforeTaxInr * (labourCessPct / 100));
  const mobilizationAdvanceRecoveryInr = round2(Math.max(0, Number(input.mobilizationRecoveryInr) || 0));
  const mobilizationInterestInr = round2(Math.max(0, Number(input.mobilizationInterestInr) || 0));
  const materialPenalRecoveryInr = round2(Math.max(0, Number(input.materialPenalRecoveryInr) || 0));
  const weighbridgeDebitNoteInr = round2(Math.max(0, Number(input.weighbridgeDebitNoteInr) || 0));
  const adhocPaymentRecoveryInr = round2(Math.max(0, Number(input.adhocPaymentRecoveryInr) || 0));
  const statutoryHoldNetInr = round2(Number(input.statutoryHoldNetInr) || 0);

  let ncrEscrowHoldInr =
    typeof input.ncrHoldNetInr === "number" && Number.isFinite(input.ncrHoldNetInr)
      ? round2(input.ncrHoldNetInr)
      : round2(Math.max(0, Number(input.ncrHoldInr) || 0));

  let missingSeorSignoff = false;
  if (ncrEscrowHoldInr < 0) {
    if (!input.seorReleaseRef || !String(input.seorReleaseRef).trim()) {
      missingSeorSignoff = true;
      auditFlags.push({
        code: "SEOR_SIGNOFF_REQUIRED",
        severity: "critical",
        message: `Blocked release of ₹${Math.abs(ncrEscrowHoldInr).toLocaleString("en-IN")} structural NCR hold: explicit SEOR / Engineer-in-Charge sign-off reference is mandatory.`,
        amountInr: Math.abs(ncrEscrowHoldInr),
      });
      ncrEscrowHoldInr = 0; // Fail-closed: cannot release structural hold without SEOR reference!
    } else {
      auditFlags.push({
        code: "NCR_HOLD_SEOR_RELEASED",
        severity: "info",
        message: `Released ₹${Math.abs(ncrEscrowHoldInr).toLocaleString("en-IN")} structural NCR hold under SEOR authorization (${String(input.seorReleaseRef).trim()}).`,
        amountInr: Math.abs(ncrEscrowHoldInr),
      });
    }
  } else if (ncrEscrowHoldInr > 0) {
    auditFlags.push({
      code: "NCR_HOLD_ACTIVE",
      severity: "warn",
      message: `Active Quality NCR rectification lien of ₹${ncrEscrowHoldInr.toLocaleString("en-IN")} deducted from payout.`,
      amountInr: ncrEscrowHoldInr,
    });
  }

  if (materialPenalRecoveryInr > 0) {
    auditFlags.push({
      code: "MATERIAL_WASTAGE_PENAL_RECOVERY",
      severity: "warn",
      message: `Material theoretical vs. actual excess wastage penal recovery of ₹${materialPenalRecoveryInr.toLocaleString("en-IN")} applied.`,
      amountInr: materialPenalRecoveryInr,
    });
  }

  if (weighbridgeDebitNoteInr > 0) {
    auditFlags.push({
      code: "WEIGHBRIDGE_SHORT_DELIVERY_DEBIT",
      severity: "warn",
      message: `Gate weighbridge short-delivery PO debit note of ₹${weighbridgeDebitNoteInr.toLocaleString("en-IN")} deducted${input.weighbridgeDebitRef ? ` (${input.weighbridgeDebitRef})` : ""}.`,
      amountInr: weighbridgeDebitNoteInr,
    });
  }

  const totalDeductionsInr = round2(
    securityDepositRetentionInr +
      incomeTaxTdsInr +
      gstTdsInr +
      labourCessInr +
      mobilizationAdvanceRecoveryInr +
      mobilizationInterestInr +
      materialPenalRecoveryInr +
      weighbridgeDebitNoteInr +
      adhocPaymentRecoveryInr +
      statutoryHoldNetInr +
      ncrEscrowHoldInr
  );

  const netPayableRtgsInr = round2(Math.max(0, grossCreditBeforeRecoveriesInr - totalDeductionsInr));
  const paymentGateStatus: "RELEASE_ELIGIBLE" | "PARTIAL_HOLD_NCR" | "BLOCKED_ZERO_NET" =
    netPayableRtgsInr <= 0
      ? "BLOCKED_ZERO_NET"
      : ncrEscrowHoldInr > 0 || missingSeorSignoff
      ? "PARTIAL_HOLD_NCR"
      : "RELEASE_ELIGIBLE";

  const payload = {
    engine: "QUADILLAR_IS1200_MB_RABILL_V2" as const,
    standards: [
      "IS 1200 (Parts 1-28)",
      "CPWA Form 26 / Form 26A",
      "Income Tax Sec 393(1) / ex-194C",
      "BOCW Labour Cess",
    ],
    raBillNumber: String(input.raBillNumber || "RA-BILL-01").trim(),
    entries,
    extraItems,
    auditFlags,
    summary: {
      cumulativeWorkDoneInr,
      previousBilledWorkInr,
      grossWorkDoneInr,
      approvedExtraItemsInr,
      excludedExtraItemsInr,
      escalationAddedInr,
      grossBillBeforeTaxInr,
      gstPct,
      cgstInr,
      sgstInr,
      gstInr,
      grossBillWithGstInr,
      securedAdvanceNetInr,
      ...(priorPeriodReversalCreditInr > 0 ? { priorPeriodReversalCreditInr, settledReversalEntryIds } : {}),
      grossCreditBeforeRecoveriesInr,
      deductions: {
        securityDepositRetentionInr,
        incomeTaxTdsInr,
        gstTdsInr,
        labourCessInr,
        mobilizationAdvanceRecoveryInr,
        mobilizationInterestInr,
        materialPenalRecoveryInr,
        weighbridgeDebitNoteInr,
        adhocPaymentRecoveryInr,
        statutoryHoldNetInr,
        ncrEscrowHoldInr,
        totalDeductionsInr,
      },
      netPayableRtgsInr,
      paymentGateStatus,
    },
  };

  const certificateSha256 = sha256Canonical(payload);

  return { ...payload, certificateSha256 };
}
