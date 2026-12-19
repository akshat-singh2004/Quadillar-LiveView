import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

const req = createRequire(import.meta.url);

function loadTsModule(filePath, overrides = {}) {
  const absPath = path.resolve(filePath);
  const code = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  const customReq = (spec) => (overrides[spec] ? overrides[spec] : req(spec));
  vm.runInNewContext(outputText, { module: mod, exports: mod.exports, require: customReq, Buffer, console, process });
  return mod.exports;
}

const engine = loadTsModule("lib/v2/cpwdBillingEngine.ts");
const parser = loadTsModule("lib/v2/xlsxRaBillParser.ts", { "./cpwdBillingEngine": engine });

const assertClose = (label, got, exp) => {
  if (Math.abs(got - exp) > 0.01) {
    throw new Error(`[FAIL] ${label}: got ${got}, expected ${exp}`);
  }
  console.log(`  [PASS] ${label}: Rs.${got.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`);
};

// Verify SEOR fail-closed release rule + Part-Rate release + Post-GST Secured Advance + Unsanctioned EI exclusion
console.log("=== v5.9.2 Tier-1 RA Bill Engine Unit Assertions ===");
const ra03Test = engine.computeIs1200MbAndRaBill({
  raBillNumber: "RA-03",
  mbEntries: [
    { boqCode: "BOQ-05", description: "Raft M40", unit: "Cum", nos: 800, previousBilledQty: 2800, previousAmountInr: 18816000, contractQty: 3600, partRatePct: 100, measurementMode: "INCREMENTAL", rateInr: 8400 },
  ],
  extraItems: [
    { code: "EI-03", description: "Unsanctioned Bracing", unit: "MT", rateInr: 120000, previousQty: 0, currentQty: 3.5, tsRef: "PENDING_TS", status: "REJECTED_NO_TS" },
  ],
  securedAdvanceNetInr: -419998.2,
  materialPenalRecoveryInr: 112500,
  weighbridgeDebitNoteInr: 78400,
  ncrHoldNetInr: -385000, // Attempted release WITHOUT seorReleaseRef -> MUST FAIL CLOSED!
});
assertClose("Part-rate release differential (80%->100% BOQ-05)", ra03Test.summary.grossWorkDoneInr, 11424000);
assertClose("Unsanctioned EI-03 auto-excluded", ra03Test.summary.approvedExtraItemsInr, 0);
assertClose("SEOR-missing NCR release blocked to 0", ra03Test.summary.deductions.ncrEscrowHoldInr, 0);
if (!ra03Test.auditFlags.some((f) => f.code === "SEOR_SIGNOFF_REQUIRED")) {
  throw new Error("Expected SEOR_SIGNOFF_REQUIRED flag when releasing NCR hold without SEOR ref.");
}
console.log("  [PASS] SEOR fail-closed structural hold guard active");

// Optional: If caller passes a directory containing RA_Bill_01..05.xlsx, verify all 5 files to +/-0.00!
const xlsxDir = process.argv[2];
if (xlsxDir && fs.existsSync(xlsxDir)) {
  const expected = [
    ["RA_Bill_01_Excavation_Shoring_PCC.xlsx", 31371184.93],
    ["RA_Bill_02_Raft_Basement1_PartRate_SecAdv.xlsx", 66640480.89],
    ["RA_Bill_03_Stilt_L3_NCR_Hold_CementDebit.xlsx", 79210064.68],
    ["RA_Bill_04_L4_L8_WeighbridgeDebit_Adhoc_UnsanctionedEI.xlsx", 80335510.96],
    ["RA_Bill_05_L9_L12_NCR_Release_Settlement.xlsx", 87530676.56],
  ];
  console.log(`\n=== Auditing 5 Interconnected .xlsx RA Bills in ${xlsxDir} ===`);
  for (const [fname, expNet] of expected) {
    const fpath = path.join(xlsxDir, fname);
    const bundle = parser.parseTier1RaBillXlsx(fs.readFileSync(fpath));
    const bill = engine.computeIs1200MbAndRaBill(bundle.cascadeInput);
    assertClose(`${bill.raBillNumber} (${fname})`, bill.summary.netPayableRtgsInr, expNet);
  }
}
console.log("\n[OK] v5.9.2 Tier-1 RA Bill backtest passed.");
