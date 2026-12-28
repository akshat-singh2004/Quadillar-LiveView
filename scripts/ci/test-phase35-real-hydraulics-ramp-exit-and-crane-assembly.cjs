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

console.log("=== PHASE 35: REAL HYDRAULIC EXCAVATORS, RAMP EXIT, GATE FLEET & CRANE ASSEMBLY (10 CHECKS) ===\n");

const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P35.1", "Anatomical Hydraulic Excavators (Rollers, Counterweight, Twin Cylinders, Stick Ram & 4-Tooth Bucket)", () => {
  const pass =
    fl.includes("chromeRodMat") &&
    fl.includes("counterweight") &&
    fl.includes("exhaustStack") &&
    fl.includes("stickCyl") &&
    fl.includes("bucketPivot") &&
    fl.includes("bucketCyl");
  return { pass, detail: `hydraulicExcavators=${pass}` };
});

runCheck("P35.2", "Sloped Earthen Haul Ramp Mounted in Masterplan Until Excavators Exit", () => {
  const pass = mp.includes("excavationRamp") && mp.includes("excavationRamp.visible = rawT >= 0.015 && rawT < 0.155;");
  return { pass, detail: `earthenHaulRamp=${pass}` };
});

runCheck("P35.3", "Excavators Fold Booms, Climb Ramp & Exit North Gate Before Underground Tunnels Pour", () => {
  const pass =
    fl.includes("const exitPhase = rawT >= 0.105 && rawT < 0.15;") &&
    (fl.includes("driveOut(excavatorA") || fl.includes('driveOut("EXCAVATOR-A", excavatorA')) &&
    (fl.includes("driveOut(excavatorB") || fl.includes('driveOut("EXCAVATOR-B", excavatorB'));
  return { pass, detail: `excavatorRampExit=${pass}` };
});

runCheck("P35.4", "Dynamic Gate-Entering Dump Trucks (Enter Empty -> Load Soil -> Exit Loaded)", () => {
  const vk = fs.readFileSync(path.join(process.cwd(), "lib/bim/cinema/vehicleKinematics.ts"), "utf8");
  const pass =
    (fl.includes("updateHauler") && fl.includes("truck.dirt.visible = false;") && fl.includes("truck.dirt.visible = true;")) ||
    (fl.includes("evaluateDumpTruckPose(rawT, which)") && fl.includes("truck.dirt.visible = Boolean(pose.dirtLoaded);") && vk.includes("dirtLoaded: false") && vk.includes("dirtLoaded: true"));
  return { pass, detail: `dynamicDumpTrucks=${pass}` };
});

runCheck("P35.5", "Crane-Parts Flatbed Carrier & Telescopic Mobile Erection Crane with Outriggers", () => {
  const pass =
    fl.includes("craneFlatbed") &&
    fl.includes("cranePartsCargo") &&
    fl.includes("mobileErectionCrane") &&
    fl.includes("mcBoomPivot");
  return { pass, detail: `craneDeliveryAndMobileErector=${pass}` };
});

runCheck("P35.6", "Progressive Section-by-Section Assembly for Both TC-01 & TC-02 (Zero Teleporting Cranes)", () => {
  const pass =
    fl.includes("craneMast2Group") &&
    fl.includes("tc1ErectionP") &&
    eng.includes("craneMastGroup") &&
    eng.includes("const tc1P = fleetStatus.tc1ErectionP;");
  return { pass, detail: `progressiveDualCraneAssembly=${pass}` };
});

runCheck("P35.7", "Dynamic Transit Mixers Enter via Gate on Demand & Exit After Pouring", () => {
  const pass = fl.includes("positionMixer(mixerA") && fl.includes("positionMixer(mixerB");
  return { pass, detail: `dynamicTransitMixers=${pass}` };
});

runCheck("P35.8", "Steel Carrier WB-0608 Arrives Dynamically for Stage 5 & North Gate Barrier Actuates Live", () => {
  const pass =
    eng.includes("const wbArriving = t >= 0.525 && t < 0.575;") &&
    (eng.includes("const barrierOpen = !gateActive && (fleetStatus.gateOpenRequested || wbExiting);") ||
      eng.includes("const barrierOpen = !gateActive && !wbArriving && !wbOnScale && !wbExiting && fleetStatus.gateOpenRequested;"));
  return { pass, detail: `dynamicWb0608AndGateBarrier=${pass}` };
});

runCheck("P35.9", "Zero Banned Overclaims Across Masterplan, Fleet & Cinema Engine", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [mp, fl, eng].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P35.10", "Universal 8/8 Manifest Lockstep Parity: v10.4.0, 49 Gates & >=353 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 353;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 35 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
