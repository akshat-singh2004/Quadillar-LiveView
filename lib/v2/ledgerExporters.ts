import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import zlib from "node:zlib";

export interface LedgerExportMeta {
  projectId: string;
  entryId: string;
  seq: number;
  recordedAt: string;
  recordedByRole: string;
  prevChainSha256: string;
  chainSha256: string;
  interlockSummary?: {
    enforcedLienInr: number;
    linkedHoldIds: string[];
    causalityGateLatencyMs: number;
  };
}

function xmlSafe(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;")
    .replace(/"/g, "&" + "quot;")
    .replace(/'/g, "&" + "apos;");
}

function pdfSafe(val: unknown): string {
  return String(val ?? "")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function fmtSignedCredit(val: number): string {
  const v = round2(val);
  if (v < 0) return `-INR ${Math.abs(v).toFixed(2)}`;
  if (v > 0) return `+INR ${v.toFixed(2)}`;
  return "INR 0.00";
}

function fmtDeduction(val: number, releaseTag = "Release"): string {
  const v = round2(val);
  if (v < 0) return `+INR ${Math.abs(v).toFixed(2)} (${releaseTag})`;
  return `-INR ${v.toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// 1. Binary PDF 1.4 — Multi-Page BSA-63 Certified RA Bill & Commercial Waterfall
// ---------------------------------------------------------------------------
export function buildRaBillPdf(bill: RaBillCascadeResult, meta: LedgerExportMeta): Buffer {
  const s = bill.summary;
  const d = s.deductions;

  const approvedEi = round2(s.approvedExtraItemsInr ?? 0);
  const excludedEi = round2(s.excludedExtraItemsInr ?? 0);
  const securedAdv = round2(s.securedAdvanceNetInr ?? 0);
  const priorRevCredit = round2(s.priorPeriodReversalCreditInr ?? 0);
  const grossCredit = round2(s.grossCreditBeforeRecoveriesInr ?? s.grossBillWithGstInr + securedAdv + priorRevCredit);

  const mobInt = round2(d.mobilizationInterestInr ?? 0);
  const matPenal = round2(d.materialPenalRecoveryInr ?? 0);
  const wbDebit = round2(d.weighbridgeDebitNoteInr ?? 0);
  const adhocRec = round2(d.adhocPaymentRecoveryInr ?? 0);
  const statHold = round2(d.statutoryHoldNetInr ?? 0);
  const ncrHold = round2(d.ncrEscrowHoldInr ?? 0);

  const lines: string[] = [
    "QUADILLAR LIVEVIEW - STATUTORY RA BILL & BSA-63 CERTIFICATE",
    "============================================================================",
    `Project ID        : ${meta.projectId}`,
    `RA Bill Number    : ${bill.raBillNumber}   (Ledger Seq #${meta.seq} | Entry: ${meta.entryId})`,
    `Certified By Role : ${meta.recordedByRole}   | Timestamp: ${meta.recordedAt}`,
    `Payment Gate      : ${s.paymentGateStatus}`,
    "----------------------------------------------------------------------------",
    `IS 1200 MEASUREMENT BOOK (e-MB) LINES (${bill.entries.length} Items)`,
    "BOQ Code     | Cumul Qty | Prev Qty  | Curr Qty  | Rate (INR) | Curr Amt (INR)",
    "----------------------------------------------------------------------------",
  ];

  for (const e of bill.entries) {
    const col1 = e.boqCode.slice(0, 12).padEnd(12, " ");
    const col2 = String(e.netCumulativeQty).padStart(9, " ");
    const col3 = String(e.previousQty).padStart(9, " ");
    const col4 = String(e.currentBillQty).padStart(9, " ");
    const rateVal = e.effectiveRateInr ?? e.rateInr;
    const col5 = String(rateVal).padStart(10, " ");
    const col6 = String(e.currentAmountInr.toFixed(2)).padStart(14, " ");
    lines.push(`${col1} | ${col2} | ${col3} | ${col4} | ${col5} | ${col6}`);
  }

  lines.push(
    "----------------------------------------------------------------------------",
    "COMMERCIAL CASCADE & STATUTORY DEDUCTIONS (INR)",
    `  Current Measured BOQ Work Done     : INR ${s.grossWorkDoneInr.toFixed(2)}`,
    `  Approved Extra Items (Sanctioned)  : INR ${approvedEi.toFixed(2)}${excludedEi > 0 ? ` (Excluded: INR ${excludedEi.toFixed(2)})` : ""}`,
    `  CPWD 10CA/10CC Escalation Added    : INR ${s.escalationAddedInr.toFixed(2)}`,
    `  Gross Taxable Value Before GST     : INR ${s.grossBillBeforeTaxInr.toFixed(2)}`,
    `  GST (${s.gstPct}%)                           : INR ${s.gstInr.toFixed(2)}`,
    `  Gross Bill With GST                : INR ${s.grossBillWithGstInr.toFixed(2)}`,
    `  Secured Advance (Form 26A Non-GST) : ${fmtSignedCredit(securedAdv)}`,
    `  Total Gross Credit Before Ded.     : INR ${grossCredit.toFixed(2)}`,
    "  --- Deductions, Recoveries & Interlocks ---",
    `  Security Deposit Retention         : ${fmtDeduction(d.securityDepositRetentionInr)}`,
    `  Income Tax TDS (Sec 393(1) / 194C) : ${fmtDeduction(d.incomeTaxTdsInr)}`,
    `  GST TDS (Sec 51)                   : ${fmtDeduction(d.gstTdsInr)}`,
    `  BOCW Labour Cess                   : ${fmtDeduction(d.labourCessInr)}`,
    `  Mobilization Advance Recovery      : ${fmtDeduction(d.mobilizationAdvanceRecoveryInr)}`,
    `  Mobilization Advance Interest      : ${fmtDeduction(mobInt)}`,
    `  Material Wastage Penal Recovery    : ${fmtDeduction(matPenal)}`,
    `  Weighbridge Short-Delivery Debit   : ${fmtDeduction(wbDebit)}`,
    `  Interim Ad-hoc Payment Recovery    : ${fmtDeduction(adhocRec)}`,
    `  Statutory Compliance Hold / Rel.   : ${fmtDeduction(statHold, "Released")}`,
    `  NCR Escrow Lien Hold / SEOR Rel.   : ${fmtDeduction(ncrHold, "SEOR Release")}`,
    `  TOTAL DEDUCTIONS & HOLDS           : ${fmtDeduction(d.totalDeductionsInr)}`,
    "============================================================================",
    `  NET CERTIFIED RTGS PAYABLE         : INR ${s.netPayableRtgsInr.toFixed(2)}`,
    "============================================================================"
  );

  if (Array.isArray(bill.auditFlags) && bill.auditFlags.length > 0) {
    lines.push("GOVERNANCE & AUDIT FINDINGS");
    for (const fl of bill.auditFlags.slice(0, 8)) {
      const full = `  [${fl.severity.toUpperCase()}] ${fl.code}: ${fl.message}`;
      const words = full.split(/\s+/);
      let cur = "  ";
      for (const w of words) {
        if (!w) continue;
        if (cur.length + w.length + 1 > 76 && cur.trim().length > 0) {
          lines.push(cur);
          cur = "      " + w;
        } else {
          cur += (cur.trim().length === 0 ? "" : " ") + w;
        }
      }
      if (cur.trim().length > 0) lines.push(cur);
    }
  }

  lines.push(
    "BHARATIYA SAKSHYA ADHINIYAM 2023 (BSA-63) CRYPTOGRAPHIC SEAL",
    `  Bill Payload SHA-256 : ${bill.certificateSha256}`,
    `  Parent Chain SHA-256 : ${meta.prevChainSha256}`,
    `  Ledger Chain SHA-256 : ${meta.chainSha256}`,
    `  Interlock Latency    : ${meta.interlockSummary?.causalityGateLatencyMs ?? 0} ms | Holds: ${(meta.interlockSummary?.linkedHoldIds || []).join(", ") || "NONE"}`
  );

  // Automatic multi-page PDF 1.4 pagination (62 lines per A4 page @ 8pt Courier / 12pt leading)
  const LINES_PER_PAGE = 62;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE));
  }

  const pageObjNums: number[] = [];
  const pageAndStreamObjects: string[] = [];
  pages.forEach((pageLines, idx) => {
    const pageObjNum = 4 + idx * 2;
    const streamObjNum = 5 + idx * 2;
    pageObjNums.push(pageObjNum);

    const footerLines =
      pages.length > 1
        ? [...pageLines, "", `--- Page ${idx + 1} of ${pages.length} | ${bill.raBillNumber} | BSA-63 Chain ${meta.chainSha256.slice(0, 16)} ---`]
        : pageLines;

    const streamOps = [
      "BT",
      "/F1 8 Tf",
      "34 808 Td",
      "12 TL",
      ...footerLines.map((ln, lIdx) => (lIdx === 0 ? `(${pdfSafe(ln)}) Tj` : `T* (${pdfSafe(ln)}) Tj`)),
      "ET",
    ].join("\n");
    const streamBuf = Buffer.from(streamOps, "latin1");

    pageAndStreamObjects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamObjNum} 0 R >>\nendobj\n`,
      `${streamObjNum} 0 obj\n<< /Length ${streamBuf.length} >>\nstream\n${streamOps}\nendstream\nendobj\n`
    );
  });

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`,
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
    ...pageAndStreamObjects,
  ];

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (const obj of objects) {
    offsets.push(cursor);
    const b = Buffer.from(obj, "latin1");
    chunks.push(b);
    cursor += b.length;
  }

  const xrefStart = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  xrefLines.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  chunks.push(Buffer.from(xrefLines.join(""), "latin1"));

  return Buffer.concat(chunks);
}

