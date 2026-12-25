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
  evaluateLiveProjectInterlocks,
  evaluateRaBillWriteGate,
  buildInterlockContextFromCascade,
} = require("@/lib/v2/liveInterlockBridge");
const {
  buildSandboxProjectLedgerSnapshot,
  buildSandboxRippleCascadeData,
} = require("@/lib/sandbox/serverEngines");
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

console.log("=== PHASE 14: WRITE-TIME RA BILL INTERLOCK FREEZE & LIVE CURING-WIRE MATURITY TELEMETRY (10 CHECKS) ===\n");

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

// P14.1: Live CONCRETE_MATURITY_WIRE hot telemetry translates into ASTM C1074 stripping lock & blocks RA Bill certification (423)
runCheck("P14.1", "Live Curing-Wire Telemetry -> ASTM C1074 Lockout -> HTTP 423 Write-Time RA Bill Freeze", () => {
  const hotRows = [
    {
      id: "MAT-1",
      device_id: "WIRE-SLAB-04",
      telemetry_category: "CONCRETE_MATURITY_WIRE",
      raw_payload: { zoneId: "TOWER-SLAB-04", targetGradeMpa: 50, tempC: 26, durationHours: 30 },
      created_at: "2026-12-24T08:00:00.000Z",
    },
  ];
  const matInputs = extractLiveMaturityInputs(hotRows);
  const { interlocks, maturityCount } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, hotRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    matInputs.length === 1 &&
    maturityCount === 1 &&
    interlocks.strippingLockoutCauses.includes("ASTM_C1074_MATURITY_HOLD_TOWER_SLAB_04") &&
    gate.allowed === false &&
    gate.httpStatus === 423 &&
    gate.code === "RA_BILL_WRITE_INTERLOCK_FROZEN";
  return {
    pass,
    detail: `mat=${maturityCount} | causes=[${interlocks.strippingLockoutCauses.join(",")}] | http=${gate.httpStatus} | code=${gate.code}`,
  };
});

// P14.2: Cured CONCRETE_MATURITY_WIRE telemetry (168h @ 32C) clears stripping lockout & unlocks write-time RA Bill certification (200)
runCheck("P14.2", "Cured Concrete Maturity Wire Telemetry Clears Stripping Lock & Unlocks Write-Time RA Bill (HTTP 200)", () => {
  const curedRows = [
    {
      id: "MAT-2",
      device_id: "WIRE-SLAB-04",
      telemetry_category: "CONCRETE_MATURITY_WIRE",
      raw_payload: { zoneId: "TOWER-SLAB-04", targetGradeMpa: 50, tempC: 32, durationHours: 168 },
      created_at: "2026-12-24T08:00:00.000Z",
    },
  ];
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, curedRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    interlocks.strippingLockoutCauses.length === 0 &&
    gate.allowed === true &&
    gate.httpStatus === 200 &&
    gate.code === "CLEAR_TO_CERTIFY";
  return {
    pass,
    detail: `allowed=${gate.allowed} | http=${gate.httpStatus} | code=${gate.code}`,
  };
});

// P14.3: Thermal crack spike (>=70C) on live curing wire blocks RA Bill write even at long curing duration
runCheck("P14.3", "Curing-Wire Thermal Peak (>=70C) Independently Triggers HTTP 423 Write-Time RA Bill Freeze", () => {
  const hotThermalRows = [
    {
      id: "MAT-3",
      device_id: "WIRE-RAFT-01",
      telemetry_category: "CONCRETE_MATURITY_WIRE",
      raw_payload: { elementRef: "RAFT-01", targetGradeMpa: 40, intervals: [{ tempC: 75, durationHours: 120 }] },
      created_at: "2026-12-24T08:00:00.000Z",
    },
  ];
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, hotThermalRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    interlocks.strippingLockoutCauses.includes("ASTM_C1074_THERMAL_CRACK_RAFT_01") &&
    gate.allowed === false &&
    gate.httpStatus === 423;
  return {
    pass,
    detail: `causes=[${interlocks.strippingLockoutCauses.join(",")}] | http=${gate.httpStatus}`,
  };
});

// P14.4: Broken SHA-256 ledger chain always triggers LEDGER_TAMPER_FREEZE_BLOCKED (HTTP 423)
runCheck("P14.4", "Tamper Priority at Write-Time: Broken Ledger Hash Forces LEDGER_TAMPER_FREEZE_BLOCKED (HTTP 423)", () => {
  const tamperedSnap = {
    ...cleanSnapshot,
    chainVerification: { valid: false, checkedCount: 3, headSha256: "f".repeat(64), brokenAtSeq: 2 },
  };
  const gate = evaluateRaBillWriteGate(tamperedSnap, null);
  const pass =
    gate.allowed === false &&
    gate.httpStatus === 423 &&
    gate.code === "LEDGER_TAMPER_FREEZE_BLOCKED" &&
    gate.effectiveReleaseDecision === "HARD_FREEZE_TAMPER_OR_HOLD";
  return {
    pass,
    detail: `code=${gate.code} | http=${gate.httpStatus} | decision=${gate.effectiveReleaseDecision}`,
  };
});

