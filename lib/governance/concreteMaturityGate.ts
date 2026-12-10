import crypto from "node:crypto";

export interface TemperatureSample {
  elapsedHours: number; // Hours since concrete placement
  coreTempC: number;
  surfaceTempC?: number;
}

export interface ConcreteMaturityInput {
  projectId: string;
  pourId: string;
  elementGlobalId?: string;
  elementClass: "VERTICAL_WALL_COLUMN" | "SLAB_BEAM_SOFFIT";
  concreteGrade: string; // e.g. "M30", "M40", "M50"
  devEui: string; // LoRaWAN sensor DevEUI
  datumTempC?: number; // ASTM C1074 default = -10 C
  samples: TemperatureSample[];
}

export interface MaturityGateVerdict {
  timestampUtc: string;
  projectId: string;
  pourId: string;
  elementGlobalId: string | null;
  elementClass: ConcreteMaturityInput["elementClass"];
  devEui: string;
  concreteGrade: string;
  fckMpa: number;
  metrics: {
    curingAgeHours: number;
    curingAgeDays: number;
    nurseSaulMaturityDegCHr: number;
    estimatedStrengthMpa: number;
    requiredStrippingMpa: number;
    strengthRatioPct: number;
    peakCoreTempC: number;
    maxThermalDifferentialC: number;
  };
  thermalAlerts: string[];
  blockingReasons: string[];
  deshutteringDecision: "APPROVE_DESHUTTERING" | "HOLD_FORMWORK_CURING" | "THERMAL_CRACK_INTERVENTION";
  evidenceSha256: string;
}

function parseFck(grade: string): number {
  const m = grade.trim().toUpperCase().match(/M\s*(\d{2,3})/);
  return m ? Number(m[1]) : 30;
}

/**
 * ASTM C1074 Nurse-Saul Maturity + Plowman logarithmic strength estimation.
 * Calibrated so OPC concrete reaches ~1.05 * fck around M = 18,500 C-hr (~28d @ 18-20C above -10C datum).
 */
