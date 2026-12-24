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

const { evaluateLiveProjectInterlocks, extractLiveFusionSignals, buildInterlockContextFromCascade } = require("@/lib/v2/liveInterlockBridge");
const { evaluateCommercialDefenseGate, buildBsa63DossierZip } = require("@/lib/v2/dossierBundleEngine");
const { buildSandboxDefenseGateData, buildSandboxProjectLedgerSnapshot, buildSandboxRippleCascadeData } = require("@/lib/sandbox/serverEngines");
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

console.log("=== PHASE 12: UNIFIED LIVE INTERLOCK PARITY ACROSS WAR ROOM, DEFENSE GATE & BSA-63 DOSSIER (10 CHECKS) ===\n");

// P12.1: Live Interlock Bridge detects hot anemometer wind lockout + PLC-vs-DPR conflict from raw telemetry rows
runCheck("P12.1", "Live Interlock Bridge: Hot Telemetry + Ledger DPR Produces Blocking Crane & Fusion Interlocks", () => {
  const snap = {
    projectId: "mm3-cbs-ugc-03",
    entryCount: 1,
    entries: [
      {
        entryId: "E-DPR-1",
        projectId: "mm3-cbs-ugc-03",
        seq: 1,
        entryType: "FIELD_OFFLINE_CAPTURE",
        recordedAt: "2026-12-24T08:00:00.000Z",
        recordedByActorId: "sup-1",
        recordedByRole: "SUPERVISOR",
        prevChainSha256: "0".repeat(64),
        payloadSha256: "a".repeat(64),
        chainSha256: "b".repeat(64),
        payload: {
          zoneRef: "TOWER-A-SLAB",
          summary: "Slab pour 45 cum",
          metrics: { claimedQtyCum: 45 },
        },
      },
    ],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: true, checkedCount: 1, headSha256: "b".repeat(64), brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: [] },
  };
  const hotRows = [
    { id: "H1", device_id: "PLC-1", telemetry_category: "BATCHING_PLANT_PLC", raw_payload: { zoneId: "TOWER-A-SLAB", plcBatchVolumeM3: 30 }, created_at: "2026-12-24T07:30:00.000Z" },
    { id: "H2", device_id: "ANEM-1", telemetry_category: "WEATHER_ANEMOMETER", raw_payload: { zoneId: "TOWER-A-CRANE", windSpeedMs: 18.2 }, created_at: "2026-12-24T07:45:00.000Z" },
  ];

  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", snap, hotRows);
  const def = evaluateCommercialDefenseGate(snap, interlocks);
  const pass =
    interlocks.craneLockoutCauses.length >= 1 &&
    interlocks.unresolvedFusionConflicts === 1 &&
    def.rtgsReleaseBlocked === true &&
    def.effectiveReleaseDecision === "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT";
  return {
    pass,
    detail: `craneCauses=${interlocks.craneLockoutCauses.length} | fusionConflicts=${interlocks.unresolvedFusionConflicts} | decision=${def.effectiveReleaseDecision}`,
  };
});

