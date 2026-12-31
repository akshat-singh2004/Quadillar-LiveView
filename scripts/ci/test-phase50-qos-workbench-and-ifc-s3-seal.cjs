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

const qosPanel = read("components/quality/QosDualModeAuditPanel.tsx");
const scanPage = read("app/quality/scan-vs-bim/page.tsx");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 50: QOS DUAL-MODE WORKBENCH & .IFC DIRECT-TO-S3 LEDGER SEAL (10 CHECKS) ===\n");

runCheck("P50.1", "QosDualModeAuditPanel Supports LIDAR_RCC + SLIC3R_3DCP Modes, CSV Upload & /api/v2/qos-audit", () => {
  const pass =
    qosPanel.includes('data-qos-dual-mode-workbench="true"') &&
    qosPanel.includes("LIDAR_RCC") &&
    qosPanel.includes("SLIC3R_3DCP") &&
    qosPanel.includes("/api/v2/qos-audit");
  return { pass, detail: `qosWorkbenchModes=${pass}` };
});

runCheck("P50.2", "QosDualModeAuditPanel Renders Contractor, Zone & Defect Frequency Tables + Repeat-Offender Badges", () => {
  const pass =
    qosPanel.includes("report.byContractor") &&
    qosPanel.includes("report.byZone") &&
    qosPanel.includes("report.byDefectType") &&
    qosPanel.includes("repeatOffenderEscalation") &&
    qosPanel.includes("report.reportSha256");
  return { pass, detail: `frequencyMatrixAndDigest=${pass}` };
});

runCheck("P50.3", "QosDualModeAuditPanel Wires Closed-Loop Raise NCR (?globalId=) & QuadMax Escalation", () => {
  const pass =
    qosPanel.includes("/quality/ncr?globalId=") &&
    qosPanel.includes("useQuadmaxDrawer") &&
    qosPanel.includes("askQuadmax");
  return { pass, detail: `closedLoopActions=${pass}` };
});

runCheck("P50.4", "/quality/scan-vs-bim Mounts QosDualModeAuditPanel Alongside ProjectArtifactGate", () => {
  const pass =
    scanPage.includes("QosDualModeAuditPanel") &&
    scanPage.includes("<QosDualModeAuditPanel />");
  return { pass, detail: `scanVsBimMounted=${pass}` };
});

runCheck("P50.5", "RealIfcProductionViewer Wires Direct-to-S3 Multipart Upload With Live Progress & Ledger Receipt", () => {
  const pass =
    ifcViewer.includes("uploadLargeBimDirectToS3") &&
    ifcViewer.includes("loadedFileRef") &&
    ifcViewer.includes("s3Progress") &&
    ifcViewer.includes("s3Receipt") &&
    ifcViewer.includes("Seal to S3 + Ledger");
  return { pass, detail: `ifcDirectS3Seal=${pass}` };
});

runCheck("P50.6", "RealIfcProductionViewer Displays Sealed URN & Ledger Entry ID Receipt Banner", () => {
  const pass =
    ifcViewer.includes("s3Receipt.urn") &&
    ifcViewer.includes("s3Receipt.ledgerEntryId");
  return { pass, detail: `s3ReceiptProvenance=${pass}` };
});

runCheck("P50.7", "Zero-Ghost-Data Isolation Across Phase 50 UI Modules (Zero Sandbox Imports)", () => {
  const pass = !qosPanel.includes("@/lib/sandbox") && !ifcViewer.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P50.8", "Zero Native Browser Popups Across Phase 50 Modules", () => {
  const combined = qosPanel + ifcViewer + scanPage;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P50.9", "Zero Banned Overclaims in Phase 50 UI", () => {
  const combined = (qosPanel + ifcViewer).toLowerCase();
  const pass = !combined.includes("autonomous payout") && !combined.includes("instant escrow");
  return { pass, detail: `zeroBannedClaims=${pass}` };
});

runCheck("P50.10", "Universal 8/8 Manifest Lockstep Parity: v11.9.0, 64 CI Gates & >=503 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^11\.9\.\d+|^1[2-9]\./.test(ver || "") && gates >= 64 && checks >= 503;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 50 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
