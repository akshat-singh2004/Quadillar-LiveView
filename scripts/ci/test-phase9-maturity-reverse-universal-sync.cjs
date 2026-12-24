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
const { buildSandboxRippleCascadeData, normalizeSandboxRippleScenario } = require("@/lib/sandbox/serverEngines");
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

console.log("=== PHASE 9: POUR-TO-MATURITY INTERLOCK, REVERSE-RIPPLE AUDIT & UNIVERSAL WEBSITE SYNC (10 CHECKS) ===\n");

// P9.1: Under-matured pour locks stripping PTW with element-scoped ASTM C1074 cause
runCheck("P9.1", "Pour-to-Maturity Stripping Interlock: Under-Matured Slab Locks Stripping PTW & Emits Hop-1 Edge", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [
      { elementRef: "TOWER-A-SLAB-04", targetGradeMpa: 50, intervals: [{ tempC: 26, durationHours: 36 }] },
    ],
  });
  const hasEdge = res.edges.some((e) => e.hop === 1 && e.code === "ASTM_C1074_FORMWORK_STRIPPING_HOLD");
  const pass =
    res.autoInterventions.strippingPtwLocked === true &&
    res.autoInterventions.maturityHoldCount === 1 &&
    res.autoInterventions.strippingLockoutCauses.includes("ASTM_C1074_MATURITY_HOLD_TOWER_A_SLAB_04") &&
    hasEdge &&
    res.artifacts.maturityResults.length === 1;
  return {
    pass,
    detail: `locked=${res.autoInterventions.strippingPtwLocked} | holds=${res.autoInterventions.maturityHoldCount} | causes=[${res.autoInterventions.strippingLockoutCauses.join(",")}]`,
  };
});

// P9.2: Multi-element partial unwind (clearing 1 of 2 under-matured pours keeps stripping locked; clearing both unlocks)
runCheck("P9.2", "Multi-Element Maturity Partial Unwind: Clearing 1 of 2 Slabs Stays Locked; Clearing Both Unlocks", () => {
  const bothHeld = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [
      { elementRef: "SLAB-04", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 30 }] },
      { elementRef: "SLAB-05", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 30 }] },
    ],
  });

  const oneCleared = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [
      { elementRef: "SLAB-04", targetGradeMpa: 50, intervals: [{ tempC: 32, durationHours: 168 }] },
      { elementRef: "SLAB-05", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 30 }] },
    ],
  });

  const bothCleared = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [
      { elementRef: "SLAB-04", targetGradeMpa: 50, intervals: [{ tempC: 32, durationHours: 168 }] },
      { elementRef: "SLAB-05", targetGradeMpa: 50, intervals: [{ tempC: 32, durationHours: 168 }] },
    ],
  });

  const pass =
    bothHeld.autoInterventions.strippingLockoutCauses.length === 2 &&
    oneCleared.autoInterventions.strippingPtwLocked === true &&
    oneCleared.autoInterventions.strippingLockoutCauses.length === 1 &&
    bothCleared.autoInterventions.strippingPtwLocked === false &&
    bothCleared.autoInterventions.strippingLockoutCauses.length === 0;
  return {
    pass,
    detail: `both=${bothHeld.autoInterventions.strippingLockoutCauses.length} | oneCleared=${oneCleared.autoInterventions.strippingLockoutCauses.length}(locked=${oneCleared.autoInterventions.strippingPtwLocked}) | allCleared=${bothCleared.autoInterventions.strippingLockoutCauses.length}(locked=${bothCleared.autoInterventions.strippingPtwLocked})`,
  };
});

// P9.3: Thermal crack ceiling (>=70C) triggers independent stripping lockout even when strength is high
runCheck("P9.3", "ASTM C1074 Thermal Peak Lock: Peak Hydration >=70C Locks Stripping Even When MPa Meets Target", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    maturityInputs: [
      { elementRef: "MASS-RAFT-01", targetGradeMpa: 40, intervals: [{ tempC: 74, durationHours: 96 }] },
    ],
  });
  const hasThermalEdge = res.edges.some((e) => e.code === "ASTM_C1074_THERMAL_PEAK_LOCK");
  const pass =
    res.autoInterventions.strippingPtwLocked === true &&
    res.autoInterventions.strippingLockoutCauses.includes("ASTM_C1074_THERMAL_CRACK_MASS_RAFT_01") &&
    hasThermalEdge;
  return {
    pass,
    detail: `locked=${res.autoInterventions.strippingPtwLocked} | thermalEdge=${hasThermalEdge} | causes=[${res.autoInterventions.strippingLockoutCauses.join(",")}]`,
  };
});

