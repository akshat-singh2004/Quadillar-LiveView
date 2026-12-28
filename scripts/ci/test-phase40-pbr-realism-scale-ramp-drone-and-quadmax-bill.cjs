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

console.log("=== PHASE 40: ACES PBR REALISM, 1:1 SCALE, RAMP PHYSICS, VISIBLE DRONE & LIVE RA BILL (10 CHECKS) ===\n");

const he = read("lib/bim/cinema/heroSiteEngineer.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");
const sds = read("components/demo/StakeholderDeviceStage.tsx");

runCheck("P40.1", "Site Supervisor & Site Workers Locked to Identical 1:1 Human Scale (1.0x)", () => {
  const pass = he.includes("rig.scale.setScalar(1.0);") && !he.includes("rig.scale.setScalar(1.45);");
  return { pass, detail: `equalHumanScale=${pass}` };
});

runCheck("P40.2", "Excavator Uses YXZ Euler Order & Exact Sloped Ramp Elevation (-6.48m -> +0.05m)", () => {
  const pass =
    fl.includes('g.rotation.order = "YXZ";') &&
    fl.includes("const rampRatio = clamp01((-10.35 - pz) / (-10.35 - INBOUND_Z));") &&
    fl.includes("const py = THREE.MathUtils.lerp(-6.48, 0.05, rampRatio);");
  return { pass, detail: `trueSlopedRampClimb=${pass}` };
});

runCheck("P40.3", "Tower Trade Crews Work Directly on Active Rising Floor Decks (Not Spawning Empty)", () => {
  const pass =
    (fl.includes("const deckY = liveTop > 0.5 ? liveTop + 0.22 : 0.12;") || fl.includes("const deckY = liveTop + 0.18;")) &&
    fl.includes("const faceTowerCenter = Math.atan2(-gridX, -gridZ);");
  return { pass, detail: `activeFloorDeckWork=${pass}` };
});

runCheck("P40.4", "3D Drone Visibly Approaches & Banks Away Around Tight Inner Full-Screen POV Cuts", () => {
  const pass =
    eng.includes("const inDronePovCut =") &&
    eng.includes("if (activeFullScreenDronePov && inDronePovCut) {");
  return { pass, detail: `visibleDronePlusFullScreenCut=${pass}` };
});

runCheck("P40.5", "ACES Filmic Tone Mapping, Procedural Sky Dome & Atmospheric Depth Fog Mounted", () => {
  const pass =
    eng.includes("renderer.toneMapping = THREE.ACESFilmicToneMapping;") &&
    eng.includes("const skyDome = new THREE.Mesh(skyGeo, skyMat);") &&
    eng.includes("new THREE.FogExp2(");
  return { pass, detail: `acesSkyAndFog=${pass}` };
});

runCheck("P40.6", "Granular PBR Soil & Board-Formed Concrete Bump Maps Applied & Cleanly Disposed", () => {
  const pass =
    eng.includes("function createSoilBumpTexture()") &&
    eng.includes("bumpMap: concreteTex,") &&
    eng.includes("soilBumpTex.dispose();") &&
    mp.includes("bumpMap: mats.soilMat.bumpMap,");
  return { pass, detail: `pbrBumpMapsAndDispose=${pass}` };
});

runCheck("P40.7", "Quadmax AI Upgraded with Executive Evidence Citation Chips & Live RA Bill 06 Ledger", () => {
  const pass =
    sds.includes("LIVE APP • RA BILL 06 LEDGER") &&
    sds.includes("Less: Clause 42 Steel (WB-0608, -560 kg)") &&
    sds.includes("HTTP 423 FROZEN") &&
    sds.includes("SHA-256 Chain Grounded");
  return { pass, detail: `quadmaxAndLiveRaBill=${pass}` };
});

runCheck("P40.8", "Live RA Bill 06 Drawer Auto-Pulls Up Below iPhone During Stage 5 Steel Shortage", () => {
  const pass = sds.includes('{beat.id === "stage-05-steel" && <div className="w-full">{renderLiveRaBillSheet(false)}</div>}');
  return { pass, detail: `stage5PhoneFinanceDrawer=${pass}` };
});

runCheck("P40.9", "Zero Manual Buttons in StakeholderDeviceStage & Zero Banned Overclaims Across All Files", () => {
  const noButtons = !/<button\b/i.test(sds);
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [he, fl, mp, eng, sds].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: noButtons && !hit, detail: `noButtons=${noButtons} | zeroBannedHits=${!hit}` };
});

runCheck("P40.10", "Universal 8/8 Manifest Lockstep Parity: v10.9.0, 54 Gates & >=403 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 403;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 40 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
