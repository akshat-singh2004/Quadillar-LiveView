export interface MaturityEvaluationParams {
  targetFckMpa: number;
  elementType: "VERTICAL_WALL_COL" | "SLAB_SOFFIT" | "BEAM_SOFFIT_PROPS" | "LONG_SPAN_OVER_6M";
  coreTempC: number;
  surfaceTempC: number;
  ambientTempC: number;
  hoursSincePour: number;
  previousMaturityIndex?: number;
}

export interface StrippingGateResult {
  maturityIndexCdegHours: number;
  estimatedStrengthMpa: number;
  strengthRatioPct: number;
  requiredStrengthRatioPct: number;
  differentialTempC: number;
  isThermalSafe: boolean; // Delta-T <= 20°C per CIRIA C766 / IS 456
  isDefSafe: boolean;     // T_core <= 70°C (Delayed Ettringite Formation)
  strippingPermitted: boolean;
  lockoutReason?: string;
  verdict: string;
}

export class ConcreteMaturityEngine {
  static getRequiredStrengthThreshold(elementType: string): number {
    switch (elementType) {
      case "VERTICAL_WALL_COL":
        return 0.45; // 45% of f_ck (IS 456 vertical stripping)
      case "SLAB_SOFFIT":
        return 0.65; // 65% of f_ck (Slab soffit w/ immediate re-propping)
      case "BEAM_SOFFIT_PROPS":
        return 0.70; // 70% of f_ck (Beam soffit)
      case "LONG_SPAN_OVER_6M":
        return 0.85; // 85% of f_ck (Long-span props > 6m)
      default:
        return 0.70;
    }
  }

  static getMinCuringHours(elementType: string): number {
    switch (elementType) {
      case "VERTICAL_WALL_COL":
        return 16;  // IS 456 Cl. 11.3.1(a)
      case "SLAB_SOFFIT":
        return 72;  // IS 456 Cl. 11.3.1(b)
      case "BEAM_SOFFIT_PROPS":
        return 168; // IS 456 Cl. 11.3.1(c)
      case "LONG_SPAN_OVER_6M":
        return 336; // IS 456 Cl. 11.3.1(d)
      default:
        return 168;
    }
  }

  /**
   * Calibrated ASTM C1074 Nurse-Saul Maturity (T0 = -10°C) + Plowman curve
   * unified with lib/governance/concreteMaturityGate.ts.
   */
  static evaluateStrippingGate(params: MaturityEvaluationParams): StrippingGateResult {
    const differentialTempC = parseFloat(Math.abs(params.coreTempC - params.surfaceTempC).toFixed(1));
    const incrementalMaturity = Math.max(0, (params.coreTempC + 10.0) * Math.max(0, params.hoursSincePour));
    const maturity =
      typeof params.previousMaturityIndex === "number" && Number.isFinite(params.previousMaturityIndex) && params.previousMaturityIndex > 0
        ? params.previousMaturityIndex + incrementalMaturity
        : incrementalMaturity;

    const target28dMean = params.targetFckMpa + 5.0;
    const estimatedStrengthMpa =
      maturity <= 150
        ? 0
        : parseFloat(
            Math.max(
              0,
              Math.min(target28dMean * 1.15, target28dMean * (0.48 * Math.log10(maturity) - 1.04))
            ).toFixed(2)
          );

    const strengthRatioPct = parseFloat(((estimatedStrengthMpa / Math.max(1, params.targetFckMpa)) * 100).toFixed(1));
    const requiredRatio = this.getRequiredStrengthThreshold(params.elementType);
    const requiredStrengthRatioPct = Math.round(requiredRatio * 100);
    const minHours = this.getMinCuringHours(params.elementType);

    const isStrengthAchieved = estimatedStrengthMpa >= params.targetFckMpa * requiredRatio;
    const isAgeAchieved = params.hoursSincePour >= minHours;
    const isThermalSafe = differentialTempC <= 20.0;
    const isDefSafe = params.coreTempC <= 70.0;

    let strippingPermitted = false;
    let lockoutReason: string | undefined;

    if (!isDefSafe) {
      lockoutReason = `DEF RISK: Core temperature ${params.coreTempC}°C exceeds 70.0°C maximum. Thermal breakdown alert.`;
    } else if (!isThermalSafe) {
      lockoutReason = `THERMAL CRACKING RISK: Core-surface delta ${differentialTempC}°C exceeds 20.0°C CIRIA C766 limit. Insulation blankets required.`;
    } else if (!isAgeAchieved) {
      lockoutReason = `IS 456 Cl. 11.3.1 AGE HOLD: ${params.hoursSincePour}h elapsed is below ${minHours}h minimum floor for ${params.elementType}.`;
    } else if (!isStrengthAchieved) {
      lockoutReason = `STRENGTH DEFICIENT: In-situ strength ${estimatedStrengthMpa} MPa (${strengthRatioPct}%) is below required ${requiredStrengthRatioPct}% threshold.`;
    } else {
      strippingPermitted = true;
    }

    return {
      maturityIndexCdegHours: Math.round(maturity),
      estimatedStrengthMpa,
      strengthRatioPct,
      requiredStrengthRatioPct,
      differentialTempC,
      isThermalSafe,
      isDefSafe,
      strippingPermitted,
      lockoutReason,
      verdict: strippingPermitted
        ? `STRIPPING AUTHORIZED: In-situ strength (${strengthRatioPct}%), curing age (${params.hoursSincePour}h), & thermal gradients pass IS 456 Cl. 11.3.1.`
        : `STRIPPING LOCKED: ${lockoutReason}`,
    };
  }
}
