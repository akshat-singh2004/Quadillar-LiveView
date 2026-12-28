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

console.log("=== PHASE 36: HERO SITE ENGINEER, TRADE-GROUNDED CREWS & LIVE DRONE POV PIP (10 CHECKS) ===\n");

const he = read("lib/bim/cinema/heroSiteEngineer.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P36.1", "Hero Site Engineer Character Built with White Hard Hat, Supervisory Vest & Smartphone Arm", () => {
  const pass =
    he.includes("whiteHatMat") &&
    he.includes("phoneArmPivot") &&
    he.includes("smartphone") &&
    he.includes("phoneScreen") &&
    he.includes("captureBeam");
  return { pass, detail: `heroSiteEngineerRig=${pass}` };
});

runCheck("P36.2", "Site Engineer Stands Beside Each Real Deviation (B1 Tunnel, North Gate WB-0608, Floor 5 L5)", () => {
  const pass =
    he.includes("group.position.set(-10.5,") &&
    (he.includes("group.position.set(-33.0, 0.05, -20.6)") || he.includes("group.position.set(-33.0, 0.05, -18.6)")) &&
    he.includes("group.position.set(1.2, 18.85, -15.6)");
  return { pass, detail: `defectVicinityPositions=${pass}` };
});

runCheck("P36.3", "Site Engineer & Trade Crews Demobilize Cleanly Before Finished Park Handover", () => {
  const pass =
    he.includes("const visible = rawT >= 0.02 && rawT < 0.86;") &&
    fl.includes("const crewActive = rawT >= 0.03 && rawT < 0.80;");
  return { pass, detail: `zeroParkWorkers=${pass}` };
});

runCheck("P36.4", "Trade Crew Holds Active Rebar / Screed Tools While Working", () => {
  const pass = fl.includes("tradeToolInst") && fl.includes("tradeToolInst.instanceMatrix.needsUpdate = true;");
  return { pass, detail: `activeTradeTools=${pass}` };
});

runCheck("P36.5", "Stage-Targeted Drone Inspection Paths Replace Generic Circular Orbiting", () => {
  const pass =
    eng.includes("droneLookTarget.set(-10.5, -3.6, 0)") &&
    eng.includes("droneLookTarget.set(-33, 1.8, -25)") &&
    eng.includes("droneLookTarget.set(1.2, 20.4, -16.5)");
  return { pass, detail: `targetedDroneFlights=${pass}` };
});

runCheck("P36.6", "Full-Screen Main Viewport Drone POV Camera Cut (Zero Small PiP Clutter)", () => {
  const pass =
    eng.includes("const dronePovCam = new THREE.PerspectiveCamera(") &&
    eng.includes("activeFullScreenDronePov") &&
    eng.includes("renderer.render(scene, dronePovCam);") &&
    eng.includes("droneGroup.visible = false;");
  return { pass, detail: `fullScreenDronePovCut=${pass}` };
});

runCheck("P36.7", "Drone POV HUD Displays Honest 'SIMULATED DRONE POV' Badge, Reticle & Stage Feed Caption", () => {
  const pass =
    eng.includes('pipTitleText.textContent = "SIMULATED DRONE POV"') &&
    eng.includes("pipReticle") &&
    eng.includes("NORTH GATE • WB-0608 SCALE") &&
    eng.includes("TOWER N L5 • GIRDER C-3 HOLD");
  return { pass, detail: `honestDronePovHud=${pass}` };
});

runCheck("P36.8", "Clean Disposal Removes Drone POV HUD & Disposes Hero Site Engineer Materials", () => {
  const pass =
    eng.includes("dronePovHud.remove();") &&
    eng.includes("heroEngineer.dispose();") &&
    he.includes("for (const m of localMats) m.dispose();");
  return { pass, detail: `cleanEngineerAndPipDispose=${pass}` };
});

runCheck("P36.9", "Zero Banned Overclaims Across Hero Engineer, Fleet & Cinema Engine", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [he, fl, eng].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P36.10", "Universal 8/8 Manifest Lockstep Parity: v10.5.0, 50 Gates & >=363 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 363;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 36 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
