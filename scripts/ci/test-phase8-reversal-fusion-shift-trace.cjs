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
  deriveShiftBucketKey,
  computeEffectiveReversedSignalIds,
  evaluateZoneFusion,
  evaluateFieldSignalFusion,
} = require("@/lib/v2/signalFusionEngine");
const { evaluateDynamicRippleCascade } = require("@/lib/v2/dynamicRippleOrchestrator");
const { buildSandboxRippleCascadeData } = require("@/lib/sandbox/serverEngines");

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

console.log("=== PHASE 8: REVERSAL-TO-FUSION REVERSE-RIPPLE, SHIFT POUR ISOLATION & LIVE CAUSAL TRACE (10 CHECKS) ===\n");

const baseTasks = [
  { id: "S1", code: "S1", name: "Core Wall Pour", zoneRef: "Z-CORE-01", subcontractorName: "Civil EPC", trade: "RCC", durationDays: 5, predecessors: [], budgetInr: 1200000, actualCostInr: 400000, percentComplete: 40 },
  { id: "S2", code: "S2", name: "Post-Tension Deck", zoneRef: "Z-DECK-01", subcontractorName: "PT Systems", trade: "PT", durationDays: 6, predecessors: [{ predId: "S1", type: "FS", lagDays: 0 }], budgetInr: 1600000, actualCostInr: 0, percentComplete: 0 },
  { id: "S3", code: "S3", name: "External Landscape", zoneRef: "Z-EXT-01", subcontractorName: "GreenScape", trade: "External", durationDays: 4, predecessors: [], budgetInr: 400000, actualCostInr: 0, percentComplete: 0 },
];

const certifiedSignals = [
  { signalId: "PLC-CORE-1", zoneRef: "Z-CORE-01", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T05:00:00Z", summary: "PLC 30 cum M50", metrics: { volumeCum: 30, isStructural: true } },
  { signalId: "DPR-CORE-1", zoneRef: "Z-CORE-01", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T05:30:00Z", summary: "DPR 46 cum + 4d slip", metrics: { claimedQtyCum: 46, slipDaysReported: 4, isStructural: true } },
  { signalId: "CERT-CORE-1", zoneRef: "Z-CORE-01", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T09:00:00Z", actorRole: "SEOR", summary: "SEOR verified challan & cleared slip", metrics: { isStructural: true, nablCubeRef: "NABL-8801", slipCleared: true } },
];

// P8.1: Reversing a mistaken SEOR certification restores open question, re-locks payment & re-propagates CPM slip
runCheck("P8.1", "Reversal-to-Fusion Reverse-Ripple: Reversing SEOR Cert Restores Conflict, Locks Payment & Re-Applies +4d CPM Slip", () => {
  const before = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: certifiedSignals,
    scheduleTasks: baseTasks,
  });

  const afterReverse = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: certifiedSignals,
    scheduleTasks: baseTasks,
    reversalEvents: [
      { eventId: "REV-1", targetSignalId: "CERT-CORE-1", action: "REVERSAL", recordedAtIso: "2026-12-24T11:00:00Z", reasonCode: "WRONG_ZONE_CERT" },
    ],
  });

  const zBefore = before.zones[0];
  const zAfter = afterReverse.zones[0];
  const affectedAfter = afterReverse.replan?.affectedSubcontracts.map((r) => r.taskId) || [];
  const untouchedAfter = afterReverse.replan?.unaffectedSubcontracts.map((r) => r.taskId) || [];

  const pass =
    zBefore.tier === "ENGINEER_CERTIFIED" &&
    zBefore.paymentEligible === true &&
    before.replan?.projectSlipDays === 0 &&
    zAfter.reversedSignalCount === 1 &&
    zAfter.tier === "CONFLICT_PENDING_QUESTION" &&
    zAfter.paymentEligible === false &&
    zAfter.openQuestion?.discrepancyCode === "PLC_VS_DPR_VOLUME_GAP" &&
    zAfter.inferredSlipDays === 4 &&
    afterReverse.replan?.projectSlipDays === 4 &&
    affectedAfter.includes("S1") &&
    affectedAfter.includes("S2") &&
    untouchedAfter.includes("S3");

  return {
    pass,
    detail: `before=${zBefore.tier}(slip=${before.replan?.projectSlipDays}d) -> reversed=${zAfter.tier}(pay=${zAfter.paymentEligible},slip=+${afterReverse.replan?.projectSlipDays}d,affected=[${affectedAfter.join(",")}])`,
  };
});

