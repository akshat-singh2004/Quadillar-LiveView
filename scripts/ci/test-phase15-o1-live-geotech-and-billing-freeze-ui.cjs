/* eslint-disable @typescript-eslint/no-require-imports */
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
  extractLiveMaturityInputs,
  extractLiveGeotechInputs,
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

console.log("=== PHASE 15: PROD O(1) RPC LIVE GRADUATION, CANONICAL TRIPLE-PHYSICS TELEMETRY & HTTP 423 BILLING UI (10 CHECKS) ===\n");

const cleanSnapshot = {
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

// P15.1: Canonical CURING_MATURITY_WIRE & THERMOCOUPLE_RTD telemetry trigger ASTM C1074 stripping lock + HTTP 423
runCheck("P15.1", "Canonical Telemetry Categories: CURING_MATURITY_WIRE & THERMOCOUPLE_RTD Trigger ASTM C1074 Lockout & HTTP 423", () => {
  const hotRows = [
    {
      id: "CMW-1",
      device_id: "WIRE-01",
      telemetry_category: "CURING_MATURITY_WIRE",
      raw_payload: { zoneId: "SLAB-A1", targetGradeMpa: 50, tempC: 25, durationHours: 28 },
      created_at: "2026-12-25T08:00:00.000Z",
    },
    {
      id: "RTD-1",
      device_id: "RTD-02",
      telemetry_category: "THERMOCOUPLE_RTD",
      raw_payload: { zoneId: "RAFT-B1", targetGradeMpa: 40, coreTempC: 73, curingHours: 96 },
      created_at: "2026-12-25T08:05:00.000Z",
    },
  ];
  const mat = extractLiveMaturityInputs(hotRows);
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, hotRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    mat.length === 2 &&
    interlocks.strippingLockoutCauses.includes("ASTM_C1074_MATURITY_HOLD_SLAB_A1") &&
    interlocks.strippingLockoutCauses.includes("ASTM_C1074_THERMAL_CRACK_RAFT_B1") &&
    gate.httpStatus === 423;
  return {
    pass,
    detail: `mat=${mat.length} | causes=[${interlocks.strippingLockoutCauses.join(",")}] | http=${gate.httpStatus}`,
  };
});

// P15.2: Live IS 6403 Geotech telemetry (MULTI_RAY_SPATIAL_SENSOR / GEOTECH_PIEZOMETER) triggers excavation lockout + HTTP 423
runCheck("P15.2", "Live Geotech Telemetry Hydration: Piezometer / Spatial Sensor Triggers IS 6403 Lockout & HTTP 423", () => {
  const hotRows = [
    {
      id: "GEO-1",
      device_id: "PIEZO-F1",
      telemetry_category: "MULTI_RAY_SPATIAL_SENSOR",
      raw_payload: {
        footingRef: "FOOTING-G1",
        footingShape: "SQUARE",
        widthM: 2.0,
        depthM: 1.5,
        cohesionKpa: 12,
        frictionAngleDeg: 22,
        unitWeightKnM3: 18,
        waterTableDepthM: 1.0,
        appliedColumnLoadKn: 1650,
      },
      created_at: "2026-12-25T08:10:00.000Z",
    },
  ];
  const geo = extractLiveGeotechInputs(cleanSnapshot, hotRows);
  const { interlocks, geotechCount } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, hotRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    geo.length === 1 &&
    geotechCount === 1 &&
    interlocks.excavationLockoutCauses.length === 2 &&
    gate.httpStatus === 423 &&
    gate.blockingInterlocks.some((b) => b.code === "LIFE_SAFETY_EXCAVATION_LOCK");
  return {
    pass,
    detail: `geo=${geotechCount} | causes=[${interlocks.excavationLockoutCauses.join(",")}] | http=${gate.httpStatus}`,
  };
});

// P15.3: Ledger FIELD_OFFLINE_CAPTURE geotech entry hydrates IS 6403 lock & compensating REVERSAL_ENTRY cleanly unwinds it
runCheck("P15.3", "Ledger Geotech Reversal Hygiene: FIELD_OFFLINE_CAPTURE Geotech Locks Excavation; REVERSAL_ENTRY Unwinds Cleanly", () => {
  const geoEntry = {
    entryId: "E-GEO-1",
    projectId: "mm3-cbs-ugc-03",
    seq: 1,
    entryType: "FIELD_OFFLINE_CAPTURE",
    recordedAt: "2026-12-25T07:00:00.000Z",
    recordedByActorId: "seor-1",
    recordedByRole: "SEOR",
    prevChainSha256: "0".repeat(64),
    payloadSha256: "a".repeat(64),
    chainSha256: "b".repeat(64),
    payload: {
      zoneRef: "FOOTING-L1",
      summary: "Field plate load & SBC check",
      metrics: {
        geotechSbc: {
          footingRef: "FOOTING-L1",
          footingShape: "SQUARE",
          widthM: 2.0,
          depthM: 1.5,
          cohesionKpa: 12,
          frictionAngleDeg: 22,
          unitWeightKnM3: 18,
          waterTableDepthM: 8.0,
          appliedColumnLoadKn: 1650,
        },
      },
    },
  };
  const snapActive = { ...cleanSnapshot, entryCount: 1, entries: [geoEntry] };
  const snapReversed = {
    ...cleanSnapshot,
    entryCount: 2,
    entries: [
      geoEntry,
      {
        entryId: "E-REV-GEO-1",
        projectId: "mm3-cbs-ugc-03",
        seq: 2,
        entryType: "REVERSAL_ENTRY",
        recordedAt: "2026-12-25T08:00:00.000Z",
        recordedByActorId: "seor-2",
        recordedByRole: "SEOR",
        prevChainSha256: "b".repeat(64),
        payloadSha256: "c".repeat(64),
        chainSha256: "d".repeat(64),
        payload: { targetEntryId: "E-GEO-1", reasonCode: "TYPO_LOAD_INPUT" },
      },
    ],
  };

  const before = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", snapActive, []);
  const after = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", snapReversed, []);
  const pass =
    before.geotechCount === 1 &&
    before.interlocks.excavationLockoutCauses.length === 1 &&
    after.geotechCount === 0 &&
    after.interlocks.excavationLockoutCauses.length === 0;
  return {
    pass,
    detail: `before(geo=${before.geotechCount},causes=${before.interlocks.excavationLockoutCauses.length}) -> afterReversal(geo=${after.geotechCount},causes=${after.interlocks.excavationLockoutCauses.length})`,
  };
});

// P15.4: Simultaneous Live Triple-Physics Telemetry Storm (Wind + Curing Wire + Geotech) locks all 3 domains & HTTP 423
runCheck("P15.4", "Live Triple-Physics Telemetry Storm: Wind + CURING_MATURITY_WIRE + Geotech Lock All 3 Domains Simultaneously", () => {
  const stormRows = [
    { id: "W1", device_id: "ANEM-1", telemetry_category: "WEATHER_ANEMOMETER", raw_payload: { zoneId: "CRANE-1", windSpeedMs: 18.5 }, created_at: "2026-12-25T08:00:00.000Z" },
    { id: "M1", device_id: "WIRE-1", telemetry_category: "CURING_MATURITY_WIRE", raw_payload: { zoneId: "SLAB-1", targetGradeMpa: 50, tempC: 25, durationHours: 24 }, created_at: "2026-12-25T08:00:00.000Z" },
    { id: "G1", device_id: "PIEZO-1", telemetry_category: "GEOTECH_PIEZOMETER", raw_payload: { footingRef: "F1", widthM: 2.0, depthM: 1.5, cohesionKpa: 12, frictionAngleDeg: 22, unitWeightKnM3: 18, appliedColumnLoadKn: 1650 }, created_at: "2026-12-25T08:00:00.000Z" },
  ];
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, stormRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const codes = gate.blockingInterlocks.map((b) => b.code);
  const pass =
    gate.httpStatus === 423 &&
    codes.includes("LIFE_SAFETY_CRANE_LOCK") &&
    codes.includes("LIFE_SAFETY_STRIPPING_LOCK") &&
    codes.includes("LIFE_SAFETY_EXCAVATION_LOCK");
  return {
    pass,
    detail: `http=${gate.httpStatus} | interlocks=[${codes.join(",")}]`,
  };
});

// P15.5: Hostile/incomplete geotech rows are ignored safely with zero crash or false lock
runCheck("P15.5", "Hostile Geotech Telemetry Resilience: Incomplete/NaN Rows Ignored Safely", () => {
  const badRows = [
    { id: "BG1", telemetry_category: "MULTI_RAY_SPATIAL_SENSOR", raw_payload: { laserRangeMm: 4200 } },
    { id: "BG2", telemetry_category: "GEOTECH_PIEZOMETER", raw_payload: { widthM: -5, depthM: "bad" } },
  ];
  const geo = extractLiveGeotechInputs(cleanSnapshot, badRows);
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, badRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass = geo.length === 0 && gate.allowed === true;
  return {
    pass,
    detail: `extracted=${geo.length} | allowed=${gate.allowed}`,
  };
});

// P15.6: Measurement Book UI surfaces writeGate, HTTP 423 blockingInterlocks & clearsWith remediation guidance
runCheck("P15.6", "Measurement Book UI Write-Time Freeze Banner: Renders HTTP 423 Interlocks & clearsWith Guidance", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/finance/measurement-book/_ClientView.tsx"), "utf8");
  const pass =
    src.includes("Write-Time RA Bill Freeze (HTTP 423)") &&
    src.includes("res.status === 423") &&
    src.includes("Clears with:") &&
    src.includes('href="/executive/war-room"');
  return {
    pass,
    detail: `mbFreezeBannerWired=${pass}`,
  };
});

