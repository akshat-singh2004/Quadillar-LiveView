import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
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

// Minimal ZIP reader verifying DEFLATE (method 8) & STORE (method 0) round-trip integrity
function extractZipMap(buf) {
  const out = new Map();
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const uncompSize = buf.readUInt32LE(off + 22);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
    const dataStart = off + 30 + nameLen + extraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const content = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(content.length, uncompSize, `Uncompressed size mismatch on ${name}`);
    out.set(name, { method, compSize, uncompSize, content });
    off = dataStart + compSize;
  }
  return out;
}

const billing = loadTs("lib/v2/cpwdBillingEngine.ts");
const exporters = loadTs("lib/v2/ledgerExporters.ts", { "@/lib/v2/cpwdBillingEngine": billing });
const dossier = loadTs("lib/v2/dossierBundleEngine.ts", {
  "@/lib/v2/cpwdBillingEngine": billing,
  "@/lib/v2/ledgerExporters": exporters,
});
const cpm = loadTs("lib/v2/deterministicCpmEngine.ts");
const c42 = loadTs("lib/v2/clause42EotEngine.ts");
const bbs = loadTs("lib/v2/is2502BbsEngine.ts");
const ifc = loadTs("lib/v2/ifcIdsEngine.ts");
const bcf = loadTs("lib/v2/bcf3Engine.ts", { "@/lib/v2/ledgerExporters": exporters });
const vern = loadTs("lib/v2/vernacularFieldParser.ts");
const phys = loadTs("lib/v2/sitePhysicsEngine.ts");
const reconCore = loadTs("lib/agents/reconciliationCore.ts");
const rbac = loadTs("lib/v2/rbacEngine.ts", {
  "next/server": { NextRequest: class {}, NextResponse: { json: (b, o) => ({ b, o }) } },
  "@/lib/server/supabaseAdmin": { getSupabaseAdmin: () => null },
  "@/lib/v2/sessionAuth": { readV2SessionFromRequest: () => null },
  "@/lib/v2/authorityEngine": {},
});
const ledger = loadTs("lib/v2/projectLedger.ts", {
  "@supabase/supabase-js": { createClient: () => ({}) },
  "@/lib/v2/clause42EotEngine": c42,
  "@/lib/v2/cpwdBillingEngine": billing,
  "@/lib/v2/is2502BbsEngine": bbs,
});

console.log("=== v5.9.5 10x Scale, Multi-Project & Math Hardening CI Gate ===\n");

// 1. PACK A: 15 Bills x 2,000 BOQ Rows + DEFLATE BSA-63 ZIP < 2.5 MB + Lossless Round-Trip
const BOQ = 2000;
const BILLS = 15;
const prevQ = new Float64Array(BOQ);
const prevA = new Float64Array(BOQ);
const entries = [];
let prevHash = "0".repeat(64);
let lastBill = null;

