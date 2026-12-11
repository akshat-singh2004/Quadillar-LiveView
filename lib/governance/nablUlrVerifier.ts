import crypto from "node:crypto";

export type NablUlrFormat =
  | "LEGACY_4DIGIT_CERT_18CHAR"
  | "CERT_4DIGIT_2026"
  | "CERT_5DIGIT_TC"
  | "NABL_2026_26CHAR";

export interface NablUlrParseResult {
  validFormat: boolean;
  normalizedUlr: string;
  format: NablUlrFormat | "INVALID";
  certificateNo: string | null;
  issueYear2Digit: number | null;
  issueYearFull: number | null;
  runningSerial: string | null;
  scopeFlag: "F" | "P" | "UNSPECIFIED";
  anomalies: string[];
}

export interface CubeAuditInput {
  projectId: string;
  elementGlobalId?: string;
  elementTag: string;
  ulrRawOrQrText: string;
  reportDateIso: string; // e.g. "2026-12-01"
  pourDateIso?: string; // Optional historical pour anchor (within 45d of reportDateIso)
  concreteGrade: string; // e.g. "M30", "M40", "M50"
  testAgeDays: 3 | 7 | 14 | 28 | number;
  cubeStrengthsMpa: number[]; // 3-cube sample per IS 456 Cl. 15.4
  claimedAccreditedLab?: boolean;
}

export interface NablCubeAuditVerdict {
  timestampUtc: string;
  projectId: string;
  elementTag: string;
  elementGlobalId: string | null;
  ulr: NablUlrParseResult;
  is456Check: {
    grade: string;
    fckMpa: number;
    testAgeDays: number;
    cubeStrengthsMpa: number[];
    meanMpa: number;
    minIndividualMpa: number;
    maxIndividualVariationPct: number;
    requiredMeanMpa: number;
    requiredMinIndividualMpa: number;
    passed: boolean;
    failures: string[];
  };
  gateDecision: "RELEASE_MILESTONE" | "HOLD_ESCROW_NCR";
  fraudFlags: string[];
  evidenceSha256: string;
}

const RE_NABL_2026_26 = /^(NABL[TCR]\d{2}\d{2}[A-Z]{2}\d{5})(\d{2})([0-9A-F]{8})([FP])?$/;
const RE_TC_5DIGIT = /^((?:TC|CC|RC)\d{5})(\d{2})([0-9A-F])?([0-9A-F]{8})([FP])?$/;
const RE_TC_4DIGIT_18 = /^((?:TC|CC|RC)\d{4})(\d{2})([0-9A-F])([0-9A-F]{8})([FP])$/;
const RE_TC_4DIGIT_16 = /^((?:TC|CC|RC)\d{4})(\d{2})([0-9A-F]{8})([FP])?$/;

export function extractUlrFromQrOrText(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  const urlMatch = cleaned.match(/ULR[^A-Z0-9]*([A-Z0-9]{16,27})/);
  if (urlMatch?.[1]) return urlMatch[1];
  const tokenMatch = cleaned.match(
    /\b((?:NABL[TCR]\d{4}[A-Z]{2}\d{7}[0-9A-F]{8}[FP]?)|(?:(?:TC|CC|RC)\d{6,7}[0-9A-F]{8,9}[FP]?))\b/
  );
  if (tokenMatch?.[1]) return tokenMatch[1];
  return cleaned.replace(/[^A-Z0-9]/g, "");
}

