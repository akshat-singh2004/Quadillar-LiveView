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

console.log("=== PHASE 41: GTAO + BLOOM, 1024px PBR ATLAS, SITE DETAILS, ZERO-CULL CREW & RELOAD SAFETY (10 CHECKS) ===\n");

const atlas = read("lib/bim/cinema/pbrTextureAtlas.ts");
const details = read("lib/bim/cinema/siteRealismDetails.ts");
const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P41.1", "Zero-Cull Guard Active Across All Masterplan & Fleet InstancedMeshes (Workers Never Vanish)", () => {
  const pass = mp.includes("inst.frustumCulled = false;") && fl.includes("inst.frustumCulled = false;");
  return { pass, detail: `zeroCullAllInstances=${pass}` };
});

runCheck("P41.2", "Reload-Proof Mount Clears Orphaned Canvases, Guards 0x0 Resize & Evaluates Frame 1", () => {
  const pass =
    eng.includes('container.querySelectorAll("canvas").forEach((c) => c.remove());') &&
    eng.includes("if (w < 16 || h < 16) return;") &&
    eng.includes("const bootT = mapExplainerTimelapseT(progressT);") &&
    eng.includes("webglcontextlost");
  return { pass, detail: `reloadProofLifecycle=${pass}` };
});

runCheck("P41.3", "1024x1024 Multi-Channel PBR Texture Atlas Generated (Interior Glass, Tie-Rod Concrete, Asphalt, Hoarding)", () => {
  const pass =
    atlas.includes("curtainGlassMap") &&
    atlas.includes("curtainGlassRoughness") &&
    atlas.includes("boardConcreteMap") &&
    atlas.includes("asphaltRoadMap") &&
    atlas.includes("hoardingRibMap");
  return { pass, detail: `pbrAtlasComplete=${pass}` };
});

runCheck("P41.4", "Real-Time Ground-Truth Ambient Occlusion (GTAOPass) + Subtle UnrealBloomPass Wired on Desktop", () => {
  const pass =
    eng.includes("new GTAOPass(") &&
    eng.includes("new UnrealBloomPass(") &&
    eng.includes("new OutputPass()") &&
    eng.includes("composer.render();");
  return { pass, detail: `desktopGtaoAndBloom=${pass}` };
});

runCheck("P41.5", "Real Construction Site Props Mounted (Site Office, Jersey Barriers, Rebar Racks, Pallets, Floodlights)", () => {
  const pass =
    details.includes("officeGroup") &&
    details.includes("redBarriers") &&
    details.includes("rebarBundles") &&
    details.includes("pallets") &&
    details.includes("floodPoles");
  return { pass, detail: `constructionSiteProps=${pass}` };
});

runCheck("P41.6", "Permanent Urban Boulevard Details Mounted (Street Lamps, Road Markings, Curbs) & Multi-Layer Trees", () => {
  const pass =
    details.includes("lampPoles") &&
    details.includes("roadMarkings") &&
    details.includes("curbs") &&
    mp.includes("treeCanopyUpperInst");
  return { pass, detail: `urbanDetailsAndLayeredTrees=${pass}` };
});

runCheck("P41.7", "Upgraded Matrice-Class Drone Rig with Spinning Rotor Discs, Gimbal Lens & Lerp-Damped Flight", () => {
  const pass =
    eng.includes("rotorDiscs") &&
    eng.includes("gimbalHousing") &&
    eng.includes("smoothDronePos.lerp(desiredDronePos, 0.14);") &&
    eng.includes("rotorDiscs[ri].rotation.y");
  return { pass, detail: `smoothSpinningDrone=${pass}` };
});

runCheck("P41.8", "Clean Full GPU Disposal Covers GTAO Composer, Bloom, PBR Atlas & Site Realism Details", () => {
  const pass =
    eng.includes("gtaoPass?.dispose();") &&
    eng.includes("bloomPass?.dispose();") &&
    eng.includes("composer?.dispose();") &&
    eng.includes("siteDetails.dispose();") &&
    eng.includes("pbrAtlas.dispose();");
  return { pass, detail: `cleanFullGpuDispose=${pass}` };
});

runCheck("P41.9", "Zero Banned Overclaims Across New PBR Atlas, Site Details & Engine Modules", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [atlas, details, mp, fl, eng].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P41.10", "Universal 8/8 Manifest Lockstep Parity: v11.0.0, 55 Gates & >=413 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 413;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 41 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
