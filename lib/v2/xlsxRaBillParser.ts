import { parseIndianNumber } from "@/lib/v2/safeIngestion";
import zlib from "node:zlib";
import type { ExtraItemInput, MbLineInput, RaBillCascadeInput } from "./cpwdBillingEngine";

interface ParsedCell {
  v: string | number | null;
  f: string | null;
}

type SheetCells = Record<string, ParsedCell>;

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

const RE_AMP = new RegExp("&" + "amp;", "g");
const RE_LT = new RegExp("&" + "lt;", "g");
const RE_GT = new RegExp("&" + "gt;", "g");
const RE_QUOT = new RegExp("&" + "quot;", "g");
const RE_APOS = new RegExp("&" + "apos;", "g");

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(RE_LT, "<")
    .replace(RE_GT, ">")
    .replace(RE_QUOT, '"')
    .replace(RE_APOS, "'")
    .replace(RE_AMP, "&");
}

function unzipEntries(buf: Buffer): Map<string, Buffer> {
  if (buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
    throw new Error("Legacy binary .xls (BIFF8/OLE2) workbook detected. Convert/save as .xlsx (OpenXML) before importing.");
  }
  let eocdOffset = -1;
  const minOff = Math.max(0, buf.length - 65558);
  for (let i = buf.length - 22; i >= minOff; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid .xlsx archive: ZIP End-of-Central-Directory not found.");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const out = new Map<string, Buffer>();

  for (let i = 0; i < totalEntries; i++) {
    if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localOff = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString("utf8");

    if (localOff + 30 <= buf.length && buf.readUInt32LE(localOff) === 0x04034b50) {
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const raw = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) {
        out.set(name, raw);
      } else if (method === 8) {
        out.set(name, zlib.inflateRawSync(raw));
      }
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const res: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    let text = "";
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(inner)) !== null) {
      text += decodeXmlEntities(tm[1]);
    }
    res.push(text);
  }
  return res;
}

function parseWorksheetXml(xml: string, shared: string[]): SheetCells {
  const cells: SheetCells = {};
  const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let m: RegExpExecArray | null;
  while ((m = cRe.exec(xml)) !== null) {
    const attrs = m[1];
    const body = m[2] || "";
    const refM = /\br="([A-Z]+\d+)"/.exec(attrs);
    if (!refM) continue;
    const ref = refM[1];
    const typeM = /\bt="([^"]+)"/.exec(attrs);
    const cellType = typeM ? typeM[1] : "";

    const fM = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(body);
    const f = fM ? decodeXmlEntities(fM[1]) : null;
    const vM = /<v>([\s\S]*?)<\/v>/.exec(body);
    const rawV = vM ? decodeXmlEntities(vM[1]) : null;

    let v: string | number | null = null;
    if (cellType === "inlineStr") {
      let text = "";
      const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let tm: RegExpExecArray | null;
      while ((tm = tRe.exec(body)) !== null) text += decodeXmlEntities(tm[1]);
      v = text;
    } else if (cellType === "s" && rawV !== null) {
      const idx = parseInt(rawV, 10);
      v = Number.isFinite(idx) && idx < shared.length ? shared[idx] : "";
    } else if (cellType === "str") {
      v = rawV ?? "";
    } else if (rawV !== null) {
      const n = Number(rawV);
      v = Number.isFinite(n) && rawV.trim() !== "" ? n : rawV;
    }
    cells[ref] = { v, f };
  }
  return cells;
}

