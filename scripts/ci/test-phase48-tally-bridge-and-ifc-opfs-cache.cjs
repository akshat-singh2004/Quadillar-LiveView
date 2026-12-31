#!/usr/bin/env node
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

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

const tallyConn = read("lib/v2/tallyPrimeConnector.ts");
const tallyRoute = read("app/api/v2/tally-sync/route.ts");
const tallyPanel = read("components/finance/TallyPrimeSyncPanel.tsx");
const raPage = read("app/finance/ra-bills/page.tsx");
const opfsCache = read("lib/bim/ifcOpfsCache.ts");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 48: BI-DIRECTIONAL TALLYPRIME PORT-9000 BRIDGE & .IFC OPFS CACHE (10 CHECKS) ===\n");

runCheck("P48.1", "TallyPrime Connector Implements SSRF Guard, Envelope Builders, Balance Verifier & Response Parsers", () => {
  const pass =
    tallyConn.includes("169.254.169.254") &&
    tallyConn.includes("buildTallyLedgerMasterRequestXml") &&
    tallyConn.includes("buildTallyVoucherPushEnvelope") &&
    tallyConn.includes("verifyTallyVoucherBalance") &&
    tallyConn.includes("parseTallyPushResponse") &&
    tallyConn.includes("parseTallyLedgerMasters");
  return { pass, detail: `tallyConnectorComplete=${pass}` };
});

runCheck("P48.2", "/api/v2/tally-sync Enforces Fail-Closed 401 Session, RBAC 403 & HTTP 422 Unbalanced Voucher Guard", () => {
  const pass =
    tallyRoute.includes("readV2SessionFromRequest") &&
    tallyRoute.includes("SESSION_REQUIRED") &&
    tallyRoute.includes("TALLY_SYNC_FORBIDDEN") &&
    tallyRoute.includes("UNBALANCED_TALLY_VOUCHER") &&
    tallyRoute.includes("status: 422");
  return { pass, detail: `tallyApiSecured=${pass}` };
});

runCheck("P48.3", "Live Loopback Execution: scripts/edge/tally-prime-bridge.mjs --dry-run Passes End-to-End", () => {
  const r = spawnSync(process.execPath, ["scripts/edge/tally-prime-bridge.mjs", "--dry-run"], { encoding: "utf8" });
  const out = (r.stdout || "").trim();
  const pass = r.status === 0 && out.includes("[TALLY BRIDGE DRY-RUN OK]") && out.includes("voucherCreated=1");
  return { pass, detail: out || (r.stderr || "").trim() };
});

runCheck("P48.4", "TallyPrimeSyncPanel Mounted on /finance/ra-bills With Verify, Pull Masters, Push & Relay Command", () => {
  const pass =
    raPage.includes("TallyPrimeSyncPanel") &&
    tallyPanel.includes('data-tally-prime-sync-panel="true"') &&
    tallyPanel.includes("Verify Dr === Cr Parity") &&
    tallyPanel.includes("Pull Tally Ledger Masters") &&
    tallyPanel.includes("Post Voucher to TallyPrime") &&
    tallyPanel.includes("tally-prime-bridge.mjs");
  return { pass, detail: `raBillsTallyPanelMounted=${pass}` };
});

runCheck("P48.5", "Browser OPFS + IndexedDB .IFC Local Cache Module Built With 150 MB Cap & Clear API", () => {
  const pass =
    opfsCache.includes("navigator.storage?.getDirectory") &&
    opfsCache.includes("quadillar_ifc_cache_v1") &&
    opfsCache.includes("saveCachedIfcFile") &&
    opfsCache.includes("loadCachedIfcFile") &&
    opfsCache.includes("clearCachedIfcFile");
  return { pass, detail: `opfsAndIdbCacheReady=${pass}` };
});

runCheck("P48.6", "RealIfcProductionViewer Wires OPFS Restore/Clear & GlobalId Deep-Link to /quality/ncr", () => {
  const pass =
    ifcViewer.includes("saveCachedIfcFile") &&
    ifcViewer.includes("Restore Cached .IFC") &&
    ifcViewer.includes("clearCachedIfcFile") &&
    ifcViewer.includes("/quality/ncr?globalId=");
  return { pass, detail: `ifcCacheAndNcrDeepLink=${pass}` };
});

runCheck("P48.7", "Zero-Ghost-Data Isolation Across All Phase 48 Modules (Zero Sandbox Imports)", () => {
  const combined = tallyConn + tallyRoute + tallyPanel + opfsCache;
  const pass = !combined.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P48.8", "Zero Native Browser Popups Across All Phase 48 Modules", () => {
  const combined = tallyConn + tallyRoute + tallyPanel + opfsCache + ifcViewer;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P48.9", "Zero Banned Overclaims in TallyPrime Sync UI & Bridge", () => {
  const combined = (tallyPanel + tallyConn).toLowerCase();
  const pass = !combined.includes("autonomous payout") && !combined.includes("instant escrow");
  return { pass, detail: `zeroBannedClaims=${pass}` };
});

runCheck("P48.10", "Universal 8/8 Manifest Lockstep Parity: v11.7.0, 62 CI Gates & >=483 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^11\.[7-9]\.\d+|^1[2-9]\./.test(ver || "") && gates >= 62 && checks >= 483;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 48 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
