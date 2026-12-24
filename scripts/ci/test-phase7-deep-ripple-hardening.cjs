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

const {
  evaluateZoneFusion,
  computeSelectiveSubcontractReplan,
  detectSubcontractCycle,
} = require("@/lib/v2/signalFusionEngine");
const { evaluateDynamicRippleCascade } = require("@/lib/v2/dynamicRippleOrchestrator");
const { computePortfolioRippleMatrix } = require("@/lib/v2/portfolioRippleEngine");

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

function makeSnapshot(projectId, opts = {}) {
  const liens = opts.liens || [];
  const totalActiveLienInr = liens.reduce((s, l) => s + l.amountInr, 0);
  const entryCount = opts.entryCount ?? 3;
  return {
    projectId,
    entryCount,
    entries: [],
    activeLiens: liens,
    totalActiveLienInr,
    cumulativeBoqQty: {},
    latestRaBillNumber: "RA-01",
    chainVerification: {
      valid: opts.chainValid !== false,
      checkedCount: entryCount,
      headSha256: `head-${projectId}-${entryCount}`.padEnd(64, "0"),
      brokenAtSeq: opts.chainValid === false ? 2 : null,
    },
    kpiSnapshot: {
      causalityInterlockActive: true,
      cumulativeBillingDriftPct: 0,
      chainCoveragePct: 100,
      statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"],
    },
  };
}

console.log("=== PHASE 7: DEEP RIPPLE-WALL HARDENING (10 ADVERSARIAL CHECKS) ===\n");

// P7.1: Out-of-order offline replay deduplication (signalId + content fingerprint)
runCheck("P7.1", "Offline Replay Dedup & Chronological Sort: Retried PLC/DPR Ticks Never Double-Count Into False Gaps", () => {
  const assessed = evaluateZoneFusion({
    zoneRef: "TOWER-A-L5-SLAB",
    signals: [
      { signalId: "DPR-01", zoneRef: "TOWER-A-L5-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T08:30:00Z", summary: "40 cum M40 pour done", metrics: { claimedQtyCum: 40, isStructural: true } },
      { signalId: "PLC-01", zoneRef: "TOWER-A-L5-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T08:00:00Z", summary: "Batching PLC 40 cum", metrics: { volumeCum: 40, isStructural: true } },
      { signalId: "PLC-01", zoneRef: "TOWER-A-L5-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T08:00:00Z", summary: "Batching PLC 40 cum", metrics: { volumeCum: 40, isStructural: true } },
      { signalId: "PLC-01-RETRY", zoneRef: "TOWER-A-L5-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T08:00:00Z", summary: "Batching PLC 40 cum", metrics: { volumeCum: 40, isStructural: true } },
    ],
  });
  const pass =
    assessed.deduplicatedSignalCount === 2 &&
    assessed.tier === "CORROBORATED" &&
    assessed.openQuestion === null &&
    assessed.paymentEligible === false;
  return {
    pass,
    detail: `deduped=${assessed.deduplicatedSignalCount} | tier=${assessed.tier} | openQ=${assessed.openQuestion ? assessed.openQuestion.discrepancyCode : "none"}`,
  };
});

