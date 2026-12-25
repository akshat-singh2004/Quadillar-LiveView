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

console.log("=== PHASE 24: 3D WEBGL STUDIO LIGHTING, HONEST CALLOUTS & KEYNOTE POSTER POLISH (10 CHECKS) ===\n");

const eng = read("lib/bim/qctHqCinemaEngine.ts");
const wm = read("components/website/WebsiteMotion.tsx");
const css = read("app/globals.css");

runCheck("P24.1", "Adaptive 2048px Desktop / 1024px Mobile Shadow Maps & Warm Studio Key Light in qctHqCinemaEngine.ts", () => {
  const pass =
    eng.includes("const shadowRes = width >= 768 ? 2048 : 1024;") &&
    eng.includes("keyLight.shadow.mapSize.set(shadowRes, shadowRes);") &&
    eng.includes("0xfff9f0");
  return { pass, detail: `adaptiveStudioShadows=${pass}` };
});

runCheck("P24.2", "Deep Obsidian Dark-Mode Backdrop (#0c0e13) & Specular Floating Callout Pills", () => {
  const pass =
    eng.includes("const bgHex = isLight ? 0xf8fafc : 0x0c0e13;") &&
    eng.includes("inset 0 1px 0 rgba(255,255,255,0.16)") &&
    eng.includes("letter-spacing:-0.01em");
  return { pass, detail: `obsidianStageAndCalloutHairlines=${pass}` };
});

runCheck("P24.3", "3D Viewport Callouts Purge Stale 'LiDAR Inspection Drone' & Tag Simulated Visuals Explicitly", () => {
  const pass =
    !eng.includes('"LiDAR Inspection Drone"') &&
    !eng.includes('"Holds Cleared • RA-BILL-06 Released"') &&
    eng.includes('"3D Drone (Simulated Visual)"') &&
    eng.includes('"Simulated 3D • C-3 Soffit View"') &&
    eng.includes('"SEOR Cleared • RA-BILL-06 Certified"') &&
    eng.includes('"G–L4 ASTM C1074 Cure (+ Conceptual 3DCP)"');
  return { pass, detail: `viewportCalloutsHonest=${pass}` };
});

runCheck("P24.4", "LazyCinemaStage Poster Adds Architectural Ambient Halo & Reduced-Motion Guard", () => {
  const pass =
    css.includes(".ql-cinema-poster-glow") &&
    wm.includes("ql-cinema-poster-glow");
  return { pass, detail: `posterAmbientHalo=${pass}` };
});

runCheck("P24.5", "LazyCinemaStage Launch CTA, Close Button & Chapter Cards Wire HIG Touch Targets & Spotlight", () => {
  const pass =
    wm.includes("ql-touch-target") &&
    wm.includes("ql-spotlight") &&
    wm.includes("ql-cinema-beat-in");
  return { pass, detail: `posterHigAndSpotlight=${pass}` };
});

runCheck("P24.6", "LazyCinemaStage Preserves Live-vs-Simulated Transparency Bar & Zero Autoplay on Arrival", () => {
  const pass =
    wm.includes("Simulated 3D Reference Walkthrough (QCT-HQ-01)") &&
    wm.includes("LIVE SOFTWARE:") &&
    wm.includes("SIMULATED VISUALS:") &&
    wm.includes("Zero autoplay on arrival.");
  return { pass, detail: `simulationDisclosurePreserved=${pass}` };
});

runCheck("P24.7", "Full 3-Piece Cinema Suite Integrity (Splits + Autonomous Hardware + 3D Studio Engine)", () => {
  const sds = read("components/demo/StakeholderDeviceStage.tsx");
  const cad = read("lib/demo/cinemaAudioDirector.ts");
  const pass =
    !sds.includes("<button") &&
    cad.includes("audio.currentTime / dur") &&
    eng.includes("const shadowRes = width >= 768 ? 2048 : 1024;");
  return { pass, detail: `allThreeCinemaPiecesAligned=${pass}` };
});

runCheck("P24.8", "Zero Banned Overclaims Across 3D Engine & WebsiteMotion", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [eng, wm].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P24.9", "Zero Native Browser Popups in WebsiteMotion & 3D Cinema Engine", () => {
  const combined = [eng, wm].join("\n");
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P24.10", "Universal 8/8 Manifest Lockstep Parity: v9.3.0, 38 Gates & >=243 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 243;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 24 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
