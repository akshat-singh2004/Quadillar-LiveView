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
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  mod._compile(out.outputText, filename);
};

const { evaluateDynamicRippleCascade } = require("@/lib/v2/dynamicRippleOrchestrator");
const { computeIs1200MbAndRaBill } = require("@/lib/v2/cpwdBillingEngine");
const { sha256Hex } = require("@/lib/v2/projectLedger");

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

function makeCleanPeer(projectId, projectName, member) {
  const bill = computeIs1200MbAndRaBill({
    raBillNumber: "RA-02-CLEAN",
    mbEntries: [
      { boqCode: "BOQ-DH-01", description: "Dharavi Station Slab", unit: "cum", nos: 200, previousBilledQty: 100, previousAmountInr: 1400000, contractQty: 2000, measurementMode: "INCREMENTAL", rateInr: 14000 },
    ],
  });
  const payloadSha256 = sha256Hex(bill);
  const prev = "0".repeat(64);
  const chainSha256 = sha256Hex({ projectId, seq: 1, entryType: "RA_BILL", prevChainSha256: prev, payloadSha256 });
  return {
    projectId,
    projectName,
    scaleTier: "MEGA_EPC",
    contractValueInr: 21000000000,
    members: [member],
    snapshot: {
      projectId,
      entryCount: 1,
      entries: [{
        entryId: `${projectId}-E1`, projectId, seq: 1, entryType: "RA_BILL",
        recordedAt: "2026-12-20T08:00:00.000Z", recordedByActorId: member.actorId, recordedByRole: member.role,
        prevChainSha256: prev, payloadSha256, chainSha256, payload: bill,
      }],
      activeLiens: [],
      totalActiveLienInr: 0,
      cumulativeBoqQty: { "BOQ-DH-01": 300 },
      latestRaBillNumber: "RA-02-CLEAN",
      chainVerification: { valid: true, checkedCount: 1, headSha256: chainSha256, brokenAtSeq: null },
      kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"] },
    },
  };
}

console.log("=== PHASE 2B: MM3-CBS-UGC-03 DYNAMIC 4-HOP MULTI-DOMAIN RIPPLE STORM ===\n");

const sharedVikram = { actorId: "act-vikram-jv", displayName: "Vikram Soni (Dogus-Soma JV)", role: "CONTRACTOR", contactEmail: "vikram.soni@dogussoma.in" };
const ugc04Peer = makeCleanPeer("mm3-cbs-ugc-04", "Aqua Line UGC-04 (Dharavi)", sharedVikram);
const rivalPeer = makeCleanPeer("rival-apex-line4", "Apex Infra Line 4", { actorId: "act-apex-mole", displayName: "Apex Infra JV", role: "CONTRACTOR", contactEmail: "bids@apexinfra.in" });

