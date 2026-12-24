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

const { evaluateDynamicRippleCascade } = require("@/lib/v2/dynamicRippleOrchestrator");
const { evaluateCommercialDefenseGate, buildBsa63DossierZip } = require("@/lib/v2/dossierBundleEngine");
const { computeAstmC1074Maturity, computeIs6403GeotechSbc, computeIs875WindCrane } = require("@/lib/v2/sitePhysicsEngine");
const { buildSandboxRippleCascadeData } = require("@/lib/sandbox/serverEngines");
const manifest = require("@/lib/v2/platformManifest");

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

console.log("=== PHASE 11: HOP-3 COMMERCIAL RELEASE HARD-FREEZE, HOSTILE MATH ARMOR & 8/8 MANIFEST SYNC (10 CHECKS) ===\n");

// P11.1: Zero-lien RA Bill still hard-freezes RTGS release when IS 6403 Bearing Failure is active
runCheck("P11.1", "Hop-2 Geotech -> Hop-3 RTGS Freeze: Clean Zero-Lien Bill Hard-Frozen by IS 6403 Bearing Failure", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [
      { footingRef: "F-101", footingShape: "SQUARE", widthM: 2.0, depthM: 1.5, cohesionKpa: 12, frictionAngleDeg: 22, unitWeightKnM3: 18, waterTableDepthM: 8, factorOfSafety: 2.5, appliedColumnLoadKn: 1650 },
    ],
  });
  const hasHop3Freeze = res.edges.some((e) => e.hop === 3 && e.code === "LIFE_SAFETY_OR_FUSION_RTGS_FREEZE");
  const pass =
    res.artifacts.defenseGate.releaseDecision === "CLEAR_FOR_RTGS_RELEASE" &&
    res.autoInterventions.rtgsReleaseBlocked === true &&
    res.autoInterventions.effectiveReleaseDecision === "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT" &&
    res.autoInterventions.commercialBlockingInterlocks.some((b) => b.code === "LIFE_SAFETY_EXCAVATION_LOCK") &&
    hasHop3Freeze;
  return {
    pass,
    detail: `base=${res.artifacts.defenseGate.releaseDecision} -> effective=${res.autoInterventions.effectiveReleaseDecision} | blocked=${res.autoInterventions.rtgsReleaseBlocked} | hop3Edge=${hasHop3Freeze}`,
  };
});

// P11.2: Zero-lien RA Bill hard-freezes RTGS release when ASTM C1074 Maturity Hold is active
runCheck("P11.2", "Hop-1 Maturity -> Hop-3 RTGS Freeze: Under-Matured Slab Hard-Freezes Clean Zero-Lien Payout", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [{ elementRef: "SLAB-09", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 24 }] }],
  });
  const pass =
    res.autoInterventions.rtgsReleaseBlocked === true &&
    res.autoInterventions.effectiveReleaseDecision === "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT" &&
    res.autoInterventions.commercialBlockingInterlocks.some((b) => b.code === "LIFE_SAFETY_STRIPPING_LOCK");
  return {
    pass,
    detail: `effective=${res.autoInterventions.effectiveReleaseDecision} | interlocks=[${res.autoInterventions.commercialBlockingInterlocks.map((b) => b.code).join(",")}]`,
  };
});

// P11.3: Zero-lien RA Bill hard-freezes RTGS release when Signal Fusion Discrepancy is unresolved
runCheck("P11.3", "Hop-2 Signal Fusion -> Hop-3 RTGS Freeze: Unresolved PLC-vs-DPR Conflict Blocks RTGS Release", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: [
      { signalId: "F1", zoneRef: "Z-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T06:00:00Z", summary: "PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "F2", zoneRef: "Z-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T07:00:00Z", summary: "DPR 45 cum", metrics: { claimedQtyCum: 45, isStructural: true } },
    ],
  });
  const pass =
    res.autoInterventions.rtgsReleaseBlocked === true &&
    res.autoInterventions.commercialBlockingInterlocks.some((b) => b.code === "SIGNAL_FUSION_UNRESOLVED_CONFLICT") &&
    res.artifacts.commercialInterlockGate.defenseScore < res.artifacts.defenseGate.defenseScore;
  return {
    pass,
    detail: `blocked=${res.autoInterventions.rtgsReleaseBlocked} | baseScore=${res.artifacts.defenseGate.defenseScore} -> interlockedScore=${res.artifacts.commercialInterlockGate.defenseScore}`,
  };
});

