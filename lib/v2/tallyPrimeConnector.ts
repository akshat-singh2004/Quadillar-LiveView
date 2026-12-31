export interface TallyEndpointValidation {
  ok: boolean;
  normalizedUrl: string;
  isLocalOrLan: boolean;
  reason?: string;
}

export interface TallyPushReceipt {
  ok: boolean;
  created: number;
  altered: number;
  deleted: number;
  combined: number;
  ignored: number;
  errors: number;
  lineError: string | null;
  rawSnippet: string;
}

export interface TallyLedgerMasterResult {
  ok: boolean;
  companyName: string;
  ledgers: string[];
  rawSnippet: string;
}

const XML_AMP = String.fromCharCode(38);

export function escapeTallyXml(value: string): string {
  return String(value || "")
    .replace(/&/g, XML_AMP + "amp;")
    .replace(/</g, XML_AMP + "lt;")
    .replace(/>/g, XML_AMP + "gt;")
    .replace(/"/g, XML_AMP + "quot;")
    .replace(/'/g, XML_AMP + "apos;");
}

export function validateTallyEndpointUrl(rawUrl: string): TallyEndpointValidation {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, normalizedUrl: "", isLocalOrLan: false, reason: "TallyPrime gateway URL is required." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      normalizedUrl: "",
      isLocalOrLan: false,
      reason: "Invalid URL format. Expected http://127.0.0.1:9000 or https://<relay-host>.",
    };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, normalizedUrl: "", isLocalOrLan: false, reason: "Only http:// and https:// endpoints are supported." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "169.254.169.254" ||
    host === "metadata.google.internal" ||
    host === "metadata" ||
    host.endsWith(".internal")
  ) {
    return { ok: false, normalizedUrl: "", isLocalOrLan: false, reason: "Cloud metadata hosts are blocked for SSRF protection." };
  }
  const isLocalOrLan =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

  return {
    ok: true,
    normalizedUrl: parsed.toString().replace(/\/$/, ""),
    isLocalOrLan,
  };
}

export function buildTallyLedgerMasterRequestXml(companyName = ""): string {
  const companyTag = companyName.trim()
    ? `        <SVCURRENTCOMPANY>${escapeTallyXml(companyName.trim())}</SVCURRENTCOMPANY>\n`
    : "";
  return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>List of Ledgers</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
${companyTag}      </STATICVARIABLES>
    </DESC>
  </BODY>
</ENVELOPE>`;
}

export function buildTallyVoucherPushEnvelope(voucherOrEnvelopeXml: string, companyName = ""): string {
  const trimmed = String(voucherOrEnvelopeXml || "").trim();
  const safeCompany = companyName.trim();
  if (/<ENVELOPE[\s>]/i.test(trimmed)) {
    if (safeCompany && !/<SVCURRENTCOMPANY>/i.test(trimmed) && /<STATICVARIABLES>/i.test(trimmed)) {
      return trimmed.replace(
        /<STATICVARIABLES>/i,
        `<STATICVARIABLES>\n        <SVCURRENTCOMPANY>${escapeTallyXml(safeCompany)}</SVCURRENTCOMPANY>`
      );
    }
    return trimmed;
  }
  const companyTag = safeCompany
    ? `          <SVCURRENTCOMPANY>${escapeTallyXml(safeCompany)}</SVCURRENTCOMPANY>\n`
    : "";
  return `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
${companyTag}        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
${trimmed}
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export function verifyTallyVoucherBalance(xmlText: string): {
  validEnvelope: boolean;
  entryCount: number;
  debitTotalInr: number;
  creditTotalInr: number;
  netDriftInr: number;
  balanced: boolean;
} {
  const text = String(xmlText || "");
  const validEnvelope = /<ENVELOPE[\s>]/i.test(text) && /<VOUCHER[\s>]/i.test(text);
  const amountMatches = Array.from(text.matchAll(/<AMOUNT>\s*([+-]?\d+(?:\.\d+)?)\s*<\/AMOUNT>/gi));
  let debit = 0;
  let credit = 0;
  for (const m of amountMatches) {
    const val = Number(m[1]);
    if (!Number.isFinite(val)) continue;
    if (val < 0) debit += Math.abs(val);
    else credit += val;
  }
  const debitTotalInr = Math.round(debit * 100) / 100;
  const creditTotalInr = Math.round(credit * 100) / 100;
  const netDriftInr = Math.round(Math.abs(debitTotalInr - creditTotalInr) * 100) / 100;
  return {
    validEnvelope,
    entryCount: amountMatches.length,
    debitTotalInr,
    creditTotalInr,
    netDriftInr,
    balanced: validEnvelope && amountMatches.length >= 2 && netDriftInr <= 0.05,
  };
}

function readIntTag(xml: string, tag: string): number {
  const m = xml.match(new RegExp(`<${tag}>\\s*(\\d+)\\s*</${tag}>`, "i"));
  return m ? Number(m[1]) : 0;
}

export function parseTallyPushResponse(xmlText: string): TallyPushReceipt {
  const text = String(xmlText || "");
  const created = readIntTag(text, "CREATED");
  const altered = readIntTag(text, "ALTERED");
  const deleted = readIntTag(text, "DELETED");
  const combined = readIntTag(text, "COMBINED");
  const ignored = readIntTag(text, "IGNORED");
  const errors = readIntTag(text, "ERRORS");
  const lineErrMatch = text.match(/<LINEERROR>([\s\S]*?)<\/LINEERROR>/i);
  const lineError = lineErrMatch ? lineErrMatch[1].replace(/<[^>]+>/g, "").trim() : null;
  const ok = errors === 0 && !lineError && (created > 0 || altered > 0 || /<STATUS>\s*1\s*<\/STATUS>/i.test(text));
  return {
    ok,
    created,
    altered,
    deleted,
    combined,
    ignored,
    errors,
    lineError,
    rawSnippet: text.slice(0, 400),
  };
}

export function parseTallyLedgerMasters(xmlText: string, companyName = ""): TallyLedgerMasterResult {
  const text = String(xmlText || "");
  const decode = (v: string) =>
    v
      .split(XML_AMP + "amp;").join("&")
      .split(XML_AMP + "quot;").join('"')
      .split(XML_AMP + "apos;").join("'")
      .trim();
  const found = new Set<string>();
  for (const m of text.matchAll(/<LEDGER\b[^>]*NAME="([^"]+)"/gi)) {
    const clean = decode(m[1]);
    if (clean) found.add(clean);
  }
  for (const m of text.matchAll(/<LANGUAGENAME\.LIST>[\s\S]*?<NAME>([^<]+)<\/NAME>/gi)) {
    const clean = decode(m[1]);
    if (clean) found.add(clean);
  }
  const ledgers = Array.from(found).sort((a, b) => a.localeCompare(b));
  return {
    ok: ledgers.length > 0 || /<ENVELOPE[\s>]/i.test(text),
    companyName,
    ledgers,
    rawSnippet: text.slice(0, 400),
  };
}
