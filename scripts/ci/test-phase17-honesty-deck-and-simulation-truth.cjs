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

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

console.log("=== PHASE 17: ALL-DIMENSION HONESTY, DECK PARITY & 3D SIMULATION TRANSPARENCY (10 CHECKS) ===\n");

runCheck("P17.1", "Landing Page (/sandbox) Leads with Day-1 Zero-Hardware Reality (No Day-1 Drone/3DCP/VR Overclaim)", () => {
  const sbx = read("app/sandbox/page.tsx");
  const pass =
    !sbx.includes("using LiDAR drones") &&
    !sbx.includes("VR walkthroughs before ground breaks") &&
    !sbx.includes("disputes are resolved by math rather than negotiation") &&
    sbx.includes("Day-1 Field Intake") &&
    sbx.includes("Optional Spatial CDE");
  return { pass, detail: `day1Grounded=${pass}` };
});

runCheck("P17.2", "3D Walkthrough Framing: Explicit Simulation Disclosure on /sandbox & WebsiteMotion", () => {
  const sbx = read("app/sandbox/page.tsx");
  const wm = read("components/website/WebsiteMotion.tsx");
  const pass =
    sbx.includes("Simulated 3D Lifecycle Walkthrough") &&
    wm.includes("Simulated 3D Reference Walkthrough (QCT-HQ-01)") &&
    wm.includes("SIMULATED VISUALS:") &&
    !wm.includes("Live WebGL Session Active") &&
    !wm.includes("bind immutably");
  return { pass, detail: `simulationDisclosureActive=${pass}` };
});

runCheck("P17.3", "Deck Slide 1 Dynamic Truth: Zero Stale 133/133 or 22/26 Hardcoding", () => {
  const deck = read("app/deck/page.tsx");
  const pass =
    !deck.includes("133/133 PASS") &&
    !deck.includes("readiness?.liveCount ?? 22") &&
    deck.includes("PLATFORM_METRICS.phaseChecksCount") &&
    deck.includes("PLATFORM_METRICS.ciGateCount");
  return { pass, detail: `slide1Dynamic=${pass}` };
});

runCheck("P17.4", "Deck Slide 3 Role Playbooks: HTTP 423 Write-Freeze, MONEY_ACTIONS=false & SEOR Maker-Checker", () => {
  const deck = read("app/deck/page.tsx");
  const pass =
    deck.includes("HTTP 423 Write Freeze") &&
    deck.includes("MONEY_ACTIONS=false") &&
    deck.includes("SEOR Maker-Checker") &&
    !deck.includes("1-click verification and automatic lien release");
  return { pass, detail: `slide3Accurate=${pass}` };
});

runCheck("P17.5", "Deck Slide 7 Security Upgraded to O(1) RPC, LIFE_SAFETY_LOCK & HTTP 423", () => {
  const deck = read("app/deck/page.tsx");
  const pass =
    deck.includes("LIFE_SAFETY_LOCK") &&
    deck.includes("project_ledger_heads") &&
    deck.includes("POST /api/v2/project-ledger freezes RA Bill writes (HTTP 423)") &&
    !deck.includes("v4.9 RBAC");
  return { pass, detail: `slide7Upgraded=${pass}` };
});

runCheck("P17.6", "Deck Slide 8 Realistic Pilot & Explicit 'What We Do Not Promise Today' Boundary Card", () => {
  const deck = read("app/deck/page.tsx");
  const pass =
    deck.includes("What We Do Not Promise Today") &&
    deck.includes("STAGE 1 • WEEK 1 (SOFTWARE ONLY)") &&
    deck.includes("STAGE 2 • WEEKS 2–4 (SINGLE-FLOOR PILOT)") &&
    !deck.includes("15 minutes") &&
    !deck.includes("Zero change-management");
  return { pass, detail: `slide8BoundariesExplicit=${pass}` };
});

runCheck("P17.7", "Deck Slide 9 Relabeled '09 • 3D Simulation' with Live-vs-Simulated Visuals Bar", () => {
  const deck = read("app/deck/page.tsx");
  const pass =
    deck.includes('"09 • 3D Simulation"') &&
    !deck.includes('"09 • Live Time-Lapse"') &&
    deck.includes("VERIFIED LIVE IN CODE:") &&
    deck.includes("SIMULATED 3D VISUALS:");
  return { pass, detail: `slide9Honest=${pass}` };
});

runCheck("P17.8", "3D Simulation Story Beats: Zero AI-Certifies-Safety, Owner-Override-SEOR, or Watch-Payout Contradictions", () => {
  const beats = read("lib/demo/cinemaStoryBeats.ts");
  const pass =
    !beats.includes("Quadmax AI confirms floor is strong enough") &&
    !beats.includes("Quadmax AI closes hold") &&
    !beats.includes("Owner approved verified repair") &&
    !beats.includes("accidents cannot happen") &&
    !beats.includes("takes 5 seconds") &&
    !beats.includes("zero overbilling") &&
    beats.includes("SEOR maker-checker sign-off clears hold");
  return { pass, detail: `cinemaBeatsAligned=${pass}` };
});

runCheck("P17.9", "Anti-Overclaim Guardrail Expanded & Operator Manual Aligned", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const man = read("app/manual/page.tsx");
  const pass =
    cfg.banned.includes("accidents cannot happen") &&
    cfg.banned.includes("zero overbilling") &&
    cfg.banned.includes("in 15 minutes") &&
    cfg.banned.includes("zero change-management") &&
    !man.includes("Instant shortage flag");
  return { pass, detail: `bannedCount=${cfg.banned.length} | manualAligned=${pass}` };
});

runCheck("P17.10", "Universal 8/8 Manifest Lockstep Parity: v8.6.0, 31 Gates & >=173 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 173;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 17 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
