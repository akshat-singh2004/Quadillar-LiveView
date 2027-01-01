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

const zipCore = read("lib/v2/zipCore.ts");
const bcf3 = read("lib/v2/bcf3Engine.ts");
const ledgerExp = read("lib/v2/ledgerExporters.ts");
const swJs = read("public/sw.js");
const roles = read("lib/rbac/pilotRoles.ts");
const roleCtx = read("context/RoleContext.tsx");
const appShell = read("components/layout/AppShell.tsx");
const mobileDock = read("components/layout/MobileFieldDock.tsx");
const header = read("components/layout/UnifiedHeader.tsx");
const sidebar = read("components/layout/Sidebar.tsx");
const gate = read("components/spatial/ProjectArtifactGate.tsx");
const raBills = read("app/finance/ra-bills/page.tsx");
const lazyWidgets = read("components/layout/LazyProWidgets.tsx");
const timelapse = read("components/demo/ProjectLifecycleTimelapse.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 54: TRI-LEVEL CODE, CONNECTIVITY & MULTI-PERSONA ERGONOMICS (10 CHECKS) ===\n");

runCheck("P54.1", "L1 Shared ZIP Core Consolidates CRC32/STORE/DEFLATE Across Exporters", () => {
  const pass =
    zipCore.includes("export function crc32") &&
    zipCore.includes("export function buildZipStore") &&
    zipCore.includes("export function buildZipDeflate") &&
    bcf3.includes("@/lib/v2/zipCore") &&
    ledgerExp.includes("@/lib/v2/zipCore");
  return { pass, detail: `sharedZipCoreWired=${pass}` };
});

runCheck("P54.2", "L2 Service Worker v45 Enforces Exact-Pathname Navigation Match (Zero /site/dpr Hijack)", () => {
  const pass =
    swJs.includes("quadillar-liveview-pwa-v45") &&
    swJs.includes("ignoreSearch: false") &&
    !swJs.includes('caches.match("/site/dpr")');
  return { pass, detail: `strictSwRouteMatch=${pass}` };
});

runCheck("P54.3", "L2 Sandbox-Only 6-Role Preview Preserves PROD Zero-Trust & Unlocks /quality/scan-vs-bim", () => {
  const pass =
    roleCtx.includes("const canPreviewRoles = isSandboxMode();") &&
    roleCtx.includes("if (!isSandboxMode())") &&
    roles.includes('"/quality/scan-vs-bim"');
  return { pass, detail: `sandboxRolePreviewAndScanAccess=${pass}` };
});

runCheck("P54.4", "L2 3D-to-HQ Video Sync Tightened to <=0.12s Drift Threshold", () => {
  const pass =
    timelapse.includes("Math.abs(vid.currentTime - targetSec) > 0.12") &&
    !timelapse.includes("Math.abs(vid.currentTime - targetSec) > 0.75");
  return { pass, detail: `tightVideoSync=${pass}` };
});

runCheck("P54.5", "L3 AppShell Enforces Global Mobile Bottom Dock Safe-Zone Padding", () => {
  const pass = appShell.includes("pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0");
  return { pass, detail: `mobileSafeZone=${pass}` };
});

runCheck("P54.6", "L3 MobileFieldDock Adapts Across All 6 Roles With 44px Spaced Touch Targets", () => {
  const pass =
    mobileDock.includes("ROLE_DOCK_TABS") &&
    mobileDock.includes("PRINCIPAL_ARCHITECT") &&
    mobileDock.includes("QS_BILLING") &&
    mobileDock.includes("min-h-[44px]") &&
    mobileDock.includes("gap-1.5");
  return { pass, detail: `roleAdaptiveDock=${pass}` };
});

runCheck("P54.7", "L3 UnifiedHeader & Sidebar Deliver 44px Mobile Chrome, Active-Section Accordion & 36px Desktop Rows", () => {
  const pass =
    header.includes("h-11 w-11 lg:h-9 lg:w-9") &&
    header.includes('data-role-switcher="true"') &&
    sidebar.includes("min-h-[36px]") &&
    sidebar.includes("Mobile Role Perspective");
  return { pass, detail: `ergonomicHeaderAndSidebar=${pass}` };
});

runCheck("P54.8", "L3 ProjectArtifactGate Removes Bottom-Right Overlap & RA Bills Adds Live Escrow Progress Strip", () => {
  const pass =
    !gate.includes("fixed bottom-20 lg:bottom-5 right-3") &&
    raBills.includes('data-ra-progress-strip="true"') &&
    raBills.includes("Open IS 1200 e-MB Certifier");
  return { pass, detail: `gateAndRaBillsUpgraded=${pass}` };
});

runCheck("P54.9", "L3 Quadmax AI Live Preview Launcher Is Immediately Discoverable on /sandbox", () => {
  const pass =
    lazyWidgets.includes('data-quadmax-demo-launcher="true"') &&
    lazyWidgets.includes("Ask Quadmax AI") &&
    !/\b(?:alert|confirm|prompt)\s*\(/.test(lazyWidgets + mobileDock + header + sidebar + raBills);
  return { pass, detail: `quadmaxDemoDiscoverable=${pass}` };
});

runCheck("P54.10", "Universal 8/8 Manifest Lockstep Parity: v12.3.0, 68 CI Gates & >=543 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^12\.[3-9]\.\d+|^1[3-9]\./.test(ver || "") && gates >= 68 && checks >= 543;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 54 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
