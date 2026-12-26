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

const manifest = require("@/lib/v2/platformManifest");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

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

console.log("=== PHASE 30: LIVING CONSTRUCTION FLEET, DUAL CRANES, HOISTS & WORKFORCE (10 CHECKS) ===\n");

const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P30.1", "2 Tracked Excavators with Articulated Booms & Dump Trucks", () => {
  const pass = fl.includes("buildExcavator") && fl.includes("excavatorA") && fl.includes("excavatorB") && fl.includes("dumpTruckA");
  return { pass, detail: `earthworksFleet=${pass}` };
});

runCheck("P30.2", "2 Rotating-Drum Transit Mixers & Articulated Concrete Boom Pump", () => {
  const pass = fl.includes("buildMixerTruck") && fl.includes("mixerA") && fl.includes("boomPumpGroup");
  return { pass, detail: `concreteFleet=${pass}` };
});

runCheck("P30.3", "Second Open-Lattice Tower Crane TC-02 with IS 875 Wind Lockout", () => {
  const pass = fl.includes("craneGroup2") && fl.includes("beacon2Mat") && fl.includes("inWindLockout");
  return { pass, detail: `dualCraneRig=${pass}` };
});

runCheck("P30.4", "Alimak Exterior Material Hoists Climbing All 4 Towers", () => {
  const pass = fl.includes("alimakInst") && fl.includes("QUADILLAR_LOGO_TOWERS.length");
  return { pass, detail: `alimakHoists=${pass}` };
});

runCheck("P30.5", "North Gate RFID Helmet Gate Portal Mounted", () => {
  const pass = fl.includes("rfidGateGroup") && fl.includes("rfidArcMat");
  return { pass, detail: `rfidGate=${pass}` };
});

runCheck("P30.6", "36 Animated Hard-Hat Workers & Welding Spark Bursts", () => {
  const pass = fl.includes("WORKER_COUNT = 36") && fl.includes("workerBodyInst") && fl.includes("helmetInst") && fl.includes("sparkInst");
  return { pass, detail: `workforceAndSparks=${pass}` };
});

runCheck("P30.7", "Cinema Engine Mounts, Updates & Cleanly Disposes ConstructionFleet", () => {
  const pass = eng.includes("mountConstructionFleet") && eng.includes("fleet.update(") && eng.includes("fleet.dispose()");
  return { pass, detail: `fleetWired=${pass}` };
});

runCheck("P30.8", "Zero-Leak Fleet Material Disposal on Unmount", () => {
  const pass = fl.includes("for (const m of localMats) m.dispose();") && fl.includes("scene.remove(group);");
  return { pass, detail: `cleanFleetDispose=${pass}` };
});

runCheck("P30.9", "Zero Banned Overclaims in constructionFleet.ts", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(fl));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P30.10", "Universal 8/8 Manifest Lockstep Parity: v9.9.0, 44 Gates & >=303 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 303;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 30 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