// P14.5: IS 6403 geotech supplement blocks write-time RA Bill certification with LIFE_SAFETY_EXCAVATION_LOCK
runCheck("P14.5", "IS 6403 Geotech Bearing Failure Supplement Hard-Blocks Write-Time RA Bill Certification", () => {
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, [], {
    geotechInputs: [
      {
        footingRef: "F-SUB-01",
        footingShape: "SQUARE",
        widthM: 2.0,
        depthM: 1.5,
        cohesionKpa: 12,
        frictionAngleDeg: 22,
        unitWeightKnM3: 18,
        waterTableDepthM: 8.0,
        factorOfSafety: 2.5,
        appliedColumnLoadKn: 1650,
      },
    ],
  });
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass =
    gate.allowed === false &&
    gate.httpStatus === 423 &&
    gate.blockingInterlocks.some((b) => b.code === "LIFE_SAFETY_EXCAVATION_LOCK");
  return {
    pass,
    detail: `allowed=${gate.allowed} | interlocks=[${gate.blockingInterlocks.map((b) => b.code).join(",")}]`,
  };
});

// P14.6: Sandbox project ledger writeGate agrees with MULTI_CAUSE_CYCLONE (locked) vs POST_REMEDIATION_CLEAR (allowed)
runCheck("P14.6", "Sandbox Write-Gate Parity: Cyclone/Maturity Blocks (423) vs Post-Remediation Clear Allows (200)", () => {
  const sbxSnap = buildSandboxProjectLedgerSnapshot();
  const lockedGate = evaluateRaBillWriteGate(
    sbxSnap,
    buildInterlockContextFromCascade(buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE"))
  );
  const clearGate = evaluateRaBillWriteGate(
    sbxSnap,
    buildInterlockContextFromCascade(buildSandboxRippleCascadeData("POST_REMEDIATION_CLEAR"))
  );
  const pass =
    lockedGate.allowed === false &&
    lockedGate.httpStatus === 423 &&
    clearGate.allowed === true &&
    clearGate.httpStatus === 200;
  return {
    pass,
    detail: `cyclone(http=${lockedGate.httpStatus},interlocks=${lockedGate.blockingInterlocks.length}) | clear(http=${clearGate.httpStatus},allowed=${clearGate.allowed})`,
  };
});

// P14.7: /api/v2/project-ledger enforces evaluateRaBillWriteGate inside PERSIST_RA_BILL and exposes writeGate on GET
runCheck("P14.7", "/api/v2/project-ledger Write-Time Guard & GET writeGate Wiring", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/api/v2/project-ledger/route.ts"), "utf8");
  const pass =
    src.includes("evaluateLiveProjectInterlocks") &&
    src.includes("evaluateRaBillWriteGate") &&
    src.includes("if (!writeGate.allowed)") &&
    src.includes("status: writeGate.httpStatus") &&
    src.includes("writeGate,");
  return {
    pass,
    detail: `writeGuardWired=${pass}`,
  };
});

// P14.8: Malformed/NaN curing-wire telemetry rows are ignored safely without crashing or false-locking
runCheck("P14.8", "Hostile Curing-Wire Telemetry Resilience: Missing/Zero/NaN Rows Ignored Without Crash", () => {
  const badRows = [
    { id: "BAD-1", telemetry_category: "CONCRETE_MATURITY_WIRE", raw_payload: { tempC: "oops", durationHours: -10 } },
    { id: "BAD-2", telemetry_category: "CONCRETE_MATURITY_WIRE", raw_payload: {} },
  ];
  const extracted = extractLiveMaturityInputs(badRows);
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", cleanSnapshot, badRows);
  const gate = evaluateRaBillWriteGate(cleanSnapshot, interlocks);
  const pass = extracted.length === 0 && gate.allowed === true;
  return {
    pass,
    detail: `extracted=${extracted.length} | allowed=${gate.allowed}`,
  };
});

// P14.9: check-manifest-sync guards both v7.x and v8.x stale strings & verify-live audits /api/v2/project-ledger
runCheck("P14.9", "Anti-Drift & Live-Verifier Hardening: Guards v7/v8 Hardcoding & Audits /api/v2/project-ledger", () => {
  const syncSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/check-manifest-sync.mjs"), "utf8");
  const liveSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/verify-live-surfaces.mjs"), "utf8");
  const pass =
    syncSrc.includes("v[78]") &&
    liveSrc.includes('"/api/v2/project-ledger"');
  return {
    pass,
    detail: `guardsV7V8=${syncSrc.includes("v[78]")} | verifiesProjectLedger=${liveSrc.includes('"/api/v2/project-ledger"')}`,
  };
});

// P14.10: Manifest Lockstep Parity at v8.3.0 (28 Gates / >=143 Checks)
runCheck("P14.10", "Universal 8/8 Manifest Lockstep Parity: v8.3.0, 28 Gates & >=143 Phase Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 143;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 14 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
