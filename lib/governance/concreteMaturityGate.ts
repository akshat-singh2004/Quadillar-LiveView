import crypto from "node:crypto";

export interface TemperatureSample {
  elapsedHours: number; // Hours since concrete placement
  coreTempC: number;
  surfaceTempC?: number;
}

export type ConcreteElementClass =
  | "VERTICAL_WALL_COLUMN"
  | "SLAB_SOFFIT"
  | "BEAM_SOFFIT"
  | "PROPS_LONG_SPAN"
  | "SLAB_BEAM_SOFFIT";

export interface ConcreteMaturityInput {
  projectId: string;
  pourId: string;
  elementGlobalId?: string;
  elementClass: ConcreteElementClass;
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
  elementClass: ConcreteElementClass;
  devEui: string;
  concreteGrade: string;
  fckMpa: number;
  metrics: {
    curingAgeHours: number;
    curingAgeDays: number;
    nurseSaulMaturityDegCHr: number;
    estimatedStrengthMpa: number;
    requiredStrippingMpa: number;
    minCuringHoursRequired: number;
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

export function getIs456StrippingRules(elementClass: ConcreteElementClass, fck: number): {
  minHours: number;
  requiredMpa: number;
  clauseNote: string;
} {
  switch (elementClass) {
    case "VERTICAL_WALL_COLUMN":
      return { minHours: 16, requiredMpa: Number(Math.max(12.0, 0.45 * fck).toFixed(2)), clauseNote: "IS 456 Cl. 11.3.1(a) Vertical Formwork (16-24h)" };
    case "SLAB_SOFFIT":
      return { minHours: 72, requiredMpa: Number((0.65 * fck).toFixed(2)), clauseNote: "IS 456 Cl. 11.3.1(b) Slab Soffit w/ Immediate Re-propping (3d)" };
    case "PROPS_LONG_SPAN":
      return { minHours: 336, requiredMpa: Number((0.85 * fck).toFixed(2)), clauseNote: "IS 456 Cl. 11.3.1(d) Props to Long-Span Slabs/Beams (14d)" };
    case "BEAM_SOFFIT":
    case "SLAB_BEAM_SOFFIT":
    default:
      // Fail-safe: combined SLAB_BEAM_SOFFIT uses stricter 7-day beam soffit floor (168h)
      return { minHours: 168, requiredMpa: Number((0.70 * fck).toFixed(2)), clauseNote: "IS 456 Cl. 11.3.1(c) Beam Soffit w/ Props Refixed (7d)" };
  }
}

/**
 * ASTM C1074 Nurse-Saul Maturity + Plowman logarithmic strength estimation.
 * Calibrated so OPC reaches ~1.00 * (fck + 5) around M = 18,500 °C·hr.
 */
export function evaluateConcreteMaturity(input: ConcreteMaturityInput): MaturityGateVerdict {
  const fck = parseFck(input.concreteGrade);
  const rawT0 = typeof input.datumTempC === "number" && Number.isFinite(input.datumTempC) ? input.datumTempC : -10.0;
  const datumOutOfRange = rawT0 < -12.0 || rawT0 > 0.0;
  const t0 = Math.max(-12.0, Math.min(0.0, rawT0));

  const telemetryTamperAlerts: string[] = [];
  if (datumOutOfRange) {
    telemetryTamperAlerts.push(
      `ASTM C1074 datumTempC tampering detected (${rawT0}°C outside legal range [-12°C, 0°C]).`
    );
  }
  const hasInvalidSample = input.samples.some(
    (s) =>
      !Number.isFinite(s.elapsedHours) ||
      s.elapsedHours < 0 ||
      s.elapsedHours > 2400 ||
      !Number.isFinite(s.coreTempC) ||
      s.coreTempC < -10 ||
      s.coreTempC > 110 ||
      (typeof s.surfaceTempC === "number" && (!Number.isFinite(s.surfaceTempC) || s.surfaceTempC < -20 || s.surfaceTempC > 110))
  );
  if (hasInvalidSample) {
    telemetryTamperAlerts.push(
      "Corrupt or negative LoRaWAN telemetry sample detected (elapsedHours must be 0..2400h; temperatures -10..110°C)."
    );
  }

  const sorted = [...input.samples]
    .filter(
      (s) =>
        Number.isFinite(s.elapsedHours) &&
        s.elapsedHours >= 0 &&
        s.elapsedHours <= 2400 &&
        Number.isFinite(s.coreTempC) &&
        s.coreTempC >= -10 &&
        s.coreTempC <= 110
    )
    .sort((a, b) => a.elapsedHours - b.elapsedHours);

  let maturityDegCHr = 0;
  let peakCoreTempC = -999;
  let minCoreTempC = 999;
  let maxThermalDiffC = 0;
  let validSurfaceSamples = 0;
  let highHeatMissingSurfaceCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur.coreTempC > peakCoreTempC) peakCoreTempC = cur.coreTempC;
    if (cur.coreTempC < minCoreTempC) minCoreTempC = cur.coreTempC;
    if (typeof cur.surfaceTempC === "number" && Number.isFinite(cur.surfaceTempC)) {
      validSurfaceSamples++;
      const diff = Math.abs(cur.coreTempC - cur.surfaceTempC);
      if (diff > maxThermalDiffC) maxThermalDiffC = diff;
    } else if (cur.coreTempC >= 50.0) {
      highHeatMissingSurfaceCount++;
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      const dt = Math.max(0, cur.elapsedHours - prev.elapsedHours);
      const avgT = (cur.coreTempC + prev.coreTempC) / 2.0;
      // P3 Freeze Physics: hydration halts below 0°C (never accumulate maturity on frozen ice)
      if (avgT > 0.0 && prev.coreTempC > 0.0 && cur.coreTempC > 0.0) {
        maturityDegCHr += Math.max(0, avgT - t0) * dt;
      }
    } else if (cur.elapsedHours > 0 && cur.elapsedHours <= 6 && cur.coreTempC > 0.0) {
      maturityDegCHr += Math.max(0, cur.coreTempC - t0) * cur.elapsedHours;
    }
  }