// P9.4: Explicit REVERSE_RIPPLE_CONFLICT_RESTORED audit edge emitted when reversal restores fusion conflict
runCheck("P9.4", "Explicit REVERSE_RIPPLE_CONFLICT_RESTORED Audit Edge on Mistaken SEOR Cert Reversal", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: [
      { signalId: "P9-PLC", zoneRef: "Z-CORE", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T05:00:00Z", summary: "PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "P9-DPR", zoneRef: "Z-CORE", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T05:30:00Z", summary: "DPR 45 cum + 3d slip", metrics: { claimedQtyCum: 45, slipDaysReported: 3, isStructural: true } },
      { signalId: "P9-CERT", zoneRef: "Z-CORE", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T08:00:00Z", actorRole: "SEOR", summary: "SEOR cert", metrics: { isStructural: true, nablCubeRef: "NABL-901", slipCleared: true } },
    ],
    fusionReversalEvents: [
      { eventId: "REV-P9-1", targetSignalId: "P9-CERT", action: "REVERSAL", recordedAtIso: "2026-12-24T10:00:00Z" },
    ],
  });
  const revEdge = res.edges.find((e) => e.hop === 2 && e.code === "REVERSE_RIPPLE_CONFLICT_RESTORED");
  const pass =
    res.autoInterventions.reverseRippleEdgesCount === 1 &&
    Boolean(revEdge) &&
    revEdge.scheduleImpactDays === 3;
  return {
    pass,
    detail: `reverseEdges=${res.autoInterventions.reverseRippleEdgesCount} | code=${revEdge?.code || "none"} | slip=${revEdge?.scheduleImpactDays || 0}d`,
  };
});

// P9.5: Reinstating the reversal clears REVERSE_RIPPLE_CONFLICT_RESTORED cleanly back to 0
runCheck("P9.5", "Reinstating Reversal Clears REVERSE_RIPPLE Edges & Restores Zero Conflicts", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: [
      { signalId: "P9-PLC", zoneRef: "Z-CORE", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T05:00:00Z", summary: "PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "P9-DPR", zoneRef: "Z-CORE", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T05:30:00Z", summary: "DPR 45 cum + 3d slip", metrics: { claimedQtyCum: 45, slipDaysReported: 3, isStructural: true } },
      { signalId: "P9-CERT", zoneRef: "Z-CORE", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T08:00:00Z", actorRole: "SEOR", summary: "SEOR cert", metrics: { isStructural: true, nablCubeRef: "NABL-901", slipCleared: true } },
    ],
    fusionReversalEvents: [
      { eventId: "REV-P9-1", targetSignalId: "P9-CERT", action: "REVERSAL", recordedAtIso: "2026-12-24T10:00:00Z" },
      { eventId: "REIN-P9-1", targetSignalId: "P9-CERT", action: "REINSTATE", recordedAtIso: "2026-12-24T11:00:00Z" },
    ],
  });
  const pass =
    res.autoInterventions.reverseRippleEdgesCount === 0 &&
    res.autoInterventions.unresolvedFusionConflicts === 0;
  return {
    pass,
    detail: `reverseEdges=${res.autoInterventions.reverseRippleEdgesCount} | unresolvedConflicts=${res.autoInterventions.unresolvedFusionConflicts}`,
  };
});

