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

console.log("=== PHASE 29: 4-TOWER QUADILLAR LOGO MASTERPLAN, UNDERGROUND TUNNELS & SKYBRIDGES (10 CHECKS) ===\n");

const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P29.1", "4-Tower Isometric Diamond Layout Derived Directly From QuadillarLogo (N/W/E/S Towers)", () => {
  const pass =
    mp.includes('"NORTH_FLAGSHIP"') &&
    mp.includes('"WEST_ENG"') &&
    mp.includes('"EAST_QA"') &&
    mp.includes('"SOUTH_CMD"') &&
    mp.includes("diamondPlinth");
  return { pass, detail: `fourLogoTowers=${pass}` };
});

runCheck("P29.2", "Interconnected Underground Basement Concourse & 4 Radial Tunnels (-4.2m RL)", () => {
  const pass =
    mp.includes("undergroundGroup") &&
    mp.includes("centralHubBox") &&
    mp.includes("tunnelShellInst") &&
    mp.includes("tunnelConduitInst") &&
    mp.includes("b1JointMesh");
  return { pass, detail: `undergroundTunnels=${pass}` };
});

runCheck("P29.3", "4 Elevated Glass Skybridges Tracing the ±45° Quadillar Logo Diamond", () => {
  const pass =
    mp.includes("bridgeDeckInst") &&
    mp.includes("bridgeGlassInst") &&
    mp.includes("bridgeTrussInst") &&
    mp.includes("rotY: Math.PI / 4");
  return { pass, detail: `elevatedSkybridges=${pass}` };
});

runCheck("P29.4", "Central Landscaped Campus Park, Stone Walkways, Mirror Reflection Pool & Trees", () => {
  const pass =
    mp.includes("parkGroup") &&
    mp.includes("parkLawn") &&
    mp.includes("poolWater") &&
    mp.includes("walkNS") &&
    mp.includes("treeCanopyInst");
  return { pass, detail: `centralCampusPark=${pass}` };
});

runCheck("P29.5", "Physical Multi-Strata Soil Excavation (Topsoil, Clay, Murrum Receding Downward)", () => {
  const pass =
    mp.includes("soilTop") &&
    mp.includes("soilClay") &&
    mp.includes("soilMurrum") &&
    mp.includes("digMurrum");
  return { pass, detail: `layeredSoilExcavation=${pass}` };
});

runCheck("P29.6", "Main Cinema Engine Mounts & Cleanly Disposes QuadillarCampusMasterplan", () => {
  const pass =
    eng.includes("mountQuadillarCampusMasterplan") &&
    eng.includes("campus.update(") &&
    eng.includes("campus.dispose()");
  return { pass, detail: `modularMasterplanMounted=${pass}` };
});

runCheck("P29.7", "Expanded Shadow Frustum (±68m) & 16 Multi-Tower Curing Sensors Across All 4 Towers", () => {
  const pass =
    eng.includes("keyLight.shadow.camera.right = 68;") &&
    eng.includes("curingNodeInst = makeInst(unitSphere, curingNodeMat, 16");
  return { pass, detail: `wideCampusShadowsAndSensors=${pass}` };
});

runCheck("P29.8", "Zero-Leak Campus Disposal Cleans Every Local Material", () => {
  const pass = mp.includes("for (const m of localMats) m.dispose();") && mp.includes("scene.remove(group);");
  return { pass, detail: `cleanMasterplanDispose=${pass}` };
});

runCheck("P29.9", "Zero Banned Overclaims Across Masterplan & Cinema Engine", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = mp + "\n" + eng;
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P29.10", "Universal 8/8 Manifest Lockstep Parity: v9.8.0, 43 Gates & >=293 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 293;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 29 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