// P7.2: Temporal superseding vs post-certification invalidation & slipCleared
runCheck("P7.2", "Temporal Superseding vs Post-Certification Invalidation & slipCleared", () => {
  const superseded = evaluateZoneFusion({
    zoneRef: "TOWER-A-L4-SLAB",
    signals: [
      { signalId: "CERT-SEOR-1", zoneRef: "TOWER-A-L4-SLAB", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T10:00:00Z", actorRole: "SEOR", summary: "SEOR approved after core verification", metrics: { isStructural: true, nablCubeRef: "NABL-2026-8841", slipCleared: true } },
      { signalId: "OLD-PLC", zoneRef: "TOWER-A-L4-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-21T09:00:00Z", summary: "Delayed PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "OLD-DPR", zoneRef: "TOWER-A-L4-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-21T09:30:00Z", summary: "Delayed DPR 48 cum + 3d slip", metrics: { claimedQtyCum: 48, slipDaysReported: 3, isStructural: true } },
    ],
  });

  const invalidated = evaluateZoneFusion({
    zoneRef: "TOWER-A-L4-SLAB",
    signals: [
      { signalId: "CERT-SEOR-1", zoneRef: "TOWER-A-L4-SLAB", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T10:00:00Z", actorRole: "SEOR", summary: "SEOR approved", metrics: { isStructural: true, nablCubeRef: "NABL-2026-8841" } },
      { signalId: "NEW-PLC", zoneRef: "TOWER-A-L4-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T14:00:00Z", summary: "Post-cert PLC 20 cum", metrics: { volumeCum: 20, isStructural: true } },
      { signalId: "NEW-DPR", zoneRef: "TOWER-A-L4-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T14:15:00Z", summary: "Post-cert DPR 35 cum", metrics: { claimedQtyCum: 35, isStructural: true } },
    ],
  });

  const pass =
    superseded.supersededConflictCount >= 1 &&
    superseded.tier === "ENGINEER_CERTIFIED" &&
    superseded.paymentEligible === true &&
    superseded.postCertificationConflict === false &&
    superseded.inferredSlipDays === 0 &&
    invalidated.postCertificationConflict === true &&
    invalidated.tier === "CONFLICT_PENDING_QUESTION" &&
    invalidated.paymentEligible === false &&
    invalidated.openQuestion?.discrepancyCode === "PLC_VS_DPR_VOLUME_GAP";

  return {
    pass,
    detail: `supersededTier=${superseded.tier}(superseded=${superseded.supersededConflictCount},slip=${superseded.inferredSlipDays}) | postCertTier=${invalidated.tier}(postConflict=${invalidated.postCertificationConflict},pay=${invalidated.paymentEligible})`,
  };
});

// P7.3: CPM Cycle Trap via Kahn topological sort
runCheck("P7.3", "Selective CPM Cycle Trap: Circular Subcontract Graph Intercepted Safely via Kahn Sort", () => {
  const cyclicTasks = [
    { id: "T1", code: "T1", name: "Rebar A", zoneRef: "Z1", durationDays: 4, predecessors: [{ predId: "T3", type: "FS", lagDays: 0 }], budgetInr: 500000, actualCostInr: 0, percentComplete: 0 },
    { id: "T2", code: "T2", name: "Pour B", zoneRef: "Z2", durationDays: 3, predecessors: [{ predId: "T1", type: "FS", lagDays: 0 }], budgetInr: 500000, actualCostInr: 0, percentComplete: 0 },
    { id: "T3", code: "T3", name: "Strip C", zoneRef: "Z3", durationDays: 5, predecessors: [{ predId: "T2", type: "FS", lagDays: 0 }], budgetInr: 500000, actualCostInr: 0, percentComplete: 0 },
    { id: "T4", code: "T4", name: "Independent Finishes", zoneRef: "Z4", durationDays: 6, predecessors: [], budgetInr: 500000, actualCostInr: 0, percentComplete: 0 },
  ];
  const cyc = detectSubcontractCycle(cyclicTasks);
  const replan = computeSelectiveSubcontractReplan(cyclicTasks, [{ zoneRef: "Z1", slipDays: 2 }]);
  const pass =
    cyc.hasCycle === true &&
    cyc.cycleTaskIds.length === 3 &&
    cyc.cycleTaskIds.includes("T1") &&
    cyc.cycleTaskIds.includes("T2") &&
    cyc.cycleTaskIds.includes("T3") &&
    !cyc.cycleTaskIds.includes("T4") &&
    replan.cycleDetected === true &&
    replan.cycleTaskIds.length === 3;
  return {
    pass,
    detail: `cycleDetected=${replan.cycleDetected} | cycleTaskIds=[${replan.cycleTaskIds.join(",")}]`,
  };
});

// P7.4: Diamond concurrency yields max(slipA, slipB), never slipA + slipB
runCheck("P7.4", "Diamond CPM Concurrency: Parallel Slips Merge as max(3, 5) = 5d (Never 8d), Unrelated Stays Unaffected", () => {
  const diamondTasks = [
    { id: "S0", code: "S0", name: "Slab Mobilization", zoneRef: "Z-START", durationDays: 2, predecessors: [], budgetInr: 400000, actualCostInr: 200000, percentComplete: 50 },
    { id: "A1", code: "A1", name: "Electrical First Fix", zoneRef: "Z-A", durationDays: 6, predecessors: [{ predId: "S0", type: "FS", lagDays: 0 }], budgetInr: 800000, actualCostInr: 0, percentComplete: 0 },
    { id: "B1", code: "B1", name: "Plumbing Riser", zoneRef: "Z-B", durationDays: 6, predecessors: [{ predId: "S0", type: "FS", lagDays: 0 }], budgetInr: 800000, actualCostInr: 0, percentComplete: 0 },
    { id: "M1", code: "M1", name: "False Ceiling Closeout", zoneRef: "Z-MERGE", durationDays: 4, predecessors: [{ predId: "A1", type: "FS", lagDays: 0 }, { predId: "B1", type: "FS", lagDays: 0 }], budgetInr: 600000, actualCostInr: 0, percentComplete: 0 },
    { id: "U1", code: "U1", name: "External Boundary Wall", zoneRef: "Z-IND", durationDays: 5, predecessors: [], budgetInr: 500000, actualCostInr: 100000, percentComplete: 20 },
  ];
  const replan = computeSelectiveSubcontractReplan(diamondTasks, [
    { zoneRef: "Z-A", slipDays: 3 },
    { zoneRef: "Z-B", slipDays: 5 },
  ]);
  const mergeRow = replan.affectedSubcontracts.find((r) => r.taskId === "M1");
  const indepRow = replan.unaffectedSubcontracts.find((r) => r.taskId === "U1");
  const pass =
    replan.cycleDetected === false &&
    replan.projectSlipDays === 5 &&
    mergeRow?.deltaStartDays === 5 &&
    mergeRow?.deltaFinishDays === 5 &&
    Boolean(indepRow);
  return {
    pass,
    detail: `projectSlip=${replan.projectSlipDays}d | mergeDeltaStart=${mergeRow?.deltaStartDays}d | unrelatedUnaffected=${Boolean(indepRow)}`,
  };
});

// P7.5: Diamond lien dedup & field message deduplication in dynamicRippleOrchestrator
runCheck("P7.5", "Diamond Lien & Field Event Dedup: Same NCR Across Existing Liens + Duplicate Field Messages Never Double-Deducts", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    existingLiens: [
      { source: "NCR_ESCROW_GATE", holdId: "NCR-STR-042", reason: "Tower A L3 Cube Failure", amountInr: 450000 },
    ],
    fieldMessages: [
      { id: "NCR-STR-042", defaultZone: "TOWER-A-L3", text: "CRITICAL NCR cube fail honeycomb defect at Tower A L3 hold 4.5 lakh" },
      { id: "NCR-STR-042", defaultZone: "TOWER-A-L3", text: "CRITICAL NCR cube fail honeycomb defect at Tower A L3 hold 4.5 lakh" },
      { id: "NCR-STR-042-RETRY", defaultZone: "tower-a-l3", text: "CRITICAL   NCR cube fail honeycomb defect at Tower A L3 hold 4.5 lakh" },
    ],
  });
  const matchingLiens = res.artifacts.ledgerSnapshot.activeLiens.filter((l) => l.holdId === "NCR-STR-042");
  const pass =
    res.autoInterventions.deduplicatedFieldEvents === 2 &&
    res.artifacts.parsedFieldUpdates.length === 1 &&
    matchingLiens.length === 1 &&
    res.artifacts.ledgerSnapshot.totalActiveLienInr === 450000;
  return {
    pass,
    detail: `dedupedFieldEvents=${res.autoInterventions.deduplicatedFieldEvents} | activeLiens=${res.artifacts.ledgerSnapshot.activeLiens.length} | totalLienInr=${res.artifacts.ledgerSnapshot.totalActiveLienInr}`,
  };
});

