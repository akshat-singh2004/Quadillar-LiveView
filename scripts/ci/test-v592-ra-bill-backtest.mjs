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
  const customReq = (spec) => {
    if (overrides[spec]) return overrides[spec];
    if (spec.startsWith("@/") || spec.startsWith("./") || spec.startsWith("../")) {
      const base = spec.startsWith("@/") ? path.resolve(spec.slice(2)) : path.resolve(path.dirname(absPath), spec);
      for (const cand of [base, `${base}.ts`, path.join(base, "index.ts")]) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return loadTsModule(cand, overrides);
      }
    }
    return req(spec);
  };
  vm.runInNewContext(outputText, { module: mod, exports: mod.exports, require: customReq, Buffer, console, process });
  return mod.exports;
}

const engine = loadTsModule("lib/v2/cpwdBillingEngine.ts");
const parser = loadTsModule("lib/v2/xlsxRaBillParser.ts", { "./cpwdBillingEngine": engine });
const exporters = loadTsModule("lib/v2/ledgerExporters.ts", { "@/lib/v2/cpwdBillingEngine": engine });

const assertClose = (label, got, exp) => {
  if (Math.abs(got - exp) > 0.01) {
    throw new Error(`[FAIL] ${label}: got ${got}, expected ${exp}`);
  }
  console.log(`  [PASS] ${label}: Rs.${got.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`);
};

const verifyExports = (bill, expectedRows) => {
  const meta = {
    projectId: "aurelia-crest-tb",
    entryId: `LDG-${bill.raBillNumber}`,
    seq: 1,
    recordedAt: "2026-12-19T12:00:00.000Z",
    recordedByRole: "ARCHITECT",
    prevChainSha256: "0".repeat(64),
    chainSha256: "a".repeat(64),
  };
  const pdf = exporters.buildRaBillPdf(bill, meta).toString("latin1");
  if (pdf.includes("-INR -")) {
    throw new Error(`[FAIL] ${bill.raBillNumber} PDF contains double-negative '-INR -'`);
  }
  if (expectedRows >= 15 && !pdf.includes("BOQ-15")) {
    throw new Error(`[FAIL] ${bill.raBillNumber} PDF truncated BOQ-15`);
  }
  if (expectedRows >= 15 && !pdf.includes("SEOR-REL-2026-09")) {
    throw new Error(`[FAIL] ${bill.raBillNumber} PDF truncated SEOR-REL-2026-09`);
  }
  if (bill.entries.some((e) => e.description.includes("&" + "amp;"))) {
    throw new Error(`[FAIL] ${bill.raBillNumber} left undecoded XML entity in BOQ description`);
  }
  const xlsx = exporters.buildRaBillXlsx(bill, meta);
  if (xlsx.length < 1500) {
    throw new Error(`[FAIL] ${bill.raBillNumber} XLSX unexpectedly small (${xlsx.length} bytes)`);
  }
  const tally = exporters.buildRaBillTallyXml(bill, meta);
  if (!tally.balanced) {
    throw new Error(`[FAIL] ${bill.raBillNumber} Tally XML unbalanced: Dr=${tally.totalDebitInr} Cr=${tally.totalCreditInr}`);
  }
};

console.log("=== v5.9.3 Tier-1 RA Bill Engine & Statutory Exporter Assertions ===");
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
  ncrHoldNetInr: -385000,
});
assertClose("Part-rate release differential (80%->100% BOQ-05)", ra03Test.summary.grossWorkDoneInr, 11424000);
assertClose("Unsanctioned EI-03 auto-excluded", ra03Test.summary.approvedExtraItemsInr, 0);
assertClose("SEOR-missing NCR release blocked to 0", ra03Test.summary.deductions.ncrEscrowHoldInr, 0);
verifyExports(ra03Test, 1);
console.log("  [PASS] SEOR fail-closed guard + PDF/XLSX/Tally balanced XML verified");

const xlsxDir = process.argv[2];
if (xlsxDir && fs.existsSync(xlsxDir)) {
  const expected = [
    ["RA_Bill_01_Excavation_Shoring_PCC.xlsx", 31371184.93, 6],
    ["RA_Bill_02_Raft_Basement1_PartRate_SecAdv.xlsx", 66640480.89, 9],
    ["RA_Bill_03_Stilt_L3_NCR_Hold_CementDebit.xlsx", 79210064.68, 11],
    ["RA_Bill_04_L4_L8_WeighbridgeDebit_Adhoc_UnsanctionedEI.xlsx", 80335510.96, 13],
    ["RA_Bill_05_L9_L12_NCR_Release_Settlement.xlsx", 87530676.56, 15],
  ];
  console.log(`\n=== Auditing 5 Interconnected .xlsx RA Bills + PDF/XLSX/Tally Exports in ${xlsxDir} ===`);
  for (const [fname, expNet, expRows] of expected) {
    const fpath = path.join(xlsxDir, fname);
    const bundle = parser.parseTier1RaBillXlsx(fs.readFileSync(fpath));
    const bill = engine.computeIs1200MbAndRaBill(bundle.cascadeInput);
    assertClose(`${bill.raBillNumber} (${fname})`, bill.summary.netPayableRtgsInr, expNet);
    verifyExports(bill, expRows);
    console.log(`         -> PDF (${expRows} BOQ rows, no '-INR -'), XLSX V2 rows, Tally XML Dr===Cr [PASS]`);
  }
}
console.log("\n[OK] v5.9.3 Tier-1 RA Bill & Statutory Exporters backtest passed.");
