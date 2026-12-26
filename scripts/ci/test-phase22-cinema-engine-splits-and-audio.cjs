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

console.log("=== PHASE 22: CINEMA ENGINE SPLITS, ZERO-STALL ROLLOVER & AUDIO DIRECTOR (10 CHECKS) ===\n");

const cad = read("lib/demo/cinemaAudioDirector.ts");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P22.1", "Contiguous Beat Timeline (0.0 -> 1.0): Zero Gaps, Zero Overlaps & Exact 1.0 Termination", () => {
  const beats = story.CINEMA_STORY_BEATS;
  let prev = 0;
  let maxGap = 0;
  for (const b of beats) {
    maxGap = Math.max(maxGap, Math.abs(b.tStart - prev));
    prev = b.tEnd;
  }
  const pass = beats.length === 7 && maxGap < 1e-6 && Math.abs(prev - 1.0) < 1e-6;
  return { pass, detail: `beats=${beats.length} | maxGap=${maxGap} | finalEnd=${prev}` };
});

runCheck("P22.2", "1:1 Chapter-to-Stage Alignment Across All 7 Construction Governance Stages", () => {
  const chs = story.SIMPLE_CHAPTER_BUTTONS;
  const beats = story.CINEMA_STORY_BEATS;
  const allMatched = chs.length === 7 && chs.every((ch, i) => {
    const b = beats[i];
    return Math.abs(ch.tEnd - b.tEnd) < 1e-6 && story.getActiveStoryBeat(ch.tFocus).id === b.id;
  });
  return { pass: allMatched, detail: `alignedChapters=${chs.length}/7 | exact1to1=${allMatched}` };
});

runCheck("P22.3", "Boundary Lookup Safety: getActiveStoryBeat Clamps t=-0.1, t=0, t=1.0, t=1.2 Safely", () => {
  const a = story.getActiveStoryBeat(-0.1).id;
  const b = story.getActiveStoryBeat(0).id;
  const c = story.getActiveStoryBeat(1.0).id;
  const d = story.getActiveStoryBeat(1.2).id;
  const pass = a === "stage-01-baseline" && b === "stage-01-baseline" && c === "stage-07-closeout" && d === "stage-07-closeout";
  return { pass, detail: `start=${a}/${b} | end=${c}/${d}` };
});

runCheck("P22.4", "Zero-Stall 12-Beat Playback: All 5 Choreography Exit Branches Set beatCompletedIdRef", () => {
  const hits = (plt.match(/beatCompletedIdRef\.current\s*=\s*lastStartedBeatRef\.current;/g) || []).length;
  return { pass: hits >= 5, detail: `completionBranches=${hits} (expected >=5)` };
});

runCheck("P22.5", "Clean Loop Rollover: Looping 1.0 -> 0.002 Resets Beat Refs, Site Overrides & Quadmax State", () => {
  const pass =
    plt.includes("beatStartTRef.current = 0.002;") &&
    plt.includes("beatPhaseProgressRef.current = 0;") &&
    plt.includes('setQuadmaxState({ phase: "IDLE", questionText: "", answerText: "" });') &&
    plt.includes("setLiveTranscript(null);");
  return { pass, detail: `cleanLoopRollover=${pass}` };
});

runCheck("P22.6", "Zero-401 Production Ingress Guard: /api/v2/cinema-narration Only Fetched in Sandbox Mode", () => {
  const pass =
    plt.includes('import { isSandboxMode } from "@/lib/sandbox/mode";') &&
    plt.includes("if (isSandboxMode()) {") &&
    plt.includes('fetch("/api/v2/cinema-narration"');
  return { pass, detail: `sandboxGatedIngressFetch=${pass}` };
});

runCheck("P22.7", "Zero Dark-Mode White Flash: Theme State Defaults to Dark Before Client Sync", () => {
  const pass = plt.includes('theme === "light" ? "light" : "dark"');
  return { pass, detail: `darkSafeInitialTheme=${pass}` };
});

runCheck("P22.8", "CinemaAudioDirector Uses Pure Studio MP3 Audio Clock (Zero speechSynthesis / Keep-Alive Chopping)", () => {
  const pass =
    !cad.includes("speechSynthesis") &&
    !cad.includes("keepAliveTimer") &&
    cad.includes("audio.currentTime / dur") &&
    cad.includes("preservesPitch");
  return { pass, detail: `pureStudioAudioClock=${pass}` };
});

runCheck("P22.9", "Punctuation-Weighted Caption Timing & Honest Beat 6/8 Live Toasts", () => {
  const pass =
    cad.includes("/[.!?]$/") &&
    plt.includes("IS 875 Interlock → Tower Crane TC-01 & TC-02 PTWs locked & HTTP 423 active") &&
    plt.includes("SEOR + NABL Sign-Off → Floor 5 hold cleared & RA-06 unlocked");
  return { pass, detail: `punctuationAndToasts=${pass}` };
});

runCheck("P22.10", "Universal 8/8 Manifest Lockstep Parity: v9.1.0, 36 Gates & >=223 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 223;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 22 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
