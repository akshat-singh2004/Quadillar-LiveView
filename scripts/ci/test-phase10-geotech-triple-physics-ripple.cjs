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

console.log("=== PHASE 10: IS 6403 GEOTECH INTERLOCK & TRIPLE-PHYSICS MULTI-CAUSE CASCADE (10 CHECKS) ===\n");

const unsafeFootingF1 = {
  footingRef: "FOOTING-F1",
  footingShape: "SQUARE",
  widthM: 2.0,
  depthM: 1.5,
  cohesionKpa: 12,
  frictionAngleDeg: 22,
  unitWeightKnM3: 18,
  waterTableDepthM: 1.2, // Dw <= Df => W = 0.5
  factorOfSafety: 2.5,
  appliedColumnLoadKn: 1650,
};

const safeFootingF1 = {
  footingRef: "FOOTING-F1",
  footingShape: "SQUARE",
  widthM: 3.2,
  depthM: 2.0,
  cohesionKpa: 22,
  frictionAngleDeg: 30,
  unitWeightKnM3: 19,
  waterTableDepthM: 8.5,
  factorOfSafety: 2.5,
  appliedColumnLoadKn: 900,
};

// P10.1: Bearing failure locks excavation PTW, synthesizes hindrance & freezes substructure billing
runCheck("P10.1", "IS 6403 Bearing Failure Cascade: Locks Excavation PTW, Auto-Logs 3d Hindrance & Freezes Substructure Billing", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 368,
    shiftDay: 50,
    geotechInputs: [{ ...unsafeFootingF1, waterTableDepthM: 8.0 }],
  });
  const hasBearEdge = res.edges.some((e) => e.hop === 1 && e.code === "IS6403_FOOTING_BEARING_FAILURE_HOLD");
  const hasHindEdge = res.edges.some((e) => e.hop === 2 && e.code === "GEOTECH_LOCKOUT_TO_SCL_HINDRANCE" && e.scheduleImpactDays === 3);
  const hasBillEdge = res.edges.some((e) => e.hop === 2 && e.code === "IS6403_SUBSTRUCTURE_BILLING_HOLD");
  const pass =
    res.autoInterventions.excavationPtwLocked === true &&
    res.autoInterventions.geotechHoldCount === 1 &&
    res.autoInterventions.excavationLockoutCauses.includes("IS6403_BEARING_FAILURE_FOOTING_F1") &&
    hasBearEdge &&
    hasHindEdge &&
    hasBillEdge;
  return {
    pass,
    detail: `locked=${res.autoInterventions.excavationPtwLocked} | holds=${res.autoInterventions.geotechHoldCount} | edges(bear=${hasBearEdge},hind=${hasHindEdge},bill=${hasBillEdge})`,
  };
});

// P10.2: Multi-cause Geotech partial unwind (bearing failure + high water table -> dewatering leaves bearing locked -> redesign unlocks)
runCheck("P10.2", "Multi-Cause Geotech Partial Unwind: Dewatering Alone Keeps Bearing Failure Locked; Full Redesign Unlocks", () => {
  const both = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [unsafeFootingF1],
  });
  const dewateredOnly = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [{ ...unsafeFootingF1, waterTableDepthM: 8.5 }],
  });
  const redesignedAndDewatered = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [safeFootingF1],
  });

  const pass =
    both.autoInterventions.excavationLockoutCauses.length === 2 &&
    dewateredOnly.autoInterventions.excavationPtwLocked === true &&
    dewateredOnly.autoInterventions.excavationLockoutCauses.length === 1 &&
    redesignedAndDewatered.autoInterventions.excavationPtwLocked === false &&
    redesignedAndDewatered.autoInterventions.excavationLockoutCauses.length === 0;
  return {
    pass,
    detail: `both=[${both.autoInterventions.excavationLockoutCauses.join(",")}] | dewatered=${dewateredOnly.autoInterventions.excavationLockoutCauses.length}(locked=${dewateredOnly.autoInterventions.excavationPtwLocked}) | cleared=${redesignedAndDewatered.autoInterventions.excavationLockoutCauses.length}`,
  };
});

