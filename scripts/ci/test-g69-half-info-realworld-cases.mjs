#!/usr/bin/env node
/**
 * CI GATE G69 — Adversarial "Half-Info" Real-World Construction Case-Study Suite
 * Stress-tests core billing, ledger, physics, ripple, and portfolio engines under
 * 40-60% missing, null, or contradictory inputs modeled on real-world audits & collapses:
 *   Case 1: CAG Civil Works 1,000-RA-Bill Half-Info Cascade + Mid-Chain ₹1 Tamper Splice
 *   Case 2: CPWD / SCL Concurrent Delay & Escalation Arbitration + Clause 42 Dual Anomaly
 *   Case 3: Skyline Towers Premature Stripping + Half-Dead Sensors -> 4-Hop HTTP 423 Freeze
 *   Case 4: Hurricane Irma SK-315 Multi-Cause Crane Lockout + 10-Site Shared-Contractor Contagion
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

const req = createRequire(import.meta.url);
const cache = new Map();

function loadTs(filePath, overrides = {}) {
  const abs = path.resolve(filePath);
  const key = abs + JSON.stringify(Object.keys(overrides));
  if (cache.has(key)) return cache.get(key);
  const code = fs.readFileSync(abs, "utf8");
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    module: mod,
    exports: mod.exports,
    require: (s) => {
      if (overrides[s]) return overrides[s];
      if (s.startsWith("@/") || s.startsWith("./") || s.startsWith("../")) {
        const base = s.startsWith("@/") ? path.resolve(s.slice(2)) : path.resolve(path.dirname(abs), s);
        for (const cand of [base, `${base}.ts`, path.join(base, "index.ts")]) {
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return loadTs(cand, overrides);
        }
      }
      return req(s);
    },
    Buffer,
    console,
    process,
    performance,
  });
  cache.set(key, mod.exports);
  return mod.exports;
}

const { computeIs1200MbAndRaBill, computeCpwdEscalation } = loadTs("lib/v2/cpwdBillingEngine.ts");
const { computeClause42Reconciliation, computeSclHindranceEot } = loadTs("lib/v2/clause42EotEngine.ts");
const { computeAstmC1074Maturity, computeIs875WindCrane } = loadTs("lib/v2/sitePhysicsEngine.ts");
const { sha256Hex, verifyLedgerChain, replayProjectLedgerSnapshot } = loadTs("lib/v2/projectLedger.ts");
const { evaluateDynamicRippleCascade } = loadTs("lib/v2/dynamicRippleOrchestrator.ts");
const { evaluateRaBillWriteGate } = loadTs("lib/v2/liveInterlockBridge.ts");
const { computePortfolioRippleMatrix } = loadTs("lib/v2/portfolioRippleEngine.ts");

console.log("\n=== G69 :: Adversarial Half-Info Real-World Case-Study Suite ===");

// ---------------------------------------------------------------------------
// CASE 1: CAG 1,000-RA-Bill Half-Info Cascade & Mid-Chain Tamper Audit
// ---------------------------------------------------------------------------
{
  const t0 = performance.now();
  const TOTAL_BILLS = 1000;
  let runningCumulativeQty = 0;
  let runningPrevAmount = 0;
  let expectedExcludedExtraTotal = 0;
  let expectedOverrunBills = 0;
  let blockedSeorReleases = 0;
  const ledgerEntries = [];
  let prevHash = "0".repeat(64);

  for (let i = 1; i <= TOTAL_BILLS; i++) {
    const halfMissing = i % 2 === 0; // 50% lack BIM/dimensions/contractQty
    const isOverrun = i % 25 === 0;  // 40 bills exceed contractQty
    const hasUnsanctionedExtra = i % 20 === 0; // 50 bills inject unsanctioned EI
    const hasIllegalSeorRelease = i % 50 === 0; // 20 bills attempt SEOR-less release
    const deltaQty = 10;
    const rateInr = 2500;
    const nextCumQty = runningCumulativeQty + deltaQty;

    const mbLine = halfMissing
      ? {
          boqCode: `BOQ-HALF-${i}`,
          description: "Incomplete MB entry (no BIM link / no LxBxD)",
          unit: "cum",
          nos: deltaQty,
          measurementMode: "INCREMENTAL",
          rateInr,
        }
      : {
          boqCode: "BOQ-RCC-M40",
          description: "M40 RCC Core Wall",
          unit: "cum",
          nos: 1,
          lengthM: nextCumQty,
          breadthM: 1,
          depthM: 1,
          previousBilledQty: runningCumulativeQty,
          previousAmountInr: runningPrevAmount,
          contractQty: isOverrun ? nextCumQty - 2 : nextCumQty + 5000,
          partRatePct: i === 101 ? 80 : 100,
          measurementMode: "CUMULATIVE",
          rateInr,
        };

    const extraItems = hasUnsanctionedExtra
      ? [
          {
            code: `EI-UNSANCT-${i}`,
            description: "Unsanctioned dewatering claim without TS",
            unit: "LS",
            rateInr: 75000,
            previousQty: 0,
            currentQty: 1,
            status: i % 40 === 0 ? "PENDING_TS" : "REJECTED_NO_TS",
          },
        ]
      : [];
    if (hasUnsanctionedExtra) expectedExcludedExtraTotal += 75000;
    if (!halfMissing && isOverrun) expectedOverrunBills++;

    const bill = computeIs1200MbAndRaBill({
      raBillNumber: `RA-${String(i).padStart(4, "0")}`,
      mbEntries: [mbLine],
      extraItems,
      gstPct: 18,
      retentionPct: 5,
      tdsPct: 2,
      labourCessPct: 1,
      ncrHoldNetInr: hasIllegalSeorRelease ? -125000 : 0,
      // Intentionally omit seorReleaseRef on illegal release attempts
    });

    assert.ok(Number.isFinite(bill.summary.grossWorkDoneInr), `Bill ${i} grossWorkDoneInr finite`);
    assert.ok(Number.isFinite(bill.summary.netPayableRtgsInr), `Bill ${i} netPayableRtgsInr finite`);
    if (hasUnsanctionedExtra) {
      assert.equal(bill.summary.approvedExtraItemsInr, 0, `Bill ${i} must reject unsanctioned extra item`);
      assert.equal(bill.summary.excludedExtraItemsInr, 75000, `Bill ${i} excluded EI parity`);
    }
    if (hasIllegalSeorRelease) {
      assert.equal(bill.summary.deductions.ncrEscrowHoldInr, 0, `Bill ${i} SEOR-less NCR release must be blocked to 0`);
      blockedSeorReleases++;
    }
    if (!halfMissing && isOverrun) {
      assert.ok(
        bill.auditFlags.some((f) => /OVERRUN|EXCEED/i.test(`${f.code} ${f.message}`)),
        `Bill ${i} BOQ overrun must be flagged`
      );
    }

    if (!halfMissing) {
      runningCumulativeQty = nextCumQty;
      runningPrevAmount = bill.summary.cumulativeWorkDoneInr;
    }

    const payload = {
      raBillNumber: bill.raBillNumber,
      summary: {
        grossWorkDoneInr: bill.summary.grossWorkDoneInr,
        netPayableRtgsInr: bill.summary.netPayableRtgsInr,
        excludedExtraItemsInr: bill.summary.excludedExtraItemsInr,
      },
      auditFlags: bill.auditFlags,
    };
    const payloadSha256 = sha256Hex(payload);
    const chainSha256 = sha256Hex({
      projectId: "CAG-HALF-INFO-1000",
      seq: i,
      entryType: "RA_BILL",
      prevChainSha256: prevHash,
      payloadSha256,
    });
    ledgerEntries.push({
      entryId: `ENT-${i}`,
      projectId: "CAG-HALF-INFO-1000",
      seq: i,
      entryType: "RA_BILL",
      recordedAt: new Date(Date.UTC(2026, 0, 1) + i * 3600_000).toISOString(),
      recordedByActorId: "qs-auditor",
      recordedByRole: "QS_BILLING",
      prevChainSha256: prevHash,
      payloadSha256,
      chainSha256,
      payload,
    });
    prevHash = chainSha256;
  }

  const intact = verifyLedgerChain(ledgerEntries);
  assert.equal(intact.valid, true, "Intact 1,000-RA-bill SHA-256 chain must verify valid");

  // Tamper ₹1 at exact sequence #500
  const tampered = ledgerEntries.map((e, idx) =>
    idx === 499
      ? {
          ...e,
          payload: {
            ...e.payload,
            summary: { ...e.payload.summary, netPayableRtgsInr: e.payload.summary.netPayableRtgsInr + 1 },
          },
        }
      : e
  );
  const broken = verifyLedgerChain(tampered);
  assert.equal(broken.valid, false, "₹1 tamper at #500 must fail verification");
  assert.equal(broken.brokenAtSeq, 500, `Tamper must pinpoint seq=500 (got ${broken.brokenAtSeq})`);

  const ms = (performance.now() - t0).toFixed(1);
  assert.ok(Number(ms) < 5000, `1,000-bill half-info cascade exceeded latency budget (${ms}ms)`);
  console.log(
    `[PASS] Case 1 (CAG 1,000-RA-Bill Half-Info): 1000 bills in ${ms}ms | excludedEI=Rs.${expectedExcludedExtraTotal.toLocaleString("en-IN")} | overruns=${expectedOverrunBills} | blockedSeor=${blockedSeorReleases} | tamper caught @#500`
  );
}

// ---------------------------------------------------------------------------
// CASE 2: CPWD / SCL Concurrent Delay Arbitration + Clause 42 Dual Anomaly
// ---------------------------------------------------------------------------
{
  const eot = computeSclHindranceEot({
    contractValueInr: 450_000_000,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 455, // 90d total overrun
    prolongationCostPerDayInr: 185_000,
    hindrances: [
      // Concurrent employer + contractor overlap on days 100..130 (missing weightageFactor -> default 1.0)
      { id: "H-EMP-1", title: "Employer HT line shifting delay", startDay: 100, endDay: 140, attribution: "EMPLOYER", onCriticalPath: true },
      { id: "H-CON-1", title: "Contractor rebar mobilization lag (concurrent)", startDay: 100, endDay: 130, attribution: "CONTRACTOR", onCriticalPath: true },
      // Non-critical rain delay (must NOT inflate critical EOT)
      { id: "H-FM-NC", title: "Non-critical monsoon drizzle", startDay: 150, endDay: 180, attribution: "FORCE_MAJEURE", onCriticalPath: false },
    ],
  });
  assert.ok(Number.isFinite(eot.justifiedEotDays), "EOT days must be finite");
  assert.ok(eot.justifiedEotDays <= 90, `EOT (${eot.justifiedEotDays}d) must stay bounded by total overrun (90d)`);
  assert.ok(eot.commercialImpact.applicableLdInr <= 450_000_000 * 0.1 + 1, "LD must never breach CPWD Clause 2 10% cap");

  const esc = computeCpwdEscalation(
    [
      { material: "OPC 53 Cement", unit: "MT", quantity: 1200, baseRateInr: 7200, baseIndex: 140, currentIndex: 154 },
      { material: "Fe550D Steel", unit: "MT", quantity: 420, baseRateInr: 62000, baseIndex: 150, currentIndex: 165 },
    ],
    // Half-info 10CC: omit POL component & effectiveFactor
    { workValueInr: 120_000_000, materialPct: 45, materialBaseIndex: 140, materialCurrentIndex: 151, labourPct: 25, labourBaseIndex: 310, labourCurrentIndex: 341 }
  );
  assert.ok(esc.grandTotalEscalationInr > 0 && Number.isFinite(esc.grandTotalEscalationInr), "Partial-index 10CA+10CC escalation valid");

  // Clause 42 dual anomaly: excess steel (pilferage) + short cement (under-strength fraud)
  const c42 = computeClause42Reconciliation([
    { material: "Fe550D Rebar", unit: "MT", theoreticalQty: 100, actualIssuedQty: 118, issueRateInr: 64000, permissibleVarPct: 3 },
    { material: "OPC 53 Cement", unit: "MT", theoreticalQty: 500, actualIssuedQty: 440, issueRateInr: 7500, permissibleVarPct: 3 },
  ]);
  assert.equal(c42.totals.excessRecoveryCount, 1, "Must flag excess steel penal recovery");
  assert.equal(c42.totals.qualityHoldCount, 1, "Must flag short-consumption cement IS 456 quality hold");
  assert.ok(c42.totals.totalPenalRecoveryInr > 0, "Double-rate penal recovery must be > 0");
  assert.equal(c42.totals.overallVerdict, "QUALITY_HOLD_IS456_AUDIT", "Short-consumption safety hold must dominate verdict");
  console.log(
    `[PASS] Case 2 (CPWD/SCL Arbitration + Clause 42): EOT=${eot.justifiedEotDays}d | 10CA+10CC=Rs.${Math.round(esc.grandTotalEscalationInr).toLocaleString("en-IN")} | C42 Penal=Rs.${Math.round(c42.totals.totalPenalRecoveryInr).toLocaleString("en-IN")} + IS456 Quality Hold`
  );
}

// ---------------------------------------------------------------------------
// CASE 3: Skyline Towers Premature Stripping + Half-Dead Sensors -> HTTP 423 Freeze
// ---------------------------------------------------------------------------
{
  // Cold-weather pour (6°C) with only 18h of telemetry (half-info blackout) -> far below 70% M40 stripping threshold
  const maturityInput = {
    elementRef: "TOWER-B-L14-SLAB",
    targetGradeMpa: 40,
    intervals: [
      { tempC: 6, durationHours: 10 },
      { tempC: 7, durationHours: 8 },
    ],
  };
  const matRes = computeAstmC1074Maturity(maturityInput);
  assert.equal(matRes.gateVerdict, "HOLD_FORMWORK_SHORING", "Cold half-cured slab must fail closed to HOLD_FORMWORK_SHORING");

  // Run full dynamic ripple with >50% domains omitted (no BIM, no CPM, no Geotech, no Wind)
  const cascade = evaluateDynamicRippleCascade({
    projectId: "SKYLINE-HALF-INFO-01",
    projectName: "Skyline Cold-Pour Stress Site",
    contractValueInr: 320_000_000,
    originalDurationDays: 300,
    actualOrForecastDurationDays: 315,
    maturityInputs: [maturityInput],
    fieldMessages: [
      {
        id: "MSG-SKY-1",
        text: "Tower B L14 slab shuttering khol diya hai, RA bill pass kar do",
        defaultZone: "TOWER-B-L14-SLAB",
      },
    ],
    fusionSignals: [
      {
        signalId: "SIG-CLAIM-1",
        zoneRef: "TOWER-B-L14-SLAB",
        signalType: "CONTRACTOR_CLAIM",
        recordedAtIso: "2027-01-02T09:00:00.000Z",
        actorId: "con-1",
        actorRole: "CONTRACTOR",
        summary: "Contractor claims 100% slab cure complete for billing",
        metrics: { claimedComplete: true, isStructural: true, claimedQtyCum: 120 },
      },
      {
        signalId: "SIG-WEIGH-1",
        zoneRef: "TOWER-B-L14-SLAB",
        signalType: "WEIGHBRIDGE",
        recordedAtIso: "2027-01-02T09:10:00.000Z",
        deviceId: "WB-01",
        summary: "Weighbridge recorded only 65 cum delivered",
        metrics: { volumeCum: 65, isStructural: true },
      },
    ],
  });

  assert.equal(cascade.autoInterventions.strippingPtwLocked, true, "Stripping PTW must lock fail-closed");
  assert.equal(cascade.autoInterventions.rtgsReleaseBlocked, true, "RTGS release must be hard-frozen across hops");
  assert.equal(
    cascade.autoInterventions.effectiveReleaseDecision,
    "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT",
    `Expected HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT (got ${cascade.autoInterventions.effectiveReleaseDecision})`
  );
  const writeGate = evaluateRaBillWriteGate(cascade.artifacts.ledgerSnapshot, {
    strippingLockoutCauses: cascade.autoInterventions.strippingLockoutCauses,
    unresolvedFusionConflicts: cascade.autoInterventions.unresolvedFusionConflicts,
  });
  assert.equal(writeGate.allowed, false, "Write-time RA bill gate must block with HTTP 423 interlock");
  console.log(
    `[PASS] Case 3 (Skyline Premature Stripping -> HTTP 423): maturity=${matRes.strengthRatioPct.toFixed(1)}% -> strippingLock=true | fusionConflicts=${cascade.autoInterventions.unresolvedFusionConflicts} | rtgsBlocked=true | writeGateAllowed=false,http=${writeGate.httpStatus}`
  );
}

// ---------------------------------------------------------------------------
// CASE 4: Hurricane Irma Multi-Cause Crane Lockout + 10-Site Shared-Contractor Contagion
// ---------------------------------------------------------------------------
{
  // Half-info wind payload: k1..k4, kd, ka, kc all omitted; extreme 44 m/s gust + tower crane geometry
  const windInput = {
    siteLabel: "COASTAL-TOWER-CRANE-TC01",
    basicWindSpeedMs: 50,
    siteGustSpeedMs: 44,
    craneExposedAreaM2: 68,
    mastHeightM: 58,
    restoringMomentKnm: 4200,
  };
  const windRes = computeIs875WindCrane(windInput);
  assert.equal(windRes.craneGateStatus, "CRANE_LOCKOUT_IS875", "44 m/s cyclone gust must lock crane");
  assert.equal(windRes.craneStability?.stabilityOk, false, "Overturning stability must fail");

  // Trigger BOTH wind physics AND Hinglish crane overload -> verify multi-cause tracking
  const stormCascade = evaluateDynamicRippleCascade({
    projectId: "IRMA-SITE-A",
    projectName: "Coastal Tower A",
    contractValueInr: 500_000_000,
    originalDurationDays: 400,
    actualOrForecastDurationDays: 420,
    windInput,
    fieldMessages: [
      { id: "MSG-WIND-1", text: "Tez aandhi 140 kmph chal rahi hai aur crane TC-01 overload alarm aa raha hai", defaultZone: "CRANE-TC01" },
    ],
  });
  assert.equal(stormCascade.autoInterventions.craneAndHeightPtwLocked, true, "Multi-cause crane lockout active");
  assert.ok(
    stormCascade.autoInterventions.craneLockoutCauses.length >= 1,
    "At least one explicit crane lockout cause must be recorded"
  );

  // 10-site portfolio with shared contractor on 3 sites and half empty/partial peer ledgers
  const sharedContractor = { actorId: "contractor-apex", displayName: "Apex Infra Pvt Ltd", role: "CONTRACTOR" };
  const cleanSnap = (pid) => replayProjectLedgerSnapshot({ projectId: pid, entries: [], externalActiveLiens: [] });
  const compromisedSnap = replayProjectLedgerSnapshot({
    projectId: "IRMA-SITE-A",
    entries: [],
    externalActiveLiens: [
      {
        holdId: "HOLD-CRANE-99",
        source: "OFFLINE_NCR",
        reason: "Tower crane safety breach + defective splice",
        amountInr: 1_850_000,
        recordedAt: "2027-01-02T10:00:00.000Z",
      },
    ],
  });

  const peers = [
    { projectId: "IRMA-SITE-A", projectName: "Coastal Tower A", scaleTier: "TIER_1", contractValueInr: 500_000_000, snapshot: compromisedSnap, members: [sharedContractor] },
    { projectId: "IRMA-SITE-B", projectName: "Coastal Tower B", scaleTier: "TIER_1", contractValueInr: 350_000_000, snapshot: cleanSnap("IRMA-SITE-B"), members: [sharedContractor] },
    { projectId: "IRMA-SITE-C", projectName: "Harbor Mall C", scaleTier: "TIER_2", contractValueInr: 220_000_000, snapshot: cleanSnap("IRMA-SITE-C"), members: [sharedContractor] },
  ];
  for (let p = 4; p <= 10; p++) {
    peers.push({
      projectId: `UNRELATED-SITE-${p}`,
      projectName: `Unrelated Site ${p}`,
      scaleTier: "TIER_2",
      contractValueInr: 150_000_000,
      snapshot: cleanSnap(`UNRELATED-SITE-${p}`),
      members: [{ actorId: `other-${p}`, displayName: `Independent Builder ${p}`, role: "CONTRACTOR" }],
    });
  }
  const portfolio = computePortfolioRippleMatrix(peers);
  assert.equal(portfolio.totals.projectCount, 10, "All 10 portfolio projects accounted");
  assert.ok(portfolio.crossProjectRipples.length >= 2, `Expected >=2 contagion ripples to shared sites B & C (got ${portfolio.crossProjectRipples.length})`);
  assert.ok(
    portfolio.crossProjectRipples.every((r) => r.targetProjectId === "IRMA-SITE-B" || r.targetProjectId === "IRMA-SITE-C"),
    "Zero false positives on the 7 unrelated sites"
  );
  assert.ok(
    portfolio.crossProjectRipples.every((r) => r.hopDepth === 1 && r.dampedNoRepropagation === true),
    "All cross-site contagion ripples must be strictly hop-1 damped"
  );
  console.log(
    `[PASS] Case 4 (Hurricane Irma Crane + 10-Site Contagion): craneSF=${windRes.craneStability?.overturningSafetyFactor.toFixed(2)} | ripples=${portfolio.crossProjectRipples.length} (0 false positives on 7 unrelated sites, hop-1 damped)`
  );
}

console.log("\n[ALL PASS] G69 Adversarial Half-Info Real-World Case-Study Suite verified (4/4 complex cases).\n");
