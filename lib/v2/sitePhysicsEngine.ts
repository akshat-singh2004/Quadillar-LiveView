import { sha256Canonical } from "@/lib/v2/safeIngestion";
import crypto from "node:crypto";

export interface MaturityIntervalInput {
  tempC: number;
  durationHours: number;
}

export interface ConcreteMaturityInput {
  elementRef?: string;
  targetGradeMpa: number;
  datumTempC?: number; // Default 0 C (Nurse-Saul)
  ultimateStrengthMpa?: number; // Default 1.15 * targetGradeMpa
  rateConstantK?: number; // Default 0.0005 (C*hr)^-1
  offsetMaturityM0?: number; // Default 100 C*hr
  strippingThresholdPct?: number; // Default 70% of targetGradeMpa
  intervals: MaturityIntervalInput[];
}

export interface ConcreteMaturityResult {
  engine: "QUADILLAR_ASTM_C1074_MATURITY_V1";
  standards: ["ASTM C1074 (Nurse-Saul / Carino-Tank)", "IS 456:2000 Cl. 11.3 Formwork Stripping"];
  elementRef: string;
  targetGradeMpa: number;
  datumTempC: number;
  totalHours: number;
  peakTempC: number;
  maturityIndexCdegHr: number;
  estimatedStrengthMpa: number;
  requiredStrippingMpa: number;
  strengthRatioPct: number;
  thermalCrackRisk: boolean;
  gateVerdict: "SAFE_TO_STRIP_FORMWORK" | "HOLD_FORMWORK_SHORING";
  certificateSha256: string;
}

export type FootingShape = "STRIP" | "RECTANGULAR" | "SQUARE" | "CIRCULAR";

export interface GeotechSbcInput {
  footingRef?: string;
  footingShape: FootingShape;
  widthM: number; // B (or diameter for CIRCULAR)
  lengthM?: number; // L (required for RECTANGULAR)
  depthM: number; // Df
  cohesionKpa: number; // c
  frictionAngleDeg: number; // phi (0 to 45 deg)
  unitWeightKnM3: number; // gamma
  waterTableDepthM?: number; // Depth from ground surface Dw
  factorOfSafety?: number; // Default 2.5 per IS 6403 / IS 1904
  appliedColumnLoadKn?: number; // Optional P to check utilization
}

export interface GeotechSbcResult {
  engine: "QUADILLAR_IS6403_GEOTECH_V1";
  standards: ["IS 6403:1981 (Bearing Capacity of Shallow Foundations)", "IS 1904:1986"];
  footingRef: string;
  footingShape: FootingShape;
  factors: {
    nc: number;
    nq: number;
    ngamma: number;
    sc: number;
    sq: number;
    sgamma: number;
    dc: number;
    dq: number;
    dgamma: number;
    waterTableFactorW: number;
  };
  overburdenPressureKpa: number;
  netUltimateKpa: number;
  netSafeKpa: number;
  grossSafeKpa: number;
  footingAreaM2: number | null;
  appliedPressureKpa: number | null;
  utilizationPct: number | null;
  actualSafetyFactor: number | null;
  gateVerdict: "SAFE_FOOTING_DESIGN" | "BEARING_FAILURE_HOLD" | "SBC_CERTIFIED";
  certificateSha256: string;
}

export interface WindCraneInput {
  siteLabel?: string;
  basicWindSpeedMs: number; // Vb (e.g., 47 m/s Lucknow, 44 m/s Mumbai, 39 m/s Bengaluru)
  k1?: number; // Risk coefficient (default 1.0)
  k2?: number; // Terrain/height factor (default 1.0)
  k3?: number; // Topography factor (default 1.0)
  k4?: number; // Cyclonic importance factor (default 1.0)
  kd?: number; // Wind directionality factor (default 0.9)
  ka?: number; // Area averaging factor (default 0.9)
  kc?: number; // Combination factor (default 0.9)
  siteGustSpeedMs: number; // Live or forecast 3-sec site gust speed in m/s
  craneExposedAreaM2?: number; // Optional crane boom/mast windward area
  forceCoefficientCf?: number; // Default 1.6 for lattice tower crane
  mastHeightM?: number; // Lever arm height for overturning moment
  restoringMomentKnm?: number; // Counter-ballast / base restoring moment
}

