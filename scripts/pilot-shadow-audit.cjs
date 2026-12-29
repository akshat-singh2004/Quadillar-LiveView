#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Quadillar LiveView — 1-Command Zero-Cost Shadow-Audit CLI (v11.5.0)
 *
 * Ingests real contractor deliverables (.xlsx/.csv RA Bill, Primavera P6 .xer/.csv,
 * IFC .ifc, IS 2502 BBS .csv) through the hardened v11.5.0 deterministic kernel
 * and exports a client-ready audit dossier:
 *   - audit-summary.md          (Executive leakage & interlock brief)
 *   - audit-report.json         (Full machine-readable ripple + defense payload)
 *   - ra-bill-certified.pdf     (BSA-63 stamped IS 1200 certified RA Bill PDF)
 *   - ra-bill-certified.xlsx    (OpenXML workbook)
 *   - tally-prime-voucher.xml   (Double-entry balanced TallyPrime XML)
 *   - bsa63-dossier.zip         (SHA-256 sealed evidentiary archive)
 *
 * Usage:
 *   npm run pilot:audit -- --demo-fixture
 *   npm run pilot:audit -- --project "LUCKNOW-TOWER-A" --bill ./ra04.xlsx --xer ./master.xer --ifc ./arch.ifc
 *   npm run pilot:audit -- --bill ./mb.csv --bbs ./rebar.csv --issued-steel-mt 52.5 --steel-rate 62000
 */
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

const { parseTier1RaBillXlsx } = require("@/lib/v2/xlsxRaBillParser");
const { parsePrimaveraXer, parseScheduleCsv, computeDeterministicCpmAndEvm } = require("@/lib/v2/deterministicCpmEngine");
const { runIfcIdsAudit } = require("@/lib/v2/ifcIdsEngine");
const { parseBbsCsv, computeIs2502Bbs } = require("@/lib/v2/is2502BbsEngine");
const { evaluateDynamicRippleCascade } = require("@/lib/v2/dynamicRippleOrchestrator");
const { buildInterlockContextFromCascade, evaluateRaBillWriteGate } = require("@/lib/v2/liveInterlockBridge");
const { buildRaBillPdf, buildRaBillXlsx, buildRaBillTallyXml } = require("@/lib/v2/ledgerExporters");
const { buildBsa63DossierZip } = require("@/lib/v2/dossierBundleEngine");
const { stripBom, parseCsvLine, parseIndianNumber } = require("@/lib/v2/safeIngestion");

function parseArgs(argv) {
  const opts = { demoFixture: false, gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--demo-fixture") opts.demoFixture = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith("--")) {
        opts[key] = val;
        i++;
      }
    }
  }
  return opts;
}

