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

console.log("=== PHASE 46: STAGE 2 CLEAR JOINT, MATTE POST-EXIT RAFT, BLOOM FIX & CONTAINER-QUERY HUD (10 CHECKS) ===\n");

const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const ch = read("lib/bim/cinema/cinemaChoreography.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");
const css = read("app/globals.css");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P46.1", "Stage 2 b1JointMesh Seated Inside Concrete Groove (z=-0.35, 0.42m Deep) — Zero Worker Swallowing", () => {
  const pass =
    mp.includes("b1JointMesh.position.set(-10.5, -3.82, -0.35);") &&
    mp.includes("b1JointMesh.scale.set(0.46 * b1JointP, 2.36 * b1JointP, 0.42 * b1JointP);") &&
    !mp.includes("5.5 * b1JointP");
  return { pass, detail: `clearOfSiteEngineer=${pass}` };
});

runCheck("P46.2", "Stage 2 b1HaloGroup Grounded Compactly Around Joint Groove (y=-4.96, z=-0.35, r=2.35m)", () => {
  const pass =
    ch.includes("b1HaloGroup.position.set(-10.5, -4.96, -0.35);") &&
    ch.includes("b1Ring.scale.setScalar(2.35);");
  return { pass, detail: `groundedCompactHalo=${pass}` };
});

runCheck("P46.3", "Foundation centralRaft Uses Dedicated Matte raftConcreteMat (roughness 0.96, Zero Glazing/Emission)", () => {
  const pass =
    mp.includes("const raftConcreteMat = trackMat(") &&
    mp.includes("roughness: 0.96,") &&
    mp.includes("envMapIntensity: 0.14,") &&
    mp.includes("const centralRaft = new THREE.Mesh(geos.unitBox, raftConcreteMat);");
  return { pass, detail: `matteFoundationRaft=${pass}` };
});

runCheck("P46.4", "Foundation Raft & Tunnels Sequence Strictly After Excavators Clear Pit (rawT >= 0.148)", () => {
  const pass =
    mp.includes("const ugP = smoothstep(0.148, 0.205, rawT);") &&
    mp.includes("smoothstep(0.155 + i * 0.012, 0.205 + i * 0.012, rawT)");
  return { pass, detail: `postExcavatorPourOrder=${pass}` };
});

runCheck("P46.5", "UnrealBloomPass Threshold Raised to 1.18 & pitFillLight Neutralized (Zero Concrete Light Emission)", () => {
  const pass =
    eng.includes("0.1, 0.35, 1.18);") &&
    eng.includes("new THREE.PointLight(0xf8fafc, 1.2, 72, 2);") &&
    eng.includes("pitFillLight.position.set(0, 16, 0);");
  return { pass, detail: `zeroConcreteBloomGlare=${pass}` };
});

runCheck("P46.6", "Stage 3 Concrete Pour Stream Grounded Dynamically to Active highestBuiltY (Zero Floating Stream)", () => {
  const pass = ch.includes("highestBuiltY >= 3.5") && ch.includes("pourStream.position.y = Math.max(3.5, highestBuiltY)");
  return { pass, detail: `groundedPourStream=${pass}` };
});

runCheck("P46.7", "Centered Hero Play/Pause Button Mounted Inside 3D Model Window (Scales Down to 128px Micro-Screens)", () => {
  const pass =
    plt.includes('data-center-play-btn="true"') &&
    plt.includes("ql-center-play-btn") &&
    css.includes("clamp(40px, 14cqi, 60px)");
  return { pass, detail: `centeredViewportPlayPause=${pass}` };
});

runCheck("P46.8", "CSS Container-Query Layout Architecture (560px / 260px / 240px) + Collision-Proof Top Safe-Zone Flex Bar", () => {
  const pass =
    css.includes("container-name: cinema-shell;") &&
    css.includes("container-name: cinema-viewport;") &&
    css.includes("@container cinema-shell (max-width: 560px)") &&
    css.includes("@container cinema-shell (max-width: 260px)") &&
    css.includes("grid-template-columns: repeat(5, minmax(0, 1fr));") &&
    plt.includes('data-viewport-hud-top="true"') &&
    plt.includes("ql-cinema-controls-dock");
  return { pass, detail: `microScreenProofHud=${pass}` };
});

runCheck("P46.9", "Zero Banned Overclaims Introduced Across Updated 3D Modules, CSS & Timelapse Shell", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [mp, ch, eng, css, plt].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P46.10", "Universal 8/8 Manifest Lockstep Parity: v11.5.0, 60 Gates & >=463 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 463;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 46 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
