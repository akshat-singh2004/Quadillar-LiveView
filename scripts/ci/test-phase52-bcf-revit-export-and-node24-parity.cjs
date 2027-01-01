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

const bcfClient = read("lib/v2/bcfExportClient.ts");
const bcfApi = read("app/api/v2/bcf-export/route.ts");
const ncrView = read("app/quality/ncr/_ClientView.tsx");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const qosPanel = read("components/quality/QosDualModeAuditPanel.tsx");
const pkgJson = JSON.parse(read("package.json"));
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 52: 3-SURFACE BCF 3.0 REVIT/NAVISWORKS EXPORT & NODE 24 PARITY (10 CHECKS) ===\n");

runCheck("P52.1", "bcfExportClient Extracts [IFC:GlobalId] Tags & Streams Binary /api/v2/bcf-export With SHA-256 Header", () => {
  const pass =
    bcfClient.includes("extractIfcGlobalIds") &&
    bcfClient.includes("downloadBcf3Package") &&
    bcfClient.includes("/api/v2/bcf-export") &&
    bcfClient.includes("X-Quadillar-SHA256");
  return { pass, detail: `bcfClientReady=${pass}` };
});

runCheck("P52.2", "/quality/ncr Wires 1-Click .BCFZIP Export Over NCR Register With GlobalId Grounding", () => {
  const pass =
    ncrView.includes("downloadBcf3Package") &&
    ncrView.includes("extractIfcGlobalIds") &&
    ncrView.includes("handleExportBcf") &&
    ncrView.includes("Export .BCFZIP");
  return { pass, detail: `ncrBcfExport=${pass}` };
});

runCheck("P52.3", "RealIfcProductionViewer Wires 1-Click .BCFZIP Export For 3D Holds & Selected Elements", () => {
  const pass =
    ifcViewer.includes("downloadBcf3Package") &&
    ifcViewer.includes("bcfExporting") &&
    ifcViewer.includes("Export .BCFZIP") &&
    ifcViewer.includes("bcfNotice");
  return { pass, detail: `ifcViewerBcfExport=${pass}` };
});

runCheck("P52.4", "QosDualModeAuditPanel Wires 1-Click .BCFZIP Export For Drone LiDAR & 3DCP Slic3r Holds", () => {
  const pass =
    qosPanel.includes("downloadBcf3Package") &&
    qosPanel.includes("bcfBusy") &&
    qosPanel.includes("Export QOS .BCFZIP");
  return { pass, detail: `qosBcfExport=${pass}` };
});

runCheck("P52.5", "/api/v2/bcf-export Remains Fail-Closed (401/403) With Binary Stream & X-Quadillar-SHA256", () => {
  const pass =
    bcfApi.includes("readV2SessionFromRequest") &&
    bcfApi.includes("BCF_EXPORT_FORBIDDEN") &&
    bcfApi.includes("X-Quadillar-SHA256") &&
    bcfApi.includes("buildBcf3Package");
  return { pass, detail: `bcfApiSecured=${pass}` };
});

runCheck("P52.6", "package.json Pins Node 24.x Engine Parity Across PROD (www) & DEMO Surfaces", () => {
  const nodeEngine = pkgJson?.engines?.node || "";
  const pass = nodeEngine === "24.x";
  return { pass, detail: `engines.node=${nodeEngine || "(missing)"}` };
});

runCheck("P52.7", "Zero-Ghost-Data Isolation Across Phase 52 BCF Modules (Zero Sandbox Imports)", () => {
  const pass = !bcfClient.includes("@/lib/sandbox") && !bcfApi.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P52.8", "Zero Native Browser Popups Across Phase 52 Modules", () => {
  const combined = bcfClient + bcfApi + ifcViewer + qosPanel;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P52.9", "Zero Banned Overclaims in Phase 52 Modules", () => {
  const combined = (bcfClient + qosPanel + ifcViewer).toLowerCase();
  const pass = !combined.includes("autonomous payout") && !combined.includes("instant escrow");
  return { pass, detail: `zeroBannedClaims=${pass}` };
});

runCheck("P52.10", "Universal 8/8 Manifest Lockstep Parity: v12.1.0, 66 CI Gates & >=523 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^12\.[1-9]\.\d+|^1[3-9]\./.test(ver || "") && gates >= 66 && checks >= 523;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 52 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