// Fire ONE massive dynamic multi-domain storm where contractor ALSO tries to omit Clause 42 & NCR holds from RA Bill #4!
const storm = evaluateDynamicRippleCascade({
  projectId: "mm3-cbs-ugc-03",
  projectName: "Aqua Line UGC-03 (Worli)",
  scaleTier: "MEGA_EPC",
  contractValueInr: 25578400000,
  originalDurationDays: 1095,
  actualOrForecastDurationDays: 1320,
  prolongationCostPerDayInr: 1200000,
  shiftDay: 410,
  members: [sharedVikram],
  portfolioPeers: [ugc04Peer, rivalPeer],
  fieldMessages: [
    { id: "VOICE-1", text: "Bhaiya Worli D-WALL-14 slab ke neeche se paani aa raha hai aur sariya ka jang dikh raha hai, teen peti rok lo contractor ka" },
    { id: "VOICE-2", text: "BMC wale aaye hain, bole Worli gate 3 ke upar logon ke chalne ka rasta banao, barish mein kichad bahut hai" },
    { id: "VOICE-3", text: "Worli D-WALL-14 excavation mein uncharted water main mila, RFI raise karo" },
    { id: "VOICE-4", text: "Subah se hawa bahut tez chal rahi hai, upar hook hil raha hai, operator load nahi utha sakta" },
  ],
  windInput: {
    siteLabel: "MM3-CBS-UGC-03 Worli Shaft",
    basicWindSpeedMs: 44,
    k4: 1.15,
    siteGustSpeedMs: 52,
    craneExposedAreaM2: 48,
    mastHeightM: 48,
    restoringMomentKnm: 4200,
  },
  molecularInput: {
    projectId: "mm3-cbs-ugc-03",
    raBillNo: "RA-04-UGC03",
    zoneId: "WORLI-D-WALL-14",
    bimGlobalId: "3vB2YO$r54$x1",
    recordedAtUtc: "2026-12-20T09:15:00.000Z",
    prevLedgerHash: "0".repeat(64),
    designVolumeM3: 480,
    gradeFckMpa: 50,
    stdDevS: 5.0,
    maxWcRatio: 0.40,
    cementFactorKgPerM3: 420,
    cementBaseRateInrPerMt: 7200,
    billedCementMt: 225,
    weighbridgeCementMt: 175,
    mixers: [
      { mixerId: "TM-01", volumeM3: 240, cementKg: 88000, waterKg: 42240 },
      { mixerId: "TM-02", volumeM3: 240, cementKg: 87000, waterKg: 40020 },
    ],
    probeCoreTempC: 76,
    probeSurfaceTempC: 48,
    probeMaturityCHrs: 820,
    requiredStripMaturityCHrs: 1450,
    nablCubesMpa: [41.2, 42.5, 43.0],
    lidarDeviationMm: 28,
    lidarToleranceMm: 12,
    windSpeedMs: 52,
    craneSailAreaM2: 48,
    craneDragCoeff: 1.6,
    craneWindLeverArmM: 48,
    craneLoadMomentKnm: 1950,
    craneResistingMomentKnm: 4200,
    bacInr: 25578400000,
    plannedValueInr: 450000000,
    actualCostInr: 510000000,
    priorVerifiedEvInr: 320000000,
    tranches: [
      { boqCode: "BOQ-DW-01", description: "M50 D-Wall Panel 14", bimGlobalIds: ["3vB2YO$r54$x1"], claimedInr: 45000000 },
    ],
  },
  reconciliationShards: {
    projectId: "mm3-cbs-ugc-03",
    weighbridgeRows: [{ id: "WB-01", netKg: 185000 }, { id: "WB-BAD-1", netKg: -450 }, { id: "WB-BAD-2", netKg: Number.NaN }],
    rebarBbsRows: [{ id: "BBS-DWP14", tiedKg: 140000, zone: "D-WALL-14" }],
    raBillRows: [{ id: "RA-04", billNumber: "RA-04-UGC03", claimedSteelKg: 190000, amountInr: 68000000, status: "APPROVED" }],
    qualityNcrRows: [{ id: "NCR-UGC03-14", gridLocation: "D-WALL-14", status: "OPEN", holdAmountInr: 4500000, measuredMpa: 42.2, targetMpa: 50 }],
    turnstileRows: [{ id: "TS-1", shiftDate: "2026-12-20", biometricHeadcount: 82 }],
    dprLaborRows: [{ id: "DPR-1", shiftDate: "2026-12-20", claimedHeadcount: 140 }],
    weatherRows: [{ id: "ANEM-WORLI-1", windSpeedMs: 52 }],
    permitRows: [
      { id: "PTW-CRANE-07", permitType: "HEAVY_CRANE_LIFT", status: "ACTIVE", assetCode: "TC-WORLI-01" },
      { id: "PTW-GANGPLANK-03", permitType: "WORK_AT_HEIGHT", status: "ACTIVE", assetCode: "TEMP-GANGPLANK-G3" },
    ],
  },
  clause42Items: [
    { material: "Fe550D Rebar (Worli D-Wall)", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 140, actualIssuedQty: 185, issueRateInr: 68000 },
  ],
  hindrances: [
    { id: "H-MONSOON", title: "Arabian Sea Monsoon Lockout", startDay: 400, endDay: 459, attribution: "FORCE_MAJEURE_EXCUSABLE", onCriticalPath: true },
    { id: "H-RFI-042", title: "RFI-UGC03-042 Utility Diversion", startDay: 440, endDay: 529, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true },
    { id: "H-INSOLV", title: "Subcontractor Insolvency", startDay: 500, endDay: 589, attribution: "CONTRACTOR_CULPABLE", onCriticalPath: true },
  ],
  escalation: {
    clause10CaItems: [{ material: "Fe550D Rebar", unit: "MT", quantity: 140, baseRateInr: 62000, baseIndex: 138.2, currentIndex: 151.4 }],
  },
  // HOSTILE SUBMISSION: Contractor submits RA Bill #4 with ZERO penal recovery & ZERO NCR hold!
  raBillInput: {
    raBillNumber: "RA-04-UGC03",
    mbEntries: [
      { boqCode: "BOQ-DW-01", description: "M50 Diaphragm Wall", unit: "cum", nos: 480, previousBilledQty: 2200, previousAmountInr: 31900000, contractQty: 2500, measurementMode: "INCREMENTAL", rateInr: 14500 },
      { boqCode: "BOQ-TBM-01", description: "Precast Tunnel Ring M60", unit: "nos", nos: 25, previousBilledQty: 100, previousAmountInr: 18500000, contractQty: 1200, measurementMode: "INCREMENTAL", rateInr: 185000 },
    ],
    extraItems: [
      { code: "VO-TEMP-04", description: "Worli Gate-3 Overhead Pedestrian Gangplank", unit: "LS", rateInr: 1850000, previousQty: 0, currentQty: 1, status: "PENDING_TS" },
      { code: "VO-UTIL-01", description: "BMC Cast-Iron Water Main Diversion", unit: "LS", rateInr: 950000, previousQty: 0, currentQty: 1, tsRef: "MMRCL-TS-042", status: "APPROVED" },
    ],
    materialPenalRecoveryInr: 0, // Intentionally omitted by contractor!
    ncrHoldNetInr: 0,            // Intentionally omitted by contractor!
  },
});

