/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const zlib = require("node:zlib");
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

const { replayProjectLedgerSnapshot, sha256Hex } = require("@/lib/v2/projectLedger");
const { evaluateLedgerReversal, evaluateReinstateRequest } = require("@/lib/v2/reversalEngine");
const { computeIs1200MbAndRaBill } = require("@/lib/v2/cpwdBillingEngine");
const { buildBsa63DossierZip } = require("@/lib/v2/dossierBundleEngine");
const { buildRaBillTallyXml } = require("@/lib/v2/ledgerExporters");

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

function appendLocal(entries, projectId, spec) {
  const seq = entries.length + 1;
  const prev = entries.length ? entries[entries.length - 1].chainSha256 : "0".repeat(64);
  const payloadSha256 = sha256Hex(spec.payload);
  const chainSha256 = sha256Hex({ projectId, seq, entryType: spec.entryType, prevChainSha256: prev, payloadSha256 });
  const entry = {
    entryId: `LDG-${String(seq).padStart(4, "0")}-${chainSha256.slice(0, 8).toUpperCase()}`,
    projectId,
    seq,
    entryType: spec.entryType,
    recordedAt: spec.recordedAt || "2026-12-23T08:00:00.000Z",
    recordedByActorId: spec.actorId,
    recordedByRole: spec.role,
    prevChainSha256: prev,
    payloadSha256,
    chainSha256,
    payload: spec.payload,
  };
  return [...entries, entry];
}

console.log("=== PHASE 4: COMPENSATING REVERSAL, MAKER-CHECKER & REVERSE-RIPPLE GAUNTLET ===\n");

const pid = "mm3-cbs-ugc-03";
const sharedVikram = { actorId: "act-vikram-jv", displayName: "Vikram Soni (JV)", role: "CONTRACTOR", contactEmail: "vikram@jv.in" };
const cleanBill = computeIs1200MbAndRaBill({
  raBillNumber: "RA-04-UGC03",
  mbEntries: [{ boqCode: "BOQ-DW-01", description: "D-Wall", unit: "cum", nos: 100, previousBilledQty: 100, previousAmountInr: 1450000, contractQty: 2500, measurementMode: "INCREMENTAL", rateInr: 14500 }],
});

let ugc04Entries = appendLocal([], "mm3-cbs-ugc-04", { entryType: "RA_BILL", actorId: sharedVikram.actorId, role: "CONTRACTOR", payload: cleanBill });
const ugc04Peer = {
  projectId: "mm3-cbs-ugc-04",
  projectName: "Aqua Line UGC-04 (Dharavi)",
  scaleTier: "MEGA_EPC",
  contractValueInr: 21000000000,
  members: [sharedVikram],
  snapshot: replayProjectLedgerSnapshot({ projectId: "mm3-cbs-ugc-04", entries: ugc04Entries }),
};

