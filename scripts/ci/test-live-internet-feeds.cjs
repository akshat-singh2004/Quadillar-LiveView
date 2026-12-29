/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Quadillar LiveView — Zero-Cost Live Internet -> Production Interlock Harness
 * Exercises:
 *   [1/5] IS 875 + IS 4573 Crane Wind Stability (Open-Meteo live & 7d peak gusts)
 *   [2/5] ASTM C1074 Concrete Maturity (Open-Meteo 72h real hourly temps)
 *   [3/5] IS 6403 Geotech SBC (Open-Meteo 7d rain + soil moisture -> Dw)
 *   [4/5] Real IFC4X3 Material Graph Audit & Rev0 -> Rev1 Diff (copmodl-ifc)
 *   [5/5] Full End-to-End Ripple Interlock -> HTTP 200 vs HTTP 423 RA Bill Write Gate
 */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let mapped = request.startsWith("@/") ? path.join(ROOT, request.slice(2)) : request;
  if (mapped.startsWith(".") || path.isAbsolute(mapped)) {
    const base = mapped.startsWith(".") && parent ? path.resolve(path.dirname(parent.filename), mapped) : mapped;
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
  }
  return origResolve.call(this, mapped, parent, isMain, options);
};
require.extensions[".ts"] = function (mod, filename) {
  const src = fs.readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(out.outputText, filename);
};

