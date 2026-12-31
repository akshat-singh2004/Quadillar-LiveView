import crypto from "node:crypto";

export type QosCaptureMode = "LIDAR_RCC" | "SLIC3R_3DCP";

export interface QosDefectItem {
  rowIndex: number;
  globalId: string;
  elementTag: string;
  elementType: string;
  contractor: string;
  zone: string;
  defectType: string;
  measuredDeltaMm: number;
  toleranceMm: number;
  severity: "IN_TOLERANCE" | "WARNING" | "NCR_HOLD";
  recommendedLienInr: number;
}

export interface QosFrequencyBucket {
  key: string;
  totalInspected: number;
  warningCount: number;
  ncrHoldCount: number;
  maxDeltaMm: number;
  repeatOffenderEscalation: boolean;
}

export interface QosAuditReport {
  engine: "QUADILLAR_QOS_DEFECT_FREQ_V1";
  mode: QosCaptureMode;
  totalPointsInspected: number;
  inToleranceCount: number;
  warningCount: number;
  ncrHoldCount: number;
  compliancePct: number;
  totalRecommendedLienInr: number;
  globalIdsWithHolds: string[];
  byContractor: QosFrequencyBucket[];
  byZone: QosFrequencyBucket[];
  byDefectType: QosFrequencyBucket[];
  defectsSample: QosDefectItem[];
  reportSha256: string;
}

function toleranceForRccType(rawType: string): number {
  const t = rawType.trim().toUpperCase();
  if (t.includes("COL")) return 20.0;
  if (t.includes("WALL")) return 10.0;
  if (t.includes("SLAB") || t.includes("BEAM") || t.includes("GIRDER")) return 6.0;
  return 8.0;
}

function splitCsvLine(line: string): string[] {
  return line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
}

function buildFrequencyBuckets(items: QosDefectItem[], keyFn: (it: QosDefectItem) => string): QosFrequencyBucket[] {
  const map = new Map<string, QosFrequencyBucket>();
  for (const it of items) {
    const key = keyFn(it) || "UNASSIGNED";
    const cur = map.get(key) || {
      key,
      totalInspected: 0,
      warningCount: 0,
      ncrHoldCount: 0,
      maxDeltaMm: 0,
      repeatOffenderEscalation: false,
    };
    cur.totalInspected += 1;
    if (it.severity === "WARNING") cur.warningCount += 1;
    if (it.severity === "NCR_HOLD") cur.ncrHoldCount += 1;
    if (it.measuredDeltaMm > cur.maxDeltaMm) cur.maxDeltaMm = it.measuredDeltaMm;
    cur.repeatOffenderEscalation = cur.ncrHoldCount >= 3;
    map.set(key, cur);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.ncrHoldCount - a.ncrHoldCount || b.maxDeltaMm - a.maxDeltaMm || a.key.localeCompare(b.key)
  );
}