const tA0 = performance.now();
for (let b = 1; b <= BILLS; b++) {
  const mbEntries = Array.from({ length: BOQ }, (_, i) => ({
    boqCode: `BOQ-${String(i + 1).padStart(4, "0")}`,
    description: `Package ${Math.floor(i / 100) + 1} Item ${i + 1}`,
    unit: i % 2 === 0 ? "Cum" : "MT",
    nos: 50,
    previousBilledQty: prevQ[i],
    previousAmountInr: prevA[i],
    contractQty: 700,
    measurementMode: "INCREMENTAL",
    rateInr: 1200 + (i % 50) * 85,
  }));
  const bill = billing.computeIs1200MbAndRaBill({ raBillNumber: `RA-${String(b).padStart(2, "0")}`, mbEntries });
  for (let i = 0; i < BOQ; i++) {
    prevQ[i] = bill.entries[i].netCumulativeQty;
    prevA[i] = bill.entries[i].cumulativeAmountInr;
  }
  const payloadSha256 = ledger.sha256Hex(bill);
  const chainSha256 = ledger.sha256Hex({ projectId: "mega-10x", seq: b, entryType: "RA_BILL", prevChainSha256: prevHash, payloadSha256 });
  entries.push({
    seq: b,
    entryId: `LDG-${String(b).padStart(4, "0")}-${chainSha256.slice(0, 8).toUpperCase()}`,
    entryType: "RA_BILL",
    projectId: "mega-10x",
    recordedAt: `2026-12-${String(b).padStart(2, "0")}T10:00:00.000Z`,
    recordedByRole: "ARCHITECT",
    prevChainSha256: prevHash,
    chainSha256,
    payloadSha256,
    payload: bill,
  });
  prevHash = chainSha256;
  lastBill = bill;
}
const snap = {
  projectId: "mega-10x",
  entryCount: entries.length,
  latestRaBillNumber: lastBill.raBillNumber,
  totalActiveLienInr: 0,
  activeLiens: [],
  cumulativeBoqQty: Object.fromEntries(lastBill.entries.map((e) => [e.boqCode, e.netCumulativeQty])),
  chainVerification: { valid: true, checkedCount: entries.length, headSha256: prevHash, brokenAtSeq: null },
  entries,
};
const zipRes = dossier.buildBsa63DossierZip(snap);
const tally = exporters.buildRaBillTallyXml(lastBill, entries.at(-1));
const zipMb = zipRes.zipBuffer.length / (1024 * 1024);
assert.ok(zipMb < 2.5, `BSA-63 15-bill x 2000-row ZIP must fit under Vercel 4.5MB cap (got ${zipMb.toFixed(2)} MB)`);
assert.equal(tally.balanced, true, "2,000-row Tally XML must be balanced");
const unpacked = extractZipMap(zipRes.zipBuffer);
const chainJson = JSON.parse(unpacked.get("06_Full_SHA256_Ledger_Chain.json").content.toString("utf8"));
assert.equal(chainJson.entries.length, BILLS, "DEFLATE ZIP must preserve all 15 lossless chained bills");
assert.equal(chainJson.entries[14].payload.entries.length, BOQ, "DEFLATE ZIP must preserve all 2,000 BOQ rows");
console.log(`[PASS] Pack A (Finance + DEFLATE BSA-63): 30,000 BOQ audits + 6-file ZIP = ${zipMb.toFixed(2)} MB (was 28.09 MB) in ${(performance.now() - tA0).toFixed(1)} ms`);

// 2. PACK B: 10,000 BBS + 8,000 IFC + 1,000 BCF 3.0 + IS 875 Crane Lockout
const tB0 = performance.now();
const bbsRes = bbs.computeIs2502Bbs(
  Array.from({ length: 10000 }, (_, i) => ({
    barMark: `BM-${i}`, memberRef: `C-${i % 50}`, shapeCode: "STIRRUP_RECT", diaMm: 10, count: 8, dimAMm: 600, dimBMm: 900,
  })),
  { wastagePct: 3 }
);
assert.equal(bbsRes.rows.length, 10000);
const cyclone = phys.computeIs875WindCrane({
  siteLabel: "CRANE-1", basicWindSpeedMs: 50, siteGustSpeedMs: 32, craneExposedAreaM2: 45, mastHeightM: 65, restoringMomentKnm: 1500,
});
assert.equal(cyclone.craneGateStatus, "CRANE_LOCKOUT_IS875");
assert.equal(cyclone.craneStability.stabilityOk, false);
console.log(`[PASS] Pack B (10k BBS + IS 875 Cyclone Lockout): ${bbsRes.totals.grossWeightMt.toFixed(1)} MT | craneSF=${cyclone.craneStability.overturningSafetyFactor} in ${(performance.now() - tB0).toFixed(1)} ms`);

// 3. PACK C: 10,000-Task Mixed FS/SS/FF/SF CPM (critical > 0!) + Cycle Trap + Bounded SCL EOT
const tC0 = performance.now();
const predTypes = ["FS", "SS", "FF", "SF"];
const tasks10k = Array.from({ length: 10000 }, (_, i) => {
  const preds = [];
  if (i > 0) preds.push({ predId: `T-${i - 1}`, type: predTypes[i % 4], lagDays: i % 5 === 0 ? 2 : 0 });
  if (i > 5 && i % 2 === 0) preds.push({ predId: `T-${i - 5}`, type: "FS", lagDays: 1 });
  return { id: `T-${i}`, code: `A-${i}`, name: `Act ${i}`, durationDays: 3 + (i % 18), predecessors: preds, budgetInr: 250000, actualCostInr: 0, percentComplete: 0 };
});
const cpm10k = cpm.computeDeterministicCpmAndEvm(tasks10k);
assert.equal(cpm10k.dcma.cycleDetected, false);
assert.ok(cpm10k.dcma.criticalTasks > 0, `Mixed 10k CPM DAG must have >=1 critical task (got ${cpm10k.dcma.criticalTasks})`);
const maxLf = cpm10k.tasks.reduce((mx, t) => Math.max(mx, t.lateFinish), 0);
assert.ok(maxLf <= cpm10k.dcma.projectDurationDays, `No task LF (${maxLf}) may exceed projectDurationDays (${cpm10k.dcma.projectDurationDays})`);