// P8.2: Reinstating a mistaken reversal restores ENGINEER_CERTIFIED & unwinds selective CPM slip back to 0d
runCheck("P8.2", "Mistaken Reversal Reinstatement: REINSTATE Restores Certification, Clears Question & Unwinds CPM Slip to 0d", () => {
  const reinstated = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: certifiedSignals,
    scheduleTasks: baseTasks,
    reversalEvents: [
      { eventId: "REV-1", targetSignalId: "CERT-CORE-1", action: "REVERSAL", recordedAtIso: "2026-12-24T11:00:00Z" },
      { eventId: "REIN-1", targetSignalId: "CERT-CORE-1", action: "REINSTATE", recordedAtIso: "2026-12-24T12:00:00Z" },
    ],
  });
  const z = reinstated.zones[0];
  const pass =
    z.reversedSignalCount === 0 &&
    z.tier === "ENGINEER_CERTIFIED" &&
    z.paymentEligible === true &&
    z.openQuestion === null &&
    z.inferredSlipDays === 0 &&
    reinstated.replan?.projectSlipDays === 0;
  return {
    pass,
    detail: `tier=${z.tier} | reversedCount=${z.reversedSignalCount} | openQ=${z.openQuestion ? "open" : "none"} | slip=${reinstated.replan?.projectSlipDays}d`,
  };
});

// P8.3: Out-of-order reversal/reinstate event stream evaluates chronologically + ignores orphan IDs
runCheck("P8.3", "Chronological Reversal Order Invariance & Orphan-ID Safety", () => {
  const eventsShuffled = [
    { eventId: "E3", targetSignalId: "CERT-CORE-1", action: "REVERSAL", recordedAtIso: "2026-12-24T15:00:00Z" },
    { eventId: "E1", targetSignalId: "CERT-CORE-1", action: "REVERSAL", recordedAtIso: "2026-12-24T11:00:00Z" },
    { eventId: "E2", targetSignalId: "CERT-CORE-1", action: "REINSTATE", recordedAtIso: "2026-12-24T13:00:00Z" },
    { eventId: "E-ORPHAN", targetSignalId: "NON-EXISTENT-SIG", action: "REVERSAL", recordedAtIso: "2026-12-24T16:00:00Z" },
  ];
  const setA = computeEffectiveReversedSignalIds(eventsShuffled);
  const setB = computeEffectiveReversedSignalIds([...eventsShuffled].reverse());
  const assessed = evaluateZoneFusion({
    zoneRef: "Z-CORE-01",
    signals: certifiedSignals,
    reversalEvents: eventsShuffled,
  });
  const pass =
    setA.has("CERT-CORE-1") &&
    setB.has("CERT-CORE-1") &&
    assessed.reversedSignalCount === 1 &&
    assessed.tier === "CONFLICT_PENDING_QUESTION";
  return {
    pass,
    detail: `chronologicalFinalReversed=${setA.has("CERT-CORE-1")} | shuffledEqual=${setA.size === setB.size} | matchedReversed=${assessed.reversedSignalCount}`,
  };
});

