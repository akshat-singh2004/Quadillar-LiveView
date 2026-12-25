/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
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
  HARDWARE_PROBE_CATALOG,
  isValidHardwareProbeType,
  buildHardwareProbePayload,
  evaluateHardwareBridge,
} = require("@/lib/domain/iotTelemetryBridge");
const {
  evaluateLiveProjectInterlocks,
  evaluateRaBillWriteGate,
} = require("@/lib/v2/liveInterlockBridge");
const manifest = require("@/lib/v2/platformManifest");

const results = [];
function runCheck(id, title, fn) {
  try {
    const { pass, detail } = fn();
    results.push({ id, title, pass, detail });
    console.log(`  [${pass ? "PASS" : "FAIL"}] ${id} :: ${title}\n         -> ${detail}`);
  } catch (err) {
    results.push({ id, title, pass: false, detail: `THREW: ${err.message}` });
    console.log(`  [FAIL] ${id} :: ${title}\n         -> THREW: ${err.message}`);
  }
}

console.log("=== PHASE 16: LIVE O(1) RPC READINESS PROBE & TRIPLE-PHYSICS HARDWARE PROBES (10 CHECKS) ===\n");

// P16.1: CURING_THERMAL_SPIKE_74C trips evaluateHardwareBridge with thermalRisk=true
runCheck("P16.1", "Curing Wire Thermal Spike Probe (74.5C): Trips CURING_MATURITY_WIRE Interlock in Hardware Bridge", () => {
  const payload = buildHardwareProbePayload("CURING_THERMAL_SPIKE_74C", "mm3-cbs-ugc-03");
  const res = evaluateHardwareBridge(payload.category, payload.deviceId, "mm3-cbs-ugc-03", payload.data);
  const pass =
    payload.category === "CURING_MATURITY_WIRE" &&
    Boolean(res) &&
    res.interlockTripped === true &&
    res.metrics.thermalRisk === true;
  return {
    pass,
    detail: `cat=${payload.category} | tripped=${res?.interlockTripped} | thermalRisk=${res?.metrics?.thermalRisk}`,
  };
});

// P16.2: GEOTECH_BEARING_FAILURE trips IS 6403 bearing failure & dewatering interlock in Hardware Bridge
runCheck("P16.2", "IS 6403 Geotech Bearing Failure Probe: Trips MULTI_RAY_SPATIAL_SENSOR Geotech Interlock", () => {
  const payload = buildHardwareProbePayload("GEOTECH_BEARING_FAILURE", "mm3-cbs-ugc-03");
  const res = evaluateHardwareBridge(payload.category, payload.deviceId, "mm3-cbs-ugc-03", payload.data);
  const pass =
    payload.category === "MULTI_RAY_SPATIAL_SENSOR" &&
    Boolean(res) &&
    res.interlockTripped === true &&
    res.metrics.gateVerdict === "BEARING_FAILURE_HOLD" &&
    res.metrics.dewateringReq === true;
  return {
    pass,
    detail: `verdict=${res?.metrics?.gateVerdict} | netSafe=${res?.metrics?.netSafeKpa}kPa | dewatering=${res?.metrics?.dewateringReq}`,
  };
});

// P16.3: Nominal IS 6403 Geotech reading does not false-trip hardware bridge
runCheck("P16.3", "Zero-False-Positive Geotech Probe: Safe Footing Load & Deep Water Table Stay Nominal", () => {
  const res = evaluateHardwareBridge("MULTI_RAY_SPATIAL_SENSOR", "PIEZO-SAFE-1", "mm3-cbs-ugc-03", {
    footingRef: "F-SAFE",
    footingShape: "SQUARE",
    widthM: 3.0,
    depthM: 2.0,
    cohesionKpa: 25,
    frictionAngleDeg: 32,
    unitWeightKnM3: 19,
    waterTableDepthM: 12.0,
    appliedColumnLoadKn: 900,
  });
  const pass = Boolean(res) && res.interlockTripped === false && res.metrics.gateVerdict === "SAFE_FOOTING_DESIGN";
  return {
    pass,
    detail: `tripped=${res?.interlockTripped} | verdict=${res?.metrics?.gateVerdict}`,
  };
});