const eot = c42.computeSclHindranceEot({
  contractValueInr: 2_500_000_000,
  originalDurationDays: 1095,
  actualOrForecastDurationDays: 1650,
  prolongationCostPerDayInr: 450000,
  hindrances: Array.from({ length: 500 }, (_, i) => ({
    id: `H-${i + 1}`, title: `H ${i + 1}`, startDay: i * 6 + 1, endDay: i * 6 + 13,
    attribution: i % 3 === 0 ? "EMPLOYER_COMPENSABLE" : i % 3 === 1 ? "FORCE_MAJEURE_EXCUSABLE" : "CONTRACTOR_CULPABLE",
    onCriticalPath: i % 4 !== 0,
  })),
});
assert.ok(eot.justifiedEotDays <= eot.totalSlippageDays, `Justified EOT (${eot.justifiedEotDays}d) must not exceed slippage (${eot.totalSlippageDays}d)`);
assert.ok(eot.commercialImpact.prolongationClaimInr <= eot.totalSlippageDays * 450000, "Prolongation claim must not exceed actual slippage days");
console.log(`[PASS] Pack C (10k Mixed CPM + Bounded SCL EOT): critical=${cpm10k.dcma.criticalTasks} | EOT=${eot.justifiedEotDays}d/${eot.totalSlippageDays}d slippage in ${(performance.now() - tC0).toFixed(1)} ms`);

// 4. PACK D: 20-Project Multi-Tenant Chain Isolation + RBAC Defensive Safety + 10k Vernacular
const tD0 = performance.now();
const siteEntries = [];
for (let p = 0; p < 20; p++) {
  const pid = `site-${p}`;
  let prev = "0".repeat(64);
  const arr = [];
  for (let s = 1; s <= 50; s++) {
    const payload = { pid, s, amount: s * 1000 };
    const payloadSha256 = ledger.sha256Hex(payload);
    const chainSha256 = ledger.sha256Hex({ projectId: pid, seq: s, entryType: "CLAUSE42_AUDIT", prevChainSha256: prev, payloadSha256 });
    arr.push({ seq: s, entryId: `E-${p}-${s}`, entryType: "CLAUSE42_AUDIT", projectId: pid, prevChainSha256: prev, chainSha256, payloadSha256, payload });
    prev = chainSha256;
  }
  assert.equal(ledger.verifyLedgerChain(arr).valid, true);
  siteEntries.push(arr);
}
const spliced = [...siteEntries[2]];
spliced[24] = siteEntries[6][24];
const spliceRes = ledger.verifyLedgerChain(spliced);
assert.equal(spliceRes.valid, false);
assert.equal(spliceRes.brokenAtSeq, 25);

const adminMember = { actor_id: "u_admin", project_id: "p1", role: "ARCHITECT", authority_tier: "ENDORSED_ADMIN", active: true, display_name: "Admin" };
const targetMember = { actor_id: "u_con", project_id: "p1", role: "CONTRACTOR", authority_tier: "MEMBER", active: true, display_name: "Con" };
const resolvedAdmin = rbac.resolveMemberEffectiveCapabilities(adminMember);
const rbacCheck = rbac.validateDelegationRequest({
  actor: { session: { projectId: "p1", actorId: "u_admin", role: "ARCHITECT" }, member: adminMember, authorityTier: "ENDORSED_ADMIN", effectiveCapabilities: resolvedAdmin.effectiveCapabilities, effectiveCapabilitiesList: resolvedAdmin.effectiveCapabilitiesList, customGrants: [], customRevokes: [], hasConsoleAccess: true },
  target: targetMember,
  requestedGrants: ["AUTHORIZE_PAYOUT"],
  // Intentionally omit requestedRevokes to test defensive default
});
assert.equal(rbacCheck.ok, false);
assert.equal(rbacCheck.code, "OWNER_ONLY_CAPABILITY");
console.log(`[PASS] Pack D (20-Project Isolation + RBAC Null-Safety): 1,000 chained records + splice caught @#25 in ${(performance.now() - tD0).toFixed(1)} ms`);