const {
  computeIs875WindCrane,
  computeAstmC1074Maturity,
  computeIs6403GeotechSbc,
} = require("@/lib/v2/sitePhysicsEngine");
const { runIfcIdsAudit } = require("@/lib/v2/ifcIdsEngine");
const { replayProjectLedgerSnapshot } = require("@/lib/v2/projectLedger");
const {
  evaluateLiveProjectInterlocks,
  evaluateRaBillWriteGate,
} = require("@/lib/v2/liveInterlockBridge");

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Quadillar-LiveView-Internet-Test" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function main() {
  console.log("=== QUADILLAR LIVEVIEW :: LIVE INTERNET END-TO-END STRESS TEST (₹0) ===\n");

  // [1/5] IS 875 + IS 4573 Wind Crane Stability (realistic 4,500 kNm ballast for 42m crane)
  console.log("--- [1/5] IS 875 + IS 4573 CRANE STABILITY (restoringMomentKnm=4500) ---");
  const windSites = [
    { key: "lucknow", label: "Lucknow (QCT-HQ-01)", lat: 26.8467, lon: 80.9462, vb: 47, k4: 1.0, ballast: 4500 },
    { key: "mumbai", label: "Mumbai (Coastal)", lat: 19.0760, lon: 72.8777, vb: 44, k4: 1.15, ballast: 4500 },
    { key: "vizag", label: "Visakhapatnam (Cyclone)", lat: 17.6868, lon: 83.2185, vb: 50, k4: 1.15, ballast: 5600 },
    { key: "mtwash", label: "Mt. Washington (Stress)", lat: 44.2706, lon: -71.3033, vb: 55, k4: 1.15, ballast: 7000 },
  ];

  const liveWindBySite = {};
  for (const s of windSites) {
    const d = await fetchJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=wind_gusts_10m&daily=wind_gusts_10m_max&wind_speed_unit=ms&forecast_days=7`
    );
    const liveGust = Number(d.current?.wind_gusts_10m ?? 0);
    const peak7d = Math.max(...(d.daily?.wind_gusts_10m_max || [liveGust]).map(Number));
    liveWindBySite[s.key] = { liveGust, peak7d };

    const rLive = computeIs875WindCrane({
      siteLabel: `${s.label} [LIVE]`,
      basicWindSpeedMs: s.vb,
      k4: s.k4,
      siteGustSpeedMs: liveGust,
      craneExposedAreaM2: 38,
      mastHeightM: 42,
      restoringMomentKnm: s.ballast,
    });
    const rPeak = computeIs875WindCrane({
      siteLabel: `${s.label} [7D-PEAK]`,
      basicWindSpeedMs: s.vb,
      k4: s.k4,
      siteGustSpeedMs: peak7d,
      craneExposedAreaM2: 38,
      mastHeightM: 42,
      restoringMomentKnm: s.ballast,
    });
    const st = rLive.craneStability;
    console.log(
      `  ${s.label.padEnd(25)} | SF=${st?.overturningSafetyFactor} (ok=${st?.stabilityOk}) | live=${liveGust.toFixed(1)}m/s -> ${rLive.craneGateStatus} | 7dPeak=${peak7d.toFixed(1)}m/s -> ${rPeak.craneGateStatus}`
    );
  }

  // [2/5] ASTM C1074 Concrete Maturity (Real 72h Hourly Temps)
  console.log("\n--- [2/5] ASTM C1074 MATURITY (Real 72h Open-Meteo Temp Curves) ---");
  const lkoHist = await fetchJson(
    "https://api.open-meteo.com/v1/forecast?latitude=26.8467&longitude=80.9462&hourly=temperature_2m&past_days=2&forecast_days=1"
  );
  const lkoIntervals = (lkoHist.hourly?.temperature_2m || [])
    .filter((v) => typeof v === "number")
    .map((tempC) => ({ tempC, durationHours: 1 }));
  const lkoMat = computeAstmC1074Maturity({
    elementRef: "QCT-HQ-01-TOWER-N-L5",
    targetGradeMpa: 40,
    intervals: lkoIntervals,
  });
  console.log(
    `  Lucknow 72h Dec Slab -> M=${lkoMat.maturityIndexCdegHr} C*hr | est=${lkoMat.estimatedStrengthMpa} MPa (${lkoMat.strengthRatioPct}%) -> ${lkoMat.gateVerdict}`
  );

  // [3/5] IS 6403 Geotech SBC (Live Rain + Soil Moisture)
  console.log("\n--- [3/5] IS 6403 GEOTECH SBC (Live Lucknow Rain + Soil Moisture) ---");
  const geoData = await fetchJson(
    "https://api.open-meteo.com/v1/forecast?latitude=26.8467&longitude=80.9462&daily=precipitation_sum&hourly=soil_moisture_0_to_7cm&past_days=5&forecast_days=2"
  );
  const rainMm = (geoData.daily?.precipitation_sum || []).reduce((a, b) => a + (Number(b) || 0), 0);
  const moistArr = (geoData.hourly?.soil_moisture_0_to_7cm || []).filter((v) => typeof v === "number");
  const latestMoist = moistArr.length ? moistArr[moistArr.length - 1] : 0.2;
  const liveDw = Math.max(0.2, Number((3.8 - rainMm * 0.015 - latestMoist * 1.2).toFixed(2)));
  const lkoGeoInput = {
    footingRef: "QCT-HQ-01-F1",
    footingShape: "SQUARE",
    widthM: 3.2,
    depthM: 2.2,
    cohesionKpa: 18,
    frictionAngleDeg: 28,
    unitWeightKnM3: 18.5,
    waterTableDepthM: liveDw,
    appliedColumnLoadKn: 2650,
  };
  const lkoGeo = computeIs6403GeotechSbc(lkoGeoInput);
  console.log(
    `  Lucknow F1 -> 7dRain=${rainMm.toFixed(1)}mm | Dw=${liveDw}m | netSafe=${lkoGeo.netSafeKpa} kPa | SF=${lkoGeo.actualSafetyFactor} -> ${lkoGeo.gateVerdict}`
  );

  // [4/5] Real IFC4X3 Material Graph Audit & Rev0 -> Rev1 Diff
  console.log("\n--- [4/5] REAL PUBLIC IFC4X3 AUDIT & REV DIFF (Post-Patch Material Graph) ---");
  const [rev0Text, rev1Text] = await Promise.all([
    fetch("https://raw.githubusercontent.com/jmc-96/copmodl-ifc/main/dataset/Building-Architecture.ifc").then((r) => r.text()),
    fetch("https://raw.githubusercontent.com/jmc-96/copmodl-ifc/main/dataset/Building-Architecture_modified.ifc").then((r) => r.text()),
  ]);
  const t0 = Date.now();
  const rev0Audit = runIfcIdsAudit(rev0Text);
  const rev1DiffAudit = runIfcIdsAudit(rev1Text, rev0Text);
  console.log(
    `  Rev0 (${(rev0Text.length / 1024).toFixed(1)} KB, ${Date.now() - t0}ms): schema=${rev0Audit.schema} | compliance=${rev0Audit.idsAudit.compliancePct}% | verdict=${rev0Audit.idsAudit.gateVerdict}`
  );
  console.log(
    `  Rules: ${rev0Audit.idsAudit.rules.map((r) => `${r.ruleId}:${r.status}(${r.passedCount}/${r.applicableCount})`).join(" | ")}`
  );
  console.log(
    `  Rev0->Rev1 Diff: added=${rev1DiffAudit.revisionDiff?.addedCount} | removed=${rev1DiffAudit.revisionDiff?.removedCount} | renamed=${rev1DiffAudit.revisionDiff?.renamedCount}`
  );
  const ids03 = rev0Audit.idsAudit.rules.find((r) => r.ruleId === "IDS-03-CONCRETE-GRADE");
  if (!ids03 || ids03.status !== "PASS" || ids03.passedCount !== 3) {
    throw new Error(`Expected IDS-03-CONCRETE-GRADE PASS(3/3) via IFCRELASSOCIATESMATERIAL, got ${JSON.stringify(ids03)}`);
  }

  // [5/5] Full End-to-End Ripple Interlock -> HTTP 200 vs HTTP 423 RA Bill Write Gate
  console.log("\n--- [5/5] LIVE TELEMETRY -> evaluateLiveProjectInterlocks -> RA BILL WRITE GATE ---");
  const cleanSnapshot = replayProjectLedgerSnapshot({ projectId: "qct-hq-01", entries: [] });
  const nowIso = new Date().toISOString();

  // Case A: Live Nominal Lucknow Wind + Cured 14-day Slab + Live Safe Geotech -> HTTP 200
  const nominalRows = [
    {
      id: "om-wind-lko",
      device_id: "OPEN-METEO-TC01-LKO",
      telemetry_category: "WEATHER_ANEMOMETER",
      raw_payload: { zoneId: "CRANE-TC01", windSpeedMs: liveWindBySite.lucknow.liveGust },
      created_at: nowIso,
    },
    {
      id: "om-geo-lko",
      device_id: "OPEN-METEO-PIEZO-F1",
      telemetry_category: "GEOTECH_PIEZOMETER",
      raw_payload: { geotechSbc: lkoGeoInput },
      created_at: nowIso,
    },
  ];
  const nominalEval = evaluateLiveProjectInterlocks("qct-hq-01", cleanSnapshot, nominalRows);
  const nominalGate = evaluateRaBillWriteGate(cleanSnapshot, nominalEval.interlocks);
  console.log(
    `  [CASE A: Nominal Lucknow Live] wind=${liveWindBySite.lucknow.liveGust}m/s | HTTP ${nominalGate.httpStatus} | allowed=${nominalGate.allowed} | code=${nominalGate.code} | blocks=${nominalGate.blockingInterlocks.length}`
  );

  // Case B: Live High-Wind Gust (Mt. Washington) + Live 72h Uncured Lucknow Dec Slab -> HTTP 423 FREEZE
  const stressRows = [
    {
      id: "om-wind-mtw",
      device_id: "OPEN-METEO-TC01-STRESS",
      telemetry_category: "WEATHER_ANEMOMETER",
      raw_payload: { zoneId: "CRANE-TC01", windSpeedMs: liveWindBySite.mtwash.liveGust },
      created_at: nowIso,
    },
    {
      id: "om-mat-lko",
      device_id: "OPEN-METEO-MATURITY-L5",
      telemetry_category: "CURING_MATURITY_WIRE",
      raw_payload: {
        elementRef: "QCT-HQ-01-TOWER-N-L5",
        targetGradeMpa: 40,
        intervals: lkoIntervals,
      },
      created_at: nowIso,
    },
  ];
  const stressEval = evaluateLiveProjectInterlocks("qct-hq-01", cleanSnapshot, stressRows);
  const stressGate = evaluateRaBillWriteGate(cleanSnapshot, stressEval.interlocks);
  console.log(
    `  [CASE B: Live Wind + 72h Cold Cure] wind=${liveWindBySite.mtwash.liveGust}m/s | HTTP ${stressGate.httpStatus} | allowed=${stressGate.allowed} | code=${stressGate.code} | blocks=${stressGate.blockingInterlocks.length}`
  );
  console.log(
    `    craneLockoutCauses=${JSON.stringify(stressEval.interlocks.craneLockoutCauses)} | strippingLockoutCauses=${JSON.stringify(stressEval.interlocks.strippingLockoutCauses)}`
  );

  if (nominalGate.httpStatus !== 200 || !nominalGate.allowed) {
    throw new Error(`Expected nominal Lucknow live telemetry to clear HTTP 200, got ${JSON.stringify(nominalGate)}`);
  }
  if (stressGate.httpStatus !== 423 || stressGate.allowed) {
    throw new Error(`Expected live stress telemetry to freeze HTTP 423, got ${JSON.stringify(stressGate)}`);
  }

  console.log("\n=== ALL 5/5 LIVE INTERNET END-TO-END CHECKS PASSED ===");
  setTimeout(() => process.exit(0), 50);
}

main().catch((err) => {
  console.error("\n[LIVE INTERNET E2E FAILED]", err);
  setTimeout(() => process.exit(1), 50);
});