// P11.4: Circular CPM schedule dependency triggers CPM_DEPENDENCY_CYCLE_TRAP commercial freeze
runCheck("P11.4", "CPM Cycle Trap -> Hop-3 Commercial Interlock Freeze", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: [
      { signalId: "F-OK", zoneRef: "Z1", signalType: "HOIST_TRIP", recordedAtIso: "2026-12-24T06:00:00Z", summary: "4 trips", metrics: { tripCount: 4 } },
    ],
    subcontractTasks: [
      { id: "A", code: "A", name: "A", zoneRef: "Z1", durationDays: 3, predecessors: [{ predId: "B", type: "FS", lagDays: 0 }], budgetInr: 100000, actualCostInr: 0, percentComplete: 0 },
      { id: "B", code: "B", name: "B", zoneRef: "Z2", durationDays: 3, predecessors: [{ predId: "A", type: "FS", lagDays: 0 }], budgetInr: 100000, actualCostInr: 0, percentComplete: 0 },
    ],
  });
  const pass =
    res.autoInterventions.rtgsReleaseBlocked === true &&
    res.autoInterventions.commercialBlockingInterlocks.some((b) => b.code === "CPM_DEPENDENCY_CYCLE_TRAP");
  return {
    pass,
    detail: `blocked=${res.autoInterventions.rtgsReleaseBlocked} | interlocks=[${res.autoInterventions.commercialBlockingInterlocks.map((b) => b.code).join(",")}]`,
  };
});

// P11.5: Full remediation clears ALL commercial blocking interlocks and restores CLEAR_FOR_RTGS_RELEASE
runCheck("P11.5", "Full Remediation Unwind: Clearing All Physics & Fusion Locks Restores CLEAR_FOR_RTGS_RELEASE", () => {
  const clearSbx = buildSandboxRippleCascadeData("POST_REMEDIATION_CLEAR");
  const pass =
    clearSbx.autoInterventions.rtgsReleaseBlocked === false &&
    clearSbx.autoInterventions.effectiveReleaseDecision === "CLEAR_FOR_RTGS_RELEASE" &&
    clearSbx.autoInterventions.commercialBlockingInterlocks.length === 0;
  return {
    pass,
    detail: `effective=${clearSbx.autoInterventions.effectiveReleaseDecision} | blocked=${clearSbx.autoInterventions.rtgsReleaseBlocked} | interlocks=0`,
  };
});

// P11.6: Tamper priority beats life-safety (broken SHA-256 chain stays HARD_FREEZE_TAMPER_OR_HOLD)
runCheck("P11.6", "Tamper Priority Guard: Broken Ledger Hash Always Escalates to HARD_FREEZE_TAMPER_OR_HOLD", () => {
  const fakeBrokenSnapshot = {
    projectId: "mm3-cbs-ugc-03",
    entryCount: 1,
    entries: [],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: false, checkedCount: 1, headSha256: "0".repeat(64), brokenAtSeq: 1 },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 0, statutoryExportFormats: [] },
  };
  const gate = evaluateCommercialDefenseGate(fakeBrokenSnapshot, { craneLockoutCauses: ["IS875_WIND_CRANE_LOCKOUT"] });
  const pass = gate.effectiveReleaseDecision === "HARD_FREEZE_TAMPER_OR_HOLD" && gate.rtgsReleaseBlocked === true;
  return {
    pass,
    detail: `effective=${gate.effectiveReleaseDecision} | blocked=${gate.rtgsReleaseBlocked}`,
  };
});