// Build stacked ledger: E1 = routine DPR (<24h), E2 = ₹3L Hinglish misparse (non-structural seepage), E3 = ₹45L M50 IS 456 structural cube break, E4 = certified RA-04
let entries = [];
entries = appendLocal(entries, pid, {
  entryType: "FIELD_OFFLINE_CAPTURE",
  actorId: "act-sup-ravi",
  role: "SUPERVISOR",
  recordedAt: "2026-12-23T09:00:00.000Z",
  payload: { engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1", clientEventId: "DPR-1", captureType: "DPR_SHIFT", capturedAtIso: "2026-12-23T09:00:00.000Z", syncedAtIso: "2026-12-23T09:05:00.000Z", offlineAgeHours: 0, zoneRef: "GATE-3", summary: "Typo: logged 85 crew instead of 58 crew", metrics: {}, gpsLat: 19.0, gpsLng: 72.8, withholdingLienInr: 0, deviceId: "DEV-1", clientPayloadSha256: "a".repeat(64) },
});
entries = appendLocal(entries, pid, {
  entryType: "FIELD_OFFLINE_CAPTURE",
  actorId: "act-sup-ravi",
  role: "SUPERVISOR",
  recordedAt: "2026-12-23T09:30:00.000Z",
  payload: { engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1", clientEventId: "NCR-MISPARSE", captureType: "NCR_DEFECT", capturedAtIso: "2026-12-23T09:30:00.000Z", syncedAtIso: "2026-12-23T09:35:00.000Z", offlineAgeHours: 0, zoneRef: "GATE-3-DRAIN", summary: "Misheard voice note: teen peti hold lagao temporary drain silt", metrics: {}, gpsLat: 19.0, gpsLng: 72.8, withholdingLienInr: 300000, deviceId: "DEV-1", clientPayloadSha256: "b".repeat(64) },
});
entries = appendLocal(entries, pid, {
  entryType: "FIELD_OFFLINE_CAPTURE",
  actorId: "act-qa-neha",
  role: "SUPERVISOR",
  recordedAt: "2026-12-23T09:45:00.000Z",
  payload: { engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1", clientEventId: "NCR-M50-CUBE", captureType: "NCR_DEFECT", capturedAtIso: "2026-12-23T09:45:00.000Z", syncedAtIso: "2026-12-23T09:50:00.000Z", offlineAgeHours: 0, zoneRef: "WORLI-D-WALL-14", summary: "IS 456 M50 concrete cube break at 41.2 MPa", metrics: {}, gpsLat: 19.0, gpsLng: 72.8, withholdingLienInr: 4500000, deviceId: "DEV-2", clientPayloadSha256: "c".repeat(64) },
});
entries = appendLocal(entries, pid, {
  entryType: "RA_BILL",
  actorId: sharedVikram.actorId,
  role: "CONTRACTOR",
  recordedAt: "2026-12-23T10:00:00.000Z",
  payload: cleanBill,
});

const e1Typo = entries[0];
const e2Misparse3L = entries[1];
const e3Struct45L = entries[2];
const e4RaBill = entries[3];
const snap0 = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-23T12:00:00.000Z" });

runCheck("P4.1", "Self-Approval, Read-Only Lender & Direct RA Bill Reversal All Blocked", () => {
  const selfTry = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e1Typo.entryId, reasonCode: "WRONG_ZONE_OR_ELEMENT",
    justification: "Logged wrong crew count in morning shift.", requester: { actorId: "act-sup-ravi", role: "SUPERVISOR" },
    approvers: [{ actorId: "act-sup-ravi", role: "HOMEOWNER" }], nowIso: "2026-12-23T12:00:00.000Z",
  });
  const lenderTry = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e1Typo.entryId, reasonCode: "WRONG_ZONE_OR_ELEMENT",
    justification: "Lender trying to reverse field record.", requester: { actorId: "act-jica", role: "QS_FINANCE", designationLabel: "JICA Lender Auditor" },
    approvers: [{ actorId: "act-emp", role: "HOMEOWNER" }], nowIso: "2026-12-23T12:00:00.000Z",
  });
  const raTry = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e4RaBill.entryId, reasonCode: "FACTUAL_REASSESSMENT",
    justification: "Attempt to erase certified RA Bill directly.", requester: { actorId: "act-qs", role: "QS_FINANCE" },
    approvers: [{ actorId: "act-emp", role: "HOMEOWNER" }], nowIso: "2026-12-23T12:00:00.000Z",
  });
  return {
    pass: selfTry.rejectionCode === "SELF_APPROVAL_FORBIDDEN" && lenderTry.rejectionCode === "READ_ONLY_OVERSIGHT_FORBIDDEN" && raTry.rejectionCode === "DIRECT_RA_BILL_EDIT_FORBIDDEN",
    detail: `self=${selfTry.rejectionCode} | lender=${lenderTry.rejectionCode} | raBill=${raTry.rejectionCode}`,
  };
});

runCheck("P4.2", "LIFE_SAFETY_LOCK: Employer Blocked from Reversing Structural M50 NCR (Only SEOR + Proof Allowed)", () => {
  const empTry = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e3Struct45L.entryId, reasonCode: "SENSOR_CALIBRATION_FAULT",
    justification: "Employer claiming UTM calibration drift on M50 cube.", evidenceRefs: ["CAL-CERT-99"],
    requester: { actorId: "act-vikram-jv", role: "CONTRACTOR" }, approvers: [{ actorId: "act-emp-rajesh", role: "HOMEOWNER" }],
    nowIso: "2026-12-23T12:00:00.000Z",
  });
  const seorNoProof = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e3Struct45L.entryId, reasonCode: "SENSOR_CALIBRATION_FAULT",
    justification: "SEOR confirming UTM machine load cell fault.", evidenceRefs: [],
    requester: { actorId: "act-vikram-jv", role: "CONTRACTOR" }, approvers: [{ actorId: "act-seor-deshmukh", role: "SEOR" }],
    nowIso: "2026-12-23T12:00:00.000Z",
  });
  return {
    pass: empTry.rejectionCode === "LIFE_SAFETY_LOCK" && seorNoProof.rejectionCode === "MISSING_COUNTER_EVIDENCE",
    detail: `employerOverride=${empTry.rejectionCode} | seorMissingProof=${seorNoProof.rejectionCode}`,
  };
});

