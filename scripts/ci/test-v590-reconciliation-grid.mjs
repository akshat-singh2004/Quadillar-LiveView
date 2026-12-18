import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const tmpDir = path.resolve(".tmp-v590-grid-test");
fs.rmSync(tmpDir, { recursive: true, force: true });

try {
  execSync(
    `npx tsc --target ES2022 --module commonjs --esModuleInterop --skipLibCheck --outDir "${tmpDir}" lib/agents/reconciliationCore.ts`,
    { stdio: "pipe" }
  );

  const require = createRequire(import.meta.url);
  const { evaluateReconciliationShards } = require(path.join(tmpDir, "reconciliationCore.js"));

  // Test 1: Large clean 2,400-row dataset must pass with 0 variances and 0 quarantined rows
  const cleanWb = Array.from({ length: 800 }, (_, i) => ({ id: `wb-${i}`, netKg: 100 })); // 80,000 kg
  const cleanBbs = Array.from({ length: 800 }, (_, i) => ({ id: `bbs-${i}`, tiedKg: 100 })); // 80,000 kg
  const cleanTurnstile = Array.from({ length: 400 }, (_, i) => ({
    id: `ts-${i}`,
    shiftDate: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
    biometricHeadcount: 10,
  }));
  const cleanDpr = Array.from({ length: 400 }, (_, i) => ({
    id: `dpr-${i}`,
    shiftDate: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
    claimedHeadcount: 10,
  }));

  const t0 = performance.now();
  const cleanRes = evaluateReconciliationShards({
    projectId: "REAL-SITE-CLEAN",
    weighbridgeRows: cleanWb,
    rebarBbsRows: cleanBbs,
    raBillRows: [{ id: "ra-1", billNumber: "RA-01", claimedSteelKg: 80_000, amountInr: 12_500_000, status: "APPROVED" }],
    qualityNcrRows: [{ id: "ncr-1", status: "CLOSED", holdAmountInr: 0 }],
    turnstileRows: cleanTurnstile,
    dprLaborRows: cleanDpr,
    weatherRows: [{ id: "w-1", windSpeedMs: 8.5 }],
    permitRows: [{ id: "p-1", permitType: "HEIGHT_WORK", status: "PERMIT_ACTIVE" }],
  });
  const elapsedMs = Math.round(performance.now() - t0);

  assert.equal(cleanRes.status, "CLEAN", "Clean 2,400-row dataset must be CLEAN");
  assert.equal(cleanRes.quarantinedCount, 0);
  assert.equal(cleanRes.varianceCount, 0);
  assert.equal(cleanRes.tallies.steel.receivedKg, 80_000);

  // Test 2: Inject corrupted records (NaN, negative kg, duplicate ID, missing ID) + all 4 cross-agent anomalies
  const dirtyRes = evaluateReconciliationShards({
    projectId: "REAL-SITE-STRESS",
    weighbridgeRows: [
      ...cleanWb.slice(0, 750), // 75,000 kg clean (short vs 80,000 billed = 6.25% Clause 42 breach!)
      { id: "wb-corrupt-nan", netKg: Number.NaN },
      { id: "wb-corrupt-neg", netKg: -9500 },
      { id: "", netKg: 500 },
      { id: "wb-0", netKg: 100 }, // duplicate ID
    ],
    rebarBbsRows: cleanBbs,
    raBillRows: [{ id: "ra-06", billNumber: "RA-06", claimedSteelKg: 80_000, amountInr: 34_200_000, status: "APPROVED" }],
    qualityNcrRows: [
      { id: "ncr-open", status: "OPEN", holdAmountInr: 245_000, measuredMpa: 37.56, targetMpa: 40 },
      { id: "ncr-bad-mpa", status: "OPEN", holdAmountInr: 10_000, measuredMpa: 999 },
    ],
    turnstileRows: [{ id: "ts-1", shiftDate: "2026-12-18", biometricHeadcount: 100 }],
    dprLaborRows: [{ id: "dpr-1", shiftDate: "2026-12-18", claimedHeadcount: 122 }],
    weatherRows: [
      { id: "w-gust", windSpeedMs: 16.4 },
      { id: "w-corrupt", windSpeedMs: 999 },
    ],
    permitRows: [{ id: "ptw-1", permitType: "HEIGHT_WORK", status: "PERMIT_ACTIVE" }],
  });

  assert.equal(dirtyRes.status, "QUARANTINE_REQUIRED");
  assert.equal(dirtyRes.quarantinedCount, 6, "Must isolate all 6 corrupted/duplicate rows");
  assert.equal(dirtyRes.tallies.steel.receivedKg, 75_000, "Corrupted NaN/negative rows must NOT taint clean steel total");
  assert.equal(dirtyRes.varianceCount, 4, "Must trigger all 4 cross-agent tally variances");
  const codes = new Set(dirtyRes.variances.map((v) => v.code));
  for (const expected of [
    "STEEL_CLAUSE42_MISMATCH",
    "QUALITY_HOLD_PAYOUT_CONFLICT",
    "LABOR_GHOST_HEADCOUNT_GAP",
    "WIND_SAFETY_INTERLOCK_BREACH",
  ]) {
    assert.ok(codes.has(expected), `Missing expected variance: ${expected}`);
  }

  // Test 3: Static verification that CouncilSynapse defaults acknowledged to false
  const synapseSrc = fs.readFileSync("lib/agents/synapse.ts", "utf8");
  assert.ok(
    synapseSrc.includes("acknowledged: Boolean(event.autoAcknowledge)"),
    "CouncilSynapse must not hardcode acknowledged: true"
  );

  console.log(
    `[PASS] v5.9.0 Reconciliation Grid stress test passed (2,400+ rows in ${elapsedMs}ms | 6/6 corrupted rows isolated | 4/4 cross-agent tallies caught).`
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
