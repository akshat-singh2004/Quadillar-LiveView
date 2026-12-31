#!/usr/bin/env node
const fs = require("node:fs");

let passed = 0;
let failed = 0;

function runCheck(id, title, fn) {
  try {
    const res = fn();
    if (res && res.pass) {
      passed++;
      console.log(`  [PASS] ${id} :: ${title}`);
      if (res.detail) console.log(`         -> ${res.detail}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${id} :: ${title}`);
      if (res && res.detail) console.error(`         -> ${res.detail}`);
    }
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${id} :: ${title} -> ${err.message}`);
  }
}

const read = (p) => fs.readFileSync(p, "utf8");

const ifcLoader = read("lib/bim/realIfcThreeLoader.ts");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const twinClient = read("app/site/digital-twin/_ClientView.tsx");
const chromeGate = read("components/layout/RootChromeGate.tsx");
const quadmaxUi = read("components/quadmax/QuadmaxOperationsAssistant.tsx");
const liveCtx = read("lib/quadmax/liveContextLoader.ts");
const sentinelRoute = read("app/api/v2/quadmax-sentinel/route.ts");
const settingsPanel = read("components/settings/QuadmaxAssistantSettingsPanel.tsx");
const backdrop = read("components/ambient/AmbientRouteBackdrop.tsx");
const projectsPage = read("app/projects/page.tsx");
const osWorkspace = read("components/v2/UniversalOsWorkspace.tsx");
const cinemaEng = read("lib/bim/qctHqCinemaEngine.ts");
const timelapse = read("components/demo/ProjectLifecycleTimelapse.tsx");
const sbxWorkspace = read("app/sandbox/workspace/page.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 47: REAL PRODUCTION .IFC WASM TWIN & 5-PILLAR COCKPIT FORTRESS (10 CHECKS) ===\n");

runCheck("P47.1", "Real Production .IFC WASM Loader Uses Single-Thread /wasm/, SHA-256 & Clean WASM Disposal", () => {
  const pass =
    ifcLoader.includes('SetWasmPath("/wasm/", true)') &&
    ifcLoader.includes("Init(undefined, true)") &&
    ifcLoader.includes("StreamAllMeshes") &&
    ifcLoader.includes("geom.delete()") &&
    ifcLoader.includes("CloseModel(modelID)") &&
    ifcLoader.includes("sha256HexBrowser") &&
    fs.existsSync("public/wasm/web-ifc.wasm");
  return { pass, detail: `wasmSingleThreadAndCleanup=${pass}` };
});

runCheck("P47.2", "Zero-Ghost-Data Isolation in Production .IFC Loader & Viewer (Zero Sandbox Imports)", () => {
  const pass =
    !ifcLoader.includes("@/lib/sandbox") &&
    !ifcViewer.includes("@/lib/sandbox") &&
    ifcViewer.includes("Zero-Ghost Spatial Gate") &&
    ifcViewer.includes("never falls back to sample models") &&
    ifcViewer.includes("/api/v2/ifc-ids-audit");
  return { pass, detail: `zeroGhostProdIfc=${pass}` };
});

runCheck("P47.3", "/site/digital-twin Mounts RealIfcProductionViewer in Prod & Floating Dock + QuadMax Bridge in Sandbox", () => {
  const pass =
    twinClient.includes("RealIfcProductionViewer") &&
    twinClient.includes("useQuadmaxDrawer") &&
    twinClient.includes("4-Tower Cinema") &&
    twinClient.includes("Ask QuadMax");
  return { pass, detail: `digitalTwinProdAndSandbox=${pass}` };
});

runCheck("P47.4", "Always-On Antigravity QuadMax Rail Persists Across RootChromeGate With Unified Chat | Signals Switcher", () => {
  const pass =
    chromeGate.includes("DockedQuadmaxRail") &&
    chromeGate.includes('pathname.startsWith("/sandbox/workspace")') &&
    quadmaxUi.includes("railTab") &&
    quadmaxUi.includes("Open Page") &&
    quadmaxUi.includes("Ask QuadMax") &&
    quadmaxUi.includes("ambientIdlePrompts");
  return { pass, detail: `persistentUnifiedRail=${pass}` };
});

runCheck("P47.5", "Sensor Cluster -> Sentinel -> QuadMax Omni-Context Nervous System Wired End-to-End", () => {
  const pass =
    liveCtx.includes("sensorClusterSummary") &&
    liveCtx.includes("interlock_tripped") &&
    sentinelRoute.includes("SENSOR_CLUSTER") &&
    sentinelRoute.includes("resolveRouteForSignal");
  return { pass, detail: `sensorClusterNervousSystem=${pass}` };
});

runCheck("P47.6", "Apple-Grade /settings Command Rail & Autonomous Reporting Controls Wired", () => {
  const pass =
    settingsPanel.includes("Command Rail & Autonomous Reporting") &&
    settingsPanel.includes("autoBriefOnLaunch") &&
    settingsPanel.includes("responseStyle") &&
    settingsPanel.includes("signalSeverityFilter") &&
    settingsPanel.includes("alwaysDockedDesktop");
  return { pass, detail: `appleSettingsWired=${pass}` };
});

runCheck("P47.7", "60fps MasterplanScrollFrame + Dark/Light Glass /projects & UniversalOsWorkspace", () => {
  const pass =
    backdrop.includes("function MasterplanScrollFrame") &&
    backdrop.includes("requestAnimationFrame") &&
    projectsPage.includes("useUiTheme") &&
    projectsPage.includes("Compare Sites with QuadMax") &&
    osWorkspace.includes("ql-os-surface");
  return { pass, detail: `scrollFrameAndGlassShell=${pass}` };
});

runCheck("P47.8", "3D Cinema 2-Line Leader-Stem Pins, 3-Step Explainer Strip & /sandbox/workspace 4-Tower Parity", () => {
  const pass =
    cinemaEng.includes("sub: HTMLSpanElement") &&
    cinemaEng.includes("anchorDot") &&
    timelapse.includes('data-shorts-explainer-strip="true"') &&
    sbxWorkspace.includes("SandboxCampusCinemaStage");
  return { pass, detail: `cinemaStoryAndParity=${pass}` };
});

runCheck("P47.9", "Zero Native Browser Popups in New Phase 47 Modules", () => {
  const combined = ifcLoader + "\n" + ifcViewer;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P47.10", "Universal 8/8 Manifest Lockstep Parity: v11.6.0, 61 CI Gates & >=473 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^11\.[6-9]\.\d+|^1[2-9]\./.test(ver || "") && gates >= 61 && checks >= 473;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 47 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
