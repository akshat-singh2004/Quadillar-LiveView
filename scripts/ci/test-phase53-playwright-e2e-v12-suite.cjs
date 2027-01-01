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

const pwConfig = read("playwright.config.ts");
const e2eSpec = read("tests/e2e/v12-field-to-erp.spec.ts");
const e2eRunner = read("scripts/e2e/run-v12-e2e.mjs");
const pkgJson = JSON.parse(read("package.json"));
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 53: v12.2.0 PLAYWRIGHT HEADLESS E2E VERIFICATION SUITE (10 CHECKS) ===\n");

runCheck("P53.1", "playwright.config.ts Supports Remote/Live Targets Without Forcing Local webServer", () => {
  const pass =
    pwConfig.includes("PLAYWRIGHT_SKIP_WEBSERVER") &&
    pwConfig.includes("PLAYWRIGHT_TEST_BASE_URL") &&
    pwConfig.includes('testDir: "./tests/e2e"');
  return { pass, detail: `remoteSafeConfig=${pass}` };
});

runCheck("P53.2", "v12 E2E Spec Traps Uncaught pageerror Exceptions Across Field-to-ERP Routes", () => {
  const pass =
    e2eSpec.includes("attachPageErrorTrap") &&
    e2eSpec.includes('page.on("pageerror"') &&
    e2eSpec.includes("toEqual([])");
  return { pass, detail: `pageErrorTrapWired=${pass}` };
});

runCheck("P53.3", "v12 E2E Spec Verifies /quality/ncr Voice-to-NCR Bar, .BCFZIP Button & ?globalId= Prefill", () => {
  const pass =
    e2eSpec.includes('data-voice-to-ncr-bar="true"') &&
    e2eSpec.includes("Export \\.BCFZIP") &&
    e2eSpec.includes("globalId=") &&
    e2eSpec.includes("Record Voice Note");
  return { pass, detail: `ncrE2eCovered=${pass}` };
});

runCheck("P53.4", "v12 E2E Spec Verifies /quality/scan-vs-bim QOS Workbench & /finance/ra-bills TallyPrime Panel", () => {
  const pass =
    e2eSpec.includes("/quality/scan-vs-bim") &&
    e2eSpec.includes("3DCP") &&
    e2eSpec.includes("/finance/ra-bills") &&
    e2eSpec.includes("127.0.0.1:9000");
  return { pass, detail: `qosAndTallyE2eCovered=${pass}` };
});

runCheck("P53.5", "v12 E2E Spec Verifies /site/digital-twin Zero-Crash Hydration & Readiness Parity", () => {
  const pass =
    e2eSpec.includes("/site/digital-twin") &&
    e2eSpec.includes("3D BIM Digital Twin") &&
    e2eSpec.includes("/api/v2/readiness");
  return { pass, detail: `twinAndReadinessCovered=${pass}` };
});

runCheck("P53.6", "v12 E2E Spec Verifies PROD Hard /login?next= Redirect & HTTP 401 Across All 4 v11.7-v12.1 APIs", () => {
  const pass =
    e2eSpec.includes("/login\\?next=%2Fquality%2Fncr") &&
    e2eSpec.includes("/api/v2/tally-sync") &&
    e2eSpec.includes("/api/v2/qos-audit") &&
    e2eSpec.includes("/api/v2/voice-to-ncr") &&
    e2eSpec.includes("/api/v2/bcf-export");
  return { pass, detail: `prodSecurityE2eCovered=${pass}` };
});

runCheck("P53.7", "Cross-Platform Node E2E Runner & package.json e2e:v12 Script Are Wired Without Shell Warnings", () => {
  const pass =
    e2eRunner.includes("process.execPath") &&
    e2eRunner.includes("v12-field-to-erp.spec.ts") &&
    !e2eRunner.includes("shell: true") &&
    pkgJson?.scripts?.["e2e:v12"] === "node scripts/e2e/run-v12-e2e.mjs";
  return { pass, detail: `runnerScript=${pkgJson?.scripts?.["e2e:v12"] || "(missing)"}` };
});

runCheck("P53.8", "Zero-Ghost-Data Isolation Across Phase 53 E2E Files (Zero Sandbox Imports)", () => {
  const combined = pwConfig + e2eSpec + e2eRunner;
  const pass = !combined.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P53.9", "Zero Native Browser Popups Across Phase 53 Files", () => {
  const combined = pwConfig + e2eSpec + e2eRunner;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P53.10", "Universal 8/8 Manifest Lockstep Parity: v12.2.0, 67 CI Gates & >=533 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^12\.[2-9]\.\d+|^1[3-9]\./.test(ver || "") && gates >= 67 && checks >= 533;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 53 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