// P15.7: XlsxRaBillImporter captures HTTP 423 blockingInterlocks & renders clearsWith guidance with Next Link
runCheck("P15.7", "XlsxRaBillImporter Write-Time Freeze Surface: Renders HTTP 423 Interlocks, clearsWith & Next Link", () => {
  const src = fs.readFileSync(path.join(ROOT, "components/finance/XlsxRaBillImporter.tsx"), "utf8");
  const pass =
    src.includes('from "next/link"') &&
    src.includes("res.status === 423") &&
    src.includes("Clears with:") &&
    src.includes('href="/executive/war-room"');
  return {
    pass,
    detail: `xlsxFreezeBannerWired=${pass}`,
  };
});

// P15.8: Production Supabase O(1) Atomic Ledger RPC graduated out of ACTIVE_ROADMAP_ITEMS (IN PROGRESS) into LIVE rails
runCheck("P15.8", "Prod O(1) Atomic Ledger RPC Graduated from Roadmap IN PROGRESS to LIVE Rails", () => {
  const stillInRoadmap = manifest.ACTIVE_ROADMAP_ITEMS.some((i) => /O\(1\)|Atomic Head-Pointer/i.test(i.title));
  const inLiveRails = manifest.RECENT_CORE_RAILS.some((r) => r.id === "v84_o1_rpc_live_and_triple_physics_billing_ui" && r.status === "LIVE");
  const pass = !stillInRoadmap && inLiveRails;
  return {
    pass,
    detail: `removedFromRoadmap=${!stillInRoadmap} | inLiveRails=${inLiveRails} | remainingRoadmap=${manifest.ACTIVE_ROADMAP_ITEMS.length}`,
  };
});

// P15.9: Zero-ghost-data isolation preserved in liveInterlockBridge.ts
runCheck("P15.9", "Zero-Ghost-Data Isolation Preserved in liveInterlockBridge.ts", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/v2/liveInterlockBridge.ts"), "utf8");
  const pass = !src.includes("@/lib/sandbox") && !src.includes("SANDBOX_");
  return {
    pass,
    detail: `zeroSandboxImports=${pass}`,
  };
});

// P15.10: Universal 8/8 Manifest Lockstep Parity at v8.4.0 (29 Gates / >=153 Checks)
runCheck("P15.10", "Universal 8/8 Manifest Lockstep Parity: v8.4.0, 29 Gates & >=153 Phase Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 153;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 15 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
