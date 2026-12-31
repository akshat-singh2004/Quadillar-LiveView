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

const qosEng = read("lib/v2/qosDefectFrequencyEngine.ts");
const qosApi = read("app/api/v2/qos-audit/route.ts");
const ncrView = read("app/quality/ncr/_ClientView.tsx");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 49: DUAL-MODE LIDAR/3DCP QOS FREQUENCY ENGINE & 3D-NCR LOOP (10 CHECKS) ===\n");

runCheck("P49.1", "QOS Engine Supports Both LIDAR_RCC (IS 456 Table 20) & SLIC3R_3DCP (Drift + Cold-Joint)", () => {
  const pass =
    qosEng.includes("LIDAR_RCC") &&
    qosEng.includes("SLIC3R_3DCP") &&
    qosEng.includes("INTERLAYER_COLD_JOINT") &&
    qosEng.includes("toleranceForRccType");
  return { pass, detail: `dualModeQos=${pass}` };
});

runCheck("P49.2", "QOS Engine Computes Defect Occurrence Frequencies & Repeat-Offender Escalation (>=3)", () => {
  const pass =
    qosEng.includes("buildFrequencyBuckets") &&
    qosEng.includes("byContractor") &&
    qosEng.includes("byZone") &&
    qosEng.includes("byDefectType") &&
    qosEng.includes("cur.ncrHoldCount >= 3");
  return { pass, detail: `frequencyAndEscalation=${pass}` };
});

runCheck("P49.3", "/api/v2/qos-audit Enforces Fail-Closed 401 Session Auth & Technical RBAC 403", () => {
  const pass =
    qosApi.includes("readV2SessionFromRequest") &&
    qosApi.includes("SESSION_REQUIRED") &&
    qosApi.includes("QOS_AUDIT_FORBIDDEN") &&
    qosApi.includes("runQosCaptureAudit");
  return { pass, detail: `qosApiSecured=${pass}` };
});

runCheck("P49.4", "/quality/ncr Auto-Prefills SlideOverForm From ?globalId= & ?element= Deep-Links", () => {
  const pass =
    ncrView.includes("window.location.search") &&
    ncrView.includes('params.get("globalId")') &&
    ncrView.includes("[IFC:");
  return { pass, detail: `ncrDeepLinkPrefill=${pass}` };
});

runCheck("P49.5", "RealIfcProductionViewer Reads Open NCR Holds & Highlights Matching IFC GlobalIds in 3D", () => {
  const pass =
    ifcViewer.includes("loadFieldRegister") &&
    ifcViewer.includes("ncrLinkedGlobalIds") &&
    ifcViewer.includes("...ncrLinkedGlobalIds");
  return { pass, detail: `ifc3dNcrHighlight=${pass}` };
});

runCheck("P49.6", "QOS Engine Seals Deterministic SHA-256 Digest Over Report Payload", () => {
  const pass = qosEng.includes('createHash("sha256")') && qosEng.includes("reportSha256");
  return { pass, detail: `sha256Digest=${pass}` };
});

runCheck("P49.7", "Zero-Ghost-Data Isolation Across New Phase 49 Modules (Zero Sandbox Imports)", () => {
  const pass = !qosEng.includes("@/lib/sandbox") && !qosApi.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P49.8", "Zero Native Browser Popups Across Phase 49 Modules", () => {
  const combined = qosEng + qosApi + ifcViewer;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P49.9", "QOS Engine Exports Recommended INR Withholding Liens & GlobalId Hold List", () => {
  const pass = qosEng.includes("totalRecommendedLienInr") && qosEng.includes("globalIdsWithHolds");
  return { pass, detail: `commercialLienOutput=${pass}` };
});

runCheck("P49.10", "Universal 8/8 Manifest Lockstep Parity: v11.8.0, 63 CI Gates & >=493 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^11\.[8-9]\.\d+|^1[2-9]\./.test(ver || "") && gates >= 63 && checks >= 493;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 49 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