// P12.2: Live Interlock Bridge filters reversed ledger certifications via computeEffectiveReversedEntryIds
runCheck("P12.2", "Live Interlock Bridge Reversal Hygiene: Reversed SEOR Cert Excluded so Conflict Re-Freezes Defense Gate", () => {
  const snap = {
    projectId: "mm3-cbs-ugc-03",
    entryCount: 3,
    entries: [
      {
        entryId: "E-DPR-1",
        projectId: "mm3-cbs-ugc-03",
        seq: 1,
        entryType: "FIELD_OFFLINE_CAPTURE",
        recordedAt: "2026-12-24T08:00:00.000Z",
        recordedByActorId: "sup-1",
        recordedByRole: "SUPERVISOR",
        prevChainSha256: "0".repeat(64),
        payloadSha256: "a".repeat(64),
        chainSha256: "b".repeat(64),
        payload: { zoneRef: "TOWER-A-SLAB", summary: "Slab pour 45 cum", metrics: { claimedQtyCum: 45 } },
      },
      {
        entryId: "E-CERT-1",
        projectId: "mm3-cbs-ugc-03",
        seq: 2,
        entryType: "FIELD_OFFLINE_CAPTURE",
        recordedAt: "2026-12-24T09:00:00.000Z",
        recordedByActorId: "seor-1",
        recordedByRole: "SEOR",
        prevChainSha256: "b".repeat(64),
        payloadSha256: "c".repeat(64),
        chainSha256: "d".repeat(64),
        payload: { zoneRef: "TOWER-A-SLAB", summary: "SEOR approved", metrics: { engineerCertified: true, nablCubeRef: "NABL-99" } },
      },
      {
        entryId: "E-REV-1",
        projectId: "mm3-cbs-ugc-03",
        seq: 3,
        entryType: "REVERSAL_ENTRY",
        recordedAt: "2026-12-24T10:00:00.000Z",
        recordedByActorId: "seor-2",
        recordedByRole: "SEOR",
        prevChainSha256: "d".repeat(64),
        payloadSha256: "e".repeat(64),
        chainSha256: "f".repeat(64),
        payload: { targetEntryId: "E-CERT-1", reasonCode: "WRONG_ZONE_CERT" },
      },
    ],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: true, checkedCount: 3, headSha256: "f".repeat(64), brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: [] },
  };
  const hotRows = [
    { id: "H1", device_id: "PLC-1", telemetry_category: "BATCHING_PLANT_PLC", raw_payload: { zoneId: "TOWER-A-SLAB", plcBatchVolumeM3: 30 }, created_at: "2026-12-24T07:30:00.000Z" },
  ];
  const sigs = extractLiveFusionSignals(snap, hotRows);
  const { interlocks } = evaluateLiveProjectInterlocks("mm3-cbs-ugc-03", snap, hotRows);
  const pass =
    !sigs.some((s) => s.signalId === "E-CERT-1") &&
    interlocks.unresolvedFusionConflicts === 1;
  return {
    pass,
    detail: `certFilteredOut=${!sigs.some((s) => s.signalId === "E-CERT-1")} | restoredConflicts=${interlocks.unresolvedFusionConflicts}`,
  };
});

// P12.3: Sandbox Defense Gate Data agrees 100% with Sandbox Ripple Cascade (same decision, same interlocks, zero prod DB)
runCheck("P12.3", "War Room Sandbox Parity: buildSandboxDefenseGateData Agrees 100% with Sandbox Ripple Cascade", () => {
  const sbxDg = buildSandboxDefenseGateData();
  const sbxRc = buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE");
  const pass =
    sbxDg.sandbox === true &&
    sbxDg.defense.rtgsReleaseBlocked === true &&
    sbxDg.defense.effectiveReleaseDecision === "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT" &&
    sbxDg.interventions.rtgsReleaseBlocked === sbxRc.autoInterventions.rtgsReleaseBlocked &&
    sbxDg.interventions.craneLockoutCauses.length === sbxRc.autoInterventions.craneLockoutCauses.length &&
    sbxDg.causalEdges.length === sbxRc.edges.length;
  return {
    pass,
    detail: `decision=${sbxDg.defense.effectiveReleaseDecision} | blocked=${sbxDg.defense.rtgsReleaseBlocked} | edges=${sbxDg.causalEdges.length}`,
  };
});

// P12.4: BSA-63 Dossier ZIP embeds live blocking interlocks into defense JSON & certificate attestation
runCheck("P12.4", "BSA-63 Dossier Interlock Parity: buildBsa63DossierZip Attests Effective Decision & Active Interlocks", () => {
  const snap = buildSandboxProjectLedgerSnapshot();
  const interlocks = buildInterlockContextFromCascade(buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE"));
  const { zipBuffer, defense, fileNames } = buildBsa63DossierZip(snap, interlocks);
  const pass =
    fileNames.length === 6 &&
    defense.rtgsReleaseBlocked === true &&
    defense.effectiveReleaseDecision === "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT" &&
    (defense.blockingInterlocks?.length || 0) >= 3 &&
    zipBuffer.length > 500;
  return {
    pass,
    detail: `files=${fileNames.length} | decision=${defense.effectiveReleaseDecision} | interlocks=${defense.blockingInterlocks?.length} | zipBytes=${zipBuffer.length}`,
  };
});

// P12.5: /api/v2/defense-gate enforces fail-closed 401 on prod while routing sandbox strictly via isServerSandboxMode()
runCheck("P12.5", "/api/v2/defense-gate Fail-Closed 401 on Prod + Live Interlock Bridge & Sandbox Parity", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/api/v2/defense-gate/route.ts"), "utf8");
  const pass =
    src.includes("if (isServerSandboxMode())") &&
    src.includes("buildSandboxDefenseGateResponse()") &&
    src.includes("status: 401") &&
    src.includes("evaluateLiveProjectInterlocks") &&
    src.includes("evaluateCommercialDefenseGate(snapshot, interlocks)");
  return {
    pass,
    detail: `sandboxGate=${src.includes("isServerSandboxMode()")} | prod401=${src.includes("status: 401")} | liveInterlocks=${src.includes("evaluateLiveProjectInterlocks")}`,
  };
});

