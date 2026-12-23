import { stripBom, parseCsvLine, parseIndianNumber, sha256Canonical } from "@/lib/v2/safeIngestion";
import crypto from "node:crypto";

export type BbsShapeCode = "STRAIGHT" | "L_BEND" | "U_BAR" | "STIRRUP_RECT" | "CRANKED_SLAB";

export interface RawBbsItem {
  barMark: string;
  memberRef: string;
  shapeCode: BbsShapeCode;
  diaMm: number;
  count: number;
  dimAMm: number; // Main length or member width (for STIRRUP_RECT)
  dimBMm?: number; // Second leg or member depth (for STIRRUP_RECT)
  dimCMm?: number; // Third leg (for U_BAR) or crank depth (for CRANKED_SLAB)
  coverMm?: number; // Clear cover for STIRRUP_RECT (default 40mm)
  lapMultiplierD?: number; // Development/lap length in bar diameters (default 50d per IS 456)
}

export interface ComputedBbsRow extends RawBbsItem {
  bendDeductionMm: number;
  hookAllowanceMm: number;
  lapCount: number;
  lapLengthMm: number;
  cutLengthMm: number;
  totalLengthM: number;
  unitWeightKgPerM: number;
  totalWeightKg: number;
  formulaNote: string;
}

export interface DiameterRollup {
  diaMm: number;
  unitWeightKgPerM: number;
  totalLengthM: number;
  standard12mBars: number;
  netWeightKg: number;
  grossWeightWithWastageKg: number;
}

export interface BbsCalculationResult {
  engine: "QUADILLAR_IS2502_BBS_V1";
  standards: ["IS 2502:1963", "IS 456:2000", "IS 13920:2016", "IS 1786:2008"];
  wastagePct: number;
  rows: ComputedBbsRow[];
  diameterSummary: DiameterRollup[];
  totals: {
    totalBars: number;
    totalLengthM: number;
    netWeightKg: number;
    netWeightMt: number;
    grossWeightKg: number;
    grossWeightMt: number;
    estimatedCostInr: number | null;
  };
  scheduleSha256: string;
}

const STOCK_BAR_LENGTH_MM = 12000;

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 10000) / 10000;
}

export function parseBbsCsv(csvText: string): RawBbsItem[] {
  const lines = stripBom(csvText)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const iMark = idx(["bar_mark", "barmark", "mark", "id"]);
  const iMember = idx(["member", "member_ref", "memberref", "element"]);
  const iShape = idx(["shape", "shape_code", "shapecode"]);
  const iDia = idx(["dia", "dia_mm", "diamm", "diameter"]);
  const iCount = idx(["count", "qty", "nos", "bars"]);
  const iA = idx(["a", "dim_a", "dim_a_mm", "dimamm", "length"]);
  const iB = idx(["b", "dim_b", "dim_b_mm", "dimbmm", "depth"]);
  const iC = idx(["c", "dim_c", "dim_c_mm", "dimcmm", "crank"]);
  const iCover = idx(["cover", "cover_mm", "covermm"]);

  const validShapes = new Set(["STRAIGHT", "L_BEND", "U_BAR", "STIRRUP_RECT", "CRANKED_SLAB"]);
  const items: RawBbsItem[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const rawShape = (iShape >= 0 ? cols[iShape] || "STRAIGHT" : "STRAIGHT").toUpperCase();
    const shapeCode = (validShapes.has(rawShape) ? rawShape : "STRAIGHT") as BbsShapeCode;
    const diaMm = Math.max(6, parseIndianNumber(iDia >= 0 ? cols[iDia] : "12", 12) || 12);
    const count = Math.max(1, Math.round(parseIndianNumber(iCount >= 0 ? cols[iCount] : "1", 1) || 1));
    const dimAMm = Math.max(50, parseIndianNumber(iA >= 0 ? cols[iA] : "1000", 1000) || 1000);
    const dimBMm = iB >= 0 && cols[iB] ? parseIndianNumber(cols[iB], NaN) : undefined;
    const dimCMm = iC >= 0 && cols[iC] ? parseIndianNumber(cols[iC], NaN) : undefined;
    const coverMm = iCover >= 0 && cols[iCover] ? parseIndianNumber(cols[iCover], NaN) : undefined;

    items.push({
      barMark: (iMark >= 0 ? cols[iMark] : `B${r}`) || `B${r}`,
      memberRef: (iMember >= 0 ? cols[iMember] : `MEMBER-${r}`) || `MEMBER-${r}`,
      shapeCode,
      diaMm,
      count,
      dimAMm,
      ...(Number.isFinite(dimBMm) ? { dimBMm } : {}),
      ...(Number.isFinite(dimCMm) ? { dimCMm } : {}),
      ...(Number.isFinite(coverMm) ? { coverMm } : {}),
    });
  }
  return items;
}

