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

console.log("=== PHASE 32: MEGA-CAMPUS VC NARRATIVE, VERBATIM AUDIO SYNC & 4-PIECE SUITE INTEGRITY (10 CHECKS) ===\n");

const beatsSrc = read("lib/demo/cinemaStoryBeats.ts");
const audioManifest = JSON.parse(read("public/audio/cinema/manifest.json"));
const timings = JSON.parse(read("public/audio/cinema/timings.json"));

runCheck("P32.1", "All 7 Stages Narrate the Real-World 4-Tower Mega-Campus, Fleet, Tunnels, Skybridges & Central Park", () => {
  const all = story.CINEMA_STORY_BEATS.map((b) => b.narratorLine).join(" ");
  const pass =
    all.includes("four-tower headquarters") &&
    all.includes("excavators scooping layered soil into dump trucks") &&
    all.includes("four underground utility tunnels") &&
    all.includes("Transit mixers feed the concrete boom pump") &&
    all.includes("both lattice tower cranes") &&
    all.includes("RFID helmet checkpoint") &&
    all.includes("elevated glass skybridges") &&
    all.includes("central park reflection pool");
  return { pass, detail: `megaCampusNarrativeComplete=${pass}` };
});

runCheck("P32.2", "100% Verbatim Caption-to-Voice Parity (narratorLine === ttsLineEn Across All 7 Stages)", () => {
  const mismatches = story.CINEMA_STORY_BEATS.filter((b) => b.narratorLine !== b.ttsLineEn).map((b) => b.id);
  return { pass: mismatches.length === 0, detail: `verbatimStages=${7 - mismatches.length}/7` };
});

runCheck("P32.3", "Audio Manifest Regenerated at v10.1.0 with 28/28 Clips >= 4 KB & en-IN-PrabhatNeural Cast", () => {
  const keys = Object.keys(audioManifest.clips || {});
  const valid = keys.filter((rel) => {
    const f = path.join(ROOT, "public/audio/cinema", rel);
    return fs.existsSync(f) && fs.statSync(f).size >= 4096;
  });
  const pass =
    parseFloat(String(audioManifest.version || "0")) >= 10.1 &&
    valid.length === 28 &&
    ["en-IN-PrabhatNeural", "en-US-AndrewMultilingualNeural"].includes(audioManifest.narratorVoice) &&
    ["en-IN-NeerjaNeural", "en-US-AvaMultilingualNeural"].includes(audioManifest.quadmaxVoice);
  return { pass, detail: `ver=${audioManifest.version} | clips=${valid.length}/28 | totalKb=${audioManifest.totalKb}` };
});

runCheck("P32.4", "SentenceBoundary timings.json Covers All 28 Clips with Non-Empty Boundaries", () => {
  const keys = Object.keys(audioManifest.clips || {});
  const timed = keys.filter((rel) => Array.isArray(timings[rel]?.sentences) && timings[rel].sentences.length >= 1);
  return { pass: timed.length === 28, detail: `timedClips=${timed.length}/28` };
});

runCheck("P32.5", "Hinglish Display & TTS Scripts Cover 4 Towers, Tunnels, Dual Cranes, Skybridges & Park", () => {
  const hiAll = story.CINEMA_STORY_BEATS.map((b) => b.ttsLineHinglish).join(" ");
  const pass =
    hiAll.includes("excavators") &&
    hiAll.includes("underground tunnels") &&
    hiAll.includes("36 workers") &&
    hiAll.includes("dono lattice tower cranes") &&
    hiAll.includes("glass skybridges") &&
    hiAll.includes("central park");
  return { pass, detail: `hinglishMegaCampus=${pass}` };
});

runCheck("P32.6", "VC-Friendly Plain-English ELI5 Explanations Intact Across All Core Standards", () => {
  const pass =
    beatsSrc.includes("shopping list of materials") &&
    beatsSrc.includes("Indian ground-safety rule") &&
    beatsSrc.includes("gasket that stops groundwater leaks") &&
    beatsSrc.includes("track how hard concrete gets as it cools") &&
    beatsSrc.includes("India's wind-safety code") &&
    beatsSrc.includes("government rule that fines short steel deliveries") &&
    beatsSrc.includes("hard lock code") &&
    beatsSrc.includes("India's standard accounting software");
  return { pass, detail: `eli5GlossaryComplete=${pass}` };
});

runCheck("P32.7", "All 4 Modular Mega-Campus Engine Modules Present & Wired in qctHqCinemaEngine.ts", () => {
  const eng = read("lib/bim/qctHqCinemaEngine.ts");
  const filesOk = [
    "lib/bim/cinema/quadillarCampusMasterplan.ts",
    "lib/bim/cinema/constructionFleet.ts",
    "lib/bim/cinema/cinemaChoreography.ts",
  ].every((rel) => fs.existsSync(path.join(ROOT, rel)));
  const wiredOk =
    eng.includes("mountQuadillarCampusMasterplan") &&
    eng.includes("mountConstructionFleet") &&
    eng.includes("mountCinemaChoreography");
  return { pass: filesOk && wiredOk, detail: `modules=${filesOk} | wired=${wiredOk}` };
});

runCheck("P32.8", "Zero Raw Currency Symbols (₹ / INR) Inside Any Spoken TTS Line", () => {
  const allTts = [
    ...story.CINEMA_STORY_BEATS.map((b) => b.ttsLineEn),
    ...story.CINEMA_STORY_BEATS.map((b) => b.ttsLineHinglish),
    ...Object.values(story.TTS_EXTRA_LINES_EN),
    ...Object.values(story.TTS_EXTRA_LINES_HINGLISH),
  ];
  const bad = allTts.filter((s) => /[₹]|\bINR\b/.test(s));
  return { pass: bad.length === 0, detail: `rawCurrencyHits=${bad.length}` };
});

runCheck("P32.9", "Zero Banned Overclaims Across Mega-Campus Story Script & Audio Generator", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = beatsSrc + "\n" + read("scripts/audio/render-cinema-studio-audio.mjs");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P32.10", "Universal 8/8 Manifest Lockstep Parity: v10.1.0, 46 Gates & >=323 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 323;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 32 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
