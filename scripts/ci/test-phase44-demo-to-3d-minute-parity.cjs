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
const { QCT_HQ_CAMPUS_TRUTH: T } = require("@/lib/sandbox/campusGroundTruth");
const refProj = require("@/lib/sandbox/referenceProject");
const { CINEMA_STORY_BEATS } = require("@/lib/demo/cinemaStoryBeats");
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

console.log("=== PHASE 44: MINUTE-LEVEL 3D-TO-DEMO PARITY ACROSS ALL QCT-HQ-01 MODULES (10 CHECKS) ===\n");

const srv = read("lib/sandbox/serverEngines.ts");
const tl = read("lib/demo/cinemaTimelineData.ts");
const ws = read("app/sandbox/workspace/page.tsx");
const qr = read("app/site/qr-anchors/_ClientView.tsx");
const vr = read("app/site/vr-walkthrough/_ClientView.tsx");
const t360 = read("app/site/360-tour/_ClientView.tsx");
const gis = read("app/site/gis/page.tsx");
const twin = read("app/site/digital-twin/_ClientView.tsx");

runCheck("P44.1", "4-Tower Campus Budget, Soil Bearing & Fleet Metadata Match 3D Walkthrough Exactly", () => {
  const m = refProj.SANDBOX_PROJECT_META;
  const b1 = CINEMA_STORY_BEATS[0];
  const b3 = CINEMA_STORY_BEATS[2];
  const pass =
    m.contractValueCr === T.contractValueCr &&
    m.subtitle.includes("4-Tower Diamond Campus") &&
    m.soilBearingKpa === 340 &&
    m.curingSensorCount === 16 &&
    m.curingPeakTempC === 54.2 &&
    m.activeWorkersCount === 36 &&
    b1.phoneScreen.rows.some((r) => r.v.includes("128.4 Cr")) &&
    b3.phoneScreen.rows.some((r) => r.v.includes("36 Workers"));
  return { pass, detail: `₹${m.contractValueCr}Cr | ${m.soilBearingKpa}kPa | ${m.curingSensorCount} wires@${m.curingPeakTempC}C | ${m.activeWorkersCount} workers` };
});

runCheck("P44.2", "Stage 2 West B1 Link Tunnel (18mm Rubber Waterstop, NCR-HQ-2026-003, 4.42 km/s) Synced Across All Layers", () => {
  const ncr3 = refProj.SANDBOX_NCR_RECORDS.find((n) => n.ncrNo === "NCR-HQ-2026-003");
  const pass =
    Boolean(ncr3) &&
    ncr3.zoneOrElement.includes("West B1 Link Tunnel") &&
    ncr3.summary.includes("18mm") &&
    ncr3.upvKmPerSec === 4.42 &&
    ncr3.withholdingInr === 0 &&
    srv.includes("West B1 Link Tunnel") &&
    tl.includes("West B1 Link Tunnel");
  return { pass, detail: `zone=${ncr3?.zoneOrElement} | upv=${ncr3?.upvKmPerSec} | lien=₹${ncr3?.withholdingInr}` };
});

runCheck("P44.3", "Stage 4 Dual Tower Cranes TC-01 & TC-02 (16.4 m/s vs 15.0 m/s IS 875) Synced Across PTW, Server, Timeline & Twin", () => {
  const ptw14 = refProj.SANDBOX_PTW_RECORDS.find((p) => p.permitNumber === "PTW-HQ-2026-014");
  const pass =
    Boolean(ptw14) &&
    ptw14.title.includes("TC-01 & TC-02") &&
    ptw14.windThresholdMs === 15.0 &&
    srv.includes("TC-01 & TC-02") &&
    tl.includes("TC-01 & TC-02") &&
    ws.includes("TC-01 & TC-02") &&
    twin.includes("TC-01/TC-02");
  return { pass, detail: `dualCraneParity=${pass}` };
});

runCheck("P44.4", "Stage 5 North Gate Weighbridge WB-HQ-2026-0608 (-560 kg / 19.14t / -₹72,800 Clause 42) Math Parity", () => {
  const wb = refProj.SANDBOX_WEIGHBRIDGE_ENTRIES.find((w) => w.ticketNo === "WB-HQ-2026-0608");
  const netKg = wb ? wb.grossKg - wb.tareKg : 0;
  const shortageKg = wb ? wb.challanKg - netKg : 0;
  const pass =
    netKg === 19140 &&
    shortageKg === 560 &&
    refProj.SANDBOX_PROJECT_META.clause42RecoveryInr === 72800 &&
    srv.includes("amountInr: 72800");
  return { pass, detail: `net=${netKg}kg | shortage=-${shortageKg}kg | recovery=₹${refProj.SANDBOX_PROJECT_META.clause42RecoveryInr}` };
});

