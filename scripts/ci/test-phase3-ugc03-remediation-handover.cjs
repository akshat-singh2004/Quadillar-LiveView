/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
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
const { buildBsa63DossierZip } = require("@/lib/v2/dossierBundleEngine");
const { computeIs1200MbAndRaBill } = require("@/lib/v2/cpwdBillingEngine");
const { sha256Hex } = require("@/lib/v2/projectLedger");
const { sha256Canonical } = require("@/lib/v2/safeIngestion");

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

// Extract ZIP entries (stored or deflated) to verify every statutory file inside BSA-63 archive
function unzipEntries(buf) {
  const out = {};
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);
    out[name] = method === 8 ? zlib.inflateRawSync(compData) : compData;
    offset = dataStart + compSize;
  }
  return out;
}

console.log("=== PHASE 3: MM3-CBS-UGC-03 REMEDIATION, LIEN RELEASE, STATUTORY EXPORTS & FINAL HANDOVER ===\n");

const sharedVikram = { actorId: "act-vikram-jv", displayName: "Vikram Soni (Dogus-Soma JV)", role: "CONTRACTOR", contactEmail: "vikram.soni@dogussoma.in" };
const cleanBillUgc04 = computeIs1200MbAndRaBill({
  raBillNumber: "RA-03-UGC04",
  mbEntries: [{ boqCode: "BOQ-DH-01", description: "Dharavi Station Slab", unit: "cum", nos: 200, previousBilledQty: 100, previousAmountInr: 1400000, contractQty: 2000, measurementMode: "INCREMENTAL", rateInr: 14000 }],
});
const ugc04Chain = sha256Hex({ projectId: "mm3-cbs-ugc-04", seq: 1, entryType: "RA_BILL", prevChainSha256: "0".repeat(64), payloadSha256: sha256Hex(cleanBillUgc04) });
const ugc04Peer = {
  projectId: "mm3-cbs-ugc-04",
  projectName: "Aqua Line UGC-04 (Dharavi)",
  scaleTier: "MEGA_EPC",
  contractValueInr: 21000000000,
  members: [sharedVikram],
  snapshot: {
    projectId: "mm3-cbs-ugc-04",
    entryCount: 1,
    entries: [{ entryId: "ugc04-E1", projectId: "mm3-cbs-ugc-04", seq: 1, entryType: "RA_BILL", recordedAt: "2026-12-22T10:00:00.000Z", recordedByActorId: sharedVikram.actorId, recordedByRole: "CONTRACTOR", prevChainSha256: "0".repeat(64), payloadSha256: sha256Hex(cleanBillUgc04), chainSha256: ugc04Chain, payload: cleanBillUgc04 }],
    activeLiens: [],
    totalActiveLienInr: 0,
    cumulativeBoqQty: { "BOQ-DH-01": 300 },
    latestRaBillNumber: "RA-03-UGC04",
    chainVerification: { valid: true, checkedCount: 1, headSha256: ugc04Chain, brokenAtSeq: null },
    kpiSnapshot: { causalityInterlockActive: true, cumulativeBillingDriftPct: 0, chainCoveragePct: 100, statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"] },
  },
};

// Post-Remediation Final Handover State (Phase 2B Commissioning — Worli to Cuffe Parade Operational)
const handover = evaluateDynamicRippleCascade({
  projectId: "mm3-cbs-ugc-03",
  projectName: "Aqua Line UGC-03 (Worli - Commissioned)",
  scaleTier: "MEGA_EPC",
  contractValueInr: 25578400000,
  originalDurationDays: 1095,
  actualOrForecastDurationDays: 1225,
  members: [sharedVikram],
  portfolioPeers: [ugc04Peer],
  fieldMessages: [
    { id: "VOICE-HANDOVER-1", text: "Acharya Atre & Worli station slab L2 final punch list cleared, 320 cum finishes verified, crew 36" },
  ],
  windInput: {
    siteLabel: "MM3-CBS-UGC-03 Worli Shaft",
    basicWindSpeedMs: 44,
    k4: 1.0,
    siteGustSpeedMs: 8.2, // Clear post-monsoon weather
    craneExposedAreaM2: 32,
    mastHeightM: 32,
    restoringMomentKnm: 4200,
  },
  molecularInput: {
    projectId: "mm3-cbs-ugc-03",
    raBillNo: "RA-05-FINAL-UGC03",
    zoneId: "WORLI-D-WALL-14",
    bimGlobalId: "3vB2YO$r54$x1",
    recordedAtUtc: "2026-12-23T06:30:00.000Z",
    prevLedgerHash: "0".repeat(64),
    designVolumeM3: 480,
    gradeFckMpa: 50,
    stdDevS: 5.0,
    maxWcRatio: 0.40,
    cementFactorKgPerM3: 420,
    cementBaseRateInrPerMt: 7200,
    billedCementMt: 202,
    weighbridgeCementMt: 202,
    mixers: [
      { mixerId: "TM-01", volumeM3: 240, cementKg: 101000, waterKg: 38380 }, // w/c = 0.38 <= 0.40
      { mixerId: "TM-02", volumeM3: 240, cementKg: 101000, waterKg: 38380 },
    ],
    probeCoreTempC: 52,
    probeSurfaceTempC: 40, // 12C <= 20C
    probeMaturityCHrs: 1620, // >= 1450
    requiredStripMaturityCHrs: 1450,
    nablCubesMpa: [56.2, 57.1, 55.8], // Passes IS 456 M50 (mean 56.37 >= 54.12)
    lidarDeviationMm: 6,
    lidarToleranceMm: 12,
    windSpeedMs: 8.2,
    craneSailAreaM2: 32,
    craneDragCoeff: 1.6,
    craneWindLeverArmM: 32,
    craneLoadMomentKnm: 1400,
    craneResistingMomentKnm: 4200,
    bacInr: 25578400000,
    plannedValueInr: 550000000,
    actualCostInr: 540000000,
    priorVerifiedEvInr: 450000000,
    tranches: [
      { boqCode: "BOQ-DW-01", description: "M50 D-Wall Remediated & Certified", bimGlobalIds: ["3vB2YO$r54$x1"], claimedInr: 45000000 },
    ],
  },
  reconciliationShards: {
    projectId: "mm3-cbs-ugc-03",
    weighbridgeRows: [{ id: "WB-FINAL-01", netKg: 141000 }],
    rebarBbsRows: [{ id: "BBS-FINAL-01", tiedKg: 140000, zone: "D-WALL-14" }], // +0.71% within +/-3% CPWD tolerance
    raBillRows: [{ id: "RA-05", billNumber: "RA-05-FINAL-UGC03", claimedSteelKg: 140000, amountInr: 52000000, status: "APPROVED" }],
    qualityNcrRows: [{ id: "NCR-UGC03-14", gridLocation: "D-WALL-14", status: "CLOSED", holdAmountInr: 0, measuredMpa: 56.4, targetMpa: 50 }],
    turnstileRows: [{ id: "TS-FINAL", shiftDate: "2026-12-23", biometricHeadcount: 36 }],
    dprLaborRows: [{ id: "DPR-FINAL", shiftDate: "2026-12-23", claimedHeadcount: 36 }],
    weatherRows: [{ id: "ANEM-WORLI-FINAL", windSpeedMs: 8.2 }],
    permitRows: [{ id: "PTW-CRANE-FINAL", permitType: "HEAVY_CRANE_LIFT", status: "ACTIVE", assetCode: "TC-WORLI-01" }],
  },
  clause42Items: [
    { material: "Fe550D Rebar (Settled)", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 140, actualIssuedQty: 141, issueRateInr: 68000 },
  ],
  // Final Bill: Regularized BOQ + Dual-Approved Temp Gangplank VO + Verified SEOR Lien Release!
  raBillInput: {
    raBillNumber: "RA-05-FINAL-UGC03",
    mbEntries: [
      { boqCode: "BOQ-DW-01", description: "M50 Diaphragm Wall (Revised Sanctioned Qty)", unit: "cum", nos: 120, previousBilledQty: 2680, previousAmountInr: 38860000, contractQty: 2900, measurementMode: "INCREMENTAL", rateInr: 14500 },
      { boqCode: "BOQ-TBM-01", description: "Precast Tunnel Ring M60 (Final Handover)", unit: "nos", nos: 150, previousBilledQty: 125, previousAmountInr: 23125000, contractQty: 1200, measurementMode: "INCREMENTAL", rateInr: 185000 },
    ],
    extraItems: [
      { code: "VO-TEMP-04", description: "Worli Gate-3 Overhead Pedestrian Gangplank (Dual-Approved)", unit: "LS", rateInr: 1850000, previousQty: 0, currentQty: 1, tsRef: "MMRCL-TS-044-DUAL", status: "APPROVED" },
      { code: "VO-UTIL-01", description: "BMC Cast-Iron Water Main Diversion", unit: "LS", rateInr: 950000, previousQty: 1, currentQty: 0, tsRef: "MMRCL-TS-042", status: "APPROVED" },
    ],
    ncrHoldNetInr: -4800000, // Verified SEOR release of full ₹48L prior escrow hold
    seorReleaseRef: "SEOR-CORE-IS456-CL17-UGC03-014",
  },
});

runCheck("P3.1", "Post-Remediation Physics, Weather & Cross-Agent Shards All Clean (Zero Violations)", () => {
  const m = handover.artifacts.molecular;
  const rec = handover.artifacts.reconciliation;
  const w = handover.artifacts.wind;
  return {
    pass:
      m.violations.length === 0 &&
      m.bimStatusMap["3vB2YO$r54$x1"] === "GREEN" &&
      w.craneGateStatus === "NORMAL_OPERATIONS" &&
      rec.status === "CLEAN" &&
      rec.varianceCount === 0,
    detail: `bim=${m.bimStatusMap["3vB2YO$r54$x1"]} | wind=${w.craneGateStatus} | recon=${rec.status} | violations=${m.violations.length}`,
  };
});

runCheck("P3.2", "Verified SEOR Lien Release (-₹48L) & Dual-Approved Temp Gangplank VO Certified in RA-05", () => {
  const bill = handover.artifacts.raBill;
  return {
    pass:
      bill.summary.paymentGateStatus === "RELEASE_ELIGIBLE" &&
      bill.summary.approvedExtraItemsInr === 1850000 &&
      bill.summary.excludedExtraItemsInr === 0 &&
      bill.summary.deductions.ncrEscrowHoldInr === -4800000 &&
      bill.summary.netPayableRtgsInr > 0,
    detail: `gate=${bill.summary.paymentGateStatus} | approvedGangplankVO=₹${bill.summary.approvedExtraItemsInr} | seorReleasedLien=₹${bill.summary.deductions.ncrEscrowHoldInr} | netRTGS=₹${bill.summary.netPayableRtgsInr}`,
  };
});

runCheck("P3.3", "Defense Gate V2 Rebounds to 100/100 CLEAR_FOR_RTGS_RELEASE", () => {
  const dg = handover.artifacts.defenseGate;
  return {
    pass: dg.defenseScore === 100 && dg.releaseDecision === "CLEAR_FOR_RTGS_RELEASE" && dg.totalActiveLienInr === 0 && dg.chainValid,
    detail: `score=${dg.defenseScore}/100 | decision=${dg.releaseDecision} | liens=₹${dg.totalActiveLienInr} | overruns=${dg.boqOverrunCount}`,
  };
});

runCheck("P3.4", "Cross-Site Contagion Cleared on Sister Package UGC-04 (Zero Active Ripples)", () => {
  const ripples = handover.artifacts.portfolio.crossProjectRipples;
  return {
    pass: ripples.length === 0 && handover.artifacts.portfolio.totals.projectsClearedCount === 2,
    detail: `activeCrossSiteRipples=${ripples.length} | clearedProjects=${handover.artifacts.portfolio.totals.projectsClearedCount}/2`,
  };
});

// Seal BSA-63 Closeout Dossier ZIP & Verify Every Statutory File Inside
let dossier;
let extracted;

runCheck("P3.5", "BSA Section 63 Statutory Closeout ZIP Sealed (PDF + XLSX + Tally XML + Full Hash Chain)", () => {
  dossier = buildBsa63DossierZip(handover.artifacts.ledgerSnapshot);
  extracted = unzipEntries(dossier.zipBuffer);
  const names = Object.keys(extracted);

  const certTxt = extracted["01_BSA63_Section63_Certificate.txt"]?.toString("utf8") || "";
  const pdfHead = extracted["02_Latest_RA_Bill_BSA63.pdf"]?.subarray(0, 5).toString("utf8") || "";
  const xlsxHead = extracted["03_Latest_IS1200_eMB.xlsx"]?.subarray(0, 2).toString("utf8") || "";
  const tallyXml = extracted["04_Latest_TallyPrime_Voucher.xml"]?.toString("utf8") || "";

  const pass =
    names.length >= 5 &&
    certTxt.includes("CLEAR_FOR_RTGS_RELEASE (100/100)") &&
    certTxt.includes("VERIFIED (100% CANONICAL SHA-256 MATCH)") &&
    pdfHead === "%PDF-" &&
    xlsxHead === "PK" &&
    tallyXml.includes("<ENVELOPE") &&
    tallyXml.includes("RA-05-FINAL-UGC03");

  return {
    pass,
    detail: `files=${names.length} [${names.join(", ")}] | zipBytes=${dossier.zipBuffer.length} | pdf=${pdfHead} | xlsx=${xlsxHead} | tallyLen=${tallyXml.length}`,
  };
});

runCheck("P3.6", "TallyPrime Double-Entry Accounting Balance & Ledger Chain JSON Round-Trip Proof", () => {
  const tallyXml = extracted["04_Latest_TallyPrime_Voucher.xml"]?.toString("utf8") || "";
  const amounts = Array.from(tallyXml.matchAll(/<AMOUNT>([-+]?\d+(?:\.\d+)?)<\/AMOUNT>/g)).map((m) => Number(m[1]));
  const sum = Math.round(amounts.reduce((s, n) => s + n, 0) * 100) / 100;

  const chainFileName = Object.keys(extracted).find((n) => n.endsWith(".json") && n.toLowerCase().includes("chain"));
  const chainJson = chainFileName ? JSON.parse(extracted[chainFileName].toString("utf8")) : null;
  // Simulate Postgres jsonb key reordering and prove canonical hash stays identical
  const firstEntry = handover.artifacts.ledgerSnapshot.entries[0];
  const reorderedPayload = Object.fromEntries(Object.entries(firstEntry.payload).reverse());
  const roundTripMatch = sha256Canonical(reorderedPayload) === firstEntry.payloadSha256;

  return {
    pass: amounts.length >= 2 && Math.abs(sum) <= 0.05 && Boolean(chainJson) && roundTripMatch,
    detail: `tallyEntries=${amounts.length} | debitCreditNetSum=₹${sum} | chainJsonPresent=${Boolean(chainJson)} | jsonbRoundTripHashMatch=${roundTripMatch}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 3 REMEDIATION & HANDOVER SCORE: ${passed}/${results.length} PASSED ===`);
if (passed !== results.length) process.exit(1);