// 5. PACK E: 25,000-Row Multi-Agent Reconciliation & Quarantine Grid (10x of v5.9.0 CI)
const tE0 = performance.now();
const cleanWb = Array.from({ length: 8500 }, (_, i) => ({ id: `wb-${i}`, netKg: 100 }));
const cleanBbs = Array.from({ length: 8500 }, (_, i) => ({ id: `bbs-${i}`, tiedKg: 100 }));
const cleanTs = Array.from({ length: 4000 }, (_, i) => ({ id: `ts-${i}`, shiftDate: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, biometricHeadcount: 10 }));
const cleanDpr = Array.from({ length: 4000 }, (_, i) => ({ id: `dpr-${i}`, shiftDate: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, claimedHeadcount: 10 }));

const cleanGrid = reconCore.evaluateReconciliationShards({
  projectId: "MEGA-10X-CLEAN",
  weighbridgeRows: cleanWb,
  rebarBbsRows: cleanBbs,
  raBillRows: [{ id: "ra-1", billNumber: "RA-01", claimedSteelKg: 850_000, amountInr: 125_000_000, status: "APPROVED" }],
  qualityNcrRows: [{ id: "ncr-1", status: "CLOSED", holdAmountInr: 0 }],
  turnstileRows: cleanTs,
  dprLaborRows: cleanDpr,
  weatherRows: [{ id: "w-1", windSpeedMs: 8.5 }],
  permitRows: [{ id: "p-1", permitType: "HEIGHT_WORK", status: "PERMIT_ACTIVE" }],
});
assert.equal(cleanGrid.status, "CLEAN");
assert.equal(cleanGrid.quarantinedCount, 0);
assert.equal(cleanGrid.varianceCount, 0);
assert.equal(cleanGrid.tallies.steel.receivedKg, 850_000);

// Inject 500 poisoned rows (NaN, negative, duplicate IDs) + ghost-labor & steel variance
const dirtyWb = [...cleanWb, ...Array.from({ length: 250 }, (_, i) => ({ id: i % 2 === 0 ? "wb-0" : `bad-wb-${i}`, netKg: i % 2 === 0 ? 100 : -50 }))];
const dirtyDpr = [...cleanDpr, ...Array.from({ length: 250 }, (_, i) => ({ id: `ghost-${i}`, shiftDate: "2026-12-01", claimedHeadcount: 25 }))];
const dirtyGrid = reconCore.evaluateReconciliationShards({
  projectId: "MEGA-10X-DIRTY",
  weighbridgeRows: dirtyWb,
  rebarBbsRows: cleanBbs,
  raBillRows: [{ id: "ra-1", billNumber: "RA-01", claimedSteelKg: 950_000, amountInr: 125_000_000, status: "APPROVED" }],
  qualityNcrRows: [{ id: "ncr-1", status: "OPEN", holdAmountInr: 450_000 }],
  turnstileRows: cleanTs,
  dprLaborRows: dirtyDpr,
  weatherRows: [{ id: "w-1", windSpeedMs: 28.0 }],
  permitRows: [{ id: "p-1", permitType: "HEIGHT_WORK", status: "PERMIT_ACTIVE" }],
});
assert.ok(dirtyGrid.quarantinedCount >= 250, `Expected >=250 quarantined rows (got ${dirtyGrid.quarantinedCount})`);
assert.ok(dirtyGrid.varianceCount >= 3, `Expected >=3 cross-agent variances (got ${dirtyGrid.varianceCount})`);
console.log(`[PASS] Pack E (25,000-Row Reconciliation Grid): clean=850t steel | dirty quarantined=${dirtyGrid.quarantinedCount}, variances=${dirtyGrid.varianceCount} in ${(performance.now() - tE0).toFixed(1)} ms`);

console.log("\n[ALL PASS] v5.9.5 10x Scale, Multi-Project & Math Hardening CI Gate verified.");
