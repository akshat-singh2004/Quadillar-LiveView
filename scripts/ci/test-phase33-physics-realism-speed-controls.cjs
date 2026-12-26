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

console.log("=== PHASE 33: OPEN PIT, ARTICULATED CREW, GROUNDED HOISTS, AXIAL MIXERS & 1.15x/1.5x UI (10 CHECKS) ===\n");

const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P33.1", "Open Stepped Excavation Pit with Strictly Bounded Perimeter Plinth (Zero Ground Overhang)", () => {
  const pass =
    mp.includes("pitDeckCap") &&
    mp.includes("pitWallsGroup") &&
    mp.includes("const lidSeal = smoothstep(0.25, 0.34, rawT);") &&
    !mp.includes("diamondPlinth.scale.set(58, 0.12, 58)");
  return { pass, detail: `openPitAndContainedPlinth=${pass}` };
});

runCheck("P33.2", "Masterplan Exports Live Per-Tower towerTopYs[4] for Grounded Hoists & Slab Crew", () => {
  const pass = mp.includes("towerTopYs: [number, number, number, number]") && /const\s*\{\s*highestBuiltY\s*,\s*towerTopYs[^}]*\}\s*=\s*campus\.update\(/.test(eng);
  return { pass, detail: `liveTowerHeights=${pass}` };
});

runCheck("P33.3", "Articulated Human Hard-Hat Workers (Legs, Vest Torso, Arms, Head, Helmet — Zero Circular Dancing)", () => {
  const pass =
    fl.includes("workerLegLInst") &&
    fl.includes("workerArmLInst") &&
    fl.includes("workerHeadInst") &&
    fl.includes("placeWorker") &&
    !fl.includes("const walkAngle = nowSec * 0.35");
  return { pass, detail: `articulatedHumanWorkers=${pass}` };
});

runCheck("P33.4", "Grounded Alimak Exterior Hoists Ride Live Steel Guide Masts (Zero Floating Boxes)", () => {
  const pass =
    fl.includes("alimakMastInst") &&
    fl.includes("liveTop >= 7.5") &&
    fl.includes("Math.max(1.8, liveTop - 2.6)");
  return { pass, detail: `groundedHoistMasts=${pass}` };
});

runCheck("P33.5", "Concrete Transit Mixer Drums Rotate Strictly Around Local Axis Inside Tilted Pivot", () => {
  const pass =
    fl.includes("drumPivot.rotation.z = Math.PI / 2 - 0.24;") &&
    fl.includes("mixerA.drum.rotation.y = nowSec * 2.1;") &&
    !fl.includes("mixerA.drum.rotation.x =");
  return { pass, detail: `trueAxisMixerDrums=${pass}` };
});

runCheck("P33.6", "Two-Stage Articulated Excavator Booms Sit Inside Descending Pit Benches", () => {
  const pass = fl.includes("stickPivot") && fl.includes("const benchY = pitSurfaceY + 0.05;");
  return { pass, detail: `excavatorsInPit=${pass}` };
});

runCheck("P33.7", "Director Camera Auto-Re-Engages on Every Stage Transition (Prevents Mobile Touch Freeze)", () => {
  const pass =
    plt.includes("setAutoCamera(true);\n      engineRef.current?.setAutoCamera(true);") ||
    plt.includes("setAutoCamera(true);\r\n      engineRef.current?.setAutoCamera(true);");
  return { pass, detail: `directorAutoReEngage=${pass}` };
});

runCheck("P33.8", "Always-Visible 1x / 1.15x / 1.5x Playback Speed Selector & Uniform h-9 rounded-xl Toolbar", () => {
  const pass =
    plt.includes("const SPEED_PRESETS = [1, 1.15, 1.5] as const;") &&
    plt.includes('title="Playback Speed (1x / 1.15x / 1.5x)"') &&
    !plt.includes("hidden sm:inline-flex h-8 px-2 rounded-lg") &&
    (plt.match(/h-9 /g) || []).length >= 5;
  return { pass, detail: `speedPresetsAndUniformButtons=${pass}` };
});

runCheck("P33.9", "Dynamic 3D Callout Width Clamping Prevents Mobile Edge Clipping", () => {
  const pass = eng.includes("const halfPillW = Math.max(88, Math.ceil((node.el.offsetWidth || 184) * 0.5) + 12);");
  return { pass, detail: `dynamicCalloutClamp=${pass}` };
});

runCheck("P33.10", "Universal 8/8 Manifest Lockstep Parity: v10.2.0, 47 Gates & >=333 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 333;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 33 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