// ---------------------------------------------------------------------------
// 2. Binary OpenXML .xlsx Workbook — Pure-TS PKZip + SpreadsheetML
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipStore(entries: Array<{ name: string; content: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = entry.content;
    const crc = crc32(dataBuf);
    let method = 0;
    let payloadBuf = dataBuf;
    if (dataBuf.length >= 64) {
      const deflated = zlib.deflateRawSync(dataBuf, { level: 6 });
      if (deflated.length < dataBuf.length) {
        method = 8;
        payloadBuf = deflated;
      }
    }
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(payloadBuf.length, 18);
    lh.writeUInt32LE(dataBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    localParts.push(lh, nameBuf, payloadBuf);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(payloadBuf.length, 20);
    ch.writeUInt32LE(dataBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + payloadBuf.length;
  }
  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDir, eocd]);
}

function colRef(c: number): string {
  let s = "";
  let n = c + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sheetRowXml(rowIdx: number, cells: Array<string | number>): string {
  const inner = cells
    .map((val, cIdx) => {
      const ref = `${colRef(cIdx)}${rowIdx}`;
      if (typeof val === "number" && Number.isFinite(val)) {
        return `<c r="${ref}"><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${xmlSafe(val)}</t></is></c>`;
    })
    .join("");
  return `<row r="${rowIdx}">${inner}</row>`;
}

export function buildRaBillXlsx(bill: RaBillCascadeResult, meta: LedgerExportMeta): Buffer {
  const s = bill.summary;
  const d = s.deductions;

  const approvedEi = round2(s.approvedExtraItemsInr ?? 0);
  const securedAdv = round2(s.securedAdvanceNetInr ?? 0);
  const grossCredit = round2(s.grossCreditBeforeRecoveriesInr ?? s.grossBillWithGstInr + securedAdv);

  const mobInt = round2(d.mobilizationInterestInr ?? 0);
  const matPenal = round2(d.materialPenalRecoveryInr ?? 0);
  const wbDebit = round2(d.weighbridgeDebitNoteInr ?? 0);
  const adhocRec = round2(d.adhocPaymentRecoveryInr ?? 0);
  const statHold = round2(d.statutoryHoldNetInr ?? 0);
  const ncrHold = round2(d.ncrEscrowHoldInr ?? 0);

  const rows: Array<Array<string | number>> = [
    ["Quadillar LiveView — Certified IS 1200 e-MB & RA Bill", bill.raBillNumber, meta.projectId, meta.recordedAt],
    ["BSA-63 Chain SHA-256", meta.chainSha256, "Payment Gate", s.paymentGateStatus],
    [],
    ["BOQ Code", "Description", "Unit", "Nos", "L(m)", "B(m)", "D(m)", "Deduct", "Cumul Qty", "Prev Qty", "Curr Qty", "Eff Rate (INR)", "Curr Amt (INR)"],
    ...bill.entries.map((e) => [
      e.boqCode,
      e.description,
      e.unit,
      e.nos,
      e.lengthM ?? 1,
      e.breadthM ?? 1,
      e.depthM ?? 1,
      e.deductionQty ?? 0,
      e.netCumulativeQty,
      e.previousQty,
      e.currentBillQty,
      e.effectiveRateInr ?? e.rateInr,
      e.currentAmountInr,
    ]),
    [],
    ["SUMMARY LINE", "AMOUNT (INR)"],
    ["Current BOQ Work Done", s.grossWorkDoneInr],
    ["Approved Extra Items (Sanctioned)", approvedEi],
    ["CPWD 10CA/10CC Escalation Added", s.escalationAddedInr],
    ["Gross Taxable Value Before GST", s.grossBillBeforeTaxInr],
    [`GST (${s.gstPct}%)`, s.gstInr],
    ["Gross Bill With GST", s.grossBillWithGstInr],
    ["Secured Advance Movement (Form 26A, Non-GST)", securedAdv],
    ["Total Gross Credit Before Recoveries", grossCredit],
    ["Security Deposit Retention", -d.securityDepositRetentionInr],
    ["Income Tax TDS (Sec 393(1) / 194C)", -d.incomeTaxTdsInr],
    ["GST TDS (Sec 51)", -d.gstTdsInr],
    ["BOCW Labour Cess", -d.labourCessInr],
    ["Mobilization Advance Principal Recovery", -d.mobilizationAdvanceRecoveryInr],
    ["Mobilization Advance Simple Interest", -mobInt],
    ["Material Wastage Penal Recovery", -matPenal],
    ["Weighbridge Short-Delivery Debit Note", -wbDebit],
    ["Interim Ad-hoc Payment Recovery", -adhocRec],
    ["Statutory Compliance Hold / (+Release)", -statHold],
    ["NCR Escrow Lien Hold / (+SEOR Release)", -ncrHold],
    ["TOTAL DEDUCTIONS & HOLDS (NET)", -d.totalDeductionsInr],
    ["NET CERTIFIED RTGS PAYABLE", s.netPayableRtgsInr],
  ];

  const sheetXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`,
    `<sheetData>`,
    ...rows.map((r, i) => sheetRowXml(i + 1, r)),
    `</sheetData>`,
    `</worksheet>`,
  ].join("");

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="RA_Bill_eMB" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

  return buildZipStore([
    { name: "[Content_Types].xml", content: Buffer.from(contentTypes, "utf8") },
    { name: "_rels/.rels", content: Buffer.from(rels, "utf8") },
    { name: "xl/workbook.xml", content: Buffer.from(workbook, "utf8") },
    { name: "xl/_rels/workbook.xml.rels", content: Buffer.from(wbRels, "utf8") },
    { name: "xl/worksheets/sheet1.xml", content: Buffer.from(sheetXml, "utf8") },
  ]);
}

// ---------------------------------------------------------------------------
// 3. Balanced Tally Prime XML Journal Voucher (Debits === Credits for V1 & V2)
// ---------------------------------------------------------------------------
export function buildRaBillTallyXml(
  bill: RaBillCascadeResult,
  meta: LedgerExportMeta
): { xml: string; totalDebitInr: number; totalCreditInr: number; balanced: boolean } {
  const s = bill.summary;
  const d = s.deductions;
  const voucherDate = meta.recordedAt.slice(0, 10).replace(/-/g, "");
  const cgst = round2(s.cgstInr ?? s.gstInr / 2);
  const sgst = round2(s.sgstInr ?? s.gstInr - cgst);

  const securedAdv = round2(s.securedAdvanceNetInr ?? 0);
  const priorRevCredit = round2(s.priorPeriodReversalCreditInr ?? 0);
  const grossCredit = round2(s.grossCreditBeforeRecoveriesInr ?? s.grossBillWithGstInr + securedAdv + priorRevCredit);
  const mobInt = round2(d.mobilizationInterestInr ?? 0);
  const matPenal = round2(d.materialPenalRecoveryInr ?? 0);
  const wbDebit = round2(d.weighbridgeDebitNoteInr ?? 0);
  const adhocRec = round2(d.adhocPaymentRecoveryInr ?? 0);
  const statHold = round2(d.statutoryHoldNetInr ?? 0);
  const ncrHold = round2(d.ncrEscrowHoldInr ?? 0);

  const ledgerEntries: Array<{ ledgerName: string; isDebit: boolean; amount: number }> = [
    { ledgerName: `EPC Work Done Expense - ${meta.projectId}`, isDebit: true, amount: s.grossBillBeforeTaxInr },
    { ledgerName: "Input CGST Receivable", isDebit: true, amount: cgst },
    { ledgerName: "Input SGST Receivable", isDebit: true, amount: sgst },
  ];

  if (priorRevCredit > 0) {
    ledgerEntries.push({ ledgerName: "Prior-Period Reversal Credit Adjustment", isDebit: true, amount: priorRevCredit });
  }

  // Secured Advance (Form 26A): +Paid is Debit (Asset), -Recovered is Credit
  if (securedAdv > 0) {
    ledgerEntries.push({ ledgerName: "Secured Advance Paid (Material at Site)", isDebit: true, amount: securedAdv });
  } else if (securedAdv < 0) {
    ledgerEntries.push({ ledgerName: "Secured Advance Recovery (Material at Site)", isDebit: false, amount: Math.abs(securedAdv) });
  }

  // Statutory & NCR Holds: +Hold is Credit (Liability), -Release is Debit (Liability Reversal)
  if (statHold < 0) {
    ledgerEntries.push({ ledgerName: "Statutory Compliance Hold Suspense", isDebit: true, amount: Math.abs(statHold) });
  } else if (statHold > 0) {
    ledgerEntries.push({ ledgerName: "Statutory Compliance Hold Suspense", isDebit: false, amount: statHold });
  }

  if (ncrHold < 0) {
    ledgerEntries.push({ ledgerName: "NCR and Clause 42 Escrow Hold Suspense", isDebit: true, amount: Math.abs(ncrHold) });
  } else if (ncrHold > 0) {
    ledgerEntries.push({ ledgerName: "NCR and Clause 42 Escrow Hold Suspense", isDebit: false, amount: ncrHold });
  }

  const excessRecovery = round2(Math.max(0, d.totalDeductionsInr - grossCredit));
  if (excessRecovery > 0) {
    ledgerEntries.push({
      ledgerName: "Contractor Excess Recovery Receivable",
      isDebit: true,
      amount: excessRecovery,
    });
  }

  ledgerEntries.push(
    { ledgerName: "Security Deposit Retention Payable", isDebit: false, amount: d.securityDepositRetentionInr },
    { ledgerName: "TDS Payable u/s 194C", isDebit: false, amount: d.incomeTaxTdsInr },
    { ledgerName: "GST TDS Payable u/s 51", isDebit: false, amount: d.gstTdsInr },
    { ledgerName: "BOCW Labour Cess Payable", isDebit: false, amount: d.labourCessInr },
    { ledgerName: "Mobilization Advance Recovery", isDebit: false, amount: d.mobilizationAdvanceRecoveryInr },
    { ledgerName: "Mobilization Advance Interest Income", isDebit: false, amount: mobInt },
    { ledgerName: "Material Wastage Penal Recovery", isDebit: false, amount: matPenal },
    { ledgerName: "Weighbridge Short-Delivery Debit Note", isDebit: false, amount: wbDebit },
    { ledgerName: "Interim Ad-hoc Payment Adjustment", isDebit: false, amount: adhocRec },
    { ledgerName: `Contractor Sundry Creditor - ${bill.raBillNumber}`, isDebit: false, amount: s.netPayableRtgsInr }
  );

  const nonZero = ledgerEntries.filter((e) => e.amount > 0);
  const totalDebitInr = round2(nonZero.filter((e) => e.isDebit).reduce((acc, e) => acc + e.amount, 0));
  const totalCreditInr = round2(nonZero.filter((e) => !e.isDebit).reduce((acc, e) => acc + e.amount, 0));
  const balanced = Math.abs(totalDebitInr - totalCreditInr) < 0.01;

  const entryBlocks = nonZero
    .map((e) => {
      const signedAmt = e.isDebit ? -Math.abs(e.amount) : Math.abs(e.amount);
      return [
        `            <ALLLEDGERENTRIES.LIST>`,
        `              <LEDGERNAME>${xmlSafe(e.ledgerName)}</LEDGERNAME>`,
        `              <ISDEEMEDPOSITIVE>${e.isDebit ? "Yes" : "No"}</ISDEEMEDPOSITIVE>`,
        `              <AMOUNT>${signedAmt.toFixed(2)}</AMOUNT>`,
        `            </ALLLEDGERENTRIES.LIST>`,
      ].join("\n");
    })
    .join("\n");

  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<ENVELOPE>`,
    `  <HEADER>`,
    `    <TALLYREQUEST>Import Data</TALLYREQUEST>`,
    `  </HEADER>`,
    `  <BODY>`,
    `    <IMPORTDATA>`,
    `      <REQUESTDESC>`,
    `        <REPORTNAME>Vouchers</REPORTNAME>`,
    `      </REQUESTDESC>`,
    `      <REQUESTDATA>`,
    `        <TALLYMESSAGE xmlns:UDF="TallyUDF">`,
    `          <VOUCHER VCHTYPE="Journal" ACTION="Create">`,
    `            <DATE>${xmlSafe(voucherDate)}</DATE>`,
    `            <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>`,
    `            <VOUCHERNUMBER>${xmlSafe(bill.raBillNumber)}</VOUCHERNUMBER>`,
    `            <NARRATION>${xmlSafe(`Quadillar LiveView ${bill.raBillNumber} | Project ${meta.projectId} | Gate ${s.paymentGateStatus} | BSA-63 SHA-256 ${meta.chainSha256}`)}</NARRATION>`,
    entryBlocks,
    `          </VOUCHER>`,
    `        </TALLYMESSAGE>`,
    `      </REQUESTDATA>`,
    `    </IMPORTDATA>`,
    `  </BODY>`,
    `</ENVELOPE>`,
  ].join("\n");

  return { xml, totalDebitInr, totalCreditInr, balanced };
}
