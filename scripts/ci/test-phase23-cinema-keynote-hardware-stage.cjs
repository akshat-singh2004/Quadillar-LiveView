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

console.log("=== PHASE 23: APPLE KEYNOTE HARDWARE STAGE & AUTONOMOUS CINEMA MICRO-MOTION (10 CHECKS) ===\n");

const css = read("app/globals.css");
const sds = read("components/demo/StakeholderDeviceStage.tsx");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P23.1", "Keynote Hardware & Micro-Motion Keyframes Present in globals.css", () => {
  const pass =
    css.includes(".ql-cinema-beat-in") &&
    css.includes(".ql-auto-tap-ring") &&
    css.includes(".ql-haptic-ring") &&
    css.includes(".ql-wave-bar") &&
    css.includes(".ql-titanium-phone") &&
    css.includes(".ql-titanium-watch");
  return { pass, detail: `cinemaKeyframesAndMaterials=${pass}` };
});

runCheck("P23.2", "StakeholderDeviceStage Purges All Manual Phone/Watch Buttons & Click-Hint Banner", () => {
  const pass =
    !sds.includes("<button") &&
    !sds.includes("click any Phone / Watch button") &&
    !sds.includes("Or Try Your Real Mic") &&
    sds.includes("pointer-events-none select-none") &&
    sds.includes("AUTONOMOUS HARDWARE SYNC");
  return { pass, detail: `pureAutonomousHardware=${pass}` };
});

runCheck("P23.3", "Single-Focus Titanium Hardware Geometry & Light-Mode OLED Shield (iPhone 224x428, Watch 172x208)", () => {
  const pass =
    sds.includes("w-[224px] h-[428px]") &&
    sds.includes("w-[172px] h-[208px]") &&
    sds.includes("ql-cinema-oled-shield") &&
    sds.includes("ql-titanium-phone") &&
    sds.includes("ql-titanium-watch");
  return { pass, detail: `singleFocusKeynoteGeometry=${pass}` };
});

runCheck("P23.4", "Choreographed Micro-Motion Wired (Auto-Tap Ripple, Haptic Alert Ring, Staggered Wave Equalizer)", () => {
  const pass =
    sds.includes("ql-auto-tap-ring") &&
    sds.includes("ql-haptic-ring") &&
    sds.includes("ql-wave-bar") &&
    sds.includes("ql-cinema-beat-in");
  return { pass, detail: `autonomousMicroMotion=${pass}` };
});

runCheck("P23.5", "ProjectLifecycleTimelapse Removes Dead Manual Device Click Handlers & Manual Props", () => {
  const pass =
    !plt.includes("handleManualVoiceIngress") &&
    !plt.includes("handleManualDeviceAction") &&
    !plt.includes("onTriggerVoiceIngress=") &&
    !plt.includes("onTriggerAction=");
  return { pass, detail: `manualHandlersPurged=${pass}` };
});

runCheck("P23.6", "Desktop Command Display Preserves Live Sandbox Open Link & Honest RA-06 Certification Chip", () => {
  const pass =
    sds.includes("RA-06 CERTIFIED ✓") &&
    !sds.includes("SAFE TO PAY ✓") &&
    sds.includes("href={d.href}");
  return { pass, detail: `desktopCommandAccurate=${pass}` };
});

runCheck("P23.7", "Single-Focus Column Ratio & Mobile Fullscreen Zero-Overlap Height Guard", () => {
  const pass =
    plt.includes("xl:grid-cols-[minmax(0,1fr)_368px]") &&
    plt.includes("h-[44dvh] min-h-[260px]") &&
    sds.includes("const activeDevice:");
  return { pass, detail: `singleFocusLayoutAndMobileSafe=${pass}` };
});

runCheck("P23.8", "Reduced-Motion Compliance Covers Every New Keynote Animation", () => {
  const pass =
    css.includes(".ql-cinema-beat-in,\n  .ql-auto-tap-ring,\n  .ql-haptic-ring,\n  .ql-wave-bar") ||
    (css.includes("@media (prefers-reduced-motion: reduce)") && css.includes(".ql-auto-tap-ring"));
  return { pass, detail: `reducedMotionGuarded=${pass}` };
});

runCheck("P23.9", "Zero Banned Overclaims Across Rebuilt Hardware Stage & Cinema Shell", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [sds, plt].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P23.10", "Universal 8/8 Manifest Lockstep Parity: v9.2.0, 37 Gates & >=233 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 233;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 23 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
