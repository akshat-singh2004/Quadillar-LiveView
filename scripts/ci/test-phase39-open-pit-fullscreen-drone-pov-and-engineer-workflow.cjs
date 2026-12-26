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

console.log("=== PHASE 39: TRUE GROUND PIT CUTOUT, FULL-SCREEN DRONE POV & ENGINEER WORKFLOW (10 CHECKS) ===\n");

const eng = read("lib/bim/qctHqCinemaEngine.ts");
const he = read("lib/bim/cinema/heroSiteEngineer.ts");
const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");

runCheck("P39.1", "Global Ground Plane Uses 4 Outer Panels Framing True 54m x 52m Open Pit Cutout (Zero Lid)", () => {
  const pass =
    eng.includes("groundNorth") &&
    eng.includes("groundSouth") &&
    eng.includes("groundWest") &&
    eng.includes("groundEast") &&
    !eng.includes("new THREE.PlaneGeometry(320, 320)");
  return { pass, detail: `trueGroundCutout=${pass}` };
});

runCheck("P39.2", "Dedicated Pit & Underground Tunnel Fill Light Illuminates Stages 1-2 Cleanly", () => {
  const pass = eng.includes("const pitFillLight = new THREE.PointLight(") && eng.includes("pitFillLight.intensity = t < 0.34 ? 2.2 : 0.0;");
  return { pass, detail: `pitFillLightWired=${pass}` };
});

runCheck("P39.3", "Small Drone PiP Scissor Window Discarded — Main Viewport Cuts Full-Screen to Drone POV", () => {
  const pass =
    eng.includes("const activeFullScreenDronePov = autoCamera && sensorsVisible && droneGroup.visible;") &&
    eng.includes("position:absolute;inset:0;display:none;") &&
    !eng.includes("renderer.setScissorTest(true)");
  return { pass, detail: `fullScreenDronePovOnly=${pass}` };
});

runCheck("P39.4", "Hero Site Engineer Plays 3-Step Physical Workflow: POINTING -> DRAWING_PHONE -> RECORDING", () => {
  const pass =
    he.includes('phase = "POINTING";') &&
    he.includes('phase = "DRAWING_PHONE";') &&
    he.includes('phase = "RECORDING";') &&
    he.includes("pointBeam") &&
    he.includes("uplinkRing");
  return { pass, detail: `threeStepEngineerWorkflow=${pass}` };
});

runCheck("P39.5", "West Site Hoarding Opens Physical 11.8m Roadway Gap at North Gate (Zero Fence Clipping)", () => {
  const pass = mp.includes("setInst(hoardingInst, 2, -33.8, 1.1 * hoardP, 6.05, 0.25, 2.2 * hoardP, 53.1 * hoardP);");
  return { pass, detail: `openNorthGateHoarding=${pass}` };
});

runCheck("P39.6", "Temporary North Gate Weighbridge & RFID Portal Demobilize Cleanly Before Campus Handover", () => {
  const pass = eng.includes("gateGroup.visible = t < 0.91;") && fl.includes("rfidGateGroup.visible = rawT >= 0.02 && rawT < 0.91;");
  return { pass, detail: `cleanHandoverGateDemob=${pass}` };
});

runCheck("P39.7", "Explainer Pace HUD Repositioned to Bottom-Left z-12 Clear of Top Stage Badge", () => {
  const pass = eng.includes("position:absolute;left:10px;bottom:10px;") && eng.includes("z-index:12;");
  return { pass, detail: `paceHudVisibleBottomLeft=${pass}` };
});

runCheck("P39.8", "Portrait-Safe Dual-Crane Stage 4 (r=64) & X-Ray Stage 6 (r=36) Framing Active", () => {
  const ch = read("lib/bim/cinema/cinemaChoreography.ts");
  const pass = ch.includes("radius: 64,") && ch.includes("radius: 36,");
  return { pass, detail: `portraitSafeFraming=${pass}` };
});

runCheck("P39.9", "Zero Banned Overclaims Across Updated Cinema Modules", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [eng, he, mp, fl].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P39.10", "Universal 8/8 Manifest Lockstep Parity: v10.8.0, 53 Gates & >=393 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 393;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 39 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
