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

console.log("=== PHASE 20: 3D WALKTHROUGH AUDIO SYNC, HINGLISH TRUTH & DEVICE STAGE PARITY (10 CHECKS) ===\n");

const cad = read("lib/demo/cinemaAudioDirector.ts");
const beats = read("lib/demo/cinemaStoryBeats.ts");
const td = read("lib/demo/cinemaTimelineData.ts");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");
const sds = read("components/demo/StakeholderDeviceStage.tsx");

runCheck("P20.1", "CinemaAudioDirector Synthesizes Narrator Beats Verbatim via speechSynthesis (Zero Stale MP3 Drift)", () => {
  const pass =
    cad.includes('if (opts.source === "NARRATOR" && !opts.preferStudioMp3)') &&
    cad.includes("window.speechSynthesis") &&
    cad.includes("SpeechSynthesisUtterance") &&
    cad.includes("window.speechSynthesis.cancel()");
  return { pass, detail: `verbatimNarratorSync=${pass}` };
});

runCheck("P20.2", "CinemaAudioDirector Preserves Studio MP3 Pipeline for Verified Field Voice Ingress & Quadmax Q&A", () => {
  const pass =
    cad.includes("const audio = new Audio(opts.audioUrl);") &&
    cad.includes("preferStudioMp3?: boolean;");
  return { pass, detail: `studioMp3PreservedForIngress=${pass}` };
});

runCheck("P20.3", "Hinglish Narrator & Extra Lines Purged of Stale Drone/Watch-Pay/Instant Overclaims", () => {
  const pass =
    !beats.includes("Owner apni Watch se ek tap mein RA-BILL-06 release karte hain") &&
    !beats.includes("Bilkul instant") &&
    !beats.includes("zero material leakage") &&
    !beats.includes("hold apne aap green ho jaata hai") &&
    beats.includes("SEOR maker-checker sign-off milte hi hold clear hota hai") &&
    beats.includes("live bank wires pilot-gated hain");
  return { pass, detail: `hinglishTruthAligned=${pass}` };
});

runCheck("P20.4", "Beat 11 Closeout Screen Framed Around BSA Sec. 63 Pack (Zero <500ms Guarantee)", () => {
  const pass =
    beats.includes('statusChip: "CLOSEOUT SEALED"') &&
    beats.includes('v: "BSA-63 ZIP Ready"') &&
    !beats.includes("Ready (<500ms)");
  return { pass, detail: `closeoutHonest=${pass}` };
});

runCheck("P20.5", "ProjectLifecycleTimelapse Header Framed Explicitly as Simulated 3D with HIG Touch Controls", () => {
  const pass =
    plt.includes("Simulated 3D Walkthrough • QCT-HQ-01") &&
    plt.includes("LIVE CODE • SIMULATED 3D") &&
    plt.includes("ql-touch-target") &&
    plt.includes("ql-hide-micro") &&
    plt.includes("● Synced Voice Live");
  return { pass, detail: `timelapseHeaderAndHig=${pass}` };
});

runCheck("P20.6", "ProjectLifecycleTimelapse Telemetry Strip Separates Day-1 Rails from Simulated 3D Visuals", () => {
  const pass =
    !plt.includes("4 AI CCTV Masts") &&
    plt.includes("Hinglish PWA / Voice (Day-1)") &&
    plt.includes("ASTM C1074 Curing Wire (Live)") &&
    plt.includes("3D Drone & 3DCP Visuals (Simulated)");
  return { pass, detail: `telemetryStripHonest=${pass}` };
});

runCheck("P20.7", "StakeholderDeviceStage Replaces Watch 'PAID' with 'CERTIFIED' & Tags Conceptual Drone Visuals", () => {
  const pass =
    !sds.includes('? "PAID"') &&
    sds.includes('? "CERTIFIED"') &&
    sds.includes('p.visualType === "DRONE_SCAN" ? "SIMULATED 3D" : "LEDGER DATA"');
  return { pass, detail: `deviceStageHonest=${pass}` };
});

runCheck("P20.8", "cinemaTimelineData.ts Purges 5-Second Watch Pay, Instant Lock & 100% Drone-Measured Overclaims", () => {
  const pass =
    !td.includes("100% Drone-Measured") &&
    !td.includes("Director approves payment in 5 seconds") &&
    !td.includes("Instant Wrist & Mobile Lock") &&
    !td.includes("Owner approves on watch") &&
    !td.includes("downloadable in under 500ms") &&
    td.includes("Armed (HTTP 423 Write-Freeze)") &&
    td.includes('label: "3D Drone (Simulated)"');
  return { pass, detail: `timelineDataGrounded=${pass}` };
});

runCheck("P20.9", "Zero Banned Overclaims Across All 5 Walkthrough, Audio & Device Files", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [cad, beats, td, plt, sds].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\]\\]/g, "\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P20.10", "Universal 8/8 Manifest Lockstep Parity: v8.9.0, 34 Gates & >=203 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 203;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 20 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