let revMisparseEntry;
let snapAfterPartial;

runCheck("P4.3", "Selective Reverse-Ripple: Reversing ₹3L Misparse Keeps ₹45L M50 Hold & Cross-Site Contagion Intact + Emits Post-RA-04 Credit", () => {
  const singleQs = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e2Misparse3L.entryId, reasonCode: "INPUT_OR_VOICE_MISPARSE",
    justification: "Audio replay shows supervisor said '3 feet drain', not 'teen peti'.", evidenceRefs: ["AUDIO-SHA-8812"],
    requester: { actorId: "act-sup-ravi", role: "SUPERVISOR" }, approvers: [{ actorId: "act-qs-mehta", role: "QS_FINANCE" }],
    nowIso: "2026-12-23T12:00:00.000Z",
  });
  const dualApproved = evaluateLedgerReversal({
    snapshot: snap0, targetEntryId: e2Misparse3L.entryId, reasonCode: "INPUT_OR_VOICE_MISPARSE",
    justification: "Audio replay shows supervisor said '3 feet drain', not 'teen peti'.", evidenceRefs: ["AUDIO-SHA-8812"],
    requester: { actorId: "act-sup-ravi", role: "SUPERVISOR" },
    approvers: [{ actorId: "act-qs-mehta", role: "QS_FINANCE" }, { actorId: "act-emp-rajesh", role: "HOMEOWNER" }],
    nowIso: "2026-12-23T12:00:00.000Z",
    projectName: "Aqua Line UGC-03", contractValueInr: 25578400000, members: [sharedVikram], portfolioPeers: [ugc04Peer],
  });

  entries = appendLocal(entries, pid, { entryType: "REVERSAL_ENTRY", actorId: "act-qs-mehta", role: "QS_FINANCE", recordedAt: "2026-12-23T12:05:00.000Z", payload: dualApproved.proposedPayload });
  revMisparseEntry = entries[entries.length - 1];
  snapAfterPartial = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-23T12:05:00.000Z" });

  const pass =
    singleQs.rejectionCode === "INSUFFICIENT_APPROVERS" &&
    dualApproved.allowed &&
    dualApproved.preview.lienDeltaInr === -300000 &&
    snapAfterPartial.totalActiveLienInr === 4500000 &&
    dualApproved.preview.crossSiteRipplesAfter >= 1 &&
    dualApproved.preview.postCertificationCreditInr === 300000 &&
    dualApproved.preview.priorBillRef === "RA-04-UGC03" &&
    snapAfterPartial.chainVerification.valid;
  return {
    pass,
    detail: `singleQs=${singleQs.rejectionCode} | delta=₹${dualApproved.preview.lienDeltaInr} | survivingLien=₹${snapAfterPartial.totalActiveLienInr} | contagionAfter=${dualApproved.preview.crossSiteRipplesAfter} | creditCarryForward=₹${dualApproved.preview.postCertificationCreditInr} (${dualApproved.preview.priorBillRef})`,
  };
});