function extractWorkbookSheets(buf: Buffer): Record<string, SheetCells> {
  const entries = unzipEntries(buf);
  const wbXml = entries.get("xl/workbook.xml")?.toString("utf8");
  const relsXml = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (!wbXml || !relsXml) {
    throw new Error("Invalid .xlsx workbook: missing xl/workbook.xml or workbook.xml.rels.");
  }

  const ssBuf = entries.get("xl/sharedStrings.xml");
  const shared = ssBuf ? parseSharedStrings(ssBuf.toString("utf8")) : [];

  const ridToTarget = new Map<string, string>();
  const relRe = /<Relationship\b([^>]*?)\/?>/g;
  let rm: RegExpExecArray | null;
  while ((rm = relRe.exec(relsXml)) !== null) {
    const a = rm[1];
    const idM = /\bId="([^"]+)"/.exec(a);
    const tgtM = /\bTarget="([^"]+)"/.exec(a);
    if (idM && tgtM) {
      const tgt = tgtM[1].replace(/^\/+/, "");
      ridToTarget.set(idM[1], tgt.startsWith("xl/") ? tgt : `xl/${tgt}`);
    }
  }

  const sheets: Record<string, SheetCells> = {};
  const shRe = /<sheet\b([^>]*?)\/?>/g;
  let sm: RegExpExecArray | null;
  while ((sm = shRe.exec(wbXml)) !== null) {
    const a = sm[1];
    const nameM = /\bname="([^"]+)"/.exec(a);
    const ridM = /\br:id="([^"]+)"/.exec(a);
    if (!nameM || !ridM) continue;
    const sName = decodeXmlEntities(nameM[1]);
    const target = ridToTarget.get(ridM[1]);
    const xmlBuf = target ? entries.get(target) : undefined;
    if (xmlBuf) {
      sheets[sName] = parseWorksheetXml(xmlBuf.toString("utf8"), shared);
    }
  }
  return sheets;
}

function cellNum(sheet: SheetCells | undefined, ref: string, fallback = 0): number {
  const c = sheet?.[ref];
  if (!c || c.v === null || c.v === "") return fallback;
  return parseIndianNumber(c.v, fallback);
}

function cellText(sheet: SheetCells | undefined, ref: string): string {
  const c = sheet?.[ref];
  if (!c || c.v === null) return "";
  return String(c.v).trim();
}

export interface ParsedXlsxRaBillBundle {
  metadata: {
    raBillNumber: string;
    workOrderNo: string;
    employer: string;
    contractor: string;
    billingPeriod: string;
    invoiceNo: string;
    contractValueInr: number;
    sheetNames: string[];
  };
  cascadeInput: RaBillCascadeInput;
}

/**
 * Parses a Tier-1 7-tab Indian RA Bill workbook (.xlsx) from raw input cells & formulas
 * (zero reliance on Excel cached formula values) into a ready-to-certify RaBillCascadeInput.
 */
function groupSheetRows(sheet: SheetCells): Map<number, Array<{ col: string; colIdx: number; text: string; num: number | null }>> {
  const rows = new Map<number, Array<{ col: string; colIdx: number; text: string; num: number | null }>>();
  for (const [ref, cell] of Object.entries(sheet)) {
    const m = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!m || cell.v === null || cell.v === "") continue;
    const col = m[1];
    const row = parseInt(m[2], 10);
    let colIdx = 0;
    for (let i = 0; i < col.length; i++) colIdx = colIdx * 26 + (col.charCodeAt(i) - 64);
    const text = String(cell.v).trim();
    const parsedNum = parseIndianNumber(cell.v, Number.NaN);
    const num = Number.isFinite(parsedNum) ? parsedNum : null;
    const list = rows.get(row) || [];
    list.push({ col, colIdx: colIdx - 1, text, num });
    rows.set(row, list);
  }
  for (const list of rows.values()) list.sort((a, b) => a.colIdx - b.colIdx);
  return rows;
}