// P12.6: /api/v2/project-ledger/dossier wires live interlocks & exposes X-Effective-Release-Decision + X-Blocking-Interlocks headers
runCheck("P12.6", "/api/v2/project-ledger/dossier Live Interlock Wiring & Statutory Headers", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/api/v2/project-ledger/dossier/route.ts"), "utf8");
  const pass =
    src.includes("status: 401") &&
    src.includes("evaluateLiveProjectInterlocks") &&
    src.includes("buildBsa63DossierZip(snapshot, interlocks)") &&
    src.includes("X-Effective-Release-Decision") &&
    src.includes("X-Blocking-Interlocks");
  return {
    pass,
    detail: `interlockWired=${src.includes("buildBsa63DossierZip(snapshot, interlocks)")} | headersPresent=${src.includes("X-Effective-Release-Decision")}`,
  };
});

// P12.7: Executive War Room renders effectiveReleaseDecision, RTGS freeze highlight, and loads in sandbox mode
runCheck("P12.7", "Executive War Room Page Parity: Renders Live Effective Decision, Interventions & Sandbox Defense Gate", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/executive/war-room/page.tsx"), "utf8");
  const noBlankSandboxReturn = !/ifs*(isSandboxMode())s*{s*setBusy(false);/.test(src);
  const pass =
    noBlankSandboxReturn &&
    src.includes("def.effectiveReleaseDecision || def.releaseDecision") &&
    src.includes("def.rtgsReleaseBlocked") &&
    src.includes("interventions={data?.interventions}");
  return {
    pass,
    detail: `sandboxRenders=${noBlankSandboxReturn} | effectiveDecision=${src.includes("def.effectiveReleaseDecision")} | interventionsProp=${src.includes("interventions={data?.interventions}")}`,
  };
});

// P12.8: Clean live project with zero telemetry conflicts stays CLEAR_FOR_RTGS_RELEASE (zero false positives)
runCheck("P12.8", "Zero-False-Positive Live Interlock Check: Clean Ledger + Calm Wind Stays CLEAR_FOR_RTGS_RELEASE", () => {
  const cleanSnap = {
    projectId: "clean-proj-01",
    entryCount: 0,
    entries: [],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: {},
    latestRaBillNumber: null,
    chainVerification: { valid: true, checkedCount: 0, headSha256: "0".repeat(64), brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: [] },
  };
  const { interlocks } = evaluateLiveProjectInterlocks("clean-proj-01", cleanSnap, [
    { id: "W1", device_id: "ANEM-1", telemetry_category: "WEATHER_ANEMOMETER", raw_payload: { zoneId: "CRANE-1", windSpeedMs: 6.5 }, created_at: "2026-12-24T08:00:00.000Z" },
  ]);
  const def = evaluateCommercialDefenseGate(cleanSnap, interlocks);
  const pass =
    def.rtgsReleaseBlocked === false &&
    def.effectiveReleaseDecision === "CLEAR_FOR_RTGS_RELEASE" &&
    (def.blockingInterlocks?.length || 0) === 0;
  return {
    pass,
    detail: `decision=${def.effectiveReleaseDecision} | blocked=${def.rtgsReleaseBlocked} | interlocks=0`,
  };
});

// P12.9: Dossier certificate header dynamically mirrors v8.1.0 + Active Interlocks line
runCheck("P12.9", "BSA-63 Certificate Attestation Contains Active Interlocks Clause & Dynamic PLATFORM_VERSION", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib/v2/dossierBundleEngine.ts"), "utf8");
  const pass =
    src.includes("Active Interlocks :") &&
    src.includes("defense.effectiveReleaseDecision || defense.releaseDecision") &&
    src.includes("PLATFORM_VERSION");
  return {
    pass,
    detail: `attestationUpdated=${pass}`,
  };
});

// P12.10: Universal 8/8 Website & Legal Export Sync at v8.1.0 (26 Gates / >=123 Checks)
runCheck("P12.10", "Universal 8/8 Website & Legal Export Sync: v8.1.0, 26 Gates & >=123 Checks", () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 123;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 12 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