// P7.6: Multi-cause safety interlock partial unwind (uses siteGustSpeedMs!)
runCheck("P7.6", "Multi-Cause Safety Interlock Partial Unwind: Clearing 1 of 2 Crane Causes Stays Locked; Clearing All Unlocks", () => {
  const windFusionConflictSignals = [
    { signalId: "W-ANEM-1", zoneRef: "TOWER-A-CRANE", signalType: "ANEMOMETER_WIND", recordedAtIso: "2026-12-24T09:00:00Z", summary: "Cyclone gust 18 m/s", metrics: { windSpeedMs: 18 } },
    { signalId: "W-DPR-1", zoneRef: "TOWER-A-CRANE", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T09:05:00Z", summary: "Crane lifting rebar bundles", metrics: { workerCount: 6 } },
  ];

  const bothActive = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 18, siteLabel: "Tower A" },
    fusionSignals: windFusionConflictSignals,
  });

  const partialUnwind = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 8, siteLabel: "Tower A" },
    fusionSignals: windFusionConflictSignals,
  });

  const fullUnwind = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    windInput: { basicWindSpeedMs: 47, siteGustSpeedMs: 8, siteLabel: "Tower A" },
    fusionSignals: [
      { signalId: "W-ANEM-SAFE", zoneRef: "TOWER-A-CRANE", signalType: "ANEMOMETER_WIND", recordedAtIso: "2026-12-24T11:00:00Z", summary: "Calm 8 m/s", metrics: { windSpeedMs: 8 } },
    ],
  });

  const pass =
    bothActive.autoInterventions.craneAndHeightPtwLocked === true &&
    bothActive.autoInterventions.craneLockoutCauses.length === 2 &&
    partialUnwind.autoInterventions.craneAndHeightPtwLocked === true &&
    partialUnwind.autoInterventions.craneLockoutCauses.length === 1 &&
    fullUnwind.autoInterventions.craneAndHeightPtwLocked === false &&
    fullUnwind.autoInterventions.craneLockoutCauses.length === 0;

  return {
    pass,
    detail: `both=[${bothActive.autoInterventions.craneLockoutCauses.join(",")}] | partial=[${partialUnwind.autoInterventions.craneLockoutCauses.join(",")}] (locked=${partialUnwind.autoInterventions.craneAndHeightPtwLocked}) | full=[${fullUnwind.autoInterventions.craneLockoutCauses.join(",")}] (locked=${fullUnwind.autoInterventions.craneAndHeightPtwLocked})`,
  };
});