runCheck("P4.4", "Full Unwind via SEOR Reversal Clears Cross-Site Contagion & Rebounds Defense Gate to 100/100", () => {
  const seorRev = evaluateLedgerReversal({
    snapshot: snapAfterPartial, targetEntryId: e3Struct45L.entryId, reasonCode: "SENSOR_CALIBRATION_FAULT",
    justification: "NABL re-calibrated UTM; valid companion cubes passed at 56.4 MPa.", evidenceRefs: ["NABL-CAL-2026-77", "ULR-TC5541-RETEST"],
    requester: { actorId: "act-vikram-jv", role: "CONTRACTOR" }, approvers: [{ actorId: "act-seor-deshmukh", role: "SEOR" }],
    nowIso: "2026-12-23T12:30:00.000Z",
    projectName: "Aqua Line UGC-03", contractValueInr: 25578400000, members: [sharedVikram], portfolioPeers: [ugc04Peer],
  });
  entries = appendLocal(entries, pid, { entryType: "REVERSAL_ENTRY", actorId: "act-seor-deshmukh", role: "SEOR", recordedAt: "2026-12-23T12:30:00.000Z", payload: seorRev.proposedPayload });
  const snapClean = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-23T12:30:00.000Z" });
  const pass =
    seorRev.allowed &&
    snapClean.totalActiveLienInr === 0 &&
    seorRev.preview.defenseAfter.defenseScore === 100 &&
    seorRev.preview.crossSiteContagionCleared &&
    snapClean.chainVerification.valid;
  return {
    pass,
    detail: `liens=₹${snapClean.totalActiveLienInr} | score=${seorRev.preview.defenseAfter.defenseScore}/100 | contagionCleared=${seorRev.preview.crossSiteContagionCleared} | chainValid=${snapClean.chainVerification.valid}`,
  };
});

runCheck("P4.5", "24-Hour Escalation + Anti-Coercion Churn Alert (>=3 Reversals in 7d)", () => {
  const snapNow = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-25T10:00:00.000Z" });
  // >24h later, routine typo E1 MUST escalate to Dual Sign (single Architect blocked!)
  const singleLate = evaluateLedgerReversal({
    snapshot: snapNow, targetEntryId: e1Typo.entryId, reasonCode: "WRONG_ZONE_OR_ELEMENT",
    justification: "Delayed correction of shift crew count after 48h.", evidenceRefs: ["BIOMETRIC-LOG-D410"],
    requester: { actorId: "act-sup-ravi", role: "SUPERVISOR" }, approvers: [{ actorId: "act-arch", role: "ARCHITECT" }],
    nowIso: "2026-12-25T10:00:00.000Z",
  });
  const dualLate = evaluateLedgerReversal({
    snapshot: snapNow, targetEntryId: e1Typo.entryId, reasonCode: "WRONG_ZONE_OR_ELEMENT",
    justification: "Delayed correction of shift crew count after 48h.", evidenceRefs: ["BIOMETRIC-LOG-D410"],
    requester: { actorId: "act-sup-ravi", role: "SUPERVISOR" },
    approvers: [{ actorId: "act-qs-mehta", role: "QS_FINANCE" }, { actorId: "act-emp-rajesh", role: "HOMEOWNER" }],
    nowIso: "2026-12-25T10:00:00.000Z",
  });
  return {
    pass: singleLate.policy.escalatedOver24h && singleLate.rejectionCode === "INSUFFICIENT_APPROVERS" && dualLate.allowed && dualLate.preview.churnAlert.triggered,
    detail: `escalatedOver24h=${singleLate.policy.escalatedOver24h} | singleLate=${singleLate.rejectionCode} | churnTriggered=${dualLate.preview.churnAlert.triggered} (${dualLate.preview.churnAlert.recentReversals7d} in 7d)`,
  };
});