export function runQosCaptureAudit(mode: QosCaptureMode, csvText: string): QosAuditReport {
  const lines = String(csvText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  const items: QosDefectItem[] = [];
  const startIdx = lines.length > 0 && /[a-zA-Z]/.test(lines[0]) && lines[0].includes(",") ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 6) continue;

    if (mode === "SLIC3R_3DCP") {
      // Format: globalId,layerTag,contractor,zone,nozzleDriftMm,interlayerGapSec,defectType
      const globalId = cols[0] || `3DCP-ROW-${i}`;
      const elementTag = cols[1] || `LAYER-${i}`;
      const contractor = cols[2] || "3DCP Gantry Crew";
      const zone = cols[3] || "Print Bed A";
      const driftMm = Math.abs(Number(cols[4]));
      const gapSec = Math.max(0, Number(cols[5]));
      const rawDefect = cols[6] || (gapSec > 240 ? "INTERLAYER_COLD_JOINT" : "NOZZLE_TOOLPATH_DRIFT");
      if (!Number.isFinite(driftMm)) continue;

      const toleranceMm = 3.0;
      const isColdJoint = Number.isFinite(gapSec) && gapSec > 240;
      let severity: QosDefectItem["severity"] = "IN_TOLERANCE";
      if (driftMm > toleranceMm || isColdJoint) severity = "NCR_HOLD";
      else if (driftMm > toleranceMm * 0.75 || (Number.isFinite(gapSec) && gapSec > 180)) severity = "WARNING";

      items.push({
        rowIndex: i,
        globalId,
        elementTag,
        elementType: "3DCP_LAYER",
        contractor,
        zone,
        defectType: isColdJoint ? "INTERLAYER_COLD_JOINT" : rawDefect,
        measuredDeltaMm: Math.round(driftMm * 100) / 100,
        toleranceMm,
        severity,
        recommendedLienInr: severity === "NCR_HOLD" ? (isColdJoint ? 85000 : 45000) : 0,
      });
    } else {
      // LIDAR_RCC Format: globalId,elementTag,elementType,contractor,zone,deltaMm,defectType
      // Also supports 11-col xyz format: globalId,elementTag,elementType,contractor,zone,dx,dy,dz,sx,sy,sz,defectType
      const globalId = cols[0] || `IFC-ROW-${i}`;
      const elementTag = cols[1] || `ELEM-${i}`;
      const elementType = (cols[2] || "SLAB").toUpperCase();
      const contractor = cols[3] || "Unassigned Contractor";
      const zone = cols[4] || "Zone A";
      let deltaMm = 0;
      let defectType = "GEOMETRIC_DEVIATION";
      if (cols.length >= 11 && Number.isFinite(Number(cols[8]))) {
        const dx = Number(cols[8]) - Number(cols[5]);
        const dy = Number(cols[9]) - Number(cols[6]);
        const dz = Number(cols[10]) - Number(cols[7]);
        deltaMm = Math.sqrt(dx * dx + dy * dy + dz * dz);
        defectType = cols[11] || "LIDAR_BIM_DEVIATION";
      } else {
        deltaMm = Math.abs(Number(cols[5]));
        defectType = cols[6] || "LIDAR_BIM_DEVIATION";
      }
      if (!Number.isFinite(deltaMm)) continue;

      const toleranceMm = toleranceForRccType(elementType);
      let severity: QosDefectItem["severity"] = "IN_TOLERANCE";
      if (deltaMm > toleranceMm) severity = "NCR_HOLD";
      else if (deltaMm > toleranceMm * 0.75) severity = "WARNING";

      items.push({
        rowIndex: i,
        globalId,
        elementTag,
        elementType,
        contractor,
        zone,
        defectType,
        measuredDeltaMm: Math.round(deltaMm * 100) / 100,
        toleranceMm,
        severity,
        recommendedLienInr: severity === "NCR_HOLD" ? Math.round(Math.max(50000, deltaMm * 7500)) : 0,
      });
    }
  }

  const totalPointsInspected = items.length;
  const inToleranceCount = items.filter((it) => it.severity === "IN_TOLERANCE").length;
  const warningCount = items.filter((it) => it.severity === "WARNING").length;
  const ncrHoldCount = items.filter((it) => it.severity === "NCR_HOLD").length;
  const compliancePct =
    totalPointsInspected > 0
      ? Math.round(((inToleranceCount + warningCount) / totalPointsInspected) * 1000) / 10
      : 100;
  const totalRecommendedLienInr = items.reduce((acc, it) => acc + it.recommendedLienInr, 0);
  const globalIdsWithHolds = Array.from(
    new Set(items.filter((it) => it.severity === "NCR_HOLD").map((it) => it.globalId))
  );

  const reportBase = {
    engine: "QUADILLAR_QOS_DEFECT_FREQ_V1" as const,
    mode,
    totalPointsInspected,
    inToleranceCount,
    warningCount,
    ncrHoldCount,
    compliancePct,
    totalRecommendedLienInr,
    globalIdsWithHolds,
    byContractor: buildFrequencyBuckets(items, (it) => it.contractor),
    byZone: buildFrequencyBuckets(items, (it) => it.zone),
    byDefectType: buildFrequencyBuckets(items, (it) => it.defectType),
    defectsSample: items.filter((it) => it.severity !== "IN_TOLERANCE").slice(0, 50),
  };

  const reportSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(reportBase))
    .digest("hex");

  return { ...reportBase, reportSha256 };
}