  const distinctTimes = new Set(sorted.map((s) => s.elapsedHours));
  const observedSpanHours = sorted.length >= 2 ? sorted[sorted.length - 1].elapsedHours - sorted[0].elapsedHours : 0;

  const curingAgeHours = sorted.length ? sorted[sorted.length - 1].elapsedHours : 0;
  const curingAgeDays = Number((curingAgeHours / 24).toFixed(2));
  maturityDegCHr = Number(maturityDegCHr.toFixed(1));
  if (peakCoreTempC === -999) peakCoreTempC = 0;
  maxThermalDiffC = Number(maxThermalDiffC.toFixed(1));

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

  const rule = getIs456StrippingRules(input.elementClass, fck);
  const requiredStrippingMpa = rule.requiredMpa;
  const minHoursGuard = rule.minHours;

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
  if (peakCoreTempC >= 50.0 && (validSurfaceSamples === 0 || highHeatMissingSurfaceCount > 0)) {
    thermalAlerts.push(
      `Missing surface temperature sensor during elevated-heat hydration (${peakCoreTempC.toFixed(1)}°C >= 50°C, ${highHeatMissingSurfaceCount} unmonitored peak sample(s)): cannot verify ΔT <= 20°C thermal-crack safety.`
    );
  }
  if (sorted.length > 0 && minCoreTempC <= 0.0) {
    thermalAlerts.push(
      `FREEZE DAMAGE RISK (ACI 306R / IS 456): Core concrete temperature dropped to ${minCoreTempC.toFixed(1)}°C (<= 0°C ice formation halts hydration).`
    );
  }

  const blockingReasons: string[] = [...telemetryTamperAlerts];
  if (sorted.length < 2 || distinctTimes.size < 2 || observedSpanHours < 1.0) {
    blockingReasons.push(
      "Insufficient or frozen LoRaWAN telemetry: need >= 2 distinct timestamps spanning >= 1.0h."
    );
  }
  if (sorted.length > 0 && sorted[0].elapsedHours > 6.0) {
    blockingReasons.push(
      `Missing initial placement baseline: first sensor sample starts at ${sorted[0].elapsedHours}h (>6h ceiling).`
    );
  }
  if (curingAgeHours < minHoursGuard) {
    blockingReasons.push(
      `${rule.clauseNote}: ${curingAgeHours}h elapsed < ${minHoursGuard}h minimum curing floor.`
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
      minCuringHoursRequired: minHoursGuard,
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

  const rawClass = String(obj.elementClass || "BEAM_SOFFIT");
  const validClasses: ConcreteElementClass[] = [
    "VERTICAL_WALL_COLUMN",
    "SLAB_SOFFIT",
    "BEAM_SOFFIT",
    "PROPS_LONG_SPAN",
    "SLAB_BEAM_SOFFIT",
  ];
  const elementClass: ConcreteElementClass = validClasses.includes(rawClass as ConcreteElementClass)
    ? (rawClass as ConcreteElementClass)
    : "BEAM_SOFFIT";

  return {
    projectId: String(obj.projectId || tags.project_id || "unassigned-project"),
    pourId: String(obj.pourId || tags.pour_id || `POUR-${String(deviceInfo.deviceName || "LORA-01")}`),
    elementGlobalId: obj.elementGlobalId || tags.ifc_guid ? String(obj.elementGlobalId || tags.ifc_guid) : undefined,
    elementClass,
    concreteGrade: String(obj.concreteGrade || tags.concrete_grade || "M30"),
    devEui: String(deviceInfo.devEui || obj.devEui || "a84041000181c201"),
    datumTempC: typeof obj.datumTempC === "number" ? obj.datumTempC : -10.0,
    samples: samplesRaw,
  };
}