export function computeIs2502Bbs(
  items: RawBbsItem[],
  options?: { wastagePct?: number; ratePerMtInr?: number }
): BbsCalculationResult {
  const wastagePct =
    typeof options?.wastagePct === "number" && Number.isFinite(options.wastagePct) && options.wastagePct >= 0
      ? Math.min(15, options.wastagePct)
      : 3;

  const rows: ComputedBbsRow[] = items.map((raw, idx) => {
    const diaMm = Math.max(6, Number(raw.diaMm) || 12);
    const count = Math.max(1, Math.round(Number(raw.count) || 1));
    const A = Math.max(0, Number(raw.dimAMm) || 0);
    const B = Math.max(0, Number(raw.dimBMm) || 0);
    const C = Math.max(0, Number(raw.dimCMm) || 0);
    const cover = typeof raw.coverMm === "number" && Number.isFinite(raw.coverMm) ? Math.max(0, raw.coverMm) : 40;
    const lapD =
      typeof raw.lapMultiplierD === "number" && Number.isFinite(raw.lapMultiplierD) && raw.lapMultiplierD > 0
        ? raw.lapMultiplierD
        : 50;

    let baseLen = 0;
    let bendDeductionMm = 0;
    let hookAllowanceMm = 0;
    let formulaNote = "";

    if (raw.shapeCode === "L_BEND") {
      bendDeductionMm = 2 * diaMm; // 1x 90° bend = 2d
      baseLen = A + B - bendDeductionMm;
      formulaNote = `A(${A}) + B(${B}) - 1×90°(2d=${bendDeductionMm})`;
    } else if (raw.shapeCode === "U_BAR") {
      bendDeductionMm = 4 * diaMm; // 2x 90° bends = 4d
      baseLen = A + B + C - bendDeductionMm;
      formulaNote = `A(${A}) + B(${B}) + C(${C}) - 2×90°(4d=${bendDeductionMm})`;
    } else if (raw.shapeCode === "STIRRUP_RECT") {
      const innerA = Math.max(0, A - 2 * cover);
      const innerB = Math.max(0, B - 2 * cover);
      hookAllowanceMm = 2 * (10 * diaMm); // IS 13920 ductile 135° hooks = 2 × 10d
      bendDeductionMm = 3 * (2 * diaMm) + 2 * (3 * diaMm); // 3×90°(2d) + 2×135°(3d) = 12d
      baseLen = 2 * (innerA + innerB) + hookAllowanceMm - bendDeductionMm;
      formulaNote = `2×(${innerA}+${innerB}) + 2×10d(${hookAllowanceMm}) - [3×2d+2×3d](${bendDeductionMm})`;
    } else if (raw.shapeCode === "CRANKED_SLAB") {
      const crankAdd = Math.round(2 * 0.42 * C);
      bendDeductionMm = 2 * (1 * diaMm); // 2×45°(1d)
      baseLen = A + crankAdd - bendDeductionMm;
      formulaNote = `L(${A}) + 2×0.42×D(${crankAdd}) - 2×45°(2d=${bendDeductionMm})`;
    } else {
      baseLen = A;
      formulaNote = `Straight L(${A})`;
    }

    baseLen = Math.max(0, Math.round(baseLen));
    const lapCount = baseLen > STOCK_BAR_LENGTH_MM ? Math.floor((baseLen - 1) / STOCK_BAR_LENGTH_MM) : 0;
    const lapLengthMm = lapCount * Math.round(lapD * diaMm);
    const cutLengthMm = baseLen + lapLengthMm;

    const exactUnitWeight = (diaMm * diaMm) / 162.2;
    const totalLengthM = round3((cutLengthMm / 1000) * count);
    const totalWeightKg = round2(((cutLengthMm / 1000) * count) * exactUnitWeight);

    return {
      barMark: raw.barMark || `B${idx + 1}`,
      memberRef: raw.memberRef || `MEMBER-${idx + 1}`,
      shapeCode: raw.shapeCode,
      diaMm,
      count,
      dimAMm: A,
      dimBMm: B,
      dimCMm: C,
      coverMm: cover,
      lapMultiplierD: lapD,
      bendDeductionMm,
      hookAllowanceMm,
      lapCount,
      lapLengthMm,
      cutLengthMm,
      totalLengthM,
      unitWeightKgPerM: round4(exactUnitWeight),
      totalWeightKg,
      formulaNote,
    };
  });

  // Diameter-wise procurement rollup
  const byDia = new Map<number, { lenM: number; netKg: number }>();
  for (const r of rows) {
    const prev = byDia.get(r.diaMm) || { lenM: 0, netKg: 0 };
    byDia.set(r.diaMm, { lenM: prev.lenM + r.totalLengthM, netKg: prev.netKg + r.totalWeightKg });
  }

  const diameterSummary: DiameterRollup[] = Array.from(byDia.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([diaMm, agg]) => {
      const grossKg = round2(agg.netKg * (1 + wastagePct / 100));
      return {
        diaMm,
        unitWeightKgPerM: round4((diaMm * diaMm) / 162.2),
        totalLengthM: round3(agg.lenM),
        standard12mBars: Math.ceil((agg.lenM * (1 + wastagePct / 100)) / 12),
        netWeightKg: round2(agg.netKg),
        grossWeightWithWastageKg: grossKg,
      };
    });

  const totalBars = rows.reduce((s, r) => s + r.count, 0);
  const totalLengthM = round3(rows.reduce((s, r) => s + r.totalLengthM, 0));
  const netWeightKg = round2(rows.reduce((s, r) => s + r.totalWeightKg, 0));
  const grossWeightKg = round2(netWeightKg * (1 + wastagePct / 100));
  const netWeightMt = round3(netWeightKg / 1000);
  const grossWeightMt = round3(grossWeightKg / 1000);
  const estimatedCostInr =
    typeof options?.ratePerMtInr === "number" && Number.isFinite(options.ratePerMtInr) && options.ratePerMtInr > 0
      ? Math.round(grossWeightMt * options.ratePerMtInr)
      : null;

  const payload = {
    engine: "QUADILLAR_IS2502_BBS_V1" as const,
    standards: ["IS 2502:1963", "IS 456:2000", "IS 13920:2016", "IS 1786:2008"] as [
      "IS 2502:1963",
      "IS 456:2000",
      "IS 13920:2016",
      "IS 1786:2008",
    ],
    wastagePct,
    rows,
    diameterSummary,
    totals: {
      totalBars,
      totalLengthM,
      netWeightKg,
      netWeightMt,
      grossWeightKg,
      grossWeightMt,
      estimatedCostInr,
    },
  };

  const scheduleSha256 = sha256Canonical(payload);

  return { ...payload, scheduleSha256 };
}