export interface WindCraneResult {
  engine: "QUADILLAR_IS875_WIND_CRANE_V1";
  standards: ["IS 875 (Part 3):2015", "IS 4573 (Tower Crane Stability)"];
  siteLabel: string;
  designWindSpeedMs: number;
  designWindPressurePa: number;
  designWindPressureKpa: number;
  factoredDesignPressurePa: number;
  factoredDesignPressureKpa: number;
  siteGustSpeedMs: number;
  gustDynamicPressurePa: number;
  craneStability: {
    windForceKn: number;
    overturningMomentKnm: number;
    restoringMomentKnm: number;
    overturningSafetyFactor: number;
    stabilityOk: boolean;
  } | null;
  craneGateStatus: "NORMAL_OPERATIONS" | "CAUTION_REDUCED_LOAD" | "CRANE_LOCKOUT_IS875";
  certificateSha256: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

export function computeAstmC1074Maturity(input: ConcreteMaturityInput): ConcreteMaturityResult {
  const intervals = Array.isArray(input.intervals) ? input.intervals : [];
  if (intervals.length === 0) {
    throw new Error("Provide at least one temperature-duration reading under 'intervals[]'.");
  }

  const safeFinite = (v: unknown, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const targetGradeMpa = Math.max(10, Math.min(120, safeFinite(input.targetGradeMpa, 30)));
  const datumTempC = typeof input.datumTempC === "number" && Number.isFinite(input.datumTempC) ? input.datumTempC : 0;
  const su =
    typeof input.ultimateStrengthMpa === "number" && input.ultimateStrengthMpa > 0
      ? input.ultimateStrengthMpa
      : round2(targetGradeMpa * 1.15);
  const k =
    typeof input.rateConstantK === "number" && input.rateConstantK > 0 ? input.rateConstantK : 0.0005;
  const m0 =
    typeof input.offsetMaturityM0 === "number" && input.offsetMaturityM0 >= 0 ? input.offsetMaturityM0 : 100;
  const strippingPct =
    typeof input.strippingThresholdPct === "number" && input.strippingThresholdPct > 0
      ? Math.min(100, input.strippingThresholdPct)
      : 70;

  let totalHours = 0;
  let maturityIndex = 0;
  let peakTempC = -Infinity;

  for (const row of intervals) {
    const temp = Math.max(-40, Math.min(150, safeFinite(row?.tempC, 0)));
    const hrs = Math.max(0, Math.min(8760, safeFinite(row?.durationHours, 0)));
    if (temp > peakTempC) peakTempC = temp;
    totalHours += hrs;
    maturityIndex += Math.max(0, temp - datumTempC) * hrs;
  }

  if (!Number.isFinite(peakTempC)) peakTempC = 0;
  const effectiveM = Math.max(0, maturityIndex - m0);
  const estimatedStrengthMpa = round2(su * ((k * effectiveM) / (1 + k * effectiveM)));
  const requiredStrippingMpa = round2(targetGradeMpa * (strippingPct / 100));
  const strengthRatioPct = round2((estimatedStrengthMpa / targetGradeMpa) * 100);
  const thermalCrackRisk = peakTempC >= 70;
  const gateVerdict: ConcreteMaturityResult["gateVerdict"] =
    estimatedStrengthMpa >= requiredStrippingMpa ? "SAFE_TO_STRIP_FORMWORK" : "HOLD_FORMWORK_SHORING";

  const payload = {
    engine: "QUADILLAR_ASTM_C1074_MATURITY_V1" as const,
    standards: ["ASTM C1074 (Nurse-Saul / Carino-Tank)", "IS 456:2000 Cl. 11.3 Formwork Stripping"] as [
      "ASTM C1074 (Nurse-Saul / Carino-Tank)",
      "IS 456:2000 Cl. 11.3 Formwork Stripping",
    ],
    elementRef: String(input.elementRef || "RCC-ELEMENT-01").trim(),
    targetGradeMpa: round2(targetGradeMpa),
    datumTempC: round2(datumTempC),
    totalHours: round2(totalHours),
    peakTempC: round2(peakTempC),
    maturityIndexCdegHr: round2(maturityIndex),
    estimatedStrengthMpa,
    requiredStrippingMpa,
    strengthRatioPct,
    thermalCrackRisk,
    gateVerdict,
  };

  const certificateSha256 = sha256Canonical(payload);

  return { ...payload, certificateSha256 };
}

export function computeIs6403GeotechSbc(input: GeotechSbcInput): GeotechSbcResult {
  const shape = String(input.footingShape || "SQUARE").toUpperCase() as FootingShape;
  const safeNum = (v: unknown, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const B = Math.max(0.2, Math.min(100, safeNum(input.widthM, 2)));
  const L = shape === "RECTANGULAR" ? Math.max(B, Math.min(200, safeNum(input.lengthM, B * 1.5))) : B;
  const Df = Math.max(0, Math.min(50, safeNum(input.depthM, 1.5)));
  const c = Math.max(0, Math.min(2000, safeNum(input.cohesionKpa, 0)));
  const phiDeg = Math.min(45, Math.max(0, safeNum(input.frictionAngleDeg, 0)));
  const gamma = Math.max(10, Math.min(35, safeNum(input.unitWeightKnM3, 18)));
  const fos = typeof input.factorOfSafety === "number" && input.factorOfSafety >= 1 ? input.factorOfSafety : 2.5;
  const Dw =
    typeof input.waterTableDepthM === "number" && Number.isFinite(input.waterTableDepthM)
      ? Math.max(0, input.waterTableDepthM)
      : Df + B + 5;

  const phiRad = (phiDeg * Math.PI) / 180;
  const sqrtKp = Math.tan(Math.PI / 4 + phiRad / 2);

  let nc = 5.14;
  let nq = 1.0;
  let ngamma = 0.0;
  if (phiDeg > 0) {
    nq = Math.exp(Math.PI * Math.tan(phiRad)) * sqrtKp * sqrtKp;
    nc = (nq - 1) / Math.tan(phiRad);
    ngamma = 2 * (nq + 1) * Math.tan(phiRad);
  }

  let sc = 1.0;
  let sq = 1.0;
  let sgamma = 1.0;
  if (shape === "RECTANGULAR") {
    const ratio = B / L;
    sc = 1 + 0.2 * ratio;
    sq = 1 + 0.2 * ratio;
    sgamma = 1 - 0.4 * ratio;
  } else if (shape === "SQUARE") {
    sc = 1.3;
    sq = 1.2;
    sgamma = 0.8;
  } else if (shape === "CIRCULAR") {
    sc = 1.3;
    sq = 1.2;
    sgamma = 0.6;
  }

  const dc = 1 + 0.2 * (Df / B) * sqrtKp;
  const dq = phiDeg > 10 ? 1 + 0.1 * (Df / B) * sqrtKp : 1.0;
  const dgamma = dq;

  let waterTableFactorW = 1.0;
  if (Dw <= Df) waterTableFactorW = 0.5;
  else if (Dw < Df + B) waterTableFactorW = 0.5 + 0.5 * ((Dw - Df) / B);

  const overburdenPressureKpa = round2(gamma * Df);
  const term1 = c * nc * sc * dc;
  const term2 = overburdenPressureKpa * (nq - 1) * sq * dq;
  const term3 = 0.5 * B * gamma * ngamma * sgamma * dgamma * waterTableFactorW;

  const netUltimateRaw = term1 + term2 + term3;
  const netSafeRaw = netUltimateRaw / fos;
  const grossSafeRaw = netSafeRaw + overburdenPressureKpa;

  let footingAreaM2: number | null = null;
  if (shape === "SQUARE") footingAreaM2 = round3(B * B);
  else if (shape === "RECTANGULAR") footingAreaM2 = round3(B * L);
  else if (shape === "CIRCULAR") footingAreaM2 = round3((Math.PI * B * B) / 4);

  let appliedPressureKpa: number | null = null;
  let utilizationPct: number | null = null;
  let actualSafetyFactor: number | null = null;
  let gateVerdict: GeotechSbcResult["gateVerdict"] = "SBC_CERTIFIED";

  if (typeof input.appliedColumnLoadKn === "number" && Number.isFinite(input.appliedColumnLoadKn) && input.appliedColumnLoadKn > 0) {
    const denomArea = footingAreaM2 || B; // per meter run for STRIP
    appliedPressureKpa = round2(input.appliedColumnLoadKn / denomArea);
    utilizationPct = grossSafeRaw > 0 ? round2((appliedPressureKpa / grossSafeRaw) * 100) : 999;
    actualSafetyFactor = appliedPressureKpa > 0 ? round2((netUltimateRaw + overburdenPressureKpa) / appliedPressureKpa) : 0;
    gateVerdict = appliedPressureKpa <= grossSafeRaw ? "SAFE_FOOTING_DESIGN" : "BEARING_FAILURE_HOLD";
  }

  const payload = {
    engine: "QUADILLAR_IS6403_GEOTECH_V1" as const,
    standards: ["IS 6403:1981 (Bearing Capacity of Shallow Foundations)", "IS 1904:1986"] as [
      "IS 6403:1981 (Bearing Capacity of Shallow Foundations)",
      "IS 1904:1986",
    ],
    footingRef: String(input.footingRef || "FOOTING-F1").trim(),
    footingShape: shape,
    factors: {
      nc: round2(nc),
      nq: round2(nq),
      ngamma: round2(ngamma),
      sc: round3(sc),
      sq: round3(sq),
      sgamma: round3(sgamma),
      dc: round3(dc),
      dq: round3(dq),
      dgamma: round3(dgamma),
      waterTableFactorW: round3(waterTableFactorW),
    },
    overburdenPressureKpa,
    netUltimateKpa: round2(netUltimateRaw),
    netSafeKpa: round2(netSafeRaw),
    grossSafeKpa: round2(grossSafeRaw),
    footingAreaM2,
    appliedPressureKpa,
    utilizationPct,
    actualSafetyFactor,
    gateVerdict,
  };

  const certificateSha256 = sha256Canonical(payload);

  return { ...payload, certificateSha256 };
}

export function computeIs875WindCrane(input: WindCraneInput): WindCraneResult {
  const finitePos = (v: unknown, fallback: number): number =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
  const vb = Math.max(10, Math.min(120, finitePos(input.basicWindSpeedMs, 47)));
  const k1 = finitePos(input.k1, 1.0);
  const k2 = finitePos(input.k2, 1.0);
  const k3 = finitePos(input.k3, 1.0);
  const k4 = finitePos(input.k4, 1.0);
  const kd = finitePos(input.kd, 0.9);
  const ka = finitePos(input.ka, 0.9);
  const kc = finitePos(input.kc, 0.9);
  const rawGust = Number(input.siteGustSpeedMs);
  const siteGustSpeedMs = Number.isFinite(rawGust) ? Math.max(0, Math.min(150, rawGust)) : 0;

  const vz = vb * k1 * k2 * k3 * k4;
  const pz = 0.6 * vz * vz;
  const pdRaw = Math.max(0.7 * pz, kd * ka * kc * pz);
  const gustDynamicPressurePa = round2(0.6 * siteGustSpeedMs * siteGustSpeedMs);

  let craneStability: WindCraneResult["craneStability"] = null;
  if (
    typeof input.craneExposedAreaM2 === "number" &&
    input.craneExposedAreaM2 > 0 &&
    typeof input.mastHeightM === "number" &&
    input.mastHeightM > 0 &&
    typeof input.restoringMomentKnm === "number" &&
    input.restoringMomentKnm > 0
  ) {
    const cf = typeof input.forceCoefficientCf === "number" && input.forceCoefficientCf > 0 ? input.forceCoefficientCf : 1.6;
    const windForceKn = round2((pdRaw * cf * input.craneExposedAreaM2) / 1000);
    const overturningMomentKnm = round2(windForceKn * input.mastHeightM);
    const overturningSafetyFactor = overturningMomentKnm > 0 ? round2(input.restoringMomentKnm / overturningMomentKnm) : 99;
    craneStability = {
      windForceKn,
      overturningMomentKnm,
      restoringMomentKnm: round2(input.restoringMomentKnm),
      overturningSafetyFactor,
      stabilityOk: overturningSafetyFactor >= 1.5,
    };
  }

  const craneGateStatus: WindCraneResult["craneGateStatus"] =
    siteGustSpeedMs >= 15 || (craneStability !== null && !craneStability.stabilityOk)
      ? "CRANE_LOCKOUT_IS875"
      : siteGustSpeedMs >= 12
      ? "CAUTION_REDUCED_LOAD"
      : "NORMAL_OPERATIONS";

  const payload = {
    engine: "QUADILLAR_IS875_WIND_CRANE_V1" as const,
    standards: ["IS 875 (Part 3):2015", "IS 4573 (Tower Crane Stability)"] as [
      "IS 875 (Part 3):2015",
      "IS 4573 (Tower Crane Stability)",
    ],
    siteLabel: String(input.siteLabel || "Active Construction Site").trim(),
    designWindSpeedMs: round2(vz),
    designWindPressurePa: round2(pz),
    designWindPressureKpa: round3(pz / 1000),
    factoredDesignPressurePa: round2(pdRaw),
    factoredDesignPressureKpa: round3(pdRaw / 1000),
    siteGustSpeedMs: round2(siteGustSpeedMs),
    gustDynamicPressurePa,
    craneStability,
    craneGateStatus,
  };

  const certificateSha256 = sha256Canonical(payload);

  return { ...payload, certificateSha256 };
}
