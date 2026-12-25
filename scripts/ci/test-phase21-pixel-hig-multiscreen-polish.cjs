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

console.log("=== PHASE 21: PIXEL-LEVEL APPLE HIG POLISH & UNIVERSAL MULTI-SCREEN GATEKEEPER (10 CHECKS) ===\n");

const css = read("app/globals.css");
const sbx = read("app/sandbox/page.tsx");
const deck = read("app/deck/page.tsx");
const manual = read("app/manual/page.tsx");
const header = read("components/layout/UnifiedHeader.tsx");
const layout = read("app/layout.tsx");

runCheck("P21.1", "Optical Heading Balance (text-wrap: balance) & Specular Hairline Tokens in globals.css", () => {
  const pass =
    css.includes("text-wrap: balance;") &&
    css.includes("inset 0 1px 0 rgba(255, 255, 255, 0.06)") &&
    css.includes("max-width: 1680px !important;");
  return { pass, detail: `opticalAndSpecularTokens=${pass}` };
});

runCheck("P21.2", "/sandbox Containers, Drawer & Footer Wired Across All 5 Screen Tiers (Watch -> 4K Wall)", () => {
  const wallHits = (sbx.match(/ql-wall-container/g) || []).length;
  const pass =
    wallHits >= 8 &&
    sbx.includes("ql-safe-x") &&
    sbx.includes("ql-safe-bottom") &&
    sbx.includes("ql-micro-stack") &&
    sbx.includes("ql-touch-target");
  return { pass, detail: `wallContainers=${wallHits} | multiScreenWired=${pass}` };
});

runCheck("P21.3", "/sandbox Hero Pill Uses tabular-nums & Touch-Safe Desktop Backdrop Blur", () => {
  const pass =
    sbx.includes("ql-mkt-pill tabular-nums") &&
    sbx.includes("lg:backdrop-blur-xl") &&
    !sbx.includes("border-b backdrop-blur-xl");
  return { pass, detail: `sandboxTabularAndBlur=${pass}` };
});

runCheck("P21.4", "/deck Header, Slide Stage & Footer Controls Wired for Watches, Phones & 4K Displays", () => {
  const pass =
    deck.includes("ql-safe-x") &&
    deck.includes("ql-safe-bottom") &&
    deck.includes("ql-wall-container") &&
    deck.includes("ql-hide-micro") &&
    deck.includes("ql-touch-target") &&
    deck.includes("tabular-nums");
  return { pass, detail: `deckMultiScreenComplete=${pass}` };
});

runCheck("P21.5", "/manual Header & Main Surface Wired for Safe-Area, Touch Targets & 4K Scaling", () => {
  const pass =
    manual.includes("ql-safe-x") &&
    manual.includes("ql-safe-bottom") &&
    manual.includes("ql-wall-container") &&
    manual.includes("ql-touch-target") &&
    manual.includes("ql-hide-micro");
  return { pass, detail: `manualMultiScreenComplete=${pass}` };
});

runCheck("P21.6", "Mobile Scroll Smoothness Guard: Zero Unprefixed backdrop-blur-xl on Sticky Top/Bottom Chrome", () => {
  const rawBlurRx = /(?<!lg:|md:|xl:)backdrop-blur-xl/;
  const pass =
    !rawBlurRx.test(sbx) &&
    !rawBlurRx.test(deck) &&
    !rawBlurRx.test(manual) &&
    !rawBlurRx.test(header);
  return { pass, detail: `touchSafeChromeBlur=${pass}` };
});

runCheck("P21.7", "Root Layout Viewport & Overflow Shield (viewportFit=cover + overflow-x-clip)", () => {
  const pass = layout.includes('viewportFit: "cover"') && layout.includes("overflow-x-clip");
  return { pass, detail: `viewportAndOverflowSafe=${pass}` };
});

runCheck("P21.8", "Zero Banned Overclaims Across All Polished Public Surfaces", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [sbx, deck, manual, header].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\]\\]/g, "\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P21.9", "Zero Native Browser Popups (alert/confirm/prompt) in Polished Surfaces", () => {
  const combined = [sbx, deck, manual, header].join("\n");
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P21.10", "Universal 8/8 Manifest Lockstep Parity: v9.0.0, 35 Gates & >=213 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.PLATFORM_VERSION === "9.0.0" &&
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === "v9.0.0" &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 213;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 21 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