export function evaluateConcreteMaturity(input: ConcreteMaturityInput): MaturityGateVerdict {
  const fck = parseFck(input.concreteGrade);
  const t0 = typeof input.datumTempC === "number" ? input.datumTempC : -10.0;
  const sorted = [...input.samples]
    .filter((s) => Number.isFinite(s.elapsedHours) && Number.isFinite(s.coreTempC))
    .sort((a, b) => a.elapsedHours - b.elapsedHours);

  let maturityDegCHr = 0;
  let peakCoreTempC = -999;
  let maxThermalDiffC = 0;

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur.coreTempC > peakCoreTempC) peakCoreTempC = cur.coreTempC;
    if (typeof cur.surfaceTempC === "number" && Number.isFinite(cur.surfaceTempC)) {
      const diff = Math.abs(cur.coreTempC - cur.surfaceTempC);
      if (diff > maxThermalDiffC) maxThermalDiffC = diff;
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      const dt = Math.max(0, cur.elapsedHours - prev.elapsedHours);
      const avgT = (cur.coreTempC + prev.coreTempC) / 2.0;
      maturityDegCHr += Math.max(0, avgT - t0) * dt;
    } else if (cur.elapsedHours > 0) {
      maturityDegCHr += Math.max(0, cur.coreTempC - t0) * cur.elapsedHours;
    }
  }

  const curingAgeHours = sorted.length ? sorted[sorted.length - 1].elapsedHours : 0;
  const curingAgeDays = Number((curingAgeHours / 24).toFixed(2));
  maturityDegCHr = Number(maturityDegCHr.toFixed(1));
  if (peakCoreTempC === -999) peakCoreTempC = 0;
  maxThermalDiffC = Number(maxThermalDiffC.toFixed(1));

  // Plowman logarithmic maturity curve calibrated to target 28-day mean (fck + 5 MPa)
  // Valid for M >= 150 C-hr (~5 hours post-set)
  const target28dMean = fck + 5.0;
  const estimatedStrengthMpa =
    maturityDegCHr <= 150
      ? 0
      : Number(
          Math.max(
            0,
            Math.min(
              target28dMean * 1.15,
              target28dMean * (0.48 * Math.log10(maturityDegCHr) - 1.04)
            )
          ).toFixed(2)
        );

  // IS 456:2000 Cl. 11.3.1 + structural stripping thresholds
  const requiredStrippingMpa =
    input.elementClass === "VERTICAL_WALL_COLUMN"
      ? Number(Math.max(12.0, 0.45 * fck).toFixed(2))
      : Number((0.70 * fck).toFixed(2));
  const minHoursGuard = input.elementClass === "VERTICAL_WALL_COLUMN" ? 16 : 72;

  const thermalAlerts: string[] = [];
  if (peakCoreTempC > 70.0) {
    thermalAlerts.push(
      `DEF Thermal Risk: Peak core hydration temperature ${peakCoreTempC.toFixed(1)}°C > 70.0°C ceiling (Delayed Ettringite Formation risk).`
    );
  }
  if (maxThermalDiffC > 20.0) {
    thermalAlerts.push(
      `Thermal Cracking Differential: Core-to-surface ΔT = ${maxThermalDiffC.toFixed(1)}°C > 20.0°C limit (apply insulated curing blankets immediately).`
    );
  }

  const blockingReasons: string[] = [];
  if (sorted.length < 2) {
    blockingReasons.push("Insufficient LoRaWAN curing telemetry samples (need >= 2 timestamped readings).");
  }
  if (curingAgeHours < minHoursGuard) {
    blockingReasons.push(
      `IS 456 Cl. 11.3.1 minimum curing hold: ${curingAgeHours}h elapsed < ${minHoursGuard}h floor for ${input.elementClass}.`
    );
  }
  if (estimatedStrengthMpa < requiredStrippingMpa) {
    blockingReasons.push(
      `In-situ maturity strength ${estimatedStrengthMpa} MPa < required stripping threshold ${requiredStrippingMpa} MPa (${input.concreteGrade}).`
    );
  }

  const deshutteringDecision: MaturityGateVerdict["deshutteringDecision"] =
    thermalAlerts.length > 0
      ? "THERMAL_CRACK_INTERVENTION"
      : blockingReasons.length > 0
      ? "HOLD_FORMWORK_CURING"
      : "APPROVE_DESHUTTERING";

  const body = {
    timestampUtc: new Date().toISOString(),
    projectId: input.projectId,
    pourId: input.pourId,
    elementGlobalId: input.elementGlobalId ?? null,
    elementClass: input.elementClass,
    devEui: input.devEui,
    concreteGrade: input.concreteGrade.toUpperCase(),
    fckMpa: fck,
    metrics: {
      curingAgeHours,
      curingAgeDays,
      nurseSaulMaturityDegCHr: maturityDegCHr,
      estimatedStrengthMpa,
      requiredStrippingMpa,
      strengthRatioPct: Number(((100 * estimatedStrengthMpa) / Math.max(fck, 1)).toFixed(1)),
      peakCoreTempC: Number(peakCoreTempC.toFixed(1)),
      maxThermalDifferentialC: maxThermalDiffC,
    },
    thermalAlerts,
    blockingReasons,
    deshutteringDecision,
  };

  const evidenceSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(body))
    .digest("hex");

  return { ...body, evidenceSha256 };
}

/** Parse ChirpStack v4 HTTP integration uplink payload into ConcreteMaturityInput */
export function parseChirpStackPayload(raw: Record<string, unknown>): ConcreteMaturityInput {
  const deviceInfo = (raw.deviceInfo as Record<string, unknown> | undefined) || {};
  const obj = (raw.object as Record<string, unknown> | undefined) || raw;
  const tags = (deviceInfo.tags as Record<string, unknown> | undefined) || {};

  const samplesRaw = Array.isArray(obj.samples)
    ? (obj.samples as TemperatureSample[])
    : typeof obj.coreTempC === "number"
    ? [
        { elapsedHours: 0, coreTempC: Number(obj.placementTempC ?? 28), surfaceTempC: Number(obj.surfaceTempC ?? 25) },
        {
          elapsedHours: Number(obj.elapsedHours ?? 24),
          coreTempC: Number(obj.coreTempC),
          surfaceTempC: typeof obj.surfaceTempC === "number" ? Number(obj.surfaceTempC) : undefined,
        },
      ]
    : [];

  return {
    projectId: String(obj.projectId || tags.project_id || "vanguard-tower-a"),
    pourId: String(obj.pourId || tags.pour_id || `POUR-${String(deviceInfo.deviceName || "LORA-01")}`),
    elementGlobalId: (obj.elementGlobalId || tags.ifc_guid) ? String(obj.elementGlobalId || tags.ifc_guid) : undefined,
    elementClass: obj.elementClass === "VERTICAL_WALL_COLUMN" ? "VERTICAL_WALL_COLUMN" : "SLAB_BEAM_SOFFIT",
    concreteGrade: String(obj.concreteGrade || tags.concrete_grade || "M30"),
    devEui: String(deviceInfo.devEui || obj.devEui || "a84041000181c201"),
    datumTempC: typeof obj.datumTempC === "number" ? obj.datumTempC : -10.0,
    samples: samplesRaw,
  };
}