// P8.4: Shift-Boundary Pour Isolation catches Day-2 short-pour theft hidden by Day-1 clean volume dilution
runCheck("P8.4", "Shift-Boundary Pour Isolation (Anti-Dilution): Day-1 Clean 100v100 Never Hides Day-2 10v15 (50% Gap)", () => {
  const assessed = evaluateZoneFusion({
    zoneRef: "TOWER-B-L6-SLAB",
    signals: [
      // Day 1 (2026-12-23 IST): 100 cum PLC vs 100 cum DPR (clean)
      { signalId: "D1-PLC", zoneRef: "TOWER-B-L6-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-23T06:00:00Z", summary: "Day 1 PLC 100 cum", metrics: { volumeCum: 100, isStructural: true } },
      { signalId: "D1-DPR", zoneRef: "TOWER-B-L6-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-23T08:00:00Z", summary: "Day 1 DPR 100 cum", metrics: { claimedQtyCum: 100, isStructural: true } },
      // Day 2 (2026-12-24 IST): 10 cum PLC vs 15 cum DPR (50% gap! Naive sum 110 vs 115 = 4.5% would miss it)
      { signalId: "D2-PLC", zoneRef: "TOWER-B-L6-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T06:00:00Z", summary: "Day 2 PLC 10 cum", metrics: { volumeCum: 10, isStructural: true } },
      { signalId: "D2-DPR", zoneRef: "TOWER-B-L6-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T08:00:00Z", summary: "Day 2 DPR 15 cum", metrics: { claimedQtyCum: 15, isStructural: true } },
    ],
  });
  const pass =
    assessed.tier === "CONFLICT_PENDING_QUESTION" &&
    assessed.openQuestion?.discrepancyCode === "PLC_VS_DPR_VOLUME_GAP" &&
    assessed.openQuestion?.variancePct === 50 &&
    assessed.isolatedShiftConflictKey === "2026-12-24" &&
    assessed.shiftBucketsEvaluated.length === 2;
  return {
    pass,
    detail: `tier=${assessed.tier} | variance=${assessed.openQuestion?.variancePct}% | conflictShift=${assessed.isolatedShiftConflictKey} | buckets=[${assessed.shiftBucketsEvaluated.join(",")}]`,
  };
});