export function parseAndValidateNablUlr(
  rawInput: string,
  reportDateIso?: string,
  pourDateIso?: string
): NablUlrParseResult {
  const anomalies: string[] = [];
  if (/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]|[^\x20-\x7E]/.test(rawInput || "")) {
    anomalies.push(
      "Unicode/homoglyph tampering detected in NABL ULR input (invisible zero-width or non-ASCII characters prohibited)."
    );
  }
  const ulr = extractUlrFromQrOrText(rawInput);

  let format: NablUlrFormat | "INVALID" = "INVALID";
  let certificateNo: string | null = null;
  let yy: number | null = null;
  let runningSerial: string | null = null;
  let scopeFlag: "F" | "P" | "UNSPECIFIED" = "UNSPECIFIED";

  let m: RegExpMatchArray | null = null;
  if ((m = ulr.match(RE_NABL_2026_26))) {
    format = "NABL_2026_26CHAR";
    certificateNo = m[1];
    yy = Number(m[2]);
    runningSerial = m[3];
    scopeFlag = (m[4] as "F" | "P" | undefined) ?? "UNSPECIFIED";
  } else if ((m = ulr.match(RE_TC_5DIGIT))) {
    format = "CERT_5DIGIT_TC";
    certificateNo = `${m[1].slice(0, 2)}-${m[1].slice(2)}`;
    yy = Number(m[2]);
    runningSerial = m[4];
    scopeFlag = (m[5] as "F" | "P" | undefined) ?? "UNSPECIFIED";
  } else if ((m = ulr.match(RE_TC_4DIGIT_18))) {
    format = "LEGACY_4DIGIT_CERT_18CHAR";
    certificateNo = `${m[1].slice(0, 2)}-${m[1].slice(2)}`;
    yy = Number(m[2]);
    runningSerial = m[4];
    scopeFlag = m[5] as "F" | "P";
  } else if ((m = ulr.match(RE_TC_4DIGIT_16))) {
    format = "CERT_4DIGIT_2026";
    certificateNo = `${m[1].slice(0, 2)}-${m[1].slice(2)}`;
    yy = Number(m[2]);
    runningSerial = m[3];
    scopeFlag = (m[4] as "F" | "P" | undefined) ?? "UNSPECIFIED";
  } else {
    anomalies.push(`Invalid NABL ULR structure ('${ulr || "EMPTY"}'): does not match NABL TC/CC/RC or 2026 CAB format.`);
  }

  const issueYearFull = yy !== null ? 2000 + yy : null;

  if (runningSerial && /^0+$/.test(runningSerial)) {
    anomalies.push("Forged ULR indicator: running report serial cannot be all zeros (00000000).");
  }

  if (reportDateIso && issueYearFull !== null) {
    const parsed = Date.parse(reportDateIso);
    if (Number.isNaN(parsed)) {
      anomalies.push(`Invalid reportDateIso '${reportDateIso}'.`);
    } else {
      const repYear = new Date(parsed).getUTCFullYear();
      if (repYear !== issueYearFull) {
        anomalies.push(
          `Year mismatch fraud alert: ULR encodes calendar year ${issueYearFull}, but report date is ${repYear}.`
        );
      }
      if (parsed > Date.now() + 24 * 3600 * 1000) {
        anomalies.push("Post-dated lab certificate detected (reportDateIso is in the future).");
      }
      const ageDays = (Date.now() - parsed) / 86_400_000;
      let historicalMatched = false;
      if (pourDateIso) {
        const pourMs = Date.parse(pourDateIso);
        if (!Number.isNaN(pourMs)) {
          const deltaDays = (parsed - pourMs) / 86_400_000;
          if (deltaDays >= 1 && deltaDays <= 60) historicalMatched = true;
        }
      }
      if (ageDays > 365 && !historicalMatched) {
        anomalies.push(
          `Stale/recycled lab certificate: reportDateIso (${reportDateIso}) is ${Math.floor(ageDays)} days old (>365d limit for live pour release).`
        );
      }
    }
  }

  if (scopeFlag === "P") {
    anomalies.push("Partial-scope ULR ('P' suffix): contains non-accredited parameters; full NABL scope ('F') required for structural release.");
  }

  return {
    validFormat: format !== "INVALID",
    normalizedUlr: ulr,
    format,
    certificateNo,
    issueYear2Digit: yy,
    issueYearFull,
    runningSerial,
    scopeFlag,
    anomalies,
  };
}

function parseGradeFck(grade: string): { fck: number; valid: boolean } {
  const m = grade.trim().toUpperCase().match(/^M\s*(10|15|20|25|30|35|40|45|50|55|60|65|70|75|80|85|90|95|100)$/);
  return m ? { fck: Number(m[1]), valid: true } : { fck: 25, valid: false };
}