runCheck("P4.6", "Mistaken Reversal Recovery (REINSTATE_ENTRY) + BSA-63 Attestation + Tamper Irreversibility", () => {
  const snapCur = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-23T13:00:00.000Z" });
  const reinstate = evaluateReinstateRequest({
    snapshot: snapCur, targetReversalEntryId: revMisparseEntry.entryId,
    justification: "Site visit confirmed ₹3L drain defect was real; reinstating hold.", evidenceRefs: ["SITE-PHOTO-SHA-991"],
    requester: { actorId: "act-emp-rajesh", role: "HOMEOWNER" }, approvers: [{ actorId: "act-qs-mehta", role: "QS_FINANCE" }],
    nowIso: "2026-12-23T13:00:00.000Z",
  });
  const entriesReinstated = appendLocal(entries, pid, { entryType: "REINSTATE_ENTRY", actorId: "act-qs-mehta", role: "QS_FINANCE", recordedAt: "2026-12-23T13:00:00.000Z", payload: reinstate.proposedPayload });
  const snapReinstated = replayProjectLedgerSnapshot({ projectId: pid, entries: entriesReinstated, nowIso: "2026-12-23T13:00:00.000Z" });

  // Verify BSA-63 certificate explicitly distinguishes REVERSED_MISTAKE vs REMEDIATED_FIXED
  const zipBuf = buildBsa63DossierZip(snapReinstated).zipBuffer;
  let certTxt = "";
  for (let off = 0; off + 30 <= zipBuf.length && zipBuf.readUInt32LE(off) === 0x04034b50; ) {
    const method = zipBuf.readUInt16LE(off + 8);
    const compSize = zipBuf.readUInt32LE(off + 18);
    const nameLen = zipBuf.readUInt16LE(off + 26);
    const extraLen = zipBuf.readUInt16LE(off + 28);
    const name = zipBuf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
    const start = off + 30 + nameLen + extraLen;
    const chunk = zipBuf.subarray(start, start + compSize);
    if (name === "01_BSA63_Section63_Certificate.txt") certTxt = (method === 8 ? zlib.inflateRawSync(chunk) : chunk).toString("utf8");
    off = start + compSize;
  }
  const hasAttestation = certTxt.includes("REVERSED_MISTAKE") && certTxt.includes("REMEDIATED_FIXED");

  // Verify broken SHA-256 chain blocks ALL reversals in-app
  const brokenSnap = { ...snapReinstated, chainVerification: { ...snapReinstated.chainVerification, valid: false, brokenAtSeq: 1 } };
  const tamperTry = evaluateLedgerReversal({
    snapshot: brokenSnap, targetEntryId: e1Typo.entryId, reasonCode: "WRONG_ZONE_OR_ELEMENT",
    justification: "Trying to bypass tamper freeze.", requester: { actorId: "act-emp-rajesh", role: "HOMEOWNER" },
    approvers: [{ actorId: "act-qs-mehta", role: "QS_FINANCE" }],
  });

  return {
    pass: reinstate.allowed && snapReinstated.totalActiveLienInr === 300000 && snapReinstated.chainVerification.valid && hasAttestation && tamperTry.rejectionCode === "TAMPER_FREEZE_IRREVERSIBLE_IN_APP",
    detail: `reinstatedLien=₹${snapReinstated.totalActiveLienInr} | chainValid=${snapReinstated.chainVerification.valid} | bsa63DistinguishesMistakeVsFixed=${hasAttestation} | tamperBlocked=${tamperTry.rejectionCode}`,
  };
});

runCheck("P4.7", "API Route Security: /api/v2/ledger-reversal Fail-Closed 401 & Zero Client-Spoofed Approvers", () => {
  const routeSrc = fs.readFileSync(path.join(ROOT, "app/api/v2/ledger-reversal/route.ts"), "utf8");
  const has401 = routeSrc.includes("readV2SessionFromRequest") && routeSrc.includes("status: 401");
  const noClientApprovers = !routeSrc.includes("body.approvers");
  const hasCosign = routeSrc.includes('mode === "REQUEST"') && routeSrc.includes("verifiedApprovers");
  return { pass: has401 && noClientApprovers && hasCosign, detail: `failClosed401=${has401} | zeroClientSpoofedApprovers=${noClientApprovers} | serverCosignFlow=${hasCosign}` };
});

runCheck("P4.8", "One-Time RA Bill Credit Carry-Forward Settlement (Zero Double-Pay + Balanced ₹0 Tally XML)", () => {
  const snapBeforeBill = replayProjectLedgerSnapshot({ projectId: pid, entries, nowIso: "2026-12-23T13:30:00.000Z" });
  const pendingBefore = snapBeforeBill.pendingCreditAdjustmentsInr;
  const unsettledIds = snapBeforeBill.unsettledCreditReversalIds || [];
  const ra05 = computeIs1200MbAndRaBill({
    raBillNumber: "RA-05-UGC03",
    mbEntries: [{ boqCode: "BOQ-DW-01", description: "D-Wall", unit: "cum", nos: 120, previousBilledQty: 100, previousAmountInr: 1450000, contractQty: 2500, measurementMode: "CUMULATIVE", rateInr: 14500 }],
    priorPeriodReversalCreditInr: pendingBefore,
    settledReversalEntryIds: unsettledIds,
  });
  const tally = buildRaBillTallyXml(ra05, { projectId: pid, entryId: "LDG-RA05", seq: 99, recordedAt: "2026-12-23T13:35:00.000Z", chainSha256: "f".repeat(64) });
  const afterRa05 = appendLocal(entries, pid, { entryType: "RA_BILL", actorId: sharedVikram.actorId, role: "CONTRACTOR", recordedAt: "2026-12-23T13:35:00.000Z", payload: ra05 });
  const snapAfterBill = replayProjectLedgerSnapshot({ projectId: pid, entries: afterRa05, nowIso: "2026-12-23T13:35:00.000Z" });
  const pass = pendingBefore === 4800000 && ra05.summary.priorPeriodReversalCreditInr === 4800000 && tally.balanced && snapAfterBill.pendingCreditAdjustmentsInr === 0;
  return { pass, detail: `creditSettled=₹${pendingBefore} | tallyBalanced=${tally.balanced} | pendingAfterRA05=₹${snapAfterBill.pendingCreditAdjustmentsInr}` };
});