function parseQuadillarEmbExport(sheet: SheetCells, sheetNames: string[]): ParsedXlsxRaBillBundle | null {
  const rowsMap = groupSheetRows(sheet);
  const sortedRows = Array.from(rowsMap.keys()).sort((a, b) => a - b);

  let headerRow = -1;
  for (const r of sortedRows) {
    if (r > 15) break;
    if (/boq\s*code/i.test(cellText(sheet, `A${r}`)) && /description/i.test(cellText(sheet, `B${r}`))) {
      headerRow = r;
      break;
    }
  }
  if (headerRow < 0) return null;

  const mbEntries: MbLineInput[] = [];
  let summaryStartRow = -1;
  for (const r of sortedRows) {
    if (r <= headerRow) continue;
    const code = cellText(sheet, `A${r}`);
    if (!code) continue;
    if (/^SUMMARY\s+LINE$/i.test(code)) {
      summaryStartRow = r;
      break;
    }
    if (/^(?:GRAND\s+)?TOTAL$/i.test(code)) break;

    const desc = cellText(sheet, `B${r}`) || code;
    const unit = cellText(sheet, `C${r}`) || "Unit";
    const nos = cellNum(sheet, `D${r}`, 0);
    const lengthM = cellNum(sheet, `E${r}`, 1);
    const breadthM = cellNum(sheet, `F${r}`, 1);
    const depthM = cellNum(sheet, `G${r}`, 1);
    const deductionQty = cellNum(sheet, `H${r}`, 0);
    const cumulQty = cellNum(sheet, `I${r}`, 0);
    const prevQty = cellNum(sheet, `J${r}`, 0);
    const currQty = cellNum(sheet, `K${r}`, 0);
    const rateInr = cellNum(sheet, `L${r}`, 0);

    const dimNet = round2(nos * lengthM * breadthM * depthM - deductionQty);
    const measurementMode: "CUMULATIVE" | "INCREMENTAL" =
      prevQty > 0 && Math.abs(dimNet - cumulQty) <= 0.05 && Math.abs(dimNet - currQty) > 0.05
        ? "CUMULATIVE"
        : "INCREMENTAL";

    mbEntries.push({
      boqCode: code,
      description: desc,
      unit,
      nos,
      lengthM,
      breadthM,
      depthM,
      deductionQty,
      previousBilledQty: prevQty,
      measurementMode,
      rateInr,
    });
  }
  if (mbEntries.length === 0) return null;

  let grossBeforeTax = 0;
  let escalationAddedInr = 0;
  let gstPct = 18;
  let securedAdvanceNetInr = 0;
  let retAmt = 0;
  let tdsAmt = 0;
  let gstTdsAmt = 0;
  let cessAmt = 0;
  let mobilizationRecoveryInr = 0;
  let mobilizationInterestInr = 0;
  let materialPenalRecoveryInr = 0;
  let weighbridgeDebitNoteInr = 0;
  let adhocPaymentRecoveryInr = 0;
  let statutoryHoldNetInr = 0;
  let ncrHoldNetInr = 0;

  if (summaryStartRow > 0) {
    for (const r of sortedRows) {
      if (r <= summaryStartRow) continue;
      const label = cellText(sheet, `A${r}`);
      const val = cellNum(sheet, `B${r}`, 0);
      if (!label) continue;
      if (/gross taxable value/i.test(label)) grossBeforeTax = val;
      else if (/escalation added/i.test(label)) escalationAddedInr = val;
      else if (/^GST\s*\(([0-9.]+)%\)/i.test(label)) {
        const gm = /^GST\s*\(([0-9.]+)%\)/i.exec(label);
        if (gm) gstPct = parseFloat(gm[1]);
      } else if (/secured advance/i.test(label)) securedAdvanceNetInr = val;
      else if (/security deposit retention/i.test(label)) retAmt = Math.abs(val);
      else if (/income tax tds/i.test(label)) tdsAmt = Math.abs(val);
      else if (/gst tds/i.test(label)) gstTdsAmt = Math.abs(val);
      else if (/labour cess/i.test(label)) cessAmt = Math.abs(val);
      else if (/mobilization advance principal/i.test(label)) mobilizationRecoveryInr = Math.abs(val);
      else if (/mobilization advance simple interest/i.test(label)) mobilizationInterestInr = Math.abs(val);
      else if (/material wastage penal/i.test(label)) materialPenalRecoveryInr = Math.abs(val);
      else if (/weighbridge short-delivery/i.test(label)) weighbridgeDebitNoteInr = Math.abs(val);
      else if (/interim ad-hoc/i.test(label)) adhocPaymentRecoveryInr = Math.abs(val);
      else if (/statutory compliance hold/i.test(label)) statutoryHoldNetInr = round2(-val);
      else if (/ncr escrow lien hold/i.test(label)) ncrHoldNetInr = round2(-val);
    }
  }

  const pctOf = (amt: number, fallback: number): number =>
    grossBeforeTax > 0 ? round2((amt / grossBeforeTax) * 100) : fallback;

  const raBillNumber = cellText(sheet, "B1") || "RA-01";
  return {
    metadata: {
      raBillNumber,
      workOrderNo: cellText(sheet, "C1"),
      employer: "",
      contractor: "",
      billingPeriod: cellText(sheet, "D1"),
      invoiceNo: "",
      contractValueInr: 0,
      sheetNames,
    },
    cascadeInput: {
      raBillNumber,
      mbEntries,
      extraItems: [],
      escalationAddedInr,
      gstPct,
      securedAdvanceNetInr,
      retentionPct: pctOf(retAmt, 5),
      tdsPct: pctOf(tdsAmt, 2),
      gstTdsPct: pctOf(gstTdsAmt, 0),
      labourCessPct: pctOf(cessAmt, 1),
      mobilizationRecoveryInr,
      mobilizationInterestInr,
      materialPenalRecoveryInr,
      weighbridgeDebitNoteInr,
      adhocPaymentRecoveryInr,
      statutoryHoldNetInr,
      ncrHoldNetInr,
    },
  };
}

