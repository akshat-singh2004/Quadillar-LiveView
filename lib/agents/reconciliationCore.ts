import { createHash } from "node:crypto";

export const GRID_LIMITS = {
  MAX_PAGE_SIZE: 250,
  MAX_PAGES_PER_SHARD: 100,
  MAX_ROWS_PER_SHARD: 25000,
  CLAUSE42_STEEL_TOLERANCE_PCT: 2.0,
  GHOST_LABOR_TOLERANCE_PCT: 5.0,
  WIND_LOCKOUT_MS: 15.0,
  WIND_LOCKOUT_KMH: 54.0,
} as const;

export interface SteelWeighbridgeRow {
  id: string;
  netKg: number;
  recordedAt?: string;
}

export interface RebarBbsRow {
  id: string;
  tiedKg: number;
  zone?: string;
}

export interface RaBillRow {
  id: string;
  billNumber: string;
  claimedSteelKg?: number;
  amountInr: number;
  status: string;
}

export interface QualityNcrRow {
  id: string;
  gridLocation?: string;
  status: string;
  holdAmountInr?: number;
  measuredMpa?: number;
  targetMpa?: number;
}

export interface LaborTurnstileRow {
  id: string;
  shiftDate: string;
  biometricHeadcount: number;
}

export interface LaborDprRow {
  id: string;
  shiftDate: string;
  claimedHeadcount: number;
}

export interface WeatherSensorRow {
  id: string;
  windSpeedMs?: number;
  windSpeedKmh?: number;
  recordedAt?: string;
}

export interface PermitSafetyRow {
  id: string;
  permitType: string;
  status: string;
  assetCode?: string;
}

export interface ReconciliationShardInput {
  projectId: string;
  weighbridgeRows?: SteelWeighbridgeRow[];
  rebarBbsRows?: RebarBbsRow[];
  raBillRows?: RaBillRow[];
  qualityNcrRows?: QualityNcrRow[];
  turnstileRows?: LaborTurnstileRow[];
  dprLaborRows?: LaborDprRow[];
  weatherRows?: WeatherSensorRow[];
  permitRows?: PermitSafetyRow[];
}

export interface QuarantinedRecord {
  shard: string;
  recordId: string;
  reason: string;
  severity: "warn" | "critical";
  payloadHash: string;
}

export interface CrossTallyVariance {
  code:
    | "STEEL_CLAUSE42_MISMATCH"
    | "QUALITY_HOLD_PAYOUT_CONFLICT"
    | "LABOR_GHOST_HEADCOUNT_GAP"
    | "WIND_SAFETY_INTERLOCK_BREACH";
  quorum: string[];
  severity: "warn" | "critical";
  summary: string;
  metrics: Record<string, number | string>;
}

export interface ReconciliationGridReport {
  gridVersion: string;
  projectId: string;
  evaluatedAt: string;
  status: "CLEAN" | "VARIANCES_DETECTED" | "QUARANTINE_REQUIRED";
  rowsInspected: number;
  cleanRowsProcessed: number;
  quarantinedCount: number;
  varianceCount: number;
  shardCounts: Record<string, { inspected: number; clean: number; quarantined: number }>;
  tallies: {
    steel: {
      receivedKg: number;
      bbsTiedKg: number;
      billedKg: number;
      shortageVsBilledPct: number;
    };
    qualityPayout: {
      openNcrCount: number;
      totalHoldInr: number;
      conflictingApprovedBills: number;
    };
    labor: {
      shiftsCompared: number;
      biometricTotal: number;
      dprClaimedTotal: number;
      variancePct: number;
    };
    windSafety: {
      peakWindMs: number;
      lockoutTriggered: boolean;
      activeHeightPermitsDuringLockout: number;
    };
  };
  variances: CrossTallyVariance[];
  quarantinedRecords: QuarantinedRecord[];
  reportSha256: string;
}

function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

