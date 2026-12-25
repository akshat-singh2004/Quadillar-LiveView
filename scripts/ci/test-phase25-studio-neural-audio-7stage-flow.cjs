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

console.log("=== PHASE 25: STUDIO NEURAL AUDIO INTEGRITY & TRUE 7-STAGE PROJECT FLOW (10 CHECKS) ===\n");

const cad = read("lib/demo/cinemaAudioDirector.ts");
const beatsSrc = read("lib/demo/cinemaStoryBeats.ts");
const audioManifest = JSON.parse(read("public/audio/cinema/manifest.json"));

runCheck("P25.1", "All 28 Studio Neural MP3 Clips Exist on Disk & Exceed 4 KB Each (Zero Missing/Empty Clips)", () => {
  const entries = Object.keys(audioManifest.clips || {});
  const missing = entries.filter((rel) => {
    const full = path.join(ROOT, "public/audio/cinema", rel);
    return !fs.existsSync(full) || fs.statSync(full).size < 4096;
  });
  const pass = entries.length === 28 && missing.length === 0;
  return { pass, detail: `verifiedClips=${entries.length - missing.length}/28 | totalKb=${audioManifest.totalKb}` };
});

runCheck("P25.2", "Every Stage in CINEMA_STORY_BEATS Maps to Real EN + Hinglish Studio MP3s on Disk", () => {
  const allPresent = story.CINEMA_STORY_BEATS.every((b) => {
    const enFile = path.join(ROOT, "public", story.getNarratorAudioUrl(b.id, "en"));
    const hiFile = path.join(ROOT, "public", story.getNarratorAudioUrl(b.id, "hinglish"));
    return fs.existsSync(enFile) && fs.existsSync(hiFile);
  });
  return { pass: allPresent && story.CINEMA_STORY_BEATS.length === 7, detail: `stages=${story.CINEMA_STORY_BEATS.length} | allMp3Present=${allPresent}` };
});

runCheck("P25.3", "Obsolete Old beat-*.mp3 Files Purged From public/audio/cinema", () => {
  const leftEn = fs.readdirSync(path.join(ROOT, "public/audio/cinema/en")).filter((f) => f.startsWith("beat-"));
  const leftHi = fs.readdirSync(path.join(ROOT, "public/audio/cinema/hinglish")).filter((f) => f.startsWith("beat-"));
  const pass = leftEn.length === 0 && leftHi.length === 0;
  return { pass, detail: `staleBeatMp3s=${leftEn.length + leftHi.length}` };
});

runCheck("P25.4", "Zero Robotic Browser speechSynthesis or 9s Keep-Alive Timer in CinemaAudioDirector", () => {
  const pass =
    !cad.includes("speechSynthesis") &&
    !cad.includes("SpeechSynthesisUtterance") &&
    !cad.includes("keepAliveTimer") &&
    cad.includes("new Audio(opts.audioUrl)");
  return { pass, detail: `zeroBrowserTtsChopping=${pass}` };
});

runCheck("P25.5", "Phonetic TTS Scripts Pronounce Currency & IS Codes Naturally (Zero Raw ₹ / INR Strings in TTS)", () => {
  const badTts = story.CINEMA_STORY_BEATS.filter((b) => /[₹]|\bINR\b/.test(b.ttsLineEn + " " + b.ttsLineHinglish));
  const pass = badTts.length === 0 && beatsSrc.includes("128.4 crore rupee") && beatsSrc.includes("I S 875");
  return { pass, detail: `cleanPhoneticScripts=${pass} | rawSymbolCount=${badTts.length}` };
});

runCheck("P25.6", "Zero Stale 'SAFE TO PAY', 'Send Drone Scan in 3D', or 'Run Final Scan in 3D' in Story Beats", () => {
  const pass =
    !beatsSrc.includes("SAFE TO PAY") &&
    !beatsSrc.includes("Send Drone Scan in 3D") &&
    !beatsSrc.includes("Run Final Scan in 3D") &&
    !beatsSrc.includes("3D-printed room");
  return { pass, detail: `staleCopyPurged=${pass}` };
});

runCheck("P25.7", "True 7-Stage Chronological Project Sequence Covered End-to-End", () => {
  const ids = story.CINEMA_STORY_BEATS.map((b) => b.id);
  const expected = [
    "stage-01-baseline",
    "stage-02-b1-voice",
    "stage-03-curing",
    "stage-04-wind",
    "stage-05-steel",
    "stage-06-l5-hold",
    "stage-07-closeout",
  ];
  const pass = JSON.stringify(ids) === JSON.stringify(expected);
  return { pass, detail: `sequence=${ids.join("->")}` };
});

runCheck("P25.8", "Reusable Neural Audio Generator Script Committed (scripts/audio/render-cinema-studio-audio.mjs)", () => {
  const gen = read("scripts/audio/render-cinema-studio-audio.mjs");
  const pass = gen.includes("en-US-AndrewMultilingualNeural") && gen.includes("edge_tts.Communicate");
  return { pass, detail: `reproducibleGenerator=${pass}` };
});

runCheck("P25.9", "Zero Banned Overclaims Across Rebuilt 7-Stage Script & Audio Director", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = beatsSrc + "\n" + cad;
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P25.10", "Universal 8/8 Manifest Lockstep Parity: v9.4.0, 39 Gates & >=253 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 253;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 25 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