export function auditNablCubeReport(input: CubeAuditInput): NablCubeAuditVerdict {
  const ulr = parseAndValidateNablUlr(input.ulrRawOrQrText, input.reportDateIso, input.pourDateIso);
  const fraudFlags = [...ulr.anomalies];

  if (input.claimedAccreditedLab !== false && !ulr.validFormat) {
    fraudFlags.push("Missing verifiable NABL ULR on claimed accredited concrete test report.");
  }

  const gradeParsed = parseGradeFck(input.concreteGrade);
  const fck = gradeParsed.fck;
  const cubes = input.cubeStrengthsMpa.filter((n) => Number.isFinite(n) && n > 0 && n <= 150);
  const hasImpossibleCube = input.cubeStrengthsMpa.some((n) => !Number.isFinite(n) || n <= 0 || n > 150);
  const rawMeanMpa = cubes.length ? cubes.reduce((a, b) => a + b, 0) / cubes.length : 0;
  const rawMinIndividualMpa = cubes.length ? Math.min(...cubes) : 0;
  const meanMpa = Number(rawMeanMpa.toFixed(2));
  const minIndividualMpa = Number(rawMinIndividualMpa.toFixed(2));

  // IS 456:2000 Cl. 15.4: individual variation of any specimen from sample mean must be <= +/-15%
  const maxIndividualVariationPct =
    cubes.length && meanMpa > 0
      ? Number((Math.max(...cubes.map((c) => Math.abs(c - meanMpa) / meanMpa)) * 100).toFixed(2))
      : 0;

  // IS 456:2000 Amendment 4 Table 11 (Note 2 single-sample 28d: mean >= fck + 4.0 MPa, individual >= fck - 3.0 MPa; M15 uses fck + 3.0 / fck - 2.0)
  let requiredMeanMpa: number;
  let requiredMinIndividualMpa: number;
  // IS 456:2000 Amd. 4: only exact early checkpoints (<=3d, <=7d, <=14d) use reduced indicative ratios; >14d requires full 28-day compliance
  if (input.testAgeDays > 14) {
    requiredMeanMpa = Number((fck + (fck >= 20 ? 4.0 : 3.0)).toFixed(2));
    requiredMinIndividualMpa = Number((fck - (fck >= 20 ? 3.0 : 2.0)).toFixed(2));
  } else if (input.testAgeDays > 7) {
    requiredMeanMpa = Number((fck * 0.85).toFixed(2));
    requiredMinIndividualMpa = Number((fck * 0.80).toFixed(2));
  } else if (input.testAgeDays > 3) {
    requiredMeanMpa = Number((fck * 0.65).toFixed(2));
    requiredMinIndividualMpa = Number((fck * 0.60).toFixed(2));
  } else {
    requiredMeanMpa = Number((fck * 0.40).toFixed(2));
    requiredMinIndividualMpa = Number((fck * 0.35).toFixed(2));
  }

  const failures: string[] = [];
  if (!gradeParsed.valid) {
    failures.push(`Invalid IS 456 concrete grade '${input.concreteGrade}' (allowed M10–M100 in 5 MPa increments).`);
  }
  if (!Number.isInteger(input.testAgeDays) || input.testAgeDays < 1 || input.testAgeDays > 365) {
    failures.push(`Invalid concrete test age '${input.testAgeDays}' days (IS 456 requires an integer age between 1 and 365 days).`);
  }
  if (hasImpossibleCube) {
    failures.push("Physically impossible cube compressive strength detected (allowed range >0 to 150 MPa).");
  }
  if (cubes.length < 3 || cubes.length > 6) {
    failures.push(`IS 456 Cl. 15.4 requires 3 specimens per sample (max 6 for split check; received ${cubes.length}).`);
  }
  if (cubes.length > 0) {
    if (rawMeanMpa + 1e-9 < requiredMeanMpa) {
      failures.push(
        `Exact mean strength ${rawMeanMpa.toFixed(4)} MPa < IS 456 Amd.4 Table 11 limit ${requiredMeanMpa} MPa for ${input.concreteGrade} (${input.testAgeDays}d).`
      );
    }
    if (rawMinIndividualMpa + 1e-9 < requiredMinIndividualMpa) {
      failures.push(`Lowest individual cube ${rawMinIndividualMpa.toFixed(4)} MPa < IS 456 floor ${requiredMinIndividualMpa} MPa.`);
    }
    if (maxIndividualVariationPct > 15.0) {
      failures.push(
        `Individual specimen variation ${maxIndividualVariationPct}% exceeds ±15% of sample mean (IS 456 Cl. 15.4 invalid sample).`
      );
    }
  }

  const is456Passed = failures.length === 0;
  const gateDecision: NablCubeAuditVerdict["gateDecision"] =
    is456Passed && fraudFlags.length === 0 ? "RELEASE_MILESTONE" : "HOLD_ESCROW_NCR";

  const bodyWithoutHash = {
    timestampUtc: new Date().toISOString(),
    projectId: input.projectId,
    elementTag: input.elementTag,
    elementGlobalId: input.elementGlobalId ?? null,
    ulr,
    is456Check: {
      grade: input.concreteGrade.toUpperCase(),
      fckMpa: fck,
      testAgeDays: input.testAgeDays,
      cubeStrengthsMpa: cubes,
      meanMpa,
      minIndividualMpa,
      maxIndividualVariationPct,
      requiredMeanMpa,
      requiredMinIndividualMpa,
      passed: is456Passed,
      failures,
    },
    gateDecision,
    fraudFlags,
  };

  const evidenceSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(bodyWithoutHash))
    .digest("hex");

  return { ...bodyWithoutHash, evidenceSha256 };
}