function sha256Hex(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function isFiniteNonNegative(val: unknown, maxBound = 1e12): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 && val <= maxBound;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Deterministic, side-effect-free cross-agent tally & corruption firewall.
 * Quarantines malformed/out-of-bounds records BEFORE aggregation so bad site rows can never corrupt ledgers.
 */
export function evaluateReconciliationShards(
  input: ReconciliationShardInput
): ReconciliationGridReport {
  const projectId = String(input.projectId || "UNSPECIFIED").trim().slice(0, 120);
  const quarantinedRecords: QuarantinedRecord[] = [];
  const variances: CrossTallyVariance[] = [];
  const shardCounts: Record<string, { inspected: number; clean: number; quarantined: number }> = {};

  let rowsInspected = 0;
  let cleanRowsProcessed = 0;

  const quarantine = (
    shard: string,
    recordId: string,
    reason: string,
    severity: "warn" | "critical",
    raw: unknown
  ) => {
    quarantinedRecords.push({
      shard,
      recordId: String(recordId || "MISSING_ID").slice(0, 80),
      reason,
      severity,
      payloadHash: sha256Hex(raw),
    });
  };

  const trackShard = <T extends { id?: string }>(
    shardName: string,
    rows: T[] | undefined,
    validator: (row: T) => string | null
  ): T[] => {
    const rawList = Array.isArray(rows) ? rows : [];
    const bounded = rawList.slice(0, GRID_LIMITS.MAX_ROWS_PER_SHARD);
    const clean: T[] = [];
    let qCount = 0;

    if (rawList.length > GRID_LIMITS.MAX_ROWS_PER_SHARD) {
      quarantine(
        shardName,
        "SHARD_OVERFLOW",
        `Shard exceeded ${GRID_LIMITS.MAX_ROWS_PER_SHARD}-row safety ceiling (${rawList.length} rows); paginate cursor.`,
        "warn",
        { shardName, totalRows: rawList.length }
      );
      qCount++;
    }

    const seenIds = new Set<string>();
    for (let i = 0; i < bounded.length; i++) {
      const row = bounded[i];
      rowsInspected++;
      if (!row || typeof row !== "object") {
        quarantine(shardName, `ROW_${i}`, "Non-object record rejected", "critical", row);
        qCount++;
        continue;
      }
      const rid = typeof row.id === "string" && row.id.trim().length > 0 ? row.id.trim() : "";
      if (!rid) {
        quarantine(shardName, `ROW_${i}`, "Missing immutable record ID", "critical", row);
        qCount++;
        continue;
      }
      if (seenIds.has(rid)) {
        quarantine(shardName, rid, "Duplicate record ID detected in same shard batch", "warn", row);
        qCount++;
        continue;
      }
      seenIds.add(rid);

      const err = validator(row);
      if (err) {
        quarantine(shardName, rid, err, "critical", row);
        qCount++;
        continue;
      }
      clean.push(row);
      cleanRowsProcessed++;
    }

    shardCounts[shardName] = {
      inspected: bounded.length,
      clean: clean.length,
      quarantined: qCount,
    };
    return clean;
  };

  // --- SHARD 1: MATERIAL STEEL (Vulcan x Daedalus x Plutus) ---
  const cleanWb = trackShard("weighbridge_steel", input.weighbridgeRows, (r) => {
    if (!isFiniteNonNegative(r.netKg, 500_000)) {
      return `Invalid weighbridge netKg (${String(r.netKg)}; expected 0..500000)`;
    }
    return null;
  });

  const cleanBbs = trackShard("rebar_bbs", input.rebarBbsRows, (r) => {
    if (!isFiniteNonNegative(r.tiedKg, 5_000_000)) {
      return `Invalid BBS tiedKg (${String(r.tiedKg)})`;
    }
    return null;
  });

  const cleanBills = trackShard("ra_bills", input.raBillRows, (r) => {
    if (!isFiniteNonNegative(r.amountInr, 1e11)) {
      return `Invalid RA bill amountInr (${String(r.amountInr)})`;
    }
    if (r.claimedSteelKg !== undefined && !isFiniteNonNegative(r.claimedSteelKg, 5_000_000)) {
      return `Invalid RA bill claimedSteelKg (${String(r.claimedSteelKg)})`;
    }
    return null;
  });

  const receivedKg = round2(cleanWb.reduce((sum, r) => sum + r.netKg, 0));
  const bbsTiedKg = round2(cleanBbs.reduce((sum, r) => sum + r.tiedKg, 0));
  const billedKg = round2(cleanBills.reduce((sum, r) => sum + (r.claimedSteelKg || 0), 0));

  const baselineSteelKg = Math.max(billedKg, bbsTiedKg);
  const shortageVsBilledPct =
    baselineSteelKg > 0 && receivedKg > 0
      ? round2(((baselineSteelKg - receivedKg) / baselineSteelKg) * 100)
      : 0;

  if (baselineSteelKg > 0 && receivedKg > 0 && Math.abs(shortageVsBilledPct) > GRID_LIMITS.CLAUSE42_STEEL_TOLERANCE_PCT) {
    variances.push({
      code: "STEEL_CLAUSE42_MISMATCH",
      quorum: ["Vulcan (Materials)", "Daedalus (BBS)", "Plutus (Billing)"],
      severity: Math.abs(shortageVsBilledPct) > 4.0 ? "critical" : "warn",
      summary: `Steel reconciliation variance of ${shortageVsBilledPct}% exceeds CPWD Clause 42 +/-${GRID_LIMITS.CLAUSE42_STEEL_TOLERANCE_PCT}% limit (received ${receivedKg} kg vs baseline ${baselineSteelKg} kg).`,
      metrics: { receivedKg, bbsTiedKg, billedKg, variancePct: shortageVsBilledPct },
    });
  }

  // --- SHARD 2: QUALITY HOLDS vs RA BILL PAYOUT (Aegis x Plutus) ---
  const cleanNcrs = trackShard("quality_ncr", input.qualityNcrRows, (r) => {
    if (r.holdAmountInr !== undefined && !isFiniteNonNegative(r.holdAmountInr, 1e10)) {
      return `Invalid NCR holdAmountInr (${String(r.holdAmountInr)})`;
    }
    if (r.measuredMpa !== undefined && !isFiniteNonNegative(r.measuredMpa, 200)) {
      return `Impossible concrete strength measuredMpa (${String(r.measuredMpa)})`;
    }
    return null;
  });

  const openNcrs = cleanNcrs.filter(
    (n) => !/^(CLOSED|RESOLVED|CLEARED|VERIFIED)$/i.test(String(n.status || ""))
  );
  const totalHoldInr = round2(openNcrs.reduce((sum, n) => sum + (n.holdAmountInr || 0), 0));
  const approvedBills = cleanBills.filter((b) =>
    /^(APPROVED|PAID|RELEASED|DISBURSED)$/i.test(String(b.status || ""))
  );
  const conflictingApprovedBills = openNcrs.length > 0 ? approvedBills.length : 0;

  if (conflictingApprovedBills > 0) {
    variances.push({
      code: "QUALITY_HOLD_PAYOUT_CONFLICT",
      quorum: ["Aegis (Quality/NDT)", "Plutus (Commercial Gates)"],
      severity: "critical",
      summary: `${conflictingApprovedBills} RA Bill(s) marked approved/paid while ${openNcrs.length} structural NCR hold(s) (Rs.${totalHoldInr.toLocaleString("en-IN")}) remain open.`,
      metrics: { openNcrCount: openNcrs.length, totalHoldInr, conflictingApprovedBills },
    });
  }

  // --- SHARD 3: BIOMETRIC TURNSTILE vs DPR LABOR (Plutus x Hermes) ---
  const cleanTurnstile = trackShard("labor_turnstile", input.turnstileRows, (r) => {
    if (!isFiniteNonNegative(r.biometricHeadcount, 50_000)) {
      return `Invalid biometricHeadcount (${String(r.biometricHeadcount)})`;
    }
    if (!r.shiftDate || !/^\d{4}-\d{2}-\d{2}/.test(r.shiftDate)) {
      return `Invalid shiftDate (${String(r.shiftDate)})`;
    }
    return null;
  });

  const cleanDpr = trackShard("labor_dpr", input.dprLaborRows, (r) => {
    if (!isFiniteNonNegative(r.claimedHeadcount, 50_000)) {
      return `Invalid claimedHeadcount (${String(r.claimedHeadcount)})`;
    }
    if (!r.shiftDate || !/^\d{4}-\d{2}-\d{2}/.test(r.shiftDate)) {
      return `Invalid shiftDate (${String(r.shiftDate)})`;
    }
    return null;
  });

  const bioByDate = new Map<string, number>();
  for (const r of cleanTurnstile) {
    const day = r.shiftDate.slice(0, 10);
    bioByDate.set(day, (bioByDate.get(day) || 0) + r.biometricHeadcount);
  }
  const dprByDate = new Map<string, number>();
  for (const r of cleanDpr) {
    const day = r.shiftDate.slice(0, 10);
    dprByDate.set(day, (dprByDate.get(day) || 0) + r.claimedHeadcount);
  }

  let shiftsCompared = 0;
  let biometricTotal = 0;
  let dprClaimedTotal = 0;
  for (const [day, bio] of bioByDate.entries()) {
    if (dprByDate.has(day)) {
      shiftsCompared++;
      biometricTotal += bio;
      dprClaimedTotal += dprByDate.get(day) || 0;
    }
  }
  const laborVariancePct =
    biometricTotal > 0 ? round2(((dprClaimedTotal - biometricTotal) / biometricTotal) * 100) : 0;

  if (shiftsCompared > 0 && laborVariancePct > GRID_LIMITS.GHOST_LABOR_TOLERANCE_PCT) {
    variances.push({
      code: "LABOR_GHOST_HEADCOUNT_GAP",
      quorum: ["Plutus (Turnstile/Wages)", "Hermes (DPR Intake)"],
      severity: laborVariancePct > 15 ? "critical" : "warn",
      summary: `DPR claimed headcount (${dprClaimedTotal}) exceeds biometric turnstile count (${biometricTotal}) by +${laborVariancePct}% across ${shiftsCompared} shift(s).`,
      metrics: { shiftsCompared, biometricTotal, dprClaimedTotal, laborVariancePct },
    });
  }

  // --- SHARD 4: WIND ANEMOMETER vs HEIGHT WORK PERMITS (Argus x Ananke x Chronos) ---
  const cleanWeather = trackShard("weather_sensors", input.weatherRows, (r) => {
    const ms =
      r.windSpeedMs !== undefined
        ? r.windSpeedMs
        : r.windSpeedKmh !== undefined
          ? r.windSpeedKmh / 3.6
          : NaN;
    if (!isFiniteNonNegative(ms, 120)) {
      return `Impossible wind speed reading (${String(r.windSpeedMs ?? r.windSpeedKmh)})`;
    }
    return null;
  });

  const cleanPermits = trackShard("safety_permits", input.permitRows, (r) => {
    if (!r.permitType || !r.status) return "Missing permitType or status";
    return null;
  });

  let peakWindMs = 0;
  for (const w of cleanWeather) {
    const ms =
      w.windSpeedMs !== undefined ? w.windSpeedMs : (w.windSpeedKmh || 0) / 3.6;
    if (ms > peakWindMs) peakWindMs = ms;
  }
  peakWindMs = round2(peakWindMs);
  const lockoutTriggered = peakWindMs >= GRID_LIMITS.WIND_LOCKOUT_MS;
  const activeHeightPermits = cleanPermits.filter(
    (p) =>
      /HEIGHT_WORK|CRANE_LIFT/i.test(p.permitType) &&
      /^PERMIT_ACTIVE|ACTIVE|RUNNING$/i.test(p.status)
  );
  const activeHeightPermitsDuringLockout = lockoutTriggered ? activeHeightPermits.length : 0;

  if (activeHeightPermitsDuringLockout > 0) {
    variances.push({
      code: "WIND_SAFETY_INTERLOCK_BREACH",
      quorum: ["Argus (Weather)", "Ananke (Crane Plant)", "Chronos (Schedule)"],
      severity: "critical",
      summary: `Peak wind (${peakWindMs} m/s >= ${GRID_LIMITS.WIND_LOCKOUT_MS} m/s limit) recorded with ${activeHeightPermitsDuringLockout} active height/crane permit(s) not suspended.`,
      metrics: { peakWindMs, activeHeightPermitsDuringLockout },
    });
  }

  const status: ReconciliationGridReport["status"] =
    quarantinedRecords.length > 0
      ? "QUARANTINE_REQUIRED"
      : variances.length > 0
        ? "VARIANCES_DETECTED"
        : "CLEAN";

  const corePayload = {
    gridVersion: "5.9.0",
    projectId,
    status,
    rowsInspected,
    cleanRowsProcessed,
    quarantinedCount: quarantinedRecords.length,
    varianceCount: variances.length,
    shardCounts,
    tallies: {
      steel: { receivedKg, bbsTiedKg, billedKg, shortageVsBilledPct },
      qualityPayout: { openNcrCount: openNcrs.length, totalHoldInr, conflictingApprovedBills },
      labor: { shiftsCompared, biometricTotal, dprClaimedTotal, variancePct: laborVariancePct },
      windSafety: { peakWindMs, lockoutTriggered, activeHeightPermitsDuringLockout },
    },
    variances,
    quarantinedRecords: quarantinedRecords.slice(0, 100),
  };

  return {
    ...corePayload,
    evaluatedAt: new Date().toISOString(),
    reportSha256: sha256Hex(corePayload),
  };
}