function parseGenericBoqWorkbook(
  sheets: Record<string, SheetCells>,
  sheetNames: string[]
): ParsedXlsxRaBillBundle | null {
  for (const sName of sheetNames) {
    const sheet = sheets[sName];
    const rowsMap = groupSheetRows(sheet);
    const sortedRows = Array.from(rowsMap.keys()).sort((a, b) => a - b);

    let headerRow = -1;
    let codeCol = "";
    let descCol = "";
    let unitCol = "";
    let qtyCol = "";
    let prevQtyCol = "";
    let contractQtyCol = "";
    let rateCol = "";
    let amountCol = "";

    for (const r of sortedRows.slice(0, 35)) {
      const cells = rowsMap.get(r) || [];
      let cCode = "";
      let cDesc = "";
      let cUnit = "";
      let cQty = "";
      let cPrev = "";
      let cContract = "";
      let cRate = "";
      let cAmt = "";

      for (const c of cells) {
        const h = c.text.replace(/\s+/g, " ").trim();
        if (!h || h.length > 64) continue;
        if (!cDesc && /(?:description|particulars|item\s*name|work\s*item|scope|activity|项目名称|清单名称|名称|项目特征)/i.test(h)) {
          cDesc = c.col;
        } else if (!cCode && /^(?:boq|item\s*(?:no|code)|sl\.?|s\.?\s*no\.?|sr\.?\s*no\.?|code|ref|项目编码|清单编码|编码|序号)/i.test(h)) {
          cCode = c.col;
        } else if (!cUnit && /^(?:unit|uom|units|计量单位|单位)$/i.test(h) || (!cUnit && /(?:unit|uom|计量单位|单位)/i.test(h) && !/price|rate|单价/i.test(h))) {
          cUnit = c.col;
        } else if (!cPrev && /(?:prev.*qty|previous.*qty|up\s*to\s*prev|上期)/i.test(h)) {
          cPrev = c.col;
        } else if (!cContract && /(?:contract\s*qty|boq\s*qty|tender\s*qty|sanctioned\s*qty)/i.test(h)) {
          cContract = c.col;
          if (!cQty) cQty = c.col;
        } else if (!cQty && /(?:^qty\b|quantity|this\s*bill|curr.*qty|bill.*qty|est.*qty|工程量|数量)/i.test(h)) {
          cQty = c.col;
        } else if (!cRate && /(?:rate|unit\s*price|basic\s*price|price|综合单价|单价)/i.test(h)) {
          cRate = c.col;
        } else if (!cAmt && /(?:amount|total\s*(?:cost|price|value)|合价|金额|总价)/i.test(h)) {
          cAmt = c.col;
        }
      }

      if (cDesc && (cQty || cRate)) {
        headerRow = r;
        codeCol = cCode;
        descCol = cDesc;
        unitCol = cUnit;
        qtyCol = cQty;
        prevQtyCol = cPrev;
        contractQtyCol = cContract;
        rateCol = cRate;
        amountCol = cAmt;
        break;
      }
    }

    if (headerRow < 0) continue;

    const mbEntries: MbLineInput[] = [];
    for (const r of sortedRows) {
      if (r <= headerRow) continue;
      const code = codeCol ? cellText(sheet, `${codeCol}${r}`) : "";
      const desc = cellText(sheet, `${descCol}${r}`);
      if (!desc && !code) continue;
      if (/^(?:grand\s+)?total\b|^sub-?total\b|合计|总计|小计/i.test(code || desc)) continue;

      let qty = qtyCol ? cellNum(sheet, `${qtyCol}${r}`, 0) : 0;
      const prevQty = prevQtyCol ? cellNum(sheet, `${prevQtyCol}${r}`, 0) : 0;
      const contractQty = contractQtyCol ? cellNum(sheet, `${contractQtyCol}${r}`, 0) : 0;
      let rateInr = rateCol ? cellNum(sheet, `${rateCol}${r}`, 0) : 0;
      const amount = amountCol ? cellNum(sheet, `${amountCol}${r}`, 0) : 0;

      if (rateInr === 0 && qty > 0 && amount > 0) rateInr = round2(amount / qty);
      if (qty === 0 && rateInr > 0 && amount > 0) qty = round3(amount / rateInr);
      if (qty <= 0 && prevQty <= 0 && rateInr <= 0) continue;

      mbEntries.push({
        boqCode: code || `BOQ-${mbEntries.length + 1}`,
        description: desc || code,
        unit: (unitCol ? cellText(sheet, `${unitCol}${r}`) : "") || "Unit",
        nos: qty,
        lengthM: 1,
        breadthM: 1,
        depthM: 1,
        previousBilledQty: prevQty,
        contractQty: contractQty > 0 ? contractQty : qty > 0 ? qty : undefined,
        measurementMode: "INCREMENTAL",
        rateInr,
      });
    }

    if (mbEntries.length > 0) {
      return {
        metadata: {
          raBillNumber: "BOQ-IMPORT-01",
          workOrderNo: "",
          employer: "",
          contractor: "",
          billingPeriod: "",
          invoiceNo: "",
          contractValueInr: round2(mbEntries.reduce((sum, item) => sum + item.nos * item.rateInr, 0)),
          sheetNames,
        },
        cascadeInput: {
          raBillNumber: "BOQ-IMPORT-01",
          mbEntries,
          extraItems: [],
          escalationAddedInr: 0,
          gstPct: 18,
          securedAdvanceNetInr: 0,
          retentionPct: 5,
          tdsPct: 2,
          gstTdsPct: 0,
          labourCessPct: 1,
          mobilizationRecoveryInr: 0,
          mobilizationInterestInr: 0,
          materialPenalRecoveryInr: 0,
          weighbridgeDebitNoteInr: 0,
          adhocPaymentRecoveryInr: 0,
          statutoryHoldNetInr: 0,
          ncrHoldNetInr: 0,
        },
      };
    }
  }
  return null;
}

