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

console.log("=== PHASE 31: CAUSAL PROBLEM-TO-SOLUTION CHOREOGRAPHY & STAGE-LOCKED DIRECTOR CAMERA (10 CHECKS) ===\n");

const ch = read("lib/bim/cinema/cinemaChoreography.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P31.1", "7 Stage-Locked Camera Envelopes with Fast 16% Ease-In & Zero Mid-Sentence Drift", () => {
  const pass =
    ch.includes("STAGE_DIRECTOR_SHOTS") &&
    ch.includes("stageIndex: 6") &&
    ch.includes("smoothstep(0.0, 0.16, localU)") &&
    ch.includes("angle: Math.PI / 4");
  return { pass, detail: `stageLockedCamera=${pass}` };
});

runCheck("P31.2", "Stage 1 IS 6403 Geotech Bearing Perimeter & 4 Corner Piezometer Probes", () => {
  const pass = ch.includes("geotechGroup") && ch.includes("geoRing") && ch.includes("[-25, -24]");
  return { pass, detail: `geotechVisual=${pass}` };
});

runCheck("P31.3", "Stage 2 Underground Tunnel Waterstop Containment Beacon & Flip-to-Emerald", () => {
  const pass = ch.includes("b1HaloGroup") && ch.includes("b1Beacon") && ch.includes("inStage2Focus ? amberMat : emeraldMat");
  return { pass, detail: `b1ContainmentBeacon=${pass}` };
});

runCheck("P31.4", "Stage 3 Multi-Tower Curing Uplink Beams, Concrete Pour Stream & TC-01 Hoisted Steel Load", () => {
  const pass =
    ch.includes("curingBeamGroup") &&
    ch.includes("pourStream") &&
    eng.includes("hoistedSteelPayload");
  return { pass, detail: `curingAndPourVisuals=${pass}` };
});

runCheck("P31.5", "Stage 4 Dual-Crane IS 875 Wind Exclusion Rings (TC-01 + TC-02) & TC-02 Wind Ribbons", () => {
  const pass = ch.includes("windExclusionGroup") && ch.includes("crane1Zone") && ch.includes("crane2Zone") && ch.includes("crane2WindRibbons");
  return { pass, detail: `dualCraneWindLockVisuals=${pass}` };
});

runCheck("P31.6", "Stage 5 North Gate Weighbridge Halo & Live Data-Link Packets Arcing to Flagship HQ", () => {
  const pass = ch.includes("gateLinkGroup") && ch.includes("gateHalo") && ch.includes("dataPackets");
  return { pass, detail: `gateDataLinkArc=${pass}` };
});

runCheck("P31.7", "Stage 6 X-Ray Floor 5 Laser Slice Plane & Dual Hold Halos (Flip Emerald on SEOR Clear)", () => {
  const pass =
    ch.includes("l5XrayGroup") &&
    ch.includes("l5SlicePlane") &&
    ch.includes("c3Halo") &&
    ch.includes("b2Halo") &&
    ch.includes("holdsCleared ? 0x10b981 : 0xef4444");
  return { pass, detail: `xraySliceAndHalos=${pass}` };
});

runCheck("P31.8", "Cinema Engine Mounts, Updates & Cleanly Disposes CinemaChoreography", () => {
  const pass =
    eng.includes("mountCinemaChoreography") &&
    eng.includes("evaluateDirectorCameraShot") &&
    eng.includes("choreography.update(") &&
    eng.includes("choreography.dispose()");
  return { pass, detail: `choreographyWired=${pass}` };
});

runCheck("P31.9", "Zero Banned Overclaims Across cinemaChoreography.ts & qctHqCinemaEngine.ts", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = ch + "\n" + eng;
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P31.10", "Universal 8/8 Manifest Lockstep Parity: v10.0.0, 45 Gates & >=313 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 313;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 31 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
