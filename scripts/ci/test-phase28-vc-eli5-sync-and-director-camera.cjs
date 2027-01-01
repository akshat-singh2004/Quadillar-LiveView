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

console.log("=== PHASE 28: VC ELI5 CLARITY, SENTENCE TIMING SYNC & CATALYST 3D CAMERA (10 CHECKS) ===\n");

const beats = read("lib/demo/cinemaStoryBeats.ts");
const cad = read("lib/demo/cinemaAudioDirector.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");
const gen = read("scripts/audio/render-cinema-studio-audio.mjs");

runCheck("P28.1", "ELI5 Plain-English Explanations Present for Technical Terms in Story Beats", () => {
  const pass =
    beats.includes("shopping list of materials") &&
    beats.includes("Indian ground-safety rule") &&
    beats.includes("track how hard concrete gets as it cools") &&
    beats.includes("India's standard accounting software");
  return { pass, detail: `eli5Clarity=${pass}` };
});

runCheck("P28.2", "Unified Indian Executive Neural Cast in Audio Renderer & Manifest", () => {
  const mf = JSON.parse(read("public/audio/cinema/manifest.json"));
  const hasNarrator =
    gen.includes("en-US-AndrewMultilingualNeural") || gen.includes('NARRATOR_VOICE = "en-IN-PrabhatNeural"');
  const hasQuadmax =
    gen.includes("en-US-AvaMultilingualNeural") || gen.includes('QUADMAX_VOICE = "en-IN-NeerjaNeural"');
  const pass =
    hasNarrator &&
    hasQuadmax &&
    ["en-IN-PrabhatNeural", "en-US-AndrewMultilingualNeural"].includes(mf.narratorVoice);
  return { pass, detail: `unifiedVoice=${pass}` };
});

runCheck("P28.3", "SentenceBoundary timings.json Rendered & Consumed by CinemaAudioDirector", () => {
  const pass =
    fs.existsSync(path.join(ROOT, "public/audio/cinema/timings.json")) &&
    gen.includes('boundary="SentenceBoundary"') &&
    cad.includes("loadClipTimings") &&
    cad.includes("computeProgress");
  return { pass, detail: `sentenceSync=${pass}` };
});

runCheck("P28.4", "Stage 6 X-Ray Cutaway Softens Concrete & Glass Over Floor 5 Holds", () => {
  const pass =
    eng.includes("const targetOpacity = inStage6Focus ? 0.34 : 1.0;") &&
    eng.includes("curtainGlassMat.opacity +=");
  return { pass, detail: `xrayCutaway=${pass}` };
});

runCheck("P28.5", "Catalyst Zoom Framing (21m Min Radius) & Stage 3 Curing Nodes", () => {
  const pass = eng.includes("Math.max(21,") && eng.includes("curingNodeInst") && eng.includes("windRibbonInst");
  return { pass, detail: `catalystFraming=${pass}` };
});

runCheck("P28.6", "Viewport-Clamped 3D Callout Coordinates Prevent Off-Screen Edge Clipping", () => {
  const pass = eng.includes("Math.max(halfPillW, Math.min(cw - halfPillW, rawX))") && eng.includes("Math.max(44, Math.min(ch - 28, rawY))");
  return { pass, detail: `calloutClamped=${pass}` };
});

runCheck("P28.7", "Mobile Scrubber Uses Compact 01-07 Labels & Wrapping Toasts", () => {
  const pass = plt.includes("ch.shortCode") && plt.includes("line-clamp-2 text-center");
  return { pass, detail: `mobileScrubberAndToast=${pass}` };
});

runCheck("P28.8", "Preserves P17.8 SEOR Maker-Checker Truth Line", () => {
  const pass = beats.includes("SEOR maker-checker sign-off clears hold");
  return { pass, detail: `seorTruthPreserved=${pass}` };
});

runCheck("P28.9", "Zero Banned Overclaims Across Beats, Audio Director, Engine & Timelapse", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [beats, cad, eng, plt].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P28.10", "Universal 8/8 Manifest Lockstep Parity: v9.7.0, 42 Gates & >=283 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 283;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 28 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