// P10.3: Multi-footing partial unwind (2 failing footings -> fixing 1 stays locked -> fixing both unlocks)
runCheck("P10.3", "Multi-Footing Partial Unwind: Clearing 1 of 2 Failing Footings Stays Locked; Clearing Both Unlocks", () => {
  const f1Fail = { ...unsafeFootingF1, footingRef: "F1", waterTableDepthM: 8.5 };
  const f2Fail = { ...unsafeFootingF1, footingRef: "F2", waterTableDepthM: 8.5 };
  const f1Pass = { ...safeFootingF1, footingRef: "F1" };
  const f2Pass = { ...safeFootingF1, footingRef: "F2" };

  const rBoth = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [f1Fail, f2Fail],
  });
  const rOne = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [f1Pass, f2Fail],
  });
  const rNone = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    geotechInputs: [f1Pass, f2Pass],
  });

  const pass =
    rBoth.autoInterventions.geotechHoldCount === 2 &&
    rOne.autoInterventions.excavationPtwLocked === true &&
    rOne.autoInterventions.geotechHoldCount === 1 &&
    rNone.autoInterventions.excavationPtwLocked === false &&
    rNone.autoInterventions.geotechHoldCount === 0;
  return {
    pass,
    detail: `holds: 2->${rBoth.autoInterventions.geotechHoldCount} | 1->${rOne.autoInterventions.geotechHoldCount}(locked=${rOne.autoInterventions.excavationPtwLocked}) | 0->${rNone.autoInterventions.geotechHoldCount}(locked=${rNone.autoInterventions.excavationPtwLocked})`,
  };
});

// P10.4: Vernacular field excavation/shoring collapse note independently triggers excavation lockout
runCheck("P10.4", "Vernacular Excavation Safety Ingress: Shoring Slip / Pit Flood Note Triggers FIELD_EXCAVATION_SAFETY_ALERT", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fieldMessages: [
      { id: "EXC-1", defaultZone: "BASEMENT-PIT-B2", text: "SAFETY STOP WORK: shoring slip and pit flood reported at basement pit B2" },
    ],
  });
  const pass =
    res.autoInterventions.excavationPtwLocked === true &&
    res.autoInterventions.excavationLockoutCauses.includes("FIELD_EXCAVATION_SAFETY_ALERT");
  return {
    pass,
    detail: `locked=${res.autoInterventions.excavationPtwLocked} | causes=[${res.autoInterventions.excavationLockoutCauses.join(",")}]`,
  };
});

// P10.5: Triple-Physics Simultaneous Storm (IS 875 Wind + ASTM C1074 Maturity + IS 6403 Geotech)
runCheck("P10.5", "Triple-Physics Storm: Wind + Maturity + Geotech Lock All 3 PTW Domains with Distinct Causes & Non-Colliding Hindrances", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 375,
    shiftDay: 80,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 19, siteLabel: "Tower A" },
    maturityInputs: [{ elementRef: "SLAB-L4", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 30 }] }],
    geotechInputs: [unsafeFootingF1],
  });
  const hindIds = res.autoInterventions.synthesizedHindrances.map((h) => h.id);
  const pass =
    res.autoInterventions.craneAndHeightPtwLocked === true &&
    res.autoInterventions.strippingPtwLocked === true &&
    res.autoInterventions.excavationPtwLocked === true &&
    hindIds.includes("AUTO-WIND-D80") &&
    hindIds.includes("AUTO-GEOTECH-D80");
  return {
    pass,
    detail: `crane=${res.autoInterventions.craneLockoutCauses.length} | strip=${res.autoInterventions.strippingLockoutCauses.length} | excav=${res.autoInterventions.excavationLockoutCauses.length} | hindrances=[${hindIds.join(",")}]`,
  };
});

// P10.6: Triple-Physics Independent Unwind (clearing each engine unlocks ONLY its own PTW domain)
runCheck("P10.6", "Triple-Physics Independent Unwind: Clearing Wind/Maturity/Geotech Unlocks Each PTW Domain Independently", () => {
  const windClearOnly = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 7, siteLabel: "Tower A" },
    maturityInputs: [{ elementRef: "SLAB-L4", targetGradeMpa: 50, intervals: [{ tempC: 25, durationHours: 30 }] }],
    geotechInputs: [unsafeFootingF1],
  });
  const windAndMatClear = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 7, siteLabel: "Tower A" },
    maturityInputs: [{ elementRef: "SLAB-L4", targetGradeMpa: 50, intervals: [{ tempC: 32, durationHours: 168 }] }],
    geotechInputs: [unsafeFootingF1],
  });
  const allThreeClear = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 7, siteLabel: "Tower A" },
    maturityInputs: [{ elementRef: "SLAB-L4", targetGradeMpa: 50, intervals: [{ tempC: 32, durationHours: 168 }] }],
    geotechInputs: [safeFootingF1],
  });

  const pass =
    !windClearOnly.autoInterventions.craneAndHeightPtwLocked &&
    windClearOnly.autoInterventions.strippingPtwLocked &&
    windClearOnly.autoInterventions.excavationPtwLocked &&
    !windAndMatClear.autoInterventions.craneAndHeightPtwLocked &&
    !windAndMatClear.autoInterventions.strippingPtwLocked &&
    windAndMatClear.autoInterventions.excavationPtwLocked &&
    !allThreeClear.autoInterventions.craneAndHeightPtwLocked &&
    !allThreeClear.autoInterventions.strippingPtwLocked &&
    !allThreeClear.autoInterventions.excavationPtwLocked;
  return {
    pass,
    detail: `step1(crane=false,strip=true,excav=true) -> step2(excav=true) -> step3(all=false) => ${pass}`,
  };
});

