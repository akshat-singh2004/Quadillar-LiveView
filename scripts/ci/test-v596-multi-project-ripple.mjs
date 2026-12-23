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

const billing = loadTs("lib/v2/cpwdBillingEngine.ts");
const exporters = loadTs("lib/v2/ledgerExporters.ts", { "@/lib/v2/cpwdBillingEngine": billing });
const dossier = loadTs("lib/v2/dossierBundleEngine.ts", {
  "@/lib/v2/cpwdBillingEngine": billing,
  "@/lib/v2/ledgerExporters": exporters,
});
const ledger = loadTs("lib/v2/projectLedger.ts", {
  "@supabase/supabase-js": { createClient: () => ({}) },
  "@/lib/v2/clause42EotEngine": {},
  "@/lib/v2/cpwdBillingEngine": billing,
  "@/lib/v2/is2502BbsEngine": {},
});
const ripple = loadTs("lib/v2/portfolioRippleEngine.ts", {
  "@/lib/server/supabaseAdmin": { getSupabaseAdmin: () => null },
  "@/lib/v2/dossierBundleEngine": dossier,
  "@/lib/v2/projectLedger": ledger,
});

console.log("=== v5.9.6 Multi-Project Ripple & Cross-Site Contagion CI Gate ===\n");

function makeSnap(projectId, opts = {}) {
  const mbEntries = [
    {
      boqCode: "BOQ-01",
      description: "RCC M40 Superstructure",
      unit: "Cum",
      nos: opts.overrun ? 1150 : 500,
      previousBilledQty: 0,
      contractQty: 1000,
      rateInr: 8500,
      measurementMode: "INCREMENTAL",
    },
  ];
  const extraItems = opts.unsanctionedExtra
    ? [{ code: "EI-01", description: "Unapproved Facade Change", unit: "Sqm", rateInr: 4500, currentQty: 100, tsRef: "PENDING", status: "REJECTED_NO_TS" }]
    : [];
  const bill = billing.computeIs1200MbAndRaBill({ raBillNumber: "RA-01", mbEntries, extraItems });
  const prev = "0".repeat(64);
  const payloadSha256 = ledger.sha256Hex(bill);
  const chainSha256 = ledger.sha256Hex({ projectId, seq: 1, entryType: "RA_BILL", prevChainSha256: prev, payloadSha256 });
  const entries = [
    {
      seq: 1,
      entryId: `LDG-0001-${chainSha256.slice(0, 8).toUpperCase()}`,
      entryType: "RA_BILL",
      projectId,
      recordedAt: "2026-12-21T10:00:00.000Z",
      recordedByRole: "ARCHITECT",
      prevChainSha256: prev,
      chainSha256,
      payloadSha256,
      payload: bill,
    },
  ];
  const activeLiens = opts.lienInr
    ? [{ source: "CLAUSE42_AUDIT", holdId: `HOLD-${projectId}`, reason: "Excess cement wastage", amountInr: opts.lienInr }]
    : [];
  return {
    projectId,
    entryCount: entries.length,
    latestRaBillNumber: "RA-01",
    totalActiveLienInr: opts.lienInr || 0,
    activeLiens,
    cumulativeBoqQty: { "BOQ-01": bill.entries[0].netCumulativeQty },
    chainVerification: {
      valid: !opts.tamper,
      checkedCount: 1,
      headSha256: chainSha256,
      brokenAtSeq: opts.tamper ? 1 : null,
    },
    entries,
  };
}

// 1. Single-Site Commercial Drift Ripple (BOQ Overrun + Unsanctioned Extra Item)
const cleanGate = dossier.evaluateCommercialDefenseGate(makeSnap("clean-site"));
assert.equal(cleanGate.defenseScore, 100);
assert.equal(cleanGate.releaseDecision, "CLEAR_FOR_RTGS_RELEASE");
assert.equal(cleanGate.boqOverrunCount, 0);

const driftGate = dossier.evaluateCommercialDefenseGate(makeSnap("drift-site", { overrun: true, unsanctionedExtra: true }));
assert.equal(driftGate.defenseScore, 90, "BOQ overrun + unsanctioned extra item must drop BILLING_DRIFT_GUARD by 10 pts");
assert.equal(driftGate.boqOverrunCount, 1);
assert.equal(driftGate.excludedExtraItemsInr, 450000);
assert.equal(driftGate.releaseDecision, "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION");
console.log(`[PASS] Defense Gate V2 Drift Ripple: Clean=100/100 | Overrun+ExtraItem=90/100 (overruns=${driftGate.boqOverrunCount}, excluded=Rs.${driftGate.excludedExtraItemsInr.toLocaleString("en-IN")})`);