runCheck("P44.5", "Stage 6 Tower N Floor 5 Girder C-3 (380x140mm, ₹1.45L) & Core B-2 (37.56 MPa, 3.28 km/s, ₹1.00L) Exact Parity", () => {
  const ncr1 = refProj.SANDBOX_NCR_RECORDS.find((n) => n.ncrNo === "NCR-HQ-2026-001");
  const ncr2 = refProj.SANDBOX_NCR_RECORDS.find((n) => n.ncrNo === "NCR-HQ-2026-002");
  const pass =
    Boolean(ncr1 && ncr2) &&
    ncr1.zoneOrElement.includes("Tower N") &&
    ncr1.summary.includes("380mm x 140mm") &&
    ncr1.withholdingInr === 145000 &&
    ncr2.zoneOrElement.includes("Tower N") &&
    ncr2.summary.includes("37.56 MPa") &&
    ncr2.upvKmPerSec === 3.28 &&
    ncr2.withholdingInr === 100000 &&
    srv.includes("380mm x 140mm") &&
    !srv.includes("210mm x 85mm") &&
    srv.includes("Tower N Core Shear Wall Grid B-2");
  return { pass, detail: `girderC3=380x140mm@₹1.45L | coreB2=37.56MPa@₹1.00L | zeroOld210x85=${!srv.includes("210mm x 85mm")}` };
});

runCheck("P44.6", "RA Bill 06 Exact Commercial Waterfall Parity (₹3.42 Cr Gross -> -₹72.8K Steel -> -₹2.45L L5 Holds)", () => {
  const gross = T.stage6TowerNFloor5.grossRaBill06Inr;
  const steel = T.stage5NorthGateSteel.clause42RecoveryInr;
  const liens = T.stage6TowerNFloor5.openNcrLienInr;
  const pass =
    gross === 34200000 &&
    gross - steel - liens === T.stage6TowerNFloor5.netFrozenInr &&
    gross - steel === T.stage6TowerNFloor5.netCertifiedInr &&
    refProj.SANDBOX_PROJECT_META.certifiedGrossRaBillInr === gross &&
    refProj.SANDBOX_PROJECT_META.openNcrLienInr === liens &&
    refProj.SANDBOX_PROJECT_META.clause42RecoveryInr === steel;
  return { pass, detail: `gross=₹${gross} | frozen=₹${T.stage6TowerNFloor5.netFrozenInr} | certified=₹${T.stage6TowerNFloor5.netCertifiedInr}` };
});

runCheck("P44.7", "/sandbox/workspace Displays 4-Tower Diamond Campus, Tower N Holds & Dual-Crane Interlock Strip", () => {
  const pass =
    ws.includes("4-Tower Diamond Campus") &&
    !ws.includes("G+8 + 2B ConTech Campus") &&
    ws.includes("Tower N Level 5 Girder C-3") &&
    ws.includes("TC-01 & TC-02 (16.4 m/s Lock)");
  return { pass, detail: `workspaceSynced=${pass}` };
});

runCheck("P44.8", "Inner Spatial Pages Purge All Legacy Ghost Mockups (Zero Hotel / Level 14 / Roof 32 / BIT-3 Diagrid)", () => {
  const legacyGone =
    !qr.includes("Hotel Core Lift Lobby") &&
    !vr.includes("Tower A - Level 14") &&
    !vr.includes("Roof Level 32") &&
    !t360.includes("14th Fl Diagrid Node") &&
    !gis.includes("BIT-3 (+54.0m) diagrid core");
  const campusWired =
    qr.includes("West B1 Link Tunnel") &&
    vr.includes("Tower N - Level 5 Girder C-3") &&
    t360.includes("Tower N Level 5 Girder C-3") &&
    gis.includes("TC-01 & TC-02");
  return { pass: legacyGone && campusWired, detail: `legacyPurged=${legacyGone} | campusWired=${campusWired}` };
});

runCheck("P44.9", "Zero Banned Overclaims Introduced Across Ground-Truth & Synchronized Demo Routes", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [read("lib/sandbox/campusGroundTruth.ts"), read("lib/sandbox/referenceProject.ts"), srv, ws, qr, vr, t360, gis, twin].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P44.10", "Universal 8/8 Manifest Lockstep Parity: v11.3.0, 58 Gates & >=443 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 443;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 44 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
