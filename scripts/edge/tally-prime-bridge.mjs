#!/usr/bin/env node
/**
 * Quadillar LiveView — On-Premises TallyPrime XML-over-HTTP Bridge (Port 9000)
 *
 * Usage:
 *   node scripts/edge/tally-prime-bridge.mjs --dry-run
 *   node scripts/edge/tally-prime-bridge.mjs --mode pull-ledgers --tally http://127.0.0.1:9000 --company "Quadillar Infra Pvt Ltd"
 *   node scripts/edge/tally-prime-bridge.mjs --mode push-file --file ./RA-BILL-06-TallyPrime.xml --tally http://127.0.0.1:9000
 */
import fs from "node:fs";
import http from "node:http";

function argVal(flag, fallback = "") {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--")) {
    return process.argv[idx + 1];
  }
  return fallback;
}

export function buildLedgerListEnvelope(companyName = "") {
  const co = companyName ? `<SVCURRENTCOMPANY>${companyName}</SVCURRENTCOMPANY>` : "";
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>List of Ledgers</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${co}</STATICVARIABLES></DESC></BODY></ENVELOPE>`;
}

export function checkDoubleEntryBalance(xml) {
  const matches = Array.from(String(xml || "").matchAll(/<AMOUNT>\s*([+-]?\d+(?:\.\d+)?)\s*<\/AMOUNT>/gi));
  let dr = 0;
  let cr = 0;
  for (const m of matches) {
    const v = Number(m[1]);
    if (v < 0) dr += Math.abs(v);
    else cr += v;
  }
  const drift = Math.round(Math.abs(dr - cr) * 100) / 100;
  return {
    count: matches.length,
    dr: Math.round(dr * 100) / 100,
    cr: Math.round(cr * 100) / 100,
    drift,
    balanced: matches.length >= 2 && drift <= 0.05,
  };
}

export async function postTallyXml(tallyUrl, xml) {
  const res = await fetch(tallyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/xml" },
    body: xml,
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  return { status: res.status, ok: res.ok, text };
}

export async function runBridgeDryRun() {
  const sampleVoucher = `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA><TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Journal" ACTION="Create"><DATE>20261231</DATE><NARRATION>Quadillar LiveView Certified RA-BILL-06</NARRATION><ALLLEDGERENTRIES.LIST><LEDGERNAME>Civil Works Expense</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-100000.00</AMOUNT></ALLLEDGERENTRIES.LIST><ALLLEDGERENTRIES.LIST><LEDGERNAME>Contractor Payable</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>100000.00</AMOUNT></ALLLEDGERENTRIES.LIST></VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;

  const bal = checkDoubleEntryBalance(sampleVoucher);
  if (!bal.balanced) throw new Error("Sample voucher failed double-entry balance check");

  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/xml" });
      if (body.includes("List of Ledgers")) {
        res.end(`<ENVELOPE><BODY><DATA><COLLECTION><LEDGER NAME="Civil Works Expense"/><LEDGER NAME="Contractor Payable"/><LEDGER NAME="Output IGST 18%"/><LEDGER NAME="TDS 194C Payable"/></COLLECTION></DATA></BODY></ENVELOPE>`);
      } else {
        res.end(`<RESPONSE><CREATED>1</CREATED><ALTERED>0</ALTERED><DELETED>0</DELETED><ERRORS>0</ERRORS></RESPONSE>`);
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const url = `http://127.0.0.1:${addr.port}`;
  try {
    const ledgersRes = await postTallyXml(url, buildLedgerListEnvelope("Quadillar Pilot"));
    const voucherRes = await postTallyXml(url, sampleVoucher);
    const ledgerCount = (ledgersRes.text.match(/<LEDGER NAME="/g) || []).length;
    const createdOk = voucherRes.text.includes("<CREATED>1</CREATED>") && voucherRes.text.includes("<ERRORS>0</ERRORS>");
    if (ledgerCount < 3 || !createdOk) {
      throw new Error(`Dry-run loopback failed (ledgers=${ledgerCount}, createdOk=${createdOk})`);
    }
    console.log(`[TALLY BRIDGE DRY-RUN OK] port=${addr.port} | ledgers=${ledgerCount} | dr=₹${bal.dr} cr=₹${bal.cr} drift=₹${bal.drift} | voucherCreated=1`);
    return { ledgerCount, createdOk, bal };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv.includes("--dry-run")) {
  runBridgeDryRun().catch((err) => {
    console.error("[TALLY BRIDGE DRY-RUN FAIL]", err.message);
    process.exit(1);
  });
} else if (process.argv[1] && process.argv[1].endsWith("tally-prime-bridge.mjs")) {
  const mode = argVal("--mode", "pull-ledgers");
  const tallyUrl = argVal("--tally", "http://127.0.0.1:9000");
  const company = argVal("--company", "");
  if (mode === "pull-ledgers") {
    postTallyXml(tallyUrl, buildLedgerListEnvelope(company))
      .then((r) => console.log(`[TALLY HTTP ${r.status}]\n${r.text.slice(0, 1200)}`))
      .catch((e) => {
        console.error("[TALLY ERROR]", e.message);
        process.exit(1);
      });
  } else if (mode === "push-file") {
    const file = argVal("--file", process.argv[process.argv.indexOf("--mode") + 2] || "");
    if (!file || !fs.existsSync(file)) {
      console.error("Specify an existing Tally XML file with --file <path.xml>");
      process.exit(1);
    }
    const xml = fs.readFileSync(file, "utf8");
    const bal = checkDoubleEntryBalance(xml);
    if (!bal.balanced) {
      console.error(`Refusing to post unbalanced voucher (Dr ${bal.dr} vs Cr ${bal.cr}, drift ${bal.drift})`);
      process.exit(1);
    }
    postTallyXml(tallyUrl, xml)
      .then((r) => console.log(`[TALLY PUSH HTTP ${r.status}] Dr=₹${bal.dr} Cr=₹${bal.cr}\n${r.text}`))
      .catch((e) => {
        console.error("[TALLY PUSH ERROR]", e.message);
        process.exit(1);
      });
  }
}