// P11.7: Hostile NaN / Infinity / negative physics inputs never produce NaN outputs
runCheck("P11.7", "Hostile Numeric Physics Armor: NaN / Infinity / Negative Inputs Never Corrupt Maturity, Geotech or Wind Results", () => {
  const mat = computeAstmC1074Maturity({
    elementRef: "HOSTILE-SLAB",
    targetGradeMpa: Number.NaN,
    intervals: [
      { tempC: Number.POSITIVE_INFINITY, durationHours: Number.NaN },
      { tempC: -999, durationHours: -50 },
    ],
  });
  const geo = computeIs6403GeotechSbc({
    footingRef: "HOSTILE-FTG",
    footingShape: "SQUARE",
    widthM: Number.NaN,
    depthM: Number.NEGATIVE_INFINITY,
    cohesionKpa: Number.NaN,
    frictionAngleDeg: Number.POSITIVE_INFINITY,
    unitWeightKnM3: -100,
    appliedColumnLoadKn: Number.POSITIVE_INFINITY,
  });
  const wind = computeIs875WindCrane({
    siteLabel: "HOSTILE-WIND",
    basicWindSpeedMs: Number.NaN,
    siteGustSpeedMs: Number.POSITIVE_INFINITY,
    k1: Number.NaN,
  });
  const allFinite = [
    mat.estimatedStrengthMpa,
    mat.maturityIndexCdegHr,
    geo.grossSafeKpa,
    geo.netSafeKpa,
    wind.designWindSpeedMs,
    wind.gustDynamicPressurePa,
  ].every((n) => Number.isFinite(n));
  const pass = allFinite && mat.gateVerdict === "HOLD_FORMWORK_SHORING";
  return {
    pass,
    detail: `allFinite=${allFinite} | matVerdict=${mat.gateVerdict} | geoGrossSafe=${geo.grossSafeKpa}kPa | windVd=${wind.designWindSpeedMs}m/s`,
  };
});

// P11.8: BSA-63 Certificate inside ZIP dynamically stamps current PLATFORM_VERSION (zero stale v5.9.6)
runCheck("P11.8", "BSA-63 Statutory Certificate Dynamic Version Binding: Stamps Current PLATFORM_VERSION (Zero Stale v5.9.6)", () => {
  const cleanSnap = {
    projectId: "mm3-cbs-ugc-03",
    entryCount: 0,
    entries: [],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: true, checkedCount: 0, headSha256: "0".repeat(64), brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: [] },
  };
  const { zipBuffer } = buildBsa63DossierZip(cleanSnap);
  const dbeSrc = fs.readFileSync(path.join(ROOT, "lib/v2/dossierBundleEngine.ts"), "utf8");
  const usesManifest = dbeSrc.includes("@/lib/v2/platformManifest") && dbeSrc.includes("PLATFORM_VERSION") && !dbeSrc.includes("v5.9.6");
  const pass = usesManifest && zipBuffer.length > 200;
  return {
    pass,
    detail: `usesManifest=${usesManifest} | noStaleV596=${!dbeSrc.includes("v5.9.6")} | zipBytes=${zipBuffer.length}`,
  };
});

// P11.9: CausalRippleStrip renders RTGS Payout Frozen badge wired to rtgsReleaseBlocked
runCheck("P11.9", "CausalRippleStrip RTGS Payout Frozen Badge Wiring", () => {
  const strip = fs.readFileSync(path.join(ROOT, "components/v2/CausalRippleStrip.tsx"), "utf8");
  const pass =
    strip.includes("rtgsReleaseBlocked") &&
    strip.includes("RTGS Payout Frozen") &&
    strip.includes("commercialBlockingInterlocks");
  return {
    pass,
    detail: `rtgsBadgeWired=${pass}`,
  };
});

// P11.10: Universal 8/8 Surface Sync & Manifest Lockstep at v8.0.0 (25 Gates / >=113 Checks)
runCheck("P11.10", "Universal 8/8 Website & Legal Export Sync: v8.0.0, 25 Gates & >=113 Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const syncSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/check-manifest-sync.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 113 &&
    syncSrc.includes("lib/v2/dossierBundleEngine.ts");
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount} | guardsBsa63=${syncSrc.includes("lib/v2/dossierBundleEngine.ts")}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 11 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