function formatInr(n) {
  const val = Number(n) || 0;
  return `INR ${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseFlatBillCsv(csvText, raBillNumber = "RA-BILL-AUDIT-01") {
  const lines = stripBom(csvText).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("Bill CSV must contain a header row and at least one data row.");
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
  const col = (...names) => headers.findIndex((h) => names.some((n) => h === n || h.includes(n)));

  const iCode = col("boqcode", "itemcode", "code", "boq");
  const iDesc = col("description", "desc", "item", "particulars");
  const iUnit = col("unit", "uom");
  const iNos = col("nos", "qty", "quantity", "currentqty", "netqty");
  const iL = col("lengthm", "length");
  const iB = col("breadthm", "breadth", "width");
  const iD = col("depthm", "depth", "height");
  const iDed = col("deductionqty", "deduction");
  const iPrev = col("previousbilledqty", "prevqty", "previousqty");
  const iContract = col("contractqty", "boqqty", "agreementqty");
  const iPart = col("partratepct", "partrate");
  const iRate = col("rateinr", "rate", "unitrate");

  const mbEntries = [];
  for (let r = 1; r < lines.length; r++) {
    const cells = parseCsvLine(lines[r]);
    const code = (iCode >= 0 ? cells[iCode] : `BOQ-${String(r).padStart(2, "0")}`)?.trim();
    const rateInr = iRate >= 0 ? parseIndianNumber(cells[iRate], 0) : 0;
    const nos = iNos >= 0 ? parseIndianNumber(cells[iNos], 0) : 0;
    if (!code || (rateInr <= 0 && nos <= 0)) continue;

    const entry = {
      boqCode: code.toUpperCase(),
      description: (iDesc >= 0 ? cells[iDesc] : `Item ${code}`).trim() || `Item ${code}`,
      unit: (iUnit >= 0 ? cells[iUnit] : "cum").trim() || "cum",
      nos,
      rateInr,
    };
    if (iL >= 0 && cells[iL]) entry.lengthM = parseIndianNumber(cells[iL], 1);
    if (iB >= 0 && cells[iB]) entry.breadthM = parseIndianNumber(cells[iB], 1);
    if (iD >= 0 && cells[iD]) entry.depthM = parseIndianNumber(cells[iD], 1);
    if (iDed >= 0 && cells[iDed]) entry.deductionQty = parseIndianNumber(cells[iDed], 0);
    if (iPrev >= 0 && cells[iPrev]) entry.previousBilledQty = parseIndianNumber(cells[iPrev], 0);
    if (iContract >= 0 && cells[iContract]) entry.contractQty = parseIndianNumber(cells[iContract], 0);
    if (iPart >= 0 && cells[iPart]) entry.partRatePct = parseIndianNumber(cells[iPart], 100);
    mbEntries.push(entry);
  }
  if (mbEntries.length === 0) throw new Error("No valid BOQ rows extracted from Bill CSV.");
  return { raBillNumber, mbEntries };
}

function buildDemoFixtureInputs() {
  const raBillInput = {
    raBillNumber: "RA-BILL-04-SHADOW",
    gstPct: 18,
    retentionPct: 5,
    tdsPct: 2,
    labourCessPct: 1,
    mbEntries: [
      {
        boqCode: "BOQ-RCC-01",
        description: "M40 RCC Shear Wall & Core Columns (Tower A L4-L5)",
        unit: "cum",
        nos: 420,
        previousBilledQty: 260,
        contractQty: 400, // Deliberate 105% BOQ overrun for audit detection
        rateInr: 9850,
      },
      {
        boqCode: "BOQ-STL-02",
        description: "Fe550D TMT Reinforcement Supply, Cut & Bend",
        unit: "MT",
        nos: 58,
        previousBilledQty: 32,
        contractQty: 65,
        rateInr: 74500,
      },
      {
        boqCode: "BOQ-FRM-03",
        description: "System Aluminium Formwork Staging (85% Part Rate)",
        unit: "sqm",
        nos: 1850,
        previousBilledQty: 1100,
        contractQty: 2200,
        partRatePct: 85,
        rateInr: 680,
      },
    ],
    extraItems: [
      {
        code: "EI-01",
        description: "Unsanctioned Dewatering Sump Extension (No Technical Sanction)",
        unit: "LS",
        rateInr: 485000,
        previousQty: 0,
        currentQty: 1,
        status: "PENDING_TS",
      },
    ],
  };

  const bbsItems = [
    { barMark: "C-01", memberRef: "TOWER-A-COL-L5", shapeCode: "STRAIGHT", diaMm: 25, count: 360, dimAMm: 11800 },
    { barMark: "B-02", memberRef: "TOWER-A-BEAM-L5", shapeCode: "L_BAR", diaMm: 16, count: 520, dimAMm: 6200, dimBMm: 850 },
  ];
  const bbs = computeIs2502Bbs(bbsItems);

  const scheduleTasks = [
    { id: "A1010", code: "A1010", name: "L4 Slab De-shuttering", durationDays: 6, predecessors: [], budgetInr: 1800000, actualCostInr: 1920000, percentComplete: 100 },
    { id: "A1020", code: "A1020", name: "L5 Core Wall Rebar & Formwork", durationDays: 14, predecessors: [{ predId: "A1010", type: "FS", lagDays: 0 }], budgetInr: 4200000, actualCostInr: 2650000, percentComplete: 55 },
    { id: "A1030", code: "A1030", name: "L5 Slab Concrete Pour (M40)", durationDays: 4, predecessors: [{ predId: "A1020", type: "FS", lagDays: 1 }], budgetInr: 3100000, actualCostInr: 0, percentComplete: 0 },
  ];

  const ifcText = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_SCHEMA(('IFC4X3_ADD2'));",
    "ENDSEC;",
    "DATA;",
    "#10=IFCWALL('2O2Fr$t4X7Zf8NOew3FNr2',$,'W-L5-CORE',$,$,$,$,'BOQ-RCC-01',$);",
    "#11=IFCCOLUMN('3P3Gs$u5Y8Ag9OPfx4GOs3',$,'C-L5-01',$,$,$,$,'BOQ-RCC-01',$);",
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");

  return {
    projectId: "PILOT-SHADOW-DEMO",
    projectName: "Pilot Shadow Audit Demo (Tower A — RA-04)",
    contractValueInr: 85000000,
    raBillInput,
    bbsReconciliation: {
      bbs,
      actualIssuedSteelMt: Math.round((bbs.totals.grossWeightMt + 4.8) * 100) / 100,
      issueRateInrPerMt: 62000,
    },
    cpmSchedule: computeDeterministicCpmAndEvm(scheduleTasks, "JSON"),
    ifcIdsAudit: runIfcIdsAudit(ifcText),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.demoFixture && !opts.bill && !opts.xer && !opts["schedule-csv"] && !opts.ifc && !opts.bbs)) {
    console.log(
      [
        "Quadillar LiveView — Zero-Cost Shadow-Audit CLI",
        "Usage:",
        "  npm run pilot:audit -- --demo-fixture",
        "  npm run pilot:audit -- --project <ID> [--bill <ra.xlsx|boq.csv>] [--xer <p6.xer>] [--schedule-csv <sched.csv>] [--ifc <model.ifc>] [--prev-ifc <old.ifc>] [--bbs <bbs.csv> --issued-steel-mt <MT> --steel-rate <INR>] [--out <dir>]",
      ].join("\n")
    );
    process.exit(opts.help ? 0 : 1);
  }

  let projectId = String(opts.project || "PILOT-AUDIT-01").trim();
  let projectName = opts["project-name"] || projectId;
  let contractValueInr = Number(opts["contract-value"] || 0);
  let billMeta = null;
  let raBillInput;
  let cpmSchedule;
  let ifcIdsAudit;
  let bbsReconciliation;
  const ingestedSources = [];

  if (opts.demoFixture) {
    const fx = buildDemoFixtureInputs();
    projectId = opts.project || fx.projectId;
    projectName = fx.projectName;
    contractValueInr = fx.contractValueInr;
    raBillInput = fx.raBillInput;
    cpmSchedule = fx.cpmSchedule;
    ifcIdsAudit = fx.ifcIdsAudit;
    bbsReconciliation = fx.bbsReconciliation;
    ingestedSources.push("Built-in Shadow Audit Fixture (RA-04 + IS 2502 BBS + CPM + IFC4X3)");
  } else {
    if (opts.bill) {
      const billPath = path.resolve(opts.bill);
      if (!fs.existsSync(billPath)) throw new Error(`Bill file not found: ${billPath}`);
      if (/\.xlsx$/i.test(billPath)) {
        const parsed = parseTier1RaBillXlsx(fs.readFileSync(billPath));
        billMeta = parsed.metadata;
        raBillInput = parsed.cascadeInput;
        if (!contractValueInr && parsed.metadata.contractValueInr > 0) {
          contractValueInr = parsed.metadata.contractValueInr;
        }
        ingestedSources.push(`RA Bill XLSX: ${path.basename(billPath)} (${parsed.metadata.raBillNumber}, ${parsed.cascadeInput.mbEntries.length} BOQ lines)`);
      } else {
        raBillInput = parseFlatBillCsv(fs.readFileSync(billPath, "utf8"), opts["ra-number"] || "RA-BILL-AUDIT-01");
        ingestedSources.push(`RA Bill CSV: ${path.basename(billPath)} (${raBillInput.mbEntries.length} BOQ lines)`);
      }
    }

    if (opts.xer) {
      const xerPath = path.resolve(opts.xer);
      const tasks = parsePrimaveraXer(fs.readFileSync(xerPath, "utf8"));
      cpmSchedule = computeDeterministicCpmAndEvm(tasks, "XER");
      ingestedSources.push(`Primavera P6 XER: ${path.basename(xerPath)} (${tasks.length} tasks)`);
    } else if (opts["schedule-csv"]) {
      const scPath = path.resolve(opts["schedule-csv"]);
      const tasks = parseScheduleCsv(fs.readFileSync(scPath, "utf8"));
      cpmSchedule = computeDeterministicCpmAndEvm(tasks, "CSV");
      ingestedSources.push(`Schedule CSV: ${path.basename(scPath)} (${tasks.length} tasks)`);
    }

    if (opts.ifc) {
      const ifcPath = path.resolve(opts.ifc);
      const prevText = opts["prev-ifc"] ? fs.readFileSync(path.resolve(opts["prev-ifc"]), "utf8") : undefined;
      ifcIdsAudit = runIfcIdsAudit(fs.readFileSync(ifcPath, "utf8"), prevText);
      ingestedSources.push(`BIM IFC: ${path.basename(ifcPath)} (${ifcIdsAudit.schema}, ${ifcIdsAudit.totalTrackedElements} elements)`);
    }

    if (opts.bbs) {
      const bbsPath = path.resolve(opts.bbs);
      const items = parseBbsCsv(fs.readFileSync(bbsPath, "utf8"));
      const bbs = computeIs2502Bbs(items);
      const issuedMt = Number(opts["issued-steel-mt"] || 0);
      const steelRate = Number(opts["steel-rate"] || 62000);
      if (issuedMt > 0) {
        bbsReconciliation = { bbs, actualIssuedSteelMt: issuedMt, issueRateInrPerMt: steelRate };
      }
      ingestedSources.push(`IS 2502 BBS CSV: ${path.basename(bbsPath)} (${bbs.totals.grossWeightMt} MT theoretical)`);
    }
  }

  const cascade = evaluateDynamicRippleCascade({
    projectId,
    projectName,
    contractValueInr: contractValueInr || 50000000,
    originalDurationDays: cpmSchedule?.dcma?.projectDurationDays || 365,
    actualOrForecastDurationDays: cpmSchedule?.dcma?.projectDurationDays || 365,
    raBillInput,
    cpmSchedule,
    ifcIdsAudit,
    bbsReconciliation,
  });

  const snapshot = cascade.artifacts.ledgerSnapshot;
  const interlocks = buildInterlockContextFromCascade(cascade);
  const writeGate = evaluateRaBillWriteGate(snapshot, interlocks);
  const dossier = buildBsa63DossierZip(snapshot, interlocks);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const safeProj = projectId.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const outDir = path.resolve(opts.out || path.join("pilot-audits", `${safeProj}-${stamp}`));
  fs.mkdirSync(outDir, { recursive: true });

  const writtenFiles = [];
  const writeArtifact = (name, content) => {
    const full = path.join(outDir, name);
    fs.writeFileSync(full, content);
    writtenFiles.push({ name, bytes: Buffer.byteLength(content) });
  };

  let tallyCheck = null;
  const raBill = cascade.artifacts.raBill;
  if (raBill) {
    const raEntry = [...snapshot.entries].reverse().find((e) => e.entryType === "RA_BILL");
    const exportMeta = {
      projectId,
      entryId: raEntry?.entryId || `SHADOW-${stamp}`,
      seq: raEntry?.seq || 1,
      recordedAt: raEntry?.recordedAt || new Date().toISOString(),
      recordedByRole: "QS_FINANCE",
      prevChainSha256: raEntry?.prevChainSha256 || "GENESIS",
      chainSha256: raEntry?.chainSha256 || snapshot.chainVerification.headSha256,
      interlockSummary: {
        enforcedLienInr: cascade.autoInterventions.enforcedLienInr,
        linkedHoldIds: snapshot.activeLiens.map((l) => l.holdId),
        causalityGateLatencyMs: 1,
      },
    };
    const pdfBuf = buildRaBillPdf(raBill, exportMeta);
    const xlsxBuf = buildRaBillXlsx(raBill, exportMeta);
    const tally = buildRaBillTallyXml(raBill, exportMeta);
    tallyCheck = {
      balanced: tally.balanced,
      totalDebitInr: tally.totalDebitInr,
      totalCreditInr: tally.totalCreditInr,
    };
    writeArtifact("ra-bill-certified.pdf", pdfBuf);
    writeArtifact("ra-bill-certified.xlsx", xlsxBuf);
    writeArtifact("tally-prime-voucher.xml", tally.xml);
  }

  writeArtifact("bsa63-dossier.zip", dossier.zipBuffer);

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const boqOverruns = (raBill?.entries || []).filter((e) => e.isBoqOverrun);
  const excludedExtras = (raBill?.extraItems || []).filter((e) => e.excludedAmountInr > 0);
  const excludedExtraTotal = round2(excludedExtras.reduce((acc, e) => acc + e.excludedAmountInr, 0));
  const ded = raBill?.summary?.deductions || null;
  const auditFlags = Array.isArray(raBill?.auditFlags) ? raBill.auditFlags : [];

  // Prevent double-counting if BBS auto-coupled into Clause 42 alongside workbook penal recovery
  const clause42Recovery = round2(
    Math.max(
      Number(ded?.materialPenalRecoveryInr || 0),
      Number(cascade.autoInterventions.enforcedClause42RecoveryInr || 0)
    )
  );
  const weighbridgeDebitInr = round2(Math.max(0, Number(ded?.weighbridgeDebitNoteInr || 0)));
  const ncrEscrowHoldInr = round2(Math.max(0, Number(ded?.ncrEscrowHoldInr || 0)));
  const totalProtectedLeakageInr = round2(
    excludedExtraTotal + clause42Recovery + weighbridgeDebitInr + ncrEscrowHoldInr
  );

  const leakageBreakdown = {
    unsanctionedExtrasInr: excludedExtraTotal,
    materialPenalRecoveryInr: clause42Recovery,
    weighbridgeDebitInr,
    ncrEscrowHoldInr,
    totalProtectedLeakageInr,
  };

  let reconciliationDeltaInr = 0;
  const waterfallLines = [];
  if (raBill && ded) {
    const sum = raBill.summary;
    const grossBill = round2(sum.grossBillWithGstInr);
    const securedAdv = round2(sum.securedAdvanceNetInr ?? 0);
    const priorCredit = round2(sum.priorPeriodReversalCreditInr ?? 0);
    const grossBeforeRec = round2(sum.grossCreditBeforeRecoveriesInr ?? (grossBill + securedAdv + priorCredit));
    const totalDed = round2(ded.totalDeductionsInr);
    const netRtgs = round2(sum.netPayableRtgsInr);
    reconciliationDeltaInr = round2(netRtgs - (grossBeforeRec - totalDed));

    const statLabel =
      Number(ded.statutoryHoldNetInr) < 0
        ? "Statutory Hold (Net Release)"
        : "Statutory Hold (Net Withheld)";

    waterfallLines.push(
      `## 2. Statutory Deduction & Net Payable Waterfall`,
      ``,
      `| Component | Category | Amount |`,
      `|---|---|---:|`,
      `| Gross Certified Bill (incl. GST) | Credit | ${formatInr(grossBill)} |`,
      ...(securedAdv !== 0 ? [`| Secured Advance (Net) | Post-GST Adj. | ${formatInr(securedAdv)} |`] : []),
      ...(priorCredit !== 0 ? [`| Prior-Period Reversal Credit | Post-GST Adj. | ${formatInr(priorCredit)} |`] : []),
      ...(grossBeforeRec !== grossBill ? [`| **Gross Credit Before Recoveries** | Subtotal | **${formatInr(grossBeforeRec)}** |`] : []),
      `| Security Deposit / Retention | Contractual | ${formatInr(ded.securityDepositRetentionInr)} |`,
      `| Income Tax TDS | Statutory | ${formatInr(ded.incomeTaxTdsInr)} |`,
      ...(ded.gstTdsInr ? [`| GST TDS | Statutory | ${formatInr(ded.gstTdsInr)} |`] : []),
      `| BOCW Labour Cess | Statutory | ${formatInr(ded.labourCessInr)} |`,
      ...(ded.mobilizationAdvanceRecoveryInr ? [`| Mobilization Advance Recovery | Contractual | ${formatInr(ded.mobilizationAdvanceRecoveryInr)} |`] : []),
      ...(ded.mobilizationInterestInr ? [`| Mobilization Interest | Contractual | ${formatInr(ded.mobilizationInterestInr)} |`] : []),
      ...(ded.adhocPaymentRecoveryInr ? [`| Ad-Hoc Payment Recovery | Advance Adj. | ${formatInr(ded.adhocPaymentRecoveryInr)} |`] : []),
      ...(ded.statutoryHoldNetInr ? [`| ${statLabel} | Statutory | ${formatInr(ded.statutoryHoldNetInr)} |`] : []),
      ...(ded.materialPenalRecoveryInr ? [`| Clause 42 Material Penal Recovery | **Exception** | **${formatInr(ded.materialPenalRecoveryInr)}** |`] : []),
      ...(ded.weighbridgeDebitNoteInr ? [`| Weighbridge Short-Delivery Debit Note | **Exception** | **${formatInr(ded.weighbridgeDebitNoteInr)}** |`] : []),
      ...(ded.ncrEscrowHoldInr ? [`| NCR Quality Escrow Withholding Hold | **Exception** | **${formatInr(ded.ncrEscrowHoldInr)}** |`] : []),
      `| **Total Deductions** | Subtotal | **${formatInr(totalDed)}** |`,
      ...(Math.abs(reconciliationDeltaInr) > 0.01
        ? [`| *Reconciliation / Rounding Adjustment* | *Check* | *${formatInr(reconciliationDeltaInr)}* |`]
        : []),
      `| **Net Payable RTGS** (` + `\`${sum.paymentGateStatus}\`` + `) | **Certified** | **${formatInr(netRtgs)}** |`,
      ``
    );
  }

  const summaryMd = [
    `# Quadillar LiveView — Shadow Audit Report`,
    ``,
    `| Field | Value |`,
    `|---|---|`,
    `| **Project** | ${projectName} (\`${projectId}\`) |`,
    `| **Evaluated UTC** | ${new Date().toISOString()} |`,
    `| **Write-Gate Verdict** | **HTTP ${writeGate.httpStatus}** — \`${writeGate.code}\` (${writeGate.effectiveReleaseDecision}) |`,
    `| **Defense Score** | **${writeGate.defenseScore} / 100** |`,
    `| **Sources Ingested** | ${ingestedSources.join("; ")} |`,
    ...(billMeta ? [`| **Contractor / Work Order** | ${billMeta.contractor || "N/A"} / ${billMeta.workOrderNo || "N/A"} |`] : []),
    ``,
    `## 1. Commercial Exceptions, Holds & Recoveries Caught`,
    `- **Total Auto-Blocked / Penalized / Held (Exceptions):** **${formatInr(totalProtectedLeakageInr)}**`,
    `- **Unsanctioned Extra Items Auto-Excluded:** ${excludedExtras.length} item(s) — **${formatInr(excludedExtraTotal)}**`,
    `- **CPWD Clause 42 Material Penal Recovery:** **${formatInr(clause42Recovery)}**${cascade.autoInterventions.bbsSynthesizedClause42 ? " (auto-coupled from IS 2502 BBS)" : ""}`,
    `- **Weighbridge Short-Delivery PO Debits:** **${formatInr(weighbridgeDebitInr)}**`,
    `- **NCR Quality Escrow Withholding Holds:** **${formatInr(ncrEscrowHoldInr)}**`,
    `- **BOQ Overruns (>100% Agreement Qty):** ${boqOverruns.length} line(s)${boqOverruns.length ? " — " + boqOverruns.map((b) => `${b.boqCode} (${b.boqUtilizationPct}%)`).join(", ") : ""}`,
    ...(tallyCheck
      ? [`- **TallyPrime Double-Entry Check:** ${tallyCheck.balanced ? "BALANCED" : "UNBALANCED"} (Dr ${formatInr(tallyCheck.totalDebitInr)} = Cr ${formatInr(tallyCheck.totalCreditInr)})`]
      : []),
    ``,
    ...waterfallLines,
    `## 3. RA Bill Audit Flags (${auditFlags.length})`,
    ...(auditFlags.length
      ? auditFlags.map((fl) => `- **[${String(fl.severity || "info").toUpperCase()}] \`${fl.code}\`:** ${fl.message}${fl.amountInr ? ` (**${formatInr(fl.amountInr)}**)` : ""}`)
      : [`- None.`]),
    ``,
    `## 4. Active Blocking Interlocks (${writeGate.blockingInterlocks.length})`,
    ...(writeGate.blockingInterlocks.length
      ? writeGate.blockingInterlocks.map((b) => `- **[${b.severity}] \`${b.code}\` (${b.domain}):** ${b.summary} — *Clears with:* ${b.clearsWith}`)
      : [`- None (clear to certify).`]),
    ``,
    `## 5. Schedule, BIM & Causal Ripple Telemetry`,
    ...(cpmSchedule
      ? [
          `- **Schedule (DCMA-14 / EVM):** Grade **${cpmSchedule.dcma.grade}** (${cpmSchedule.dcma.healthScore}/100) | Duration: ${cpmSchedule.dcma.projectDurationDays}d | Critical Tasks: ${cpmSchedule.dcma.criticalTasks}/${cpmSchedule.dcma.totalTasks} | Cycle Trap: ${cpmSchedule.dcma.cycleDetected ? "DETECTED (FREEZE)" : "None"} | CPI=${cpmSchedule.evm.cpi} | SPI=${cpmSchedule.evm.spi}`,
        ]
      : []),
    ...(ifcIdsAudit
      ? [
          `- **BIM IFC-IDS 1.0 (${ifcIdsAudit.schema}):** Verdict **${ifcIdsAudit.idsAudit.gateVerdict}** | Compliance: ${ifcIdsAudit.idsAudit.compliancePct}% | Critical Failures: ${ifcIdsAudit.idsAudit.criticalFailures} | Auto BCF 3.0 Topics: ${cascade.autoInterventions.autoGeneratedBcfTopics}`,
        ]
      : []),
    `- **4-Hop Causal Edges Triggered:** ${cascade.edges.length}`,
    `- **BSA-63 Head Chain SHA-256:** \`${snapshot.chainVerification.headSha256}\``,
    ``,
    `## 6. Exported Artifacts`,
    ...writtenFiles.map((f) => `- \`${f.name}\` (${(f.bytes / 1024).toFixed(1)} KB)`),
    `- \`audit-summary.md\``,
    `- \`audit-report.json\``,
    ``,
  ].join("\n");

  writeArtifact("audit-summary.md", summaryMd);
  writeArtifact(
    "audit-report.json",
    JSON.stringify(
      {
        projectId,
        projectName,
        ingestedSources,
        writeGate,
        totalProtectedLeakageInr,
        leakageBreakdown,
        boqOverrunCodes: boqOverruns.map((b) => b.boqCode),
        excludedExtraTotalInr: excludedExtraTotal,
        clause42RecoveryInr: clause42Recovery,
        weighbridgeDebitInr,
        ncrEscrowHoldInr,
        deductionWaterfall: ded,
        reconciliationDeltaInr,
        auditFlags,
        tallyCheck,
        dossierFiles: dossier.fileNames,
        autoInterventions: cascade.autoInterventions,
        edges: cascade.edges,
      },
      null,
      2
    )
  );

  console.log(`\n=== QUADILLAR SHADOW AUDIT COMPLETE (${projectId}) ===`);
  console.log(`  Output Folder   : ${outDir}`);
  console.log(`  Write Gate      : HTTP ${writeGate.httpStatus} | ${writeGate.code} | Defense ${writeGate.defenseScore}/100`);
  console.log(
    `  Exceptions/Holds: ${formatInr(totalProtectedLeakageInr)} (Extras=${formatInr(excludedExtraTotal)}, Clause42=${formatInr(clause42Recovery)}, Weighbridge=${formatInr(weighbridgeDebitInr)}, NCR=${formatInr(ncrEscrowHoldInr)})`
  );
  if (raBill && ded) {
    console.log(
      `  Total Deductions: ${formatInr(ded.totalDeductionsInr)} | BOQ Overruns=${boqOverruns.length} | Audit Flags=${auditFlags.length}`
    );
    console.log(`  Net RTGS Payable: ${formatInr(raBill.summary.netPayableRtgsInr)} (${raBill.summary.paymentGateStatus})`);
  }
  if (tallyCheck) {
    console.log(`  TallyPrime XML  : ${tallyCheck.balanced ? "BALANCED" : "UNBALANCED"} (Dr=${formatInr(tallyCheck.totalDebitInr)})`);
  }
  console.log(`  Interlocks      : ${writeGate.blockingInterlocks.map((b) => b.code).join(", ") || "NONE"}`);
    console.log(`  Artifacts (${writtenFiles.length})   : ${writtenFiles.map((f) => f.name).join(", ")}\n`);

  if (opts.demoFixture) {
    if (writeGate.httpStatus !== 423) throw new Error("Demo fixture expected HTTP 423 (IFC4X3 IDS_HOLD)");
    if (!tallyCheck || !tallyCheck.balanced) throw new Error("Demo fixture expected balanced TallyPrime XML");
    if (totalProtectedLeakageInr <= 0 || boqOverruns.length < 1) throw new Error("Demo fixture expected BOQ overrun + leakage catch");
    console.log("[PASS] Shadow Audit CLI demo-fixture verification passed.");
  }
}

main().catch((err) => {
  console.error("[PILOT AUDIT ERROR]", err instanceof Error ? err.message : err);
  process.exit(1);
});
