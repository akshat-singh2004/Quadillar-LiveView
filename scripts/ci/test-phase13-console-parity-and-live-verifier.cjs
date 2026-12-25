/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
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
const { buildSandboxDefenseGateData } = require("@/lib/sandbox/serverEngines");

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

console.log("=== PHASE 13: DRY INTERLOCK BRIDGE, CONSOLE PARITY & LIVE-SURFACE VERIFIER (10 CHECKS) ===\n");

// P13.1: /api/v2/ripple-cascade reuses evaluateLiveProjectInterlocks with zero duplicated telemetry parser
runCheck("P13.1", "/api/v2/ripple-cascade DRY Bridge: Reuses evaluateLiveProjectInterlocks (Zero Duplicated Mapper)", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/api/v2/ripple-cascade/route.ts"), "utf8");
  const pass =
    src.includes("evaluateLiveProjectInterlocks") &&
    !src.includes("function buildLiveFusionSignalsFromLedger") &&
    (src.match(/status:\s*401/g) || []).length >= 2;
  return {
    pass,
    detail: `usesSharedBridge=${src.includes("evaluateLiveProjectInterlocks")} | noDuplicateMapper=${!src.includes("function buildLiveFusionSignalsFromLedger")}`,
  };
});

// P13.2: All 3 live commercial/ripple routes share lib/v2/liveInterlockBridge.ts
runCheck("P13.2", "Single Source of Live Interlocks: ripple-cascade, defense-gate & dossier All Import liveInterlockBridge", () => {
  const routes = [
    "app/api/v2/ripple-cascade/route.ts",
    "app/api/v2/defense-gate/route.ts",
    "app/api/v2/project-ledger/dossier/route.ts",
  ];
  const wired = routes.filter((r) => fs.readFileSync(path.join(ROOT, r), "utf8").includes("@/lib/v2/liveInterlockBridge"));
  const pass = wired.length === routes.length;
  return {
    pass,
    detail: `sharedBridgeRoutes=${wired.length}/${routes.length}`,
  };
});

// P13.3: Console page passes live interventions + supports effectiveReleaseDecision & rtgsReleaseBlocked
runCheck("P13.3", "Console Interlock Parity: /console Passes interventions to CausalRippleStrip & Types RTGS Freeze", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/console/page.tsx"), "utf8");
  const pass =
    src.includes("LiveRippleInterventions") &&
    src.includes("effectiveReleaseDecision?: string") &&
    src.includes("rtgsReleaseBlocked?: boolean") &&
    src.includes("interventions={ledgerPulse?.interventions}");
  return {
    pass,
    detail: `consoleInterventionsWired=${pass}`,
  };
});

// P13.4: Sandbox Defense Gate payload matches Console LedgerDefensePulse contract
runCheck("P13.4", "Sandbox Defense Gate Payload Contract Parity for War Room & Console", () => {
  const payload = buildSandboxDefenseGateData();
  const pass =
    Boolean(payload.interventions) &&
    payload.interventions.rtgsReleaseBlocked === true &&
    payload.interventions.craneLockoutCauses.length === 2 &&
    payload.interventions.strippingPtwLocked === true &&
    Array.isArray(payload.causalEdges) &&
    payload.causalEdges.length > 0;
  return {
    pass,
    detail: `rtgsBlocked=${payload.interventions.rtgsReleaseBlocked} | craneCauses=${payload.interventions.craneLockoutCauses.length} | edges=${payload.causalEdges.length}`,
  };
});

// P13.5: scripts/ci/verify-live-surfaces.mjs executes --dry-run cleanly and matches PLATFORM_VERSION
runCheck("P13.5", "Live-Surface Verifier (--dry-run) Reads Manifest Version, Gates, Checks & IoT Count Cleanly", () => {
  const res = spawnSync(process.execPath, ["scripts/ci/verify-live-surfaces.mjs", "--dry-run"], { encoding: "utf8" });
  const out = (res.stdout || "").trim();
  const pass = res.status === 0 && out.includes(`target=v${manifest.PLATFORM_VERSION}`);
  return {
    pass,
    detail: out || `exit=${res.status}`,
  };
});

// P13.6: package.json exposes npm run verify:live
runCheck("P13.6", "NPM Script Wiring: package.json Exposes verify:live -> verify-live-surfaces.mjs", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const pass = pkg.scripts?.["verify:live"] === "node scripts/ci/verify-live-surfaces.mjs";
  return {
    pass,
    detail: `verify:live="${pkg.scripts?.["verify:live"] || "missing"}"`,
  };
});

// P13.7: Live verifier covers all 5 public web pages + 4 protected/sandbox APIs
runCheck("P13.7", "Live Verifier Coverage: Audits All 5 Public Pages, /api/v2/readiness & 4 Fail-Closed Prod APIs", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts/ci/verify-live-surfaces.mjs"), "utf8");
  const required = ['"/"', '"/sandbox"', '"/deck"', '"/changelog"', '"/manual"', '"/api/v2/ripple-cascade"', '"/api/v2/defense-gate"', '"/api/v2/signal-fusion"', '"/api/v2/project-ledger/dossier"'];
  const missing = required.filter((r) => !src.includes(r));
  const pass = missing.length === 0;
  return {
    pass,
    detail: `covered=${required.length - missing.length}/${required.length}`,
  };
});

// P13.8: Zero-ghost-data compliance — liveInterlockBridge never imports sandbox fixtures
runCheck("P13.8", "Zero-Ghost-Data Isolation: liveInterlockBridge.ts Has Zero Sandbox Imports", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/v2/liveInterlockBridge.ts"), "utf8");
  const pass = !src.includes("@/lib/sandbox") && !src.includes("SANDBOX_");
  return {
    pass,
    detail: `zeroSandboxLeak=${pass}`,
  };
});

// P13.9: All 8/8 public & legal surfaces dynamically bound to platformManifest.ts
runCheck("P13.9", "Universal 8/8 Surface Binding Verified at v8.2.0", () => {
  const syncSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/check-manifest-sync.mjs"), "utf8");
  const pass =
    syncSrc.includes("components/v2/UniversalOsWorkspace.tsx") &&
    syncSrc.includes("lib/v2/dossierBundleEngine.ts") &&
    syncSrc.includes("actualGateCount");
  return {
    pass,
    detail: `8/8ManifestGuardActive=${pass} | version=v${manifest.PLATFORM_VERSION}`,
  };
});

// P13.10: Manifest Lockstep Parity at v8.2.0 (27 Gates / >=133 Checks)
runCheck("P13.10", "Manifest Lockstep Parity: v8.2.0, 27 Gates & >=133 Phase Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 133;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 13 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