runCheck("P2B.1", "Hop 1: Molecular Governor 4-Loop Lockout + BIM RED + PTW Suspensions", () => {
  const m = storm.artifacts.molecular;
  const loops = new Set(m.violations.map((v) => v.loop));
  return {
    pass: loops.size === 4 && m.bimStatusMap["3vB2YO$r54$x1"] === "RED" && storm.autoInterventions.craneAndHeightPtwLocked && storm.autoInterventions.strippingPtwLocked,
    detail: `loops=${loops.size}/4 | violations=${m.violations.length} | craneLock=${storm.autoInterventions.craneAndHeightPtwLocked} | stripLock=${storm.autoInterventions.strippingPtwLocked}`,
  };
});

runCheck("P2B.2", "Hop 1: Cross-Agent Reconciliation Grid (All 4 Tallies + Dirty Row Quarantine)", () => {
  const rec = storm.artifacts.reconciliation;
  const codes = new Set(rec.variances.map((v) => v.code));
  const pass =
    codes.has("STEEL_CLAUSE42_MISMATCH") &&
    codes.has("QUALITY_HOLD_PAYOUT_CONFLICT") &&
    codes.has("LABOR_GHOST_HEADCOUNT_GAP") &&
    codes.has("WIND_SAFETY_INTERLOCK_BREACH") &&
    rec.quarantinedRecords.length >= 2;
  return {
    pass,
    detail: `variances=[${Array.from(codes).join(", ")}] | quarantined=${rec.quarantinedRecords.length} | status=${rec.status}`,
  };
});

runCheck("P2B.3", "Hop 2: Dynamic Out-of-Scope Field Notes -> Auto BCF 3.0 + Auto RFI Hindrance", () => {
  const pass =
    storm.autoInterventions.autoGeneratedBcfTopics === 2 &&
    storm.autoInterventions.synthesizedHindrances.length >= 1;
  return {
    pass,
    detail: `bcfTopics=${storm.autoInterventions.autoGeneratedBcfTopics} | autoSynthesizedHindrances=${storm.autoInterventions.synthesizedHindrances.map((h) => h.id).join(", ")}`,
  };
});

runCheck("P2B.4", "Hop 2->3: ZERO-MISS Interception of Omitted Clause 42 Recovery & Omitted NCR Liens", () => {
  const bill = storm.artifacts.raBill;
  const c42 = storm.artifacts.clause42;
  // Contractor submitted 0 penal and 0 hold -> Orchestrator MUST enforce Clause 42 (₹51,68,000) + NCR (₹45L + ₹3L teen peti = ₹48L)!
  const pass =
    bill.summary.deductions.materialPenalRecoveryInr === c42.totals.totalCommercialRecoveryInr &&
    c42.totals.totalCommercialRecoveryInr > 0 &&
    bill.summary.deductions.ncrEscrowHoldInr === 4800000 &&
    bill.summary.excludedExtraItemsInr === 1850000 &&
    bill.summary.approvedExtraItemsInr === 950000 &&
    bill.auditFlags.some((f) => f.code === "BOQ_QUANTITY_OVERRUN");
  return {
    pass,
    detail: `autoEnforcedClause42=₹${bill.summary.deductions.materialPenalRecoveryInr} | autoEnforcedLiens=₹${bill.summary.deductions.ncrEscrowHoldInr} | excludedGangplank=₹${bill.summary.excludedExtraItemsInr} | netRTGS=₹${bill.summary.netPayableRtgsInr}`,
  };
});

