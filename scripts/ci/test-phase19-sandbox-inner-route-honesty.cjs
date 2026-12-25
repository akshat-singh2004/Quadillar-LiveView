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
const refProj = require("@/lib/sandbox/referenceProject");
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

console.log("=== PHASE 19: QCT-HQ-01 SANDBOX GROUND-TRUTH & INNER-ROUTE HONESTY (10 CHECKS) ===\n");

const ws = read("app/workspace/_ClientView.tsx");
const vrPage = read("app/site/vr-walkthrough/page.tsx");
const vrClient = read("app/site/vr-walkthrough/_ClientView.tsx");
const t360 = read("app/site/360-tour/_ClientView.tsx");
const svb = read("app/quality/scan-vs-bim/_ClientView.tsx");
const twin = read("app/site/digital-twin/_ClientView.tsx");

runCheck("P19.1", "QCT-HQ-01 Reference Metadata Frames Day-1 Governance + Optional BIM/R&D Wing", () => {
  const m = refProj.SANDBOX_PROJECT_META;
  const manifestGates = refProj.buildSandboxReadinessManifest().gates;
  const pass =
    m.projectId === "QCT-HQ-01" &&
    m.subtitle.includes("Day-1 Governance") &&
    m.openNcrLienInr === 245000 &&
    manifestGates.G1_lidar.requiredArtifact.includes("Optional Spatial Sandbox Ref");
  return { pass, detail: `projectId=${m.projectId} | lien=₹${m.openNcrLienInr} | optionalTagged=${pass}` };
});

runCheck("P19.2", "/workspace Milestone Rules Aligned to Triple-Physics (IS 6403 / ASTM C1074 / BCF 3.0)", () => {
  const pass =
    !ws.includes("±2mm LiDAR") &&
    !ws.includes("24GHz mmWave Gypsum Cavity") &&
    ws.includes("IS 6403 Geotech SBC Pass") &&
    ws.includes("ASTM C1074 Maturity") &&
    ws.includes("BCF 3.0 Clash Clear");
  return { pass, detail: `workspaceRulesGrounded=${pass}` };
});

runCheck("P19.3", "/workspace Purges Meta Quest 3S & Multi-Ray LiDAR Capability Pills & Aligns FAQ to HTTP 423", () => {
  const pass =
    !ws.includes("1:1 Meta Quest 3S VR Twin") &&
    !ws.includes("Multi-Ray LiDAR + Thermal IR") &&
    ws.includes("IS 875 / ASTM C1074 / IS 6403 Physics Locks") &&
    ws.includes("HTTP 423");
  return { pass, detail: `workspacePillsAndFaqHonest=${pass}` };
});

runCheck("P19.4", "/quality/scan-vs-bim Purges Fake 'LEICA RTC360 ACTIVE' Badge & Notes AWS Sidecar Standby", () => {
  const pass =
    !svb.includes("LEICA RTC360 ACTIVE") &&
    svb.includes("OPTIONAL SCAN PREVIEW (AWS SIDECAR STANDBY)") &&
    svb.includes("AWS AEC Sidecar is enabled");
  return { pass, detail: `scanVsBimHonest=${pass}` };
});

runCheck("P19.5", "/site/vr-walkthrough Framed as Browser WebGL Viewport with Optional WebXR Preview", () => {
  const pass =
    vrPage.includes("WebXR Preview") &&
    !vrClient.includes("Meta Quest 3 / WebXR Standalone") &&
    !vrClient.includes("WebXR 1:1 Scale Immersion Engine Active") &&
    vrClient.includes("Browser WebGL Walkthrough Preview Active");
  return { pass, detail: `vrWalkthroughHonest=${pass}` };
});

runCheck("P19.6", "/site/360-tour Purges Volumetric LiDAR Overclaim & Frames as Optional 360 Visual Archive", () => {
  const pass =
    !t360.includes("VOLUMETRIC PHOTOGRAMMETRY & LIDAR") &&
    !t360.includes("360° VOLUMETRIC REALITY & LIDAR SCAN TWIN") &&
    t360.includes("360° Site Visual Archive & Spatial Snag Preview");
  return { pass, detail: `tour360Honest=${pass}` };
});

runCheck("P19.7", "/site/digital-twin Labels 3DCP Layer Explicitly as Conceptual R&D Wing", () => {
  const pass = twin.includes("R&D Wing (Conceptual 3DCP)");
  return { pass, detail: `digitalTwinConceptual3dcp=${pass}` };
});

runCheck("P19.8", "QCT-HQ-01 Commercial Math Integrity Preserved (NCR Liens = ₹2.45L, Gross RA = ₹3.42 Cr)", () => {
  const openLienSum = refProj.SANDBOX_NCR_RECORDS
    .filter((r) => r.status === "OPEN")
    .reduce((acc, r) => acc + r.withholdingInr, 0);
  const pass =
    openLienSum === refProj.SANDBOX_PROJECT_META.openNcrLienInr &&
    refProj.SANDBOX_PROJECT_META.certifiedGrossRaBillInr === 34200000;
  return { pass, detail: `openLienSum=₹${openLienSum} | grossRa=₹${refProj.SANDBOX_PROJECT_META.certifiedGrossRaBillInr}` };
});

runCheck("P19.9", "Zero Banned Overclaims Across Updated Inner Routes", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [ws, vrPage, vrClient, t360, svb, twin].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\]\\]/g, "\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P19.10", "Universal 8/8 Manifest Lockstep Parity: v8.8.0, 33 Gates & >=193 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 193;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 19 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