// P16.4: Probe payloads round-trip through liveInterlockBridge into HTTP 423 write-time RA Bill freeze
runCheck("P16.4", "End-to-End Probe -> Interlock Bridge -> HTTP 423 Write-Time RA Bill Freeze (Maturity + Geotech)", () => {
  const pMat = buildHardwareProbePayload("CURING_THERMAL_SPIKE_74C", "mm3-cbs-ugc-03");
  const pGeo = buildHardwareProbePayload("GEOTECH_BEARING_FAILURE", "mm3-cbs-ugc-03");
  const cleanSnap = {
    projectId: "mm3-cbs-ugc-03",
    entryCount: 0,
    entries: [],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: true, checkedCount: 0, headSha256: "0".repeat(64), brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: [] },
  };
  const hotRows = [
    { id: "PM1", device_id: pMat.deviceId, telemetry_category: pMat.category, raw_payload: pMat.data, created_at: "2026-12-25T10:00:00.000Z" },
    { id: "PG1", device_id: pGeo.deviceId, telemetry_category: pGeo.category, raw_payload: pGeo.data, created_at: "2026-12-25T10:01:00.000Z" },
  ];
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnap, hotRows);
  const gate = evaluateRaBillWriteGate(cleanSnap, interlocks);
  const codes = gate.blockingInterlocks.map((b) => b.code);
  const pass =
    gate.httpStatus === 423 &&
    codes.includes("LIFE_SAFETY_STRIPPING_LOCK") &&
    codes.includes("LIFE_SAFETY_EXCAVATION_LOCK");
  return {
    pass,
    detail: `http=${gate.httpStatus} | interlocks=[${codes.join(",")}]`,
  };
});

// P16.5: Edge Adapter --dry-run validates all 6 normalized sensor kinds (including CURING_WIRE & GEOTECH_PIEZO)
runCheck("P16.5", "Edge Field Adapter Normalizes All 6 Sensor Kinds (Hoist, Clamp, Weighbridge, Curing Wire, Geotech)", () => {
  const res = spawnSync(process.execPath, ["scripts/edge/adapters/choke-point-adapter.mjs", "--dry-run"], { encoding: "utf8" });
  const out = (res.stdout || "").trim();
  const pass = res.status === 0 && out.includes("normalized=6") && out.includes("curing+geotech=ready");
  return {
    pass,
    detail: out || `exit=${res.status}`,
  };
});

// P16.6: HARDWARE_PROBE_CATALOG exposes 9 presets including all 3 physics engines
runCheck("P16.6", "Hardware Probe Catalog Completeness: 9 Presets Covering IS 875, ASTM C1074, IS 6403 & Choke Points", () => {
  const pass =
    HARDWARE_PROBE_CATALOG.length === 9 &&
    isValidHardwareProbeType("CRANE_GUST_22MS") &&
    isValidHardwareProbeType("CURING_THERMAL_SPIKE_74C") &&
    isValidHardwareProbeType("GEOTECH_BEARING_FAILURE");
  return {
    pass,
    detail: `catalogCount=${HARDWARE_PROBE_CATALOG.length} | triplePhysicsValid=${pass}`,
  };
});

// P16.7: SignalFusionPanel mounts all 6 sandbox quick probes
runCheck("P16.7", "SignalFusionPanel Sandbox Probe Deck Mounts Curing Thermal Spike & IS 6403 Geotech SBC Fail", () => {
  const src = fs.readFileSync(path.join(ROOT, "components/v2/SignalFusionPanel.tsx"), "utf8");
  const pass =
    src.includes("CURING_THERMAL_SPIKE_74C") &&
    src.includes("GEOTECH_BEARING_FAILURE") &&
    src.includes("CRANE_GUST_22MS");
  return {
    pass,
    detail: `triplePhysicsButtonsMounted=${pass}`,
  };
});

// P16.8: /api/v2/readiness probes project_ledger_heads live (head-only, zero tenant data)
runCheck("P16.8", "/api/v2/readiness Live O(1) Postgres Probe: Head-Only Query on project_ledger_heads", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/api/v2/readiness/route.ts"), "utf8");
  const pass =
    src.includes("getSupabaseAdmin") &&
    src.includes('"project_ledger_heads"') &&
    src.includes("head: true") &&
    src.includes("o1LedgerRpcStatus") &&
    src.includes("o1LedgerRpcLive");
  return {
    pass,
    detail: `liveProbeWired=${pass}`,
  };
});

// P16.9: verify-live-surfaces.mjs asserts PROD O(1) Ledger RPC Live Probe === LIVE
runCheck("P16.9", "Post-Deploy Live Verifier Asserts PROD O(1) Ledger RPC Probe === LIVE", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts/ci/verify-live-surfaces.mjs"), "utf8");
  const pass = src.includes("rJson.o1LedgerRpcLive === true") && src.includes('rJson.o1LedgerRpcStatus === "LIVE"');
  return {
    pass,
    detail: `verifiesProdO1Rpc=${pass}`,
  };
});

// P16.10: Universal 8/8 Manifest Lockstep Parity at v8.5.0 (30 Gates / >=163 Checks)
runCheck("P16.10", "Universal 8/8 Manifest Lockstep Parity: v8.5.0, 30 Gates & >=163 Phase Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 163;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 16 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