// P8.5: Cross-Day Bleed Guard (Day-1 PLC cannot silently corroborate Day-2 DPR with zero Day-2 PLC)
runCheck("P8.5", "Cross-Day Bleed Guard: Day-1 PLC (40 cum) Cannot Falsely Corroborate Day-2 DPR (40 cum, 0 PLC)", () => {
  const assessed = evaluateZoneFusion({
    zoneRef: "TOWER-B-L7-SLAB",
    signals: [
      { signalId: "D1-PLC", zoneRef: "TOWER-B-L7-SLAB", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-23T07:00:00Z", summary: "Day 1 PLC 40 cum", metrics: { volumeCum: 40, isStructural: true } },
      { signalId: "D2-DPR", zoneRef: "TOWER-B-L7-SLAB", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T07:00:00Z", summary: "Day 2 DPR 40 cum", metrics: { claimedQtyCum: 40, isStructural: true } },
    ],
  });
  const pass =
    assessed.tier === "CONFLICT_PENDING_QUESTION" &&
    assessed.openQuestion?.discrepancyCode === "PLC_VS_DPR_VOLUME_GAP" &&
    assessed.openQuestion?.variancePct === 100 &&
    assessed.isolatedShiftConflictKey === "2026-12-24";
  return {
    pass,
    detail: `tier=${assessed.tier} | variance=${assessed.openQuestion?.variancePct}% | conflictShift=${assessed.isolatedShiftConflictKey}`,
  };
});

// P8.6: Explicit shiftKey Day vs Night isolation + IST UTC+05:30 midnight boundary
runCheck("P8.6", "Explicit Shift-Key Day/Night Isolation & IST UTC+05:30 Midnight Rollover", () => {
  const istRolloverKey = deriveShiftBucketKey("2026-12-23T18:45:00Z"); // 00:15 IST on 2026-12-24
  const assessed = evaluateZoneFusion({
    zoneRef: "TOWER-C-RAFT",
    signals: [
      { signalId: "DAY-PLC", zoneRef: "TOWER-C-RAFT", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T06:00:00Z", shiftKey: "2026-12-24-DAY", summary: "Day PLC 30 cum", metrics: { volumeCum: 30, isStructural: true } },
      { signalId: "DAY-DPR", zoneRef: "TOWER-C-RAFT", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T10:00:00Z", shiftKey: "2026-12-24-DAY", summary: "Day DPR 30 cum", metrics: { claimedQtyCum: 30, isStructural: true } },
      { signalId: "NGT-PLC", zoneRef: "TOWER-C-RAFT", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T15:00:00Z", shiftKey: "2026-12-24-NIGHT", summary: "Night PLC 12 cum", metrics: { volumeCum: 12, isStructural: true } },
      { signalId: "NGT-DPR", zoneRef: "TOWER-C-RAFT", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T17:00:00Z", shiftKey: "2026-12-24-NIGHT", summary: "Night DPR 20 cum", metrics: { claimedQtyCum: 20, isStructural: true } },
    ],
  });
  const pass =
    istRolloverKey === "2026-12-24" &&
    assessed.tier === "CONFLICT_PENDING_QUESTION" &&
    assessed.isolatedShiftConflictKey === "2026-12-24-NIGHT" &&
    assessed.shiftBucketsEvaluated.includes("2026-12-24-DAY") &&
    assessed.shiftBucketsEvaluated.includes("2026-12-24-NIGHT");
  return {
    pass,
    detail: `istRollover=${istRolloverKey} | conflictShift=${assessed.isolatedShiftConflictKey} | buckets=[${assessed.shiftBucketsEvaluated.join(",")}]`,
  };
});

// P8.7: Dynamic Ripple Orchestrator coupled with fusionReversalEvents restores Hop-2 conflict & slip edges
runCheck("P8.7", "Dynamic Ripple Hop-2 Coupling with Fusion Reversals: Restores Conflict Hold & +4d Schedule Slip Edges", () => {
  const res = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    contractValueInr: 120000000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 365,
    fusionSignals: certifiedSignals,
    fusionReversalEvents: [
      { eventId: "REV-DRO-1", targetSignalId: "CERT-CORE-1", action: "REVERSAL", recordedAtIso: "2026-12-24T12:00:00Z" },
    ],
    subcontractTasks: baseTasks,
  });
  const hasConflictEdge = res.edges.some((e) => e.hop === 2 && e.code === "SIGNAL_FUSION_CONFLICT_HOLD");
  const hasSlipEdge = res.edges.some((e) => e.hop === 2 && e.code === "SIGNAL_FUSION_SCHEDULE_SLIP" && e.scheduleImpactDays === 4);
  const pass =
    res.autoInterventions.unresolvedFusionConflicts === 1 &&
    hasConflictEdge &&
    hasSlipEdge;
  return {
    pass,
    detail: `unresolved=${res.autoInterventions.unresolvedFusionConflicts} | conflictEdge=${hasConflictEdge} | slipEdge=${hasSlipEdge}`,
  };
});

// P8.8: /api/v2/ripple-cascade GET/POST fail-closed 401 + sandbox 4-hop multi-cause showcase
runCheck("P8.8", "/api/v2/ripple-cascade Fail-Closed 401 Guard & Deterministic Sandbox 4-Hop Multi-Cause Showcase", () => {
  const routeSrc = fs.readFileSync(path.join(ROOT, "app/api/v2/ripple-cascade/route.ts"), "utf8");
  const hasGet = /export\s+async\s+function\s+GET/.test(routeSrc);
  const hasPost = /export\s+async\s+function\s+POST/.test(routeSrc);
  const hasSandboxGate = routeSrc.includes("isServerSandboxMode()") && routeSrc.includes("buildSandboxRippleCascadeResponse()");
  const failClosed401Count = (routeSrc.match(/status:\s*401/g) || []).length;

  const sbxCascade = buildSandboxRippleCascadeData();
  const hops = Array.from(new Set(sbxCascade.edges.map((e) => e.hop))).sort();
  const pass =
    hasGet &&
    hasPost &&
    hasSandboxGate &&
    failClosed401Count >= 2 &&
    sbxCascade.hopsExecuted === 4 &&
    sbxCascade.autoInterventions.craneAndHeightPtwLocked === true &&
    sbxCascade.autoInterventions.craneLockoutCauses.length === 2 &&
    sbxCascade.autoInterventions.deduplicatedFieldEvents === 1 &&
    sbxCascade.autoInterventions.unresolvedFusionConflicts >= 2 &&
    hops.includes(1) &&
    hops.includes(2) &&
    hops.includes(4);

  return {
    pass,
    detail: `GET=${hasGet} POST=${hasPost} 401Guards=${failClosed401Count} | sbxHops=[${hops.join(",")}] craneCauses=${sbxCascade.autoInterventions.craneLockoutCauses.length} dedup=${sbxCascade.autoInterventions.deduplicatedFieldEvents}`,
  };
});

// P8.9: Live /api/v2/signal-fusion & /api/v2/ripple-cascade routes filter reversed ledger entries
runCheck("P8.9", "Live API Reversal Hygiene: signal-fusion & ripple-cascade Exclude Reversed Entries via computeEffectiveReversedEntryIds", () => {
  const sfRoute = fs.readFileSync(path.join(ROOT, "app/api/v2/signal-fusion/route.ts"), "utf8");
  const rcRoute = fs.readFileSync(path.join(ROOT, "app/api/v2/ripple-cascade/route.ts"), "utf8");
  const sfUses = sfRoute.includes("computeEffectiveReversedEntryIds") && sfRoute.includes("reversedEntryIds.has(e.entryId)");
  const bridgeSrc = fs.readFileSync(path.join(ROOT, "lib/v2/liveInterlockBridge.ts"), "utf8");
  const rcUses =
    (rcRoute.includes("computeEffectiveReversedEntryIds") && rcRoute.includes("reversedEntryIds.has(e.entryId)")) ||
    (rcRoute.includes("evaluateLiveProjectInterlocks") &&
      bridgeSrc.includes("computeEffectiveReversedEntryIds") &&
      bridgeSrc.includes("reversedEntryIds.has(e.entryId)"));
  const pass = sfUses && rcUses;
  return {
    pass,
    detail: `signalFusionFiltered=${sfUses} | rippleCascadeFiltered=${rcUses}`,
  };
});

// P8.10: War Room & Console Multi-Cause Lockout Visualizer mounted with live-push autoFetch
runCheck("P8.10", "War Room & Console Visualizer Wiring: Multi-Cause Lockout Badges, Hop Counters & autoFetch Live Sync", () => {
  const strip = fs.readFileSync(path.join(ROOT, "components/v2/CausalRippleStrip.tsx"), "utf8");
  const wr = fs.readFileSync(path.join(ROOT, "app/executive/war-room/page.tsx"), "utf8");
  const con = fs.readFileSync(path.join(ROOT, "app/console/page.tsx"), "utf8");
  const stripReady =
    strip.includes("/api/v2/ripple-cascade") &&
    strip.includes("craneLockoutCauses") &&
    strip.includes("strippingLockoutCauses") &&
    strip.includes("unresolvedFusionConflicts") &&
    strip.includes("deduplicatedFieldEvents");
  const wrWired = wr.includes("<CausalRippleStrip") && wr.includes("autoFetch") && wr.includes("refreshKey={liveSync.pulseCount}");
  const conWired = con.includes("<CausalRippleStrip") && con.includes("autoFetch") && con.includes("refreshKey={liveSync.pulseCount}");
  const pass = stripReady && wrWired && conWired;
  return {
    pass,
    detail: `stripVisualizer=${stripReady} | warRoomAutoFetch=${wrWired} | consoleAutoFetch=${conWired}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 8 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) {
  process.exit(1);
}
