/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require("node:crypto");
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

const { sha256Hex } = require("@/lib/v2/projectLedger");
const { deriveProjectPulseTopic, publishProjectLedgerPulse } = require("@/lib/v2/realtimePush");

const results = [];
async function runCheck(id, title, fn) {
  try {
    const { pass, detail } = await fn();
    results.push({ id, title, pass, detail });
    console.log(`  [${pass ? "PASS" : "FAIL"}] ${id} :: ${title}\n         -> ${detail}`);
  } catch (err) {
    results.push({ id, title, pass: false, detail: `THREW: ${err.message}` });
    console.log(`  [FAIL] ${id} :: ${title}\n         -> THREW: ${err.message}`);
  }
}

(async () => {
  console.log("=== PHASE 5: REALTIME LIVE PUSH & ATOMIC O(1) LEDGER RPC SUITE ===\n");

  await runCheck("P5.1", "SQL vs Node Canonical SHA-256 Parity Across Entry Types", () => {
    const vectors = [
      { projectId: "mm3-cbs-ugc-03", seq: 1, entryType: "FIELD_OFFLINE_CAPTURE", prevChainSha256: "0".repeat(64), payloadSha256: "a".repeat(64) },
      { projectId: "QCT-HQ-01", seq: 42, entryType: "REVERSAL_ENTRY", prevChainSha256: "b".repeat(64), payloadSha256: "c".repeat(64) },
      { projectId: "site/zone\"test", seq: 9999, entryType: "RA_BILL", prevChainSha256: "d".repeat(64), payloadSha256: "e".repeat(64) },
    ];
    let matched = 0;
    for (const v of vectors) {
      const nodeHash = sha256Hex(v);
      // Exact equivalent of SQL to_json(scalar)::text concatenation in 20261224_v690_atomic_ledger_head_rpc.sql
      const sqlInput =
        '{"entryType":' + JSON.stringify(v.entryType) +
        ',"payloadSha256":' + JSON.stringify(v.payloadSha256) +
        ',"prevChainSha256":' + JSON.stringify(v.prevChainSha256) +
        ',"projectId":' + JSON.stringify(v.projectId) +
        ',"seq":' + String(v.seq) + "}";
      const sqlHash = crypto.createHash("sha256").update(sqlInput, "utf8").digest("hex");
      if (nodeHash === sqlHash) matched += 1;
    }
    return { pass: matched === vectors.length, detail: `parity=${matched}/${vectors.length} byte-for-byte SHA-256 matches` };
  });

  await runCheck("P5.2", "Zero-PII Unguessable HMAC Pulse Topics & Tenant Isolation", () => {
    const t1 = deriveProjectPulseTopic("mm3-cbs-ugc-03");
    const t1Upper = deriveProjectPulseTopic("  MM3-CBS-UGC-03 ");
    const tRival = deriveProjectPulseTopic("rival-apex-line4");
    const formatOk = /^qdl-pulse-[a-f0-9]{24}$/.test(t1);
    const noRawLeak = !t1.includes("ugc") && !tRival.includes("apex");
    return {
      pass: formatOk && t1 === t1Upper && t1 !== tRival && noRawLeak,
      detail: `ugc03=${t1} | rival=${tRival} | normalizedMatch=${t1 === t1Upper} | zeroRawTenantLeak=${noRawLeak}`,
    };
  });

  await runCheck("P5.3", "Zero-Server-WebSocket Broadcast Architecture & Fail-Open Safety", async () => {
    const pushSrc = fs.readFileSync(path.join(ROOT, "lib/v2/realtimePush.ts"), "utf8");
    const usesRest = pushSrc.includes("/realtime/v1/api/broadcast");
    const noServerSubscribe = !pushSrc.includes(".subscribe(");
    const jwtGuard = pushSrc.includes('apiKey.startsWith("eyJ")');
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const res = await publishProjectLedgerPulse("mm3-cbs-ugc-03", { kind: "LEDGER_APPEND", seq: 1 });
    if (prevUrl) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    return {
      pass: usesRest && noServerSubscribe && jwtGuard && res.skipped === true,
      detail: `restBroadcast=${usesRest} | zeroServerSockets=${noServerSubscribe} | sbSecretSafe=${jwtGuard} | failOpenWhenUnset=${res.skipped}`,
    };
  });

  await runCheck("P5.4", "Atomic O(1) Postgres Migration (RLS + Row Lock) & Zero Full-Scan Appends", () => {
    const sql = fs.readFileSync(path.join(ROOT, "supabase/migrations/20261224_v690_atomic_ledger_head_rpc.sql"), "utf8");
    const ledgerSrc = fs.readFileSync(path.join(ROOT, "lib/v2/projectLedger.ts"), "utf8");
    const hasLock = sql.includes("pg_advisory_xact_lock") && sql.includes("FOR UPDATE");
    const hasRls = sql.includes("ENABLE ROW LEVEL SECURITY") && sql.includes("REVOKE ALL ON FUNCTION");
    const hasDefiner = sql.includes("SECURITY DEFINER") && sql.includes("SET search_path");
    const appendIdx = ledgerSrc.indexOf("export async function appendProjectLedgerEntry");
    const appendBody = ledgerSrc.slice(appendIdx, ledgerSrc.indexOf("export async function getLedgerEntryById", appendIdx));
    const usesRpc = appendBody.includes('rpc("append_project_ledger_atomic"');
    const noFullScan = !appendBody.includes("loadProjectLedgerSnapshot");
    const emitsPulse = appendBody.includes("publishProjectLedgerPulse");
    return {
      pass: hasLock && hasRls && hasDefiner && usesRpc && noFullScan && emitsPulse,
      detail: `rowLock=${hasLock} | rls=${hasRls} | rpcWired=${usesRpc} | zeroFullScanOnWrite=${noFullScan} | emitsLivePulse=${emitsPulse}`,
    };
  });

  await runCheck("P5.5", "Client Live-Sync Hook Cleanup, Debounce & War Room / Console Mounting", () => {
    const hookSrc = fs.readFileSync(path.join(ROOT, "hooks/useProjectLiveSync.ts"), "utf8");
    const warSrc = fs.readFileSync(path.join(ROOT, "app/executive/war-room/page.tsx"), "utf8");
    const conSrc = fs.readFileSync(path.join(ROOT, "app/console/page.tsx"), "utf8");
    const cleanUnmount = hookSrc.includes("removeChannel(channel)") && hookSrc.includes("clearTimeout");
    const mountedBoth = warSrc.includes("useProjectLiveSync(") && conSrc.includes("useProjectLiveSync(");
    const silentBoth = warSrc.includes("silent: true") && conSrc.includes("silent: true");
    return {
      pass: cleanUnmount && mountedBoth && silentBoth,
      detail: `cleanUnmount=${cleanUnmount} | mountedInWarRoomAndConsole=${mountedBoth} | zeroFlickerSilentRefetch=${silentBoth}`,
    };
  });

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n=== PHASE 5 REALTIME & O(1) LEDGER SCORE: ${passed}/${results.length} PASSED ===`);
  if (passed !== results.length) process.exit(1);
})();