export function parseTier1RaBillXlsx(buf: Buffer): ParsedXlsxRaBillBundle {
  const sheets = extractWorkbookSheets(buf);
  const sheetNames = Object.keys(sheets);

  const cert = sheets["01_Cover_Cert"] || sheets[sheetNames[0]];
  const abs = sheets["02_BOQ_Abstract"];
  const mb = sheets["03_Measurement_Book"];
  const eiSheet = sheets["04_Extra_Items_VO"];
  const saSheet = sheets["05_Secured_Advance"];
  const matSheet = sheets["06_Material_Recon"];
  const hldSheet = sheets["07_Holds_Compliance"];

  if (!abs || !mb) {
    const embSheet = sheets["RA_Bill_eMB"] || sheets[sheetNames[0]];
    if (embSheet) {
      const roundTrip = parseQuadillarEmbExport(embSheet, sheetNames);
      if (roundTrip) return roundTrip;
    }
    const generic = parseGenericBoqWorkbook(sheets, sheetNames);
    if (generic) return generic;
    throw new Error(
      `Unsupported workbook layout. Expected '02_BOQ_Abstract' and '03_Measurement_Book' tabs (found: ${sheetNames.join(", ")}).`
    );
  }

  // 1. Sum JMR entries by BOQ Code (IS 1200 dimensions)
  const jmrByBoq = new Map<string, number>();
  let jmrEmptyStreak = 0;
  for (let r = 5; r < 5000; r++) {
    const code = cellText(mb, `B${r}`);
    if (!code) {
      jmrEmptyStreak++;
      if (jmrEmptyStreak >= 15) break;
      continue;
    }
    if (/^(?:GRAND\s+)?TOTAL$/i.test(code)) break;
    jmrEmptyStreak = 0;
    const qty = round2(
      cellNum(mb, `D${r}`, 0) *
        cellNum(mb, `E${r}`, 1) *
        cellNum(mb, `F${r}`, 1) *
        cellNum(mb, `G${r}`, 1)
    );
    jmrByBoq.set(code, round2((jmrByBoq.get(code) || 0) + qty));
  }

  // 2. Parse BOQ Abstract rows
  const mbEntries: MbLineInput[] = [];
  const boqCumByRow = new Map<number, number>();
  let boqThisTotal = 0;

  let absEmptyStreak = 0;
  for (let r = 5; r < 5000; r++) {
    const code = cellText(abs, `A${r}`);
    if (/^(?:GRAND\s+)?TOTAL$/i.test(code)) break;
    if (!code) {
      const hasSectionTitle = Boolean(cellText(abs, `B${r}`));
      absEmptyStreak = hasSectionTitle ? 0 : absEmptyStreak + 1;
      if (absEmptyStreak >= 15) break;
      continue;
    }
    absEmptyStreak = 0;
    const desc = cellText(abs, `B${r}`) || code;
    const unit = cellText(abs, `C${r}`) || "Unit";
    const contractQty = cellNum(abs, `D${r}`, 0);
    const rateInr = cellNum(abs, `E${r}`, 0);
    const rawPr = cellNum(abs, `F${r}`, 1);
    const partRatePct = rawPr <= 1.0001 ? round2(rawPr * 100) : round2(rawPr);
    const prevQty = cellNum(abs, `H${r}`, 0);
    const thisQty = jmrByBoq.get(code) || 0;
    const cumQty = round2(prevQty + thisQty);
    const prevAmt = cellNum(abs, `L${r}`, 0);
    boqCumByRow.set(r, cumQty);

    const effRate = round2(rateInr * (partRatePct / 100));
    boqThisTotal = round2(boqThisTotal + round2(round2(cumQty * effRate) - prevAmt));

    if (cumQty > 0 || prevQty > 0) {
      mbEntries.push({
        boqCode: code,
        description: desc,
        unit,
        nos: thisQty,
        lengthM: 1,
        breadthM: 1,
        depthM: 1,
        previousBilledQty: prevQty,
        previousAmountInr: prevAmt,
        contractQty: contractQty > 0 ? contractQty : undefined,
        partRatePct,
        measurementMode: "INCREMENTAL",
        rateInr,
      });
    }
  }

  // 3. Parse Extra Items (Tab 4)
  const extraItems: ExtraItemInput[] = [];
  let eiThisApproved = 0;
  if (eiSheet) {
    for (let r = 5; r < 500; r++) {
      const code = cellText(eiSheet, `A${r}`);
      if (!code || code.toUpperCase() === "TOTAL" || code === "—" || code === "-") break;
      const rateInr = cellNum(eiSheet, `D${r}`, 0);
      const previousQty = cellNum(eiSheet, `E${r}`, 0);
      const currentQty = cellNum(eiSheet, `F${r}`, 0);
      const tsRef = cellText(eiSheet, `K${r}`);
      const status = (cellText(eiSheet, `L${r}`) || "PENDING_TS").toUpperCase();
      if (status === "APPROVED") {
        eiThisApproved = round2(
          eiThisApproved + round2((previousQty + currentQty) * rateInr) - round2(previousQty * rateInr)
        );
      }
      extraItems.push({
        code,
        description: cellText(eiSheet, `B${r}`) || code,
        unit: cellText(eiSheet, `C${r}`) || "LS",
        rateInr,
        previousQty,
        currentQty,
        tsRef,
        status,
      });
    }
  }

  // 4. Parse Secured Advance (Tab 5 — Non-GST)
  let securedAdvanceNetInr = 0;
  if (saSheet) {
    for (let r = 5; r < 500; r++) {
      const code = cellText(saSheet, `A${r}`);
      if (!code || code.toUpperCase() === "TOTAL" || code === "—" || code === "-") break;
      const rate = cellNum(saSheet, `D${r}`, 0);
      const pct = cellNum(saSheet, `E${r}`, 0);
      const qp = cellNum(saSheet, `F${r}`, 0);
      const qb = cellNum(saSheet, `G${r}`, 0);
      const qc = cellNum(saSheet, `H${r}`, 0);
      const prevV = round2(qp * rate * pct);
      const closeQ = Math.round((qp + qb - qc) * 10000) / 10000;
      const closeV = round2(closeQ * rate * pct);
      securedAdvanceNetInr = round2(securedAdvanceNetInr + round2(closeV - prevV));
    }
  }

  // 5. Parse Material Reconciliation Penal Recovery + Weighbridge Debit (Tab 6)
  let materialPenalRecoveryInr = 0;
  let weighbridgeDebitNoteInr = 0;
  let weighbridgeDebitRef = "";
  if (matSheet) {
    let curComputedPenal = 0;
    for (const r of [5, 6]) {
      const fTheo = matSheet[`C${r}`]?.f || "";
      let theo = 0;
      const termRe = /J(\d+)\*([0-9.]+)/g;
      let tm: RegExpExecArray | null;
      while ((tm = termRe.exec(fTheo)) !== null) {
        theo += (boqCumByRow.get(parseInt(tm[1], 10)) || 0) * parseFloat(tm[2]);
      }
      theo = round3(theo);
      const rec = cellNum(matSheet, `D${r}`, 0);
      const stk = cellNum(matSheet, `E${r}`, 0);
      const tol = cellNum(matSheet, `I${r}`, 0);
      const act = round3(rec - stk);
      const excess = Math.max(0, round3(act - theo * (1 + tol)));
      const fPen = matSheet[`K${r}`]?.f || "";
      const penM = /J\d+\*([0-9.]+)\*([0-9.]+)/.exec(fPen);
      const matRate = penM ? parseFloat(penM[1]) : 0;
      const matMult = penM ? parseFloat(penM[2]) : 0;
      curComputedPenal = round2(curComputedPenal + round2(excess * matRate * matMult));
    }
    const prevPenal = cellNum(matSheet, "D10", 0);
    materialPenalRecoveryInr = round2(Math.max(curComputedPenal, prevPenal) - prevPenal);
    weighbridgeDebitNoteInr = cellNum(matSheet, "D17", 0);
    const refTxt = cellText(matSheet, "D15");
    if (refTxt && refTxt.toLowerCase() !== "none") weighbridgeDebitRef = refTxt;
  }

  // 6. Parse Quality NCR & Statutory Holds + SEOR Release Reference (Tab 7)
  let statutoryHoldNetInr = 0;
  let ncrHoldNetInr = 0;
  let seorReleaseRef = "";
  if (hldSheet) {
    for (let r = 5; r < 500; r++) {
      const ref = cellText(hldSheet, `A${r}`);
      if (!ref || ref.toUpperCase() === "TOTAL" || ref === "—" || ref === "-") break;
      const cat = cellText(hldSheet, `B${r}`).toLowerCase();
      const desc = cellText(hldSheet, `C${r}`);
      const net = round2(cellNum(hldSheet, `F${r}`, 0) - cellNum(hldSheet, `G${r}`, 0));
      if (cat.includes("ncr") || ref.toUpperCase().startsWith("NCR")) {
        ncrHoldNetInr = round2(ncrHoldNetInr + net);
        if (net < 0) {
          const seorM = /(SEOR-[A-Z0-9-]+|Ref:\s*[^\]\)]+)/i.exec(desc);
          seorReleaseRef = seorM ? seorM[1].replace(/^Ref:\s*/i, "").trim() : "SEOR-VERIFIED";
        }
      } else {
        statutoryHoldNetInr = round2(statutoryHoldNetInr + net);
      }
    }
  }

  // 7. Parse Cover Certificate tax, retention cap, mobilization principal & interest, and ad-hoc recovery
  const taxableThis = round2(boqThisTotal + eiThisApproved);
  const prevRetCum = cellNum(cert, "D21", 0);
  const fRet = cert?.["E21"]?.f || "";
  const mRet = /MIN\(([0-9.]+)-D21,E15\*([0-9.]+)\)/.exec(fRet);
  const retentionCapInr = mRet ? parseFloat(mRet[1]) : undefined;
  const retentionPct = mRet ? round2(parseFloat(mRet[2]) * 100) : 5;

  const prevMob = cellNum(cert, "D25", 0);
  const fMob = cert?.["E25"]?.f || "";
  const mMob = /MIN\(([0-9.]+)-D25,E15\*([0-9.]+)\)/.exec(fMob);
  const mobilizationRecoveryInr = mMob
    ? round2(Math.max(0, Math.min(parseFloat(mMob[1]) - prevMob, taxableThis * parseFloat(mMob[2]))))
    : 0;

  const fInt = cert?.["E26"]?.f || "";
  const mInt = /\(([0-9.]+)-D25\)\*([0-9.]+)\*([0-9.]+)\/365/.exec(fInt);
  const mobilizationInterestInr = mInt
    ? round2(((parseFloat(mInt[1]) - prevMob) * parseFloat(mInt[2]) * parseFloat(mInt[3])) / 365)
    : 0;

  const adhocPaymentRecoveryInr = cellNum(cert, "E29", 0);

  const raBillNumber = cellText(cert, "E4") || "RA-01";

  return {
    metadata: {
      raBillNumber,
      workOrderNo: cellText(cert, "B4"),
      employer: cellText(cert, "B5"),
      contractor: cellText(cert, "B7"),
      billingPeriod: cellText(cert, "E5"),
      invoiceNo: cellText(cert, "E7"),
      contractValueInr: cellNum(cert, "B9", 0),
      sheetNames,
    },
    cascadeInput: {
      raBillNumber,
      mbEntries,
      extraItems,
      escalationAddedInr: 0,
      gstPct: 18,
      securedAdvanceNetInr,
      retentionPct,
      retentionCapInr,
      previousRetentionCumulativeInr: prevRetCum,
      tdsPct: 2,
      gstTdsPct: 0,
      labourCessPct: 1,
      mobilizationRecoveryInr,
      mobilizationInterestInr,
      materialPenalRecoveryInr,
      weighbridgeDebitNoteInr,
      weighbridgeDebitRef: weighbridgeDebitRef || undefined,
      adhocPaymentRecoveryInr,
      statutoryHoldNetInr,
      ncrHoldNetInr,
      seorReleaseRef: seorReleaseRef || undefined,
    },
  };
}