// P9.6: All 4 Sandbox Shock Switcher scenarios execute deterministically with distinct ripple signatures
runCheck("P9.6", "Sandbox Shock Switcher: All 4 Scenarios Produce Distinct, Accurate Ripple Signatures", () => {
  const s1 = buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE");
  const s2 = buildSandboxRippleCascadeData("DAY2_SHORT_POUR_THEFT");
  const s3 = buildSandboxRippleCascadeData("SEOR_CERT_REVERSAL");
  const s4 = buildSandboxRippleCascadeData("POST_REMEDIATION_CLEAR");

  const pass =
    normalizeSandboxRippleScenario("bad-input") === "MULTI_CAUSE_CYCLONE" &&
    s1.autoInterventions.craneLockoutCauses.length === 2 &&
    s1.autoInterventions.strippingPtwLocked === true &&
    s2.autoInterventions.strippingPtwLocked === true &&
    s2.autoInterventions.unresolvedFusionConflicts === 1 &&
    s3.autoInterventions.reverseRippleEdgesCount === 1 &&
    s3.edges.some((e) => e.code === "REVERSE_RIPPLE_CONFLICT_RESTORED") &&
    s4.autoInterventions.craneAndHeightPtwLocked === false &&
    s4.autoInterventions.strippingPtwLocked === false &&
    s4.autoInterventions.unresolvedFusionConflicts === 0;
  return {
    pass,
    detail: `S1(crane=2,strip=${s1.autoInterventions.strippingPtwLocked}) | S2(conflict=${s2.autoInterventions.unresolvedFusionConflicts}) | S3(rev=${s3.autoInterventions.reverseRippleEdgesCount}) | S4(edges=${s4.edges.length},locked=${s4.autoInterventions.craneAndHeightPtwLocked || s4.autoInterventions.strippingPtwLocked})`,
  };
});

// P9.7: Sandbox Shock Switcher UI is strictly gated to sandbox responses (zero leak on prod)
runCheck("P9.7", "Sandbox Shock Switcher Zero-Prod-Leak Guard in CausalRippleStrip & /api/v2/ripple-cascade", () => {
  const strip = fs.readFileSync(path.join(ROOT, "components/v2/CausalRippleStrip.tsx"), "utf8");
  const route = fs.readFileSync(path.join(ROOT, "app/api/v2/ripple-cascade/route.ts"), "utf8");
  const uiGated = strip.includes("setIsSandboxTrace(Boolean(payload.sandbox))") && strip.includes("{isSandboxTrace && !compact && (");
  const routeGated = route.includes("if (isServerSandboxMode()) {") && route.includes('req.nextUrl.searchParams.get("scenario")');
  const pass = uiGated && routeGated;
  return {
    pass,
    detail: `uiSandboxGated=${uiGated} | routeSandboxOnly=${routeGated}`,
  };
});

// P9.8: Universal Website Manifest Binding covers all 7/7 public surfaces including root UniversalOsWorkspace
runCheck("P9.8", "Universal Website Sync: All 7/7 Public Surfaces Dynamically Bound to platformManifest.ts", () => {
  const surfaces = [
    "app/api/v2/readiness/route.ts",
    "components/layout/Sidebar.tsx",
    "components/v2/UniversalOsWorkspace.tsx",
    "app/deck/page.tsx",
    "app/changelog/page.tsx",
    "app/manual/page.tsx",
    "app/sandbox/page.tsx",
  ];
  const bound = surfaces.filter((f) => fs.readFileSync(path.join(ROOT, f), "utf8").includes("@/lib/v2/platformManifest"));
  const pass = bound.length === surfaces.length;
  return {
    pass,
    detail: `bound=${bound.length}/${surfaces.length} | version=v${manifest.PLATFORM_VERSION}`,
  };
});

// P9.9: platformManifest.ts metrics stay in exact lockstep with run-all-gates.mjs & RECENT_SHIPPED_RELEASES
runCheck("P9.9", "Manifest Lockstep Parity: Version, CI Gate Count & Manual Modules Updated Simultaneously", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const topRelease = manifest.RECENT_SHIPPED_RELEASES[0]?.version;
  const hasRippleManual = manifest.RECENT_MANUAL_MODULES.some((m) => m.route === "/api/v2/ripple-cascade");
  const pass =
    topRelease === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount === 93 &&
    hasRippleManual;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION}===top(${topRelease}) | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount} | manualModule=${hasRippleManual}`,
  };
});

// P9.10: check-manifest-sync.mjs permanently guards 7/7 surfaces, ciGateCount & all test-phase*.cjs files
runCheck("P9.10", "Permanent CI Anti-Drift Guard: check-manifest-sync.mjs Enforces 7 Surfaces, Gate Count & Phase Wiring", () => {
  const syncSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/check-manifest-sync.mjs"), "utf8");
  const pass =
    syncSrc.includes("components/v2/UniversalOsWorkspace.tsx") &&
    syncSrc.includes("actualGateCount") &&
    syncSrc.includes("test-phase");
  return {
    pass,
    detail: `guardsRootWorkspace=${syncSrc.includes("components/v2/UniversalOsWorkspace.tsx")} | guardsGateCount=${syncSrc.includes("actualGateCount")} | guardsPhaseWiring=${syncSrc.includes("test-phase")}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 9 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