runCheck("P2B.5", "Hop 3: Defense Gate V2 Reflects Liens + BOQ Overrun + Excluded VO", () => {
  const dg = storm.artifacts.defenseGate;
  return {
    pass: dg.chainValid && dg.defenseScore < 100 && dg.releaseDecision === "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION" && dg.totalActiveLienInr === 4800000 && dg.boqOverrunCount >= 1,
    detail: `score=${dg.defenseScore}/100 | decision=${dg.releaseDecision} | liens=₹${dg.totalActiveLienInr} | overruns=${dg.boqOverrunCount}`,
  };
});

runCheck("P2B.6", "Hop 3->4: Historical ₹1 DB Splice -> HARD_FREEZE + Cross-Site Contagion (Zero Rival Leak)", () => {
  const tampered = evaluateDynamicRippleCascade({
    projectId: "mm3-cbs-ugc-03",
    projectName: "Aqua Line UGC-03 (Worli)",
    contractValueInr: 25578400000,
    originalDurationDays: 1095,
    actualOrForecastDurationDays: 1320,
    members: [sharedVikram],
    portfolioPeers: [ugc04Peer, rivalPeer],
    clause42Items: [{ material: "Fe550D Rebar", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 140, actualIssuedQty: 185, issueRateInr: 68000 }],
    existingLiens: [{ source: "NCR_ESCROW_GATE", holdId: "NCR-UGC03-14", reason: "IS 456 Fail", amountInr: 4500000 }],
    raBillInput: {
      raBillNumber: "RA-04-UGC03",
      mbEntries: [{ boqCode: "BOQ-DW-01", description: "M50 D-Wall", unit: "cum", nos: 480, previousBilledQty: 2200, previousAmountInr: 31900000, contractQty: 2500, measurementMode: "INCREMENTAL", rateInr: 14500 }],
      extraItems: [{ code: "VO-TEMP-04", description: "Gangplank", unit: "LS", rateInr: 1850000, previousQty: 0, currentQty: 1, status: "PENDING_TS" }],
    },
    simulateTamperAtSeq: 1,
  });

  const dg = tampered.artifacts.defenseGate;
  const toUgc04 = tampered.artifacts.portfolio.crossProjectRipples.filter((r) => r.sourceProjectId === "mm3-cbs-ugc-03" && r.targetProjectId === "mm3-cbs-ugc-04");
  const toRival = tampered.artifacts.portfolio.crossProjectRipples.filter((r) => r.targetProjectId === "rival-apex-line4" || r.sourceProjectId === "rival-apex-line4");
  const codes = new Set(toUgc04.map((r) => r.code));

  return {
    pass:
      !dg.chainValid &&
      dg.releaseDecision === "HARD_FREEZE_TAMPER_OR_HOLD" &&
      codes.has("CROSS_SITE_TAMPER_CONTAGION") &&
      codes.has("SHARED_CONTRACTOR_LIEN_CONTAGION") &&
      codes.has("SHARED_CONTRACTOR_BOQ_DRIFT") &&
      toRival.length === 0,
    detail: `chainValid=${dg.chainValid} | decision=${dg.releaseDecision} | UGC03->UGC04=[${Array.from(codes).join(", ")}] | rivalLeaks=${toRival.length}`,
  };
});

runCheck("P2B.7", "Dynamic Causal Trace Completeness (All 4 Hops + Canonical SHA-256 Digest)", () => {
  const hops = new Set(storm.edges.map((e) => e.hop));
  return {
    pass: hops.has(1) && hops.has(2) && hops.has(3) && hops.has(4) && storm.domainsImpacted.length >= 7 && storm.cascadeSha256.length === 64,
    detail: `hops=[${Array.from(hops).sort().join(",")}] | edges=${storm.edges.length} | domainsImpacted=${storm.domainsImpacted.length} | sha=${storm.cascadeSha256.slice(0, 14)}...`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 2B DYNAMIC RIPPLE STORM SCORE: ${passed}/${results.length} PASSED ===`);
if (passed !== results.length) process.exit(1);