runCheck("P4.9", "Overlapping Safety PTW Reverse-Ripple (False Spike Unwinds, Real Cyclone Stays Locked) + Signed Alert", () => {
  let sEntries = [];
  sEntries = appendLocal(sEntries, pid, {
    entryType: "FIELD_OFFLINE_CAPTURE", actorId: "act-hse-1", role: "SUPERVISOR", recordedAt: "2026-12-23T08:00:00.000Z",
    payload: { engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1", clientEventId: "WIND-FAULT", captureType: "SAFETY_OBSERVATION", capturedAtIso: "2026-12-23T08:00:00.000Z", syncedAtIso: "2026-12-23T08:01:00.000Z", offlineAgeHours: 0, zoneRef: "CRANE-TC1", summary: "Anemometer spike 55 m/s crane lockout", metrics: {}, gpsLat: 19.0, gpsLng: 72.8, withholdingLienInr: 0, deviceId: "DEV-S1", clientPayloadSha256: "d".repeat(64) },
  });
  sEntries = appendLocal(sEntries, pid, {
    entryType: "FIELD_OFFLINE_CAPTURE", actorId: "act-hse-2", role: "SUPERVISOR", recordedAt: "2026-12-23T08:10:00.000Z",
    payload: { engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1", clientEventId: "WIND-REAL", captureType: "SAFETY_OBSERVATION", capturedAtIso: "2026-12-23T08:10:00.000Z", syncedAtIso: "2026-12-23T08:11:00.000Z", offlineAgeHours: 0, zoneRef: "CRANE-TC2", summary: "IMD cyclone gust 48 m/s height PTW suspended", metrics: {}, gpsLat: 19.0, gpsLng: 72.8, withholdingLienInr: 0, deviceId: "DEV-S2", clientPayloadSha256: "e".repeat(64) },
  });
  const sSnap = replayProjectLedgerSnapshot({ projectId: pid, entries: sEntries, nowIso: "2026-12-23T09:00:00.000Z" });
  const ev = evaluateLedgerReversal({
    snapshot: sSnap, targetEntryId: sEntries[0].entryId, reasonCode: "SENSOR_CALIBRATION_FAULT",
    justification: "Secondary anemometer confirmed TC1 sensor fault.", evidenceRefs: ["CAL-ANEM-2026"],
    requester: { actorId: "act-hse-1", role: "SUPERVISOR" }, approvers: [{ actorId: "act-seor-deshmukh", role: "SEOR" }],
    nowIso: "2026-12-23T09:00:00.000Z",
  });
  const pass = ev.allowed && ev.preview.safetyLockoutsBefore === 2 && ev.preview.safetyLockoutsAfter === 1 && !ev.preview.safetyLockoutUnwound && ev.preview.downstreamAlert.affectedRoles.includes("CRANE_OPS") && ev.preview.downstreamAlert.alertSha256.length === 64;
  return { pass, detail: `lockouts=${ev.preview.safetyLockoutsBefore}->${ev.preview.safetyLockoutsAfter} | unwound=${ev.preview.safetyLockoutUnwound} | alertRoles=${ev.preview.downstreamAlert.affectedRoles.join(",")}` };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 4 REVERSAL & REVERSE-RIPPLE SCORE: ${passed}/${results.length} PASSED ===`);
if (passed !== results.length) process.exit(1);
