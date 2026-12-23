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

const { parseBbsCsv } = require("@/lib/v2/is2502BbsEngine");
const { parseScheduleCsv, computeDeterministicCpmAndEvm } = require("@/lib/v2/deterministicCpmEngine");
const { parseVernacularFieldUpdate } = require("@/lib/v2/vernacularFieldParser");
const { parseTier1RaBillXlsx } = require("@/lib/v2/xlsxRaBillParser");
const { computeClause42Reconciliation, computeSclHindranceEot } = require("@/lib/v2/clause42EotEngine");
const { computeIs875WindCrane } = require("@/lib/v2/sitePhysicsEngine");
const { runIfcIdsAudit } = require("@/lib/v2/ifcIdsEngine");
const { sha256Canonical } = require("@/lib/v2/safeIngestion");

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
    const comp = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + comp.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

function makeSheetXml(rows) {
  const rowXml = rows
    .map((r) => {
      const cells = r.cells
        .map((c) =>
          typeof c.v === "number"
            ? `<c r="${c.ref}"><v>${c.v}</v></c>`
            : `<c r="${c.ref}" t="inlineStr"><is><t>${String(c.v).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</t></is></c>`
        )
        .join("");
      return `<row r="${r.r}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;
}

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

console.log("=== PHASE 1 (HARDENED): MM3-CBS-UGC-03 HOSTILE INGESTION & PARSER SUITE ===\n");

runCheck("P1.1", "IS 2502 BBS CSV (BOM + quoted commas + comma-formatted numbers)", () => {
  const hostileBbs =
    "\uFEFFbar_mark,member,shape,dia,count,dim_a,dim_b,cover\r\n" +
    `DWP-14A,"Worli Naka Station Box, D-Wall Panel 14",STIRRUP_RECT,25,"1,200","12,500",800,50\r\n` +
    `TBM-SEG-02,"Mahalaxmi Tunnel Ring, Segment B",STRAIGHT,20,450,"4,200",,40\r\n`;
  const rows = parseBbsCsv(hostileBbs);
  const r0 = rows[0];
  const pass =
    rows.length === 2 &&
    r0.barMark === "DWP-14A" &&
    r0.memberRef === "Worli Naka Station Box, D-Wall Panel 14" &&
    r0.shapeCode === "STIRRUP_RECT" &&
    r0.diaMm === 25 &&
    r0.count === 1200 &&
    r0.dimAMm === 12500;
  return {
    pass,
    detail: `barMark=${r0?.barMark}, shape=${r0?.shapeCode}, dia=${r0?.diaMm}mm, count=${r0?.count}, dimA=${r0?.dimAMm}mm`,
  };
});

runCheck("P1.2A", "Deterministic CPM CSV (BOM + hyphenated WBS + quoted multi-preds + INR commas)", () => {
  const hostileCpm =
    "\uFEFFtask_id,task_name,duration_days,predecessors,budget_inr,actual_cost_inr,percent_complete\r\n" +
    `UGC03-01,"Worli Naka, D-Wall Guide Wall",30,,"₹45,00,00,000","₹48,50,00,000",100\r\n` +
    `UGC03-02,"Mahalaxmi Shaft, Excavation",45,UGC03-01FS+5,"₹80,00,00,000","₹62,00,00,000",75\r\n` +
    `UGC03-03,"TBM Krishna Launch, North Bore",60,"UGC03-01, UGC03-02FS+10","₹1,20,00,00,000","₹40,00,00,000",30\r\n`;
  const tasks = parseScheduleCsv(hostileCpm);
  const cpm = computeDeterministicCpmAndEvm(tasks, "CSV");
  const dur = cpm.dcma.projectDurationDays;
  const t2 = tasks[1];
  const t3 = tasks[2];
  const pass =
    t2?.predecessors?.[0]?.predId === "UGC03-01" &&
    t2?.predecessors?.[0]?.lagDays === 5 &&
    t3?.predecessors?.length === 2 &&
    t3?.predecessors?.[1]?.predId === "UGC03-02" &&
    t3?.predecessors?.[1]?.lagDays === 10 &&
    dur === 150 &&
    tasks[0]?.budgetInr === 450000000;
  return {
    pass,
    detail: `Duration=${dur}d | criticalPath=${cpm.criticalPathIds.join("->")} | T1.budget=₹${tasks[0]?.budgetInr}`,
  };
});

runCheck("P1.2B", "CPM Circular Dependency Trap (no infinite loop)", () => {
  const cyclic = computeDeterministicCpmAndEvm(
    [
      { id: "UGC03-A", code: "UGC03-A", name: "Task A", durationDays: 10, predecessors: [{ predId: "UGC03-B", type: "FS", lagDays: 0 }], budgetInr: 100, actualCostInr: 0, percentComplete: 0 },
      { id: "UGC03-B", code: "UGC03-B", name: "Task B", durationDays: 10, predecessors: [{ predId: "UGC03-A", type: "FS", lagDays: 0 }], budgetInr: 100, actualCostInr: 0, percentComplete: 0 },
    ],
    "JSON"
  );
  return { pass: cyclic.dcma.cycleDetected === true, detail: `cycleDetected=${cyclic.dcma.cycleDetected}` };
});

runCheck("P1.3A", "Vernacular Crore Lien + Infra Zone Extraction", () => {
  const c1 = parseVernacularFieldUpdate({ text: "Worli shaft D-WALL-14 mein seepage aur honeycombing mila, 1.5 crore hold lagao" });
  return {
    pass: c1.withholdingLienInr === 15000000 && c1.captureType === "NCR_DEFECT" && c1.zoneRef.includes("D-WALL-14"),
    detail: `lien=₹${c1.withholdingLienInr} | zone=${c1.zoneRef} | type=${c1.captureType}`,
  };
});

runCheck("P1.3B", "Vernacular Comma-Formatted Concrete Qty ('1,250 cum')", () => {
  const c2 = parseVernacularFieldUpdate({ text: "Acharya Atre station slab L2 par 1,250 cum M50 concrete poured, crew 42" });
  return {
    pass: c2.measuredQty === 1250 && c2.measuredUnit === "cum",
    detail: `measuredQty=${c2.measuredQty} ${c2.measuredUnit}`,
  };
});

runCheck("P1.3C", "Vernacular Safety Stop-Work Must NOT Become ₹2 NCR Lien", () => {
  const c3 = parseVernacularFieldUpdate({ text: "Cyclone wind gust high hai, crane kaam roko 2 hours ke liye" });
  return {
    pass: c3.captureType === "SAFETY_OBSERVATION" && c3.withholdingLienInr === 0,
    detail: `type=${c3.captureType} | lien=₹${c3.withholdingLienInr}`,
  };
});

runCheck("P1.3D", "Vernacular '50 hazaar' Hinglish Multiplier", () => {
  const c4 = parseVernacularFieldUpdate({ text: "Mahalaxmi PIER-12 cover fail, 50 hazaar ka hold lagao" });
  return {
    pass: c4.withholdingLienInr === 50000,
    detail: `lien=₹${c4.withholdingLienInr}`,
  };
});

runCheck("P1.3E", "Vernacular Out-of-Scope Temp Gangplank & Uncharted Water Main RFI", () => {
  const c5 = parseVernacularFieldUpdate({ text: "Worli D-WALL-14 excavation mein uncharted water main mila, RFI raise karo aur temporary gangplank barricade lagao" });
  return {
    pass: c5.captureType === "SAFETY_OBSERVATION" && c5.zoneRef.includes("D-WALL-14") && c5.indianCodeRef.includes("RFI"),
    detail: `type=${c5.captureType} | zone=${c5.zoneRef} | code=${c5.indianCodeRef}`,
  };
});

runCheck("P1.4", "XLSX RA Bill Parser (blank section spacers + ₹ Indian comma cells + IS 1200 deduction)", () => {
  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="01_Cover_Cert" sheetId="1" r:id="rId1"/>
    <sheet name="02_BOQ_Abstract" sheetId="2" r:id="rId2"/>
    <sheet name="03_Measurement_Book" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
</Relationships>`;

  const cover = makeSheetXml([
    { r: 4, cells: [{ ref: "C4", v: "RA-04-UGC03" }, { ref: "F4", v: "MM3-CBS-UGC-03" }] },
    { r: 5, cells: [{ ref: "C5", v: "MMRCL" }, { ref: "F5", v: "Dogus-Soma JV" }] },
    { r: 6, cells: [{ ref: "C6", v: "₹25,57,84,00,000" }] },
  ]);
  const boq = makeSheetXml([
    { r: 5, cells: [{ ref: "A5", v: "BOQ-DW-01" }, { ref: "B5", v: "M50 Diaphragm Wall" }, { ref: "C5", v: "cum" }, { ref: "D5", v: "2,500" }, { ref: "E5", v: "₹14,500.00" }, { ref: "F5", v: 1 }, { ref: "H5", v: 500 }, { ref: "L5", v: 7250000 }] },
    { r: 7, cells: [{ ref: "B7", v: "SECTION B: TBM TUNNELING" }] },
    { r: 8, cells: [{ ref: "A8", v: "BOQ-TBM-01" }, { ref: "B8", v: "Precast Tunnel Ring M60" }, { ref: "C8", v: "nos" }, { ref: "D8", v: 1200 }, { ref: "E8", v: "₹1,85,000" }, { ref: "F8", v: 1 }, { ref: "H8", v: 100 }, { ref: "L8", v: 18500000 }] },
  ]);
  const mb = makeSheetXml([
    { r: 5, cells: [{ ref: "B5", v: "BOQ-DW-01" }, { ref: "D5", v: 10 }, { ref: "E5", v: 5 }, { ref: "F5", v: 1 }, { ref: "G5", v: 10 }] },
    { r: 6, cells: [{ ref: "B6", v: "BOQ-DW-01" }, { ref: "D6", v: -1 }, { ref: "E6", v: 5 }, { ref: "F6", v: 1 }, { ref: "G6", v: 4 }] },
    { r: 8, cells: [{ ref: "B8", v: "BOQ-TBM-01" }, { ref: "D8", v: 25 }, { ref: "E8", v: 1 }, { ref: "F8", v: 1 }, { ref: "G8", v: 1 }] },
  ]);

  const xlsxBuf = buildZip([
    { name: "xl/workbook.xml", data: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", data: relsXml },
    { name: "xl/worksheets/sheet1.xml", data: cover },
    { name: "xl/worksheets/sheet2.xml", data: boq },
    { name: "xl/worksheets/sheet3.xml", data: mb },
  ]);

  const parsed = parseTier1RaBillXlsx(xlsxBuf);
  const items = parsed.cascadeInput.mbEntries;
  const dw = items.find((i) => i.boqCode === "BOQ-DW-01");
  const tbm = items.find((i) => i.boqCode === "BOQ-TBM-01");
  return {
    pass:
      items.length === 2 &&
      dw?.rateInr === 14500 &&
      dw?.contractQty === 2500 &&
      dw?.nos === 480 &&
      tbm?.rateInr === 185000 &&
      tbm?.nos === 25,
    detail: `parsedItems=${items.length} | DW(rate=₹${dw?.rateInr}, contract=${dw?.contractQty}, thisQty=${dw?.nos}) | TBM(rate=₹${tbm?.rateInr}, thisQty=${tbm?.nos})`,
  };
});

runCheck("P1.5A", "CPWD Clause 42 Zero-Theoretical-Qty Ghost Issue & Penal Recovery Guard", () => {
  const c42 = computeClause42Reconciliation([
    { material: "Fe550D Rebar", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 0, actualIssuedQty: 12.5, issueRateInr: 68000 },
    { material: "OPC 53 Cement", category: "CEMENT", unit: "MT", theoreticalQty: 1000, actualIssuedQty: 1080, issueRateInr: 7200 },
  ]);
  const noNaN = Number.isFinite(c42.totals.totalPenalRecoveryInr) && c42.items.every((i) => Number.isFinite(i.variancePct));
  return {
    pass: noNaN && c42.totals.totalPenalRecoveryInr > 0 && c42.items[0].variancePct === 100,
    detail: `penalRecovery=₹${c42.totals.totalPenalRecoveryInr} | stlVarPct=${c42.items[0].variancePct}% | verdict=${c42.totals.overallVerdict}`,
  };
});

runCheck("P1.5B", "SCL Overlapping Concurrent Hindrances (Day-by-Day De-Duplication <= 45d union)", () => {
  const eot = computeSclHindranceEot({
    contractValueInr: 25578400000,
    originalDurationDays: 1095,
    actualOrForecastDurationDays: 1200,
    ldRatePerDayPct: 0.05,
    maxLdPct: 10,
    prolongationCostPerDayInr: 850000,
    hindrances: [
      { id: "H1", title: "Arabian Sea Monsoon Flooding", startDay: 1, endDay: 30, attribution: "FORCE_MAJEURE_EXCUSABLE", onCriticalPath: true },
      { id: "H2", title: "Worli Naka Utility Shifting Delay", startDay: 16, endDay: 45, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true },
      { id: "H3", title: "Subcontractor Remobilization Delay", startDay: 26, endDay: 40, attribution: "CONTRACTOR_CULPABLE", onCriticalPath: true },
    ],
  });
  // Days 1-15: FM (15d), Days 16-25: Emp (10d), Days 26-40: Concurrent (15d -> time yes, prolongation no), Days 41-45: Emp (5d) -> Total justified EOT = 45d (NOT 75d!)
  const pass =
    eot.justifiedEotDays === 45 &&
    eot.concurrencyBreakdown.concurrentDelayDays === 15 &&
    eot.concurrencyBreakdown.employerCompensableDays === 15 &&
    eot.rawCriticalHindranceDays === 75;
  return {
    pass,
    detail: `rawSum=${eot.rawCriticalHindranceDays}d -> deDupedEOT=${eot.justifiedEotDays}d (emp=${eot.concurrencyBreakdown.employerCompensableDays}d, fm=${eot.concurrencyBreakdown.forceMajeureExcusableDays}d, concurrent=${eot.concurrencyBreakdown.concurrentDelayDays}d)`,
  };
});

runCheck("P1.6", "IS 875 Coastal Cyclone Crane Lockout (Mumbai Vb=44 m/s, gust=52 m/s)", () => {
  const cyclone = computeIs875WindCrane({
    siteLabel: "MM3-CBS-UGC-03 Worli Naka Shaft",
    basicWindSpeedMs: 44,
    k4: 1.15,
    siteGustSpeedMs: 52,
    craneExposedAreaM2: 48,
    mastHeightM: 48,
    restoringMomentKnm: 4200,
  });
  const pass =
    cyclone.craneGateStatus === "CRANE_LOCKOUT_IS875" &&
    cyclone.craneStability !== null &&
    cyclone.craneStability.stabilityOk === false;
  return {
    pass,
    detail: `status=${cyclone.craneGateStatus} | Vz=${cyclone.designWindSpeedMs}m/s | SF=${cyclone.craneStability?.overturningSafetyFactor} (stabilityOk=${cyclone.craneStability?.stabilityOk})`,
  };
});

runCheck("P1.7", "IFC-IDS Revision Diff & Corrupt Line Resilience (Rev 0 -> Rev 4)", () => {
  const rev0 = `ISO-10303-21;\nDATA;\n#10=IFCWALL('3vB2YO$r54$x1',$,'D-Wall-Panel-14',$,$,$,$,$,$);\n#20=IFCSLAB('9xA1KP$q11$z2',$,'Worli-Concourse-Slab',$,$,$,$,$,$);\nGARBAGE_CORRUPT_LINE_WITHOUT_SEMICOLON\nENDSEC;\nEND-ISO-10303-21;`;
  const rev4 = `ISO-10303-21;\nDATA;\n#10=IFCWALL('3vB2YO$r54$x1',$,'D-Wall-Panel-14-Rev4',$,$,$,$,$,$);\n#30=IFCCOLUMN('7mC9RT$w88$a9',$,'Transfer-Pier-P12',$,$,$,$,$,$);\nENDSEC;\nEND-ISO-10303-21;`;
  const res = runIfcIdsAudit(rev4, rev0);
  const diff = res.revisionDiff;
  const pass = Boolean(diff && diff.addedCount === 1 && diff.removedCount === 1 && diff.renamedCount === 1 && res.reportSha256?.length === 64);
  return {
    pass,
    detail: `added=${diff?.addedCount}, removed=${diff?.removedCount}, renamed=${diff?.renamedCount} | reportSha256=${res.reportSha256?.slice(0, 12)}...`,
  };
});

runCheck("P1.8", "Canonical SHA-256 Stability Across Postgres jsonb Key Reordering", () => {
  const objA = { billNo: "RA-04", grossInr: 45000000, liens: [{ id: "NCR-1", amt: 15000000 }] };
  const objB = { liens: [{ amt: 15000000, id: "NCR-1" }], billNo: "RA-04", grossInr: 45000000 };
  const hA = sha256Canonical(objA);
  const hB = sha256Canonical(objB);
  return {
    pass: hA === hB && hA.length === 64,
    detail: `canonicalA=${hA.slice(0, 16)} === canonicalB=${hB.slice(0, 16)}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 1 HARDENED SCORE: ${passed}/${results.length} PASSED ===`);
if (passed !== results.length) process.exit(1);