// P7.7: Signal Fusion coupling into Dynamic Ripple Hop 2
runCheck("P7.7", "Signal Fusion -> Dynamic Ripple Hop 2 Coupling: Conflict Hold & Selective CPM Slip Edges Propagate", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: [
      { signalId: "F-PLC-1", zoneRef: "Z-CORE", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T07:00:00Z", summary: "PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "F-DPR-1", zoneRef: "Z-CORE", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T07:30:00Z", summary: "DPR 45 cum + 4d slip", metrics: { claimedQtyCum: 45, slipDaysReported: 4, isStructural: true } },
    ],
    subcontractTasks: [
      { id: "C1", code: "C1", name: "Core Wall", zoneRef: "Z-CORE", durationDays: 5, predecessors: [], budgetInr: 1500000, actualCostInr: 500000, percentComplete: 30 },
      { id: "C2", code: "C2", name: "Deck Slab", zoneRef: "Z-DECK", durationDays: 6, predecessors: [{ predId: "C1", type: "FS", lagDays: 0 }], budgetInr: 2000000, actualCostInr: 0, percentComplete: 0 },
    ],
  });
  const hasConflictEdge = res.edges.some((e) => e.hop === 2 && e.code === "SIGNAL_FUSION_CONFLICT_HOLD");
  const hasSlipEdge = res.edges.some((e) => e.hop === 2 && e.code === "SIGNAL_FUSION_SCHEDULE_SLIP" && e.scheduleImpactDays === 4);
  const pass =
    res.autoInterventions.unresolvedFusionConflicts === 1 &&
    hasConflictEdge &&
    hasSlipEdge &&
    Boolean(res.artifacts.signalFusion);
  return {
    pass,
    detail: `unresolved=${res.autoInterventions.unresolvedFusionConflicts} | conflictEdge=${hasConflictEdge} | slipEdge=${hasSlipEdge}`,
  };
});

// P7.8: Portfolio duplicate-project guard (keeps highest entryCount)
runCheck("P7.8", "Portfolio Duplicate-Project Guard: Higher entryCount Retained with Zero Phantom Self-Ripples", () => {
  const member = { actorId: "c1", displayName: "Apex Infra", role: "CONTRACTOR", contactEmail: "apex@infra.in" };
  const mat = computePortfolioRippleMatrix([
    { projectId: "SITE-A", projectName: "Site A (Stale)", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("SITE-A", { entryCount: 2, liens: [{ source: "NCR", holdId: "H1", reason: "Hold", amountInr: 200000 }] }), members: [member] },
    { projectId: "SITE-A", projectName: "Site A (Fresh)", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("SITE-A", { entryCount: 9, liens: [{ source: "NCR", holdId: "H1", reason: "Hold", amountInr: 200000 }] }), members: [member] },
  ]);
  const pass =
    mat.totals.projectCount === 1 &&
    mat.projects[0].entryCount === 9 &&
    mat.projects[0].projectName === "Site A (Fresh)" &&
    mat.crossProjectRipples.length === 0;
  return {
    pass,
    detail: `projectCount=${mat.totals.projectCount} | keptEntryCount=${mat.projects[0]?.entryCount} | selfRipples=${mat.crossProjectRipples.length}`,
  };
});

