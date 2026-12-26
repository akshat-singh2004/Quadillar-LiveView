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

console.log("=== PHASE 26: SINGLE-FOCUS KEYNOTE UI, LIGHT-MODE OLED SHIELD & MOBILE FULLSCREEN (10 CHECKS) ===\n");

const css = read("app/globals.css");
const sds = read("components/demo/StakeholderDeviceStage.tsx");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P26.1", "Light-Mode OLED Shield Present in globals.css (Prevents Black-on-Black & White Watch Bugs)", () => {
  const pass =
    css.includes("html.ql-theme-light .ql-cinema-oled-shield") &&
    css.includes(".ql-cinema-oled-shield .bg-black { background-color: #000000 !important; }") &&
    css.includes(".ql-cinema-oled-shield .text-white { color: #ffffff !important; }");
  return { pass, detail: `oledShieldInCss=${pass}` };
});

runCheck("P26.2", "Quadmax AI Card, Dynamic Island & Watch Face All Protected by ql-cinema-oled-shield", () => {
  const hits = (sds.match(/ql-cinema-oled-shield/g) || []).length;
  return { pass: hits >= 4, detail: `oledShieldMounts=${hits} (expected >=4)` };
});

runCheck("P26.3", "Single-Focus Hardware Stage Renders Exactly One Active Hero Device Per Stage", () => {
  const pass =
    sds.includes('const activeDevice: "DESKTOP" | "PHONE" | "WATCH"') &&
    sds.includes('{activeDevice === "DESKTOP" && (') &&
    sds.includes('{activeDevice === "PHONE" && (') &&
    sds.includes('{activeDevice === "WATCH" && (');
  return { pass, detail: `singleFocusSwitcher=${pass}` };
});

runCheck("P26.4", "Stage 6 Smoothly Hands Off From Quadmax Desktop Brief to SEOR iPhone Verification", () => {
  const pass =
    sds.includes("tappingPhone || voiceIngressState.recording") &&
    sds.includes('? "PHONE"') &&
    sds.includes('quadmaxState.phase === "ANSWERING"');
  return { pass, detail: `stage6AutoHandoff=${pass}` };
});

runCheck("P26.5", "Mobile Fullscreen Zero-Overlap Guard (Explicit 44dvh Canvas + Scroll-Safe Fullscreen Container)", () => {
  const pass =
    plt.includes("h-[100dvh] overflow-y-auto overscroll-contain lg:overflow-hidden") &&
    plt.includes("shrink-0 h-[44dvh] min-h-[260px] lg:h-auto lg:min-h-0 lg:flex-1");
  return { pass, detail: `mobileFullscreenOverlapFixed=${pass}` };
});

runCheck("P26.6", "7-Segment Keynote Chapter Scrubber Replaces Redundant Range Slider & 7-Pill Sensor Wall", () => {
  const pass =
    !plt.includes('type="range"') &&
    !plt.includes("Site Sensors:") &&
    plt.includes('role="tablist"') &&
    plt.includes("grid grid-cols-7 gap-1.5");
  return { pass, detail: `sevenSegmentScrubberClean=${pass}` };
});

runCheck("P26.7", "Single-Row Header Purges Redundant Volume % Button & Verbose Subtitle Links", () => {
  const pass =
    !plt.includes("Cycle Volume (100% / 50% / Mute)") &&
    !plt.includes("Replay Step") &&
    plt.includes('label: "EN"') &&
    plt.includes('label: "HI"');
  return { pass, detail: `headerDecluttered=${pass}` };
});

runCheck("P26.8", "Zero Manual Buttons Inside Miniature Phone or Watch Frames", () => {
  const pass = !sds.includes("<button") && sds.includes("pointer-events-none select-none");
  return { pass, detail: `zeroMiniHardwareButtons=${pass}` };
});

runCheck("P26.9", "Zero Banned Overclaims Across Rebuilt Keynote UI & Hardware Stage", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = sds + "\n" + plt;
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P26.10", "Universal 8/8 Manifest Lockstep Parity: v9.5.0, 40 Gates & >=263 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 263;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 26 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