// P10.7: SCL EOT Attribution Split (Bearing Failure => EMPLOYER_COMPENSABLE; Pure Water Table Rise => FORCE_MAJEURE_EXCUSABLE)
runCheck("P10.7", "SCL EOT Geotech Attribution: Bearing Failure -> EMPLOYER_COMPENSABLE; Pure High Water Table -> FORCE_MAJEURE_EXCUSABLE", () => {
  const bearingRes = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 368,
    shiftDay: 40,
    geotechInputs: [{ ...unsafeFootingF1, waterTableDepthM: 8.5 }],
  });
  const waterOnlyRes = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 368,
    shiftDay: 40,
    geotechInputs: [{ ...safeFootingF1, waterTableDepthM: 0.5 }],
  });

  const bearAttr = bearingRes.autoInterventions.synthesizedHindrances[0]?.attribution;
  const waterAttr = waterOnlyRes.autoInterventions.synthesizedHindrances[0]?.attribution;
  const pass =
    bearAttr === "EMPLOYER_COMPENSABLE" &&
    waterAttr === "FORCE_MAJEURE_EXCUSABLE" &&
    Boolean(bearingRes.artifacts.eot) &&
    Boolean(waterOnlyRes.artifacts.eot);
  return {
    pass,
    detail: `bearingAttribution=${bearAttr} | waterTableAttribution=${waterAttr}`,
  };
});

// P10.8: Sandbox GEOTECH_BEARING_HOLD & POST_REMEDIATION_CLEAR scenarios
runCheck("P10.8", "Sandbox GEOTECH_BEARING_HOLD & All-Clear Scenarios Execute Deterministically", () => {
  const geoSbx = buildSandboxRippleCascadeData("GEOTECH_BEARING_HOLD");
  const clearSbx = buildSandboxRippleCascadeData("POST_REMEDIATION_CLEAR");
  const pass =
    normalizeSandboxRippleScenario("geotech_bearing_hold") === "GEOTECH_BEARING_HOLD" &&
    geoSbx.autoInterventions.excavationPtwLocked === true &&
    geoSbx.autoInterventions.excavationLockoutCauses.length === 2 &&
    geoSbx.autoInterventions.geotechHoldCount === 1 &&
    geoSbx.artifacts.geotechResults.length === 2 &&
    clearSbx.autoInterventions.excavationPtwLocked === false &&
    clearSbx.artifacts.geotechResults.length === 1 &&
    clearSbx.edges.length === 0;
  return {
    pass,
    detail: `geoSbx(causes=${geoSbx.autoInterventions.excavationLockoutCauses.length},holds=${geoSbx.autoInterventions.geotechHoldCount}) | clearSbx(locked=${clearSbx.autoInterventions.excavationPtwLocked},edges=${clearSbx.edges.length})`,
  };
});

// P10.9: CausalRippleStrip renders excavationLockoutCauses & GEOTECH_BEARING_HOLD strictly behind sandbox gate
runCheck("P10.9", "CausalRippleStrip Excavation Badge & Sandbox Shock Switcher Zero-Prod-Leak Check", () => {
  const strip = fs.readFileSync(path.join(ROOT, "components/v2/CausalRippleStrip.tsx"), "utf8");
  const pass =
    strip.includes("excavationLockoutCauses") &&
    strip.includes("Excavation / Footing PTW Locked") &&
    strip.includes("GEOTECH_BEARING_HOLD") &&
    strip.includes("{isSandboxTrace && !compact && (");
  return {
    pass,
    detail: `excavBadge=${strip.includes("Excavation / Footing PTW Locked")} | sandboxOption=${strip.includes("GEOTECH_BEARING_HOLD")}`,
  };
});

// P10.10: Universal Website Sync & Manifest Lockstep at v7.9.0 (24 Gates / 103 Checks / 7 Surfaces)
runCheck("P10.10", "Universal Website Sync & Manifest Lockstep: v7.9.0, 24 Gates, >=103 Checks & IS 6403 Documented", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const rippleMod = manifest.RECENT_MANUAL_MODULES.find((m) => m.route === "/api/v2/ripple-cascade");
  const hasIs6403InManual = Boolean(rippleMod && rippleMod.standard.includes("IS 6403"));
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 103 &&
    hasIs6403InManual;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount} | manualIS6403=${hasIs6403InManual}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 10 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
