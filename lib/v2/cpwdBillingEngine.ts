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
  effectiveFactor?: number; // Default 0.85 per CPWD GCC Clause 10CC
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
  rateInr: number;
}

export interface ComputedMbLine extends MbLineInput {
  grossQty: number;
  netCumulativeQty: number;
  previousQty: number;
  currentBillQty: number;
  cumulativeAmountInr: number;
  previousAmountInr: number;
  currentAmountInr: number;
}

export interface RaBillCascadeInput {
  raBillNumber?: string;
  mbEntries: MbLineInput[];
  escalationAddedInr?: number;
  gstPct?: number;
  retentionPct?: number;
  tdsPct?: number;
  gstTdsPct?: number;
  labourCessPct?: number;
  mobilizationRecoveryInr?: number;
  ncrHoldInr?: number;
}

export interface RaBillCascadeResult {
  engine: "QUADILLAR_IS1200_MB_RABILL_V1";
  standards: ["IS 1200 (Parts 1-28)", "CPWD GCC Clause 7/8/9", "Income Tax Sec 194C", "BOCW Cess Act"];
  raBillNumber: string;
  entries: ComputedMbLine[];
  summary: {
    cumulativeWorkDoneInr: number;
    previousBilledWorkInr: number;
    grossWorkDoneInr: number;
    escalationAddedInr: number;
    grossBillBeforeTaxInr: number;
    gstPct: number;
    gstInr: number;
    grossBillWithGstInr: number;
    deductions: {
      securityDepositRetentionInr: number;
      incomeTaxTdsInr: number;
      gstTdsInr: number;
      labourCessInr: number;
      mobilizationAdvanceRecoveryInr: number;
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
  const computed10Ca: Clause10CaItemResult[] = (clause10CaItems || []).map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const baseRate = Math.max(0, Number(item.baseRateInr) || 0);
    const ci0 = Number(item.baseIndex) || 0;
    const ci = Number(item.currentIndex) || 0;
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

  const certificateSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");

  return { ...payload, certificateSha256 };
}

export function computeIs1200MbAndRaBill(input: RaBillCascadeInput): RaBillCascadeResult {
  const rawLines = Array.isArray(input.mbEntries) ? input.mbEntries : [];
  if (rawLines.length === 0) {
    throw new Error("Provide at least one IS 1200 Measurement Book entry under 'mbEntries[]'.");
  }

  const entries: ComputedMbLine[] = rawLines.map((line, idx) => {
    const nos = Math.max(0, Number(line.nos) || 0);
    const L = line.lengthM !== undefined && line.lengthM !== null && Number(line.lengthM) > 0 ? Number(line.lengthM) : 1;
    const B = line.breadthM !== undefined && line.breadthM !== null && Number(line.breadthM) > 0 ? Number(line.breadthM) : 1;
    const D = line.depthM !== undefined && line.depthM !== null && Number(line.depthM) > 0 ? Number(line.depthM) : 1;
    const ded = Math.max(0, Number(line.deductionQty) || 0);
    const prevQty = round3(Math.max(0, Number(line.previousBilledQty) || 0));
    const rate = Math.max(0, Number(line.rateInr) || 0);

    const grossQty = round3(nos * L * B * D);
    const netCumulativeQty = round3(Math.max(0, grossQty - ded));
    const currentBillQty = round3(Math.max(0, netCumulativeQty - prevQty));

    return {
      boqCode: String(line.boqCode || `BOQ-${idx + 1}`).trim(),
      description: String(line.description || `Measured Item ${idx + 1}`).trim(),
      unit: String(line.unit || "cum").trim(),
      nos,
      lengthM: L,
      breadthM: B,
      depthM: D,
      deductionQty: ded,
      previousBilledQty: prevQty,
      rateInr: round2(rate),
      grossQty,
      netCumulativeQty,
      previousQty: prevQty,
      currentBillQty,
      cumulativeAmountInr: round2(netCumulativeQty * rate),
      previousAmountInr: round2(prevQty * rate),
      currentAmountInr: round2(currentBillQty * rate),
    };
  });

  const cumulativeWorkDoneInr = round2(entries.reduce((s, e) => s + e.cumulativeAmountInr, 0));
  const previousBilledWorkInr = round2(entries.reduce((s, e) => s + e.previousAmountInr, 0));
  const grossWorkDoneInr = round2(entries.reduce((s, e) => s + e.currentAmountInr, 0));
  const escalationAddedInr = round2(Number(input.escalationAddedInr) || 0);
  const grossBillBeforeTaxInr = round2(Math.max(0, grossWorkDoneInr + escalationAddedInr));

  const gstPct = typeof input.gstPct === "number" && Number.isFinite(input.gstPct) ? Math.max(0, input.gstPct) : 18;
  const retentionPct =
    typeof input.retentionPct === "number" && Number.isFinite(input.retentionPct) ? Math.max(0, input.retentionPct) : 5;
  const tdsPct = typeof input.tdsPct === "number" && Number.isFinite(input.tdsPct) ? Math.max(0, input.tdsPct) : 2;
  const gstTdsPct =
    typeof input.gstTdsPct === "number" && Number.isFinite(input.gstTdsPct) ? Math.max(0, input.gstTdsPct) : 0;
  const labourCessPct =
    typeof input.labourCessPct === "number" && Number.isFinite(input.labourCessPct) ? Math.max(0, input.labourCessPct) : 1;

  const gstInr = round2(grossBillBeforeTaxInr * (gstPct / 100));
  const grossBillWithGstInr = round2(grossBillBeforeTaxInr + gstInr);

  const securityDepositRetentionInr = round2(grossBillBeforeTaxInr * (retentionPct / 100));
  const incomeTaxTdsInr = round2(grossBillBeforeTaxInr * (tdsPct / 100));
  const gstTdsInr = round2(grossBillBeforeTaxInr * (gstTdsPct / 100));
  const labourCessInr = round2(grossBillBeforeTaxInr * (labourCessPct / 100));
  const mobilizationAdvanceRecoveryInr = round2(Math.max(0, Number(input.mobilizationRecoveryInr) || 0));
  const ncrEscrowHoldInr = round2(Math.max(0, Number(input.ncrHoldInr) || 0));

  const totalDeductionsInr = round2(
    securityDepositRetentionInr +
      incomeTaxTdsInr +
      gstTdsInr +
      labourCessInr +
      mobilizationAdvanceRecoveryInr +
      ncrEscrowHoldInr
  );

  const netPayableRtgsInr = round2(Math.max(0, grossBillWithGstInr - totalDeductionsInr));
  const paymentGateStatus: "RELEASE_ELIGIBLE" | "PARTIAL_HOLD_NCR" | "BLOCKED_ZERO_NET" =
    netPayableRtgsInr <= 0
      ? "BLOCKED_ZERO_NET"
      : ncrEscrowHoldInr > 0
      ? "PARTIAL_HOLD_NCR"
      : "RELEASE_ELIGIBLE";

  const payload = {
    engine: "QUADILLAR_IS1200_MB_RABILL_V1" as const,
    standards: ["IS 1200 (Parts 1-28)", "CPWD GCC Clause 7/8/9", "Income Tax Sec 194C", "BOCW Cess Act"] as [
      "IS 1200 (Parts 1-28)",
      "CPWD GCC Clause 7/8/9",
      "Income Tax Sec 194C",
      "BOCW Cess Act",
    ],
    raBillNumber: String(input.raBillNumber || "RA-BILL-01").trim(),
    entries,
    summary: {
      cumulativeWorkDoneInr,
      previousBilledWorkInr,
      grossWorkDoneInr,
      escalationAddedInr,
      grossBillBeforeTaxInr,
      gstPct,
      gstInr,
      grossBillWithGstInr,
      deductions: {
        securityDepositRetentionInr,
        incomeTaxTdsInr,
        gstTdsInr,
        labourCessInr,
        mobilizationAdvanceRecoveryInr,
        ncrEscrowHoldInr,
        totalDeductionsInr,
      },
      netPayableRtgsInr,
      paymentGateStatus,
    },
  };

  const certificateSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");

  return { ...payload, certificateSha256 };
}