// P7.9: 1-hop contagion damping, mutual A<->B termination & non-contagion role isolation
runCheck("P7.9", "Portfolio 1-Hop Damping & Role Isolation: A->B Never Infects C, LENDER_AUDITOR Isolated, Mutual A<->B Terminates", () => {
  const cX = { actorId: "cx", displayName: "Contractor X", role: "CONTRACTOR", contactEmail: "x@epc.in" };
  const cY = { actorId: "cy", displayName: "Contractor Y", role: "CONTRACTOR", contactEmail: "y@epc.in" };
  const lenderZ = { actorId: "lz", displayName: "Bank Auditor Z", role: "LENDER_AUDITOR", contactEmail: "audit@bank.in" };

  const chainRes = computePortfolioRippleMatrix([
    { projectId: "P-A", projectName: "Alpha", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("P-A", { liens: [{ source: "NCR", holdId: "L1", reason: "Cube", amountInr: 500000 }] }), members: [cX, lenderZ] },
    { projectId: "P-B", projectName: "Beta", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("P-B"), members: [cX, cY] },
    { projectId: "P-C", projectName: "Gamma", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("P-C"), members: [cY] },
    { projectId: "P-D", projectName: "Delta", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("P-D"), members: [lenderZ] },
  ]);

  const ab = chainRes.crossProjectRipples.filter((r) => r.sourceProjectId === "P-A" && r.targetProjectId === "P-B");
  const bc = chainRes.crossProjectRipples.filter((r) => r.targetProjectId === "P-C");
  const ad = chainRes.crossProjectRipples.filter((r) => r.targetProjectId === "P-D");

  const mutualRes = computePortfolioRippleMatrix([
    { projectId: "M-A", projectName: "Mutual A", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("M-A", { liens: [{ source: "NCR", holdId: "LA", reason: "Hold A", amountInr: 100000 }] }), members: [cX] },
    { projectId: "M-B", projectName: "Mutual B", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("M-B", { liens: [{ source: "NCR", holdId: "LB", reason: "Hold B", amountInr: 150000 }] }), members: [cX] },
  ]);

  const allDamped = [...chainRes.crossProjectRipples, ...mutualRes.crossProjectRipples].every(
    (r) => r.hopDepth === 1 && r.dampedNoRepropagation === true
  );
  const pass =
    ab.length === 1 &&
    bc.length === 0 &&
    ad.length === 0 &&
    mutualRes.crossProjectRipples.length === 2 &&
    allDamped;

  return {
    pass,
    detail: `A->B=${ab.length} | ->C=${bc.length} | ->D(lender)=${ad.length} | mutualA<->B=${mutualRes.crossProjectRipples.length} | all1HopDamped=${allDamped}`,
  };
});

// P7.10: Input-order permutation invariance
runCheck("P7.10", "Portfolio Permutation Invariance: Digest, Project Order & Ripple Order Identical Across Input Permutations", () => {
  const shared = { actorId: "s1", displayName: "Shared EPC", role: "CONTRACTOR", contactEmail: "shared@epc.in" };
  const pA = { projectId: "Z-ALPHA", projectName: "Alpha", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("Z-ALPHA", { chainValid: false }), members: [shared] };
  const pB = { projectId: "A-BETA", projectName: "Beta", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("A-BETA", { liens: [{ source: "NCR", holdId: "H-B", reason: "Hold", amountInr: 300000 }] }), members: [shared] };
  const pC = { projectId: "M-GAMMA", projectName: "Gamma", scaleTier: "MEGA_EPC", contractValueInr: 100000000, snapshot: makeSnapshot("M-GAMMA"), members: [shared] };

  const r1 = computePortfolioRippleMatrix([pA, pB, pC]);
  const r2 = computePortfolioRippleMatrix([pC, pA, pB]);
  const r3 = computePortfolioRippleMatrix([pB, pC, pA]);

  const sameDigest = r1.portfolioDigestSha256 === r2.portfolioDigestSha256 && r2.portfolioDigestSha256 === r3.portfolioDigestSha256;
  const projOrder1 = r1.projects.map((p) => p.projectId).join(",");
  const projOrder2 = r2.projects.map((p) => p.projectId).join(",");
  const projOrder3 = r3.projects.map((p) => p.projectId).join(",");
  const ripOrder1 = r1.crossProjectRipples.map((r) => r.rippleId).join(",");
  const ripOrder2 = r2.crossProjectRipples.map((r) => r.rippleId).join(",");
  const ripOrder3 = r3.crossProjectRipples.map((r) => r.rippleId).join(",");

  const pass =
    sameDigest &&
    projOrder1 === projOrder2 &&
    projOrder2 === projOrder3 &&
    ripOrder1 === ripOrder2 &&
    ripOrder2 === ripOrder3 &&
    r1.crossProjectRipples.length > 0;

  return {
    pass,
    detail: `sameDigest=${sameDigest} | projOrder=[${projOrder1}] | rippleCount=${r1.crossProjectRipples.length}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 7 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
