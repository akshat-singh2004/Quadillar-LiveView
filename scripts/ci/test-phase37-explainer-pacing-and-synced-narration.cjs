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
const story = require("@/lib/demo/cinemaStoryBeats");
const choreo = require("@/lib/bim/cinema/cinemaChoreography");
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

console.log("=== PHASE 37: EXPLAINER-SHORT DYNAMIC PACING, PACE HUD & SYNCED REAL-LIFE AUDIO (10 CHECKS) ===\n");

const chSrc = read("lib/bim/cinema/cinemaChoreography.ts");
const engSrc = read("lib/bim/qctHqCinemaEngine.ts");
const beatsSrc = read("lib/demo/cinemaStoryBeats.ts");
const audioManifest = JSON.parse(read("public/audio/cinema/manifest.json"));
const timings = JSON.parse(read("public/audio/cinema/timings.json"));

runCheck("P37.1", "mapExplainerTimelapseT Preserves Every Stage Boundary & Is Strictly Monotonic", () => {
  const bounds = [0.0, 0.14, 0.29, 0.43, 0.57, 0.72, 0.86, 1.0];
  const boundsExact = bounds.every((b) => Math.abs(choreo.mapExplainerTimelapseT(b) - b) < 1e-6);
  let prev = -1;
  let monotonic = true;
  for (let i = 0; i <= 200; i++) {
    const val = choreo.mapExplainerTimelapseT(i / 200);
    if (val < prev - 1e-9) monotonic = false;
    prev = val;
  }
  const rampsSlowed = choreo.mapExplainerTimelapseT(0.084) > 0.10;
  return { pass: boundsExact && monotonic && rampsSlowed, detail: `boundsExact=${boundsExact} | monotonic=${monotonic} | rampFocusWarp=${rampsSlowed}` };
});

runCheck("P37.2", "getExplainerPaceBadge Emits Distinct TIMELAPSE, HERO_FOCUS & HANDOVER States", () => {
  const s1Dig = choreo.getExplainerPaceBadge(0.05);
  const s1Ramp = choreo.getExplainerPaceBadge(0.12);
  const s2Eng = choreo.getExplainerPaceBadge(0.24);
  const s7End = choreo.getExplainerPaceBadge(0.98);
  const pass =
    s1Dig.mode === "TIMELAPSE" &&
    s1Ramp.mode === "HERO_FOCUS" &&
    s2Eng.mode === "HERO_FOCUS" &&
    s7End.mode === "HANDOVER";
  return { pass, detail: `dig=${s1Dig.mode} | ramp=${s1Ramp.mode} | eng=${s2Eng.mode} | end=${s7End.mode}` };
});

runCheck("P37.3", "Sub-Stage Camera Focus Tracks Excavator Ramp Exit (Stage 1) & Site Engineer Capture (Stage 2)", () => {
  const pass =
    chSrc.includes("if (idx === 0 && t >= 0.105)") &&
    chSrc.includes("if (idx === 1 && t >= 0.21)");
  return { pass, detail: `subStageHeroCameraPans=${pass}` };
});

runCheck("P37.4", "Cinema Engine Drives 3D Scene via mapExplainerTimelapseT & Renders Live Pace HUD Pill", () => {
  const pass =
    engSrc.includes("const sceneT = mapExplainerTimelapseT(progressT);") &&
    engSrc.includes("const pace = getExplainerPaceBadge(sceneT);") &&
    engSrc.includes("paceHud.remove();");
  return { pass, detail: `explainerPaceEngineWired=${pass}` };
});

runCheck("P37.5", "All 7 English Narration Stages Describe Ramp Exit, Crane Assembly, Site Engineer & Drone POV", () => {
  const all = story.CINEMA_STORY_BEATS.map((b) => b.narratorLine).join(" ");
  const pass =
    all.includes("climbing an earthen ramp out through the North Gate") &&
    all.includes("flatbed trucks deliver crane segments and a mobile truck crane assembles") &&
    all.includes("white-helmet site engineer stands beside a shifted rubber water-seal") &&
    all.includes("raises his smartphone") &&
    all.includes("simulated drone view") &&
    all.includes("gate barrier locks red as our site engineer stands beside the truck") &&
    all.includes("drone gimbal view lock onto Floor 5");
  return { pass, detail: `realLifeExplainerScript=${pass}` };
});

runCheck("P37.6", "100% Verbatim Caption-to-Audio Parity (narratorLine === ttsLineEn Across All 7 Stages)", () => {
  const bad = story.CINEMA_STORY_BEATS.filter((b) => b.narratorLine !== b.ttsLineEn);
  return { pass: bad.length === 0, detail: `verbatimStages=${7 - bad.length}/7` };
});

runCheck("P37.7", "All 28 Studio Neural MP3 Clips Regenerated at v10.6.0 (>= 4 KB Each) + Complete timings.json", () => {
  const keys = Object.keys(audioManifest.clips || {});
  const valid = keys.filter((rel) => {
    const f = path.join(ROOT, "public/audio/cinema", rel);
    return fs.existsSync(f) && fs.statSync(f).size >= 4096;
  });
  const timed = keys.filter((rel) => Array.isArray(timings[rel]?.sentences) && timings[rel].sentences.length >= 1);
  const pass = audioManifest.version === "10.6.0" && valid.length === 28 && timed.length === 28;
  return { pass, detail: `ver=${audioManifest.version} | clips=${valid.length}/28 | timed=${timed.length}/28 | totalKb=${audioManifest.totalKb}` };
});

runCheck("P37.8", "Zero Raw Currency Symbols (₹ / INR) Inside Spoken TTS Scripts", () => {
  const allTts = [
    ...story.CINEMA_STORY_BEATS.map((b) => b.ttsLineEn),
    ...story.CINEMA_STORY_BEATS.map((b) => b.ttsLineHinglish),
    ...Object.values(story.TTS_EXTRA_LINES_EN),
    ...Object.values(story.TTS_EXTRA_LINES_HINGLISH),
  ];
  const bad = allTts.filter((s) => /[₹]|\bINR\b/.test(s));
  return { pass: bad.length === 0, detail: `rawCurrencyHits=${bad.length}` };
});

runCheck("P37.9", "Zero Banned Overclaims Across Choreography, Engine & Story Beats", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [chSrc, engSrc, beatsSrc].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P37.10", "Universal 8/8 Manifest Lockstep Parity: v10.6.0, 51 Gates & >=373 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 373;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 37 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