// 2. 25-Project Multi-Site Orchestration & Shared-Contractor Contagion Stress
const t0 = performance.now();
const portfolioInputs = Array.from({ length: 25 }, (_, idx) => {
  const num = idx + 1;
  const projectId = `site-${String(num).padStart(2, "0")}`;
  // 5 shared contractors across 25 sites (5 sites per contractor)
  const vendorIdx = (idx % 5) + 1;
  const vendorEmail = `epc-${vendorIdx}@contractors.in`;
  const vendorName = `EPC Group ${vendorIdx}`;

  // Inject anomalies on 3 specific sites:
  // Site 1 (Vendor 1): Rs. 4,50,000 active Clause 42 lien -> should ripple to Sites 6, 11, 16, 21
  // Site 2 (Vendor 2): BOQ overrun + unsanctioned extra item -> should ripple to Sites 7, 12, 17, 22
  // Site 3 (Vendor 3): SHA-256 chain tamper -> CRITICAL contagion to Sites 8, 13, 18, 23
  // Vendors 4 & 5: 100% clean -> ZERO false ripples
  const snapshot = makeSnap(projectId, {
    lienInr: num === 1 ? 450000 : 0,
    overrun: num === 2,
    unsanctionedExtra: num === 2,
    tamper: num === 3,
  });

  return {
    projectId,
    projectName: `Corridor Site ${num}`,
    scaleTier: "MEGA_EPC",
    contractValueInr: 100_000_000,
    snapshot,
    members: [
      { actorId: `con-${vendorIdx}`, displayName: vendorName, role: "CONTRACTOR", contactEmail: vendorEmail },
    ],
  };
});

const matrix = ripple.computePortfolioRippleMatrix(portfolioInputs);
const elapsedMs = +(performance.now() - t0).toFixed(1);

assert.equal(matrix.totals.projectCount, 25);
assert.equal(matrix.totals.totalActiveLiensInr, 450000);
assert.equal(matrix.totals.projectsFrozenCount, 1);

const lienRipples = matrix.crossProjectRipples.filter((r) => r.code === "SHARED_CONTRACTOR_LIEN_CONTAGION");
const driftRipples = matrix.crossProjectRipples.filter((r) => r.code === "SHARED_CONTRACTOR_BOQ_DRIFT");
const tamperRipples = matrix.crossProjectRipples.filter((r) => r.code === "CROSS_SITE_TAMPER_CONTAGION");
const vendor4Or5Ripples = matrix.crossProjectRipples.filter((r) => /EPC Group [45]/.test(r.sharedActorName));

assert.equal(lienRipples.length, 4, "Site 1 lien must propagate to exactly 4 sibling sites of EPC Group 1");
assert.equal(driftRipples.length, 4, "Site 2 BOQ drift must propagate to exactly 4 sibling sites of EPC Group 2");
assert.equal(tamperRipples.length, 4, "Site 3 tamper break must propagate CRITICAL contagion to 4 sibling sites of EPC Group 3");
assert.equal(vendor4Or5Ripples.length, 0, "Clean contractors (EPC Groups 4 & 5) must receive ZERO false contagion ripples");
assert.ok(elapsedMs < 250, `25-project portfolio orchestration must run fast (got ${elapsedMs} ms)`);
console.log(`[PASS] 25-Project Cross-Site Contagion: ${matrix.totals.rippleAlertCount} ripples (4 tamper, 4 lien, 4 BOQ drift, 0 false positives) in ${elapsedMs} ms`);

// 3. Verify Day-1 Field Pages are Ungated (no ProjectArtifactGate)
for (const p of ["app/materials/reconciliation/page.tsx", "app/quality/ncr/page.tsx"]) {
  const txt = fs.readFileSync(p, "utf8");
  assert.ok(!txt.includes("ProjectArtifactGate"), `${p} must not block Day-1 field users behind ProjectArtifactGate`);
}
console.log("[PASS] Day-1 Ungating: /materials/reconciliation and /quality/ncr open directly without BIM prerequisite");

// 4. Verify UI Surface Ripple Wiring & Zero Ghost Fallbacks
const varPage = fs.readFileSync("app/contracts/variations/page.tsx", "utf8");
assert.ok(!varPage.includes("Gomti Nagar Extension Commercial Hub Ph-1"), "Variations page must have zero legacy ghost fallback");
assert.ok(varPage.includes("loadProjectLedgerSnapshot"), "Variations page must ripple live RA_BILL extra items & BOQ overruns");

const consolePage = fs.readFileSync("app/console/page.tsx", "utf8");
assert.ok(consolePage.includes("/api/v2/defense-gate") && consolePage.includes("crossSiteRipples"), "Console must wire live Defense Gate & Cross-Site Ripples");

const warRoomPage = fs.readFileSync("app/executive/war-room/page.tsx", "utf8");
assert.ok(warRoomPage.includes("crossSiteRipples") && warRoomPage.includes("boqOverrunCount"), "War Room must render BOQ drift & cross-site contagion");
console.log("[PASS] Zero-Ghost Variations & UI Ripple Wiring (/console, /executive/war-room, /contracts/variations)");

// 5. Verify /projects Portfolio Command Strip & /api/portfolio/rollup v2 Bridge (v5.9.7)
const projectsPage = fs.readFileSync("app/projects/page.tsx", "utf8");
assert.ok(projectsPage.includes("/api/v2/portfolio-rollup"), "/projects must hydrate live /api/v2/portfolio-rollup");
assert.ok(projectsPage.includes("averageDefenseScore") && projectsPage.includes("incomingRippleCount"), "/projects must render portfolio defense score & per-site ripple counts");

const legacyRollup = fs.readFileSync("app/api/portfolio/rollup/route.ts", "utf8");
assert.ok(legacyRollup.includes("requireV1ApiSession") && legacyRollup.includes("loadLivePortfolioRipple"), "/api/portfolio/rollup must preserve v1 guard while bridging v2Portfolio");
console.log("[PASS] Projects Hub Portfolio Strip & /api/portfolio/rollup v2 Bridge (v5.9.7)");

console.log("\n[ALL PASS] v5.9.6 Multi-Project Ripple & Orchestration CI Gate verified.");
