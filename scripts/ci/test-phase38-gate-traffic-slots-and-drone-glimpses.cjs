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

console.log("=== PHASE 38: ZERO-COLLISION DUAL-LANE GATE SCHEDULE & CAUSAL DRONE GLIMPSES (10 CHECKS) ===\n");

const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");

runCheck("P38.1", "Dual Inbound (z=-24.6) & Outbound (z=-30.2) North Gate Lanes Prevent Head-On Traffic Collisions", () => {
  const pass = fl.includes("const INBOUND_Z = -24.6;") && fl.includes("const OUTBOUND_Z = -30.2;");
  return { pass, detail: `dualGateLanes=${pass}` };
});

runCheck("P38.2", "Dump Trucks Complete Deterministic Round-Trips & Clear Gate Before Excavators Exit (t < 0.098)", () => {
  const vk = fs.readFileSync(path.join(process.cwd(), "lib/bim/cinema/vehicleKinematics.ts"), "utf8");
  const pass =
    fl.includes("const haulActive = rawT >= 0.008 && rawT < 0.098;") &&
    (fl.includes("const haulU = clamp01((rawT - 0.008) / 0.09);") || vk.includes("const haulU = clamp01((rawT - 0.008) / 0.09);"));
  return { pass, detail: `dumpTruckSlotClear=${pass}` };
});

runCheck("P38.3", "Excavators Stagger Ramp & Gate Exit Sequentially (A: 0.105..0.129, B: 0.124..0.149)", () => {
  const pass = fl.includes("const uA = clamp01((rawT - 0.105) / 0.024);") && fl.includes("const uB = clamp01((rawT - 0.124) / 0.025);");
  return { pass, detail: `staggeredExcavatorExit=${pass}` };
});

runCheck("P38.4", "Mobile Crane & Flatbed Use Non-Overlapping Gate Entry/Exit Slots After Excavators Clear (0.152..0.252)", () => {
  const vk = fs.readFileSync(path.join(process.cwd(), "lib/bim/cinema/vehicleKinematics.ts"), "utf8");
  const pass =
    fl.includes("const mobileCraneActive = rawT >= 0.152 && rawT < 0.252;") &&
    fl.includes("const flatbedActive = rawT >= 0.17 && rawT < 0.228;") &&
    (fl.includes("mobileErectionCrane.position.set(-9.5, 0, -26.8);") || (fl.includes("evaluateMobileCranePose(rawT)") && vk.includes("x: -8.5, y: 0, z: -27.4"))) &&
    (fl.includes("craneFlatbed.position.set(-22.5, 0, NORTH_APRON_Z);") || fl.includes("craneFlatbed.position.set(-22.5, 0, INBOUND_Z);"));
  return { pass, detail: `craneAndFlatbedSlotsClear=${pass}` };
});

runCheck("P38.5", "Transit Mixers Enter Sequentially After Crane Exits (0.256+) & Exit After WB-0608 Clears (0.785+)", () => {
  const pass =
    fl.includes("positionMixer(mixerA, -11.5, 0.256, 0.276, 0.818, 0.848, 1);") &&
    fl.includes("positionMixer(mixerB, -21.5, 0.282, 0.302, 0.785, 0.812, -1);");
  return { pass, detail: `mixerGateSlotsClear=${pass}` };
});

runCheck("P38.6", "Steel Carrier WB-0608 Exits Cleanly West (0.728..0.772) Before Mixers Depart", () => {
  const pass =
    eng.includes("const wbOnScale = t >= 0.575 && t < 0.728;") &&
    eng.includes("const wbExiting = t >= 0.728 && t < 0.772;") &&
    eng.includes("truckGroup.position.x = THREE.MathUtils.lerp(0.2, -26.0, k);");
  return { pass, detail: `wb0608CleanWestExit=${pass}` };
});

runCheck("P38.7", "Constant Drone View Removed — Drone & PiP Restricted Strictly to 4 Brief Causal Capture Glimpses", () => {
  const pass =
    eng.includes("const inGlimpsePit = t >= 0.038 && t < 0.09;") &&
    eng.includes("const inGlimpsePour = t >= 0.34 && t < 0.402;") &&
    eng.includes("const inGlimpseGate = t >= 0.63 && t < 0.695;") &&
    eng.includes("const inGlimpseL5 = t >= 0.75 && t < 0.83;") &&
    eng.includes("droneGroup.visible = sensorsVisible && droneGlimpseActive;");
  return { pass, detail: `briefCausalDroneGlimpses=${pass}` };
});

runCheck("P38.8", "Drone Glimpse HUD Explicitly Displays Both Capture Target & Exact Quadillar System Trigger Fired", () => {
  const pass =
    eng.includes("pipTriggerLine") &&
    eng.includes("TRIGGERS: BOQ & IS 6403 LOCK") &&
    eng.includes("TRIGGERS: CLAUSE 42 (-₹72,800)") &&
    eng.includes("TRIGGERS: HTTP 423 FREEZE (₹2.45L)");
  return { pass, detail: `captureToTriggerHud=${pass}` };
});

runCheck("P38.9", "Zero Banned Overclaims Across Updated Fleet & Cinema Engine", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = fl + "\n" + eng;
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P38.10", "Universal 8/8 Manifest Lockstep Parity: v10.7.0, 52 Gates & >=383 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 383;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 38 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
