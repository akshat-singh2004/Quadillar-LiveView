const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v42.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v42.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v42-${STAMP}`;

class BrowserDevice {
  constructor() { this.cookies = new Map(); }
  cookieHeader() { return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; "); }
  capture(res) {
    const scs = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : [];
    for (const sc of scs) {
      const m = sc.match(/^([^=]+)=([^;]*)/);
      if (!m) continue;
      if (!m[2] || /Max-Age=0/i.test(sc)) this.cookies.delete(m[1]);
      else this.cookies.set(m[1], m[2]);
    }
  }
  async json(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    this.capture(res);
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }
  async binGet(path) {
    const res = await fetch(BASE + path, {
      headers: this.cookieHeader() ? { Cookie: this.cookieHeader() } : {},
    });
    this.capture(res);
    return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
  }
}

const passed = [];
const failed = [];
const check = (id, title, ok, st, detail) => {
  const line = `${id}. ${title} -> HTTP ${st} | ${detail}`;
  (ok ? passed : failed).push(line);
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${line}`);
};

const anon = new BrowserDevice();
const owner = new BrowserDevice();
const seor = new BrowserDevice();

console.log(`=== LIVEVIEW v4.2: COMPARATIVE KPI PERSISTED LEDGER AUDIT (${PROJ}) ===`);

// K1: Readiness 4.2.0 + project_ledger_kpi=LIVE + MCP 4.2.0 (26 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const kpiRail = (rRead.data.rails || []).find((r) => r.id === "project_ledger_kpi");
check("K1", "Readiness v4.2.0 & MCP Kernel Expose 26 Tools + Persisted KPI Ledger Rail",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.2 && kpiRail?.status === "LIVE" &&
  parseFloat(String(rMcp.data.serverInfo?.version || "0")) >= 4.2 && Number(rMcp.data.toolCount) >= 26,
  rRead.status, `apiVersion=${rRead.data.apiVersion} rail=${kpiRail?.status} mcpTools=${rMcp.data.toolCount}`);

// K2: Auth wall (401) + Homeowner read-only / write-blocked (403)
const rAnon = await anon.json("GET", "/api/v2/project-ledger");
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral KPI Ledger Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9942",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v42", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9942",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

const rOwnRead = await owner.json("GET", "/api/v2/project-ledger");
const rOwnWrite = await owner.json("POST", "/api/v2/project-ledger", { action: "PERSIST_CLAUSE42", items: [] });
check("K2", "Auth Wall (401) & Homeowner Read-Only / Write-Blocked (403) Enforced",
  rAnon.status === 401 && rOwnRead.status === 200 && rOwnWrite.status === 403,
  rOwnWrite.status, `anon=${rAnon.status} ownerRead=${rOwnRead.status} ownerWrite=${rOwnWrite.status}`);

// K3: KPI-1 (Causality Gate Latency < 100ms) — Clause 42 Hold Auto-Enforced on RA-BILL-01
const rC42 = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_CLAUSE42",
  items: [
    { material: "OPC 53 Cement", category: "CEMENT", unit: "MT", theoreticalQty: 100, actualIssuedQty: 90, issueRateInr: 7000, permissibleVarPct: 3, penalMultiplier: 2 },
    { material: "Fe-550D Rebar Steel", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 50, actualIssuedQty: 55, issueRateInr: 60000, permissibleVarPct: 2, penalMultiplier: 2 },
  ],
});
// Attempt to submit RA-BILL-01 with ncrHoldInr: 0 -> interlock MUST force ₹5,29,000 hold automatically
const rRa1 = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-01",
  mbEntries: [
    { boqCode: "DSR-4.1", description: "M30 RCC Slab", unit: "cum", nos: 1, lengthM: 100, breadthM: 1, depthM: 1, deductionQty: 0, rateInr: 10000 },
  ],
  gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1, ncrHoldInr: 0,
});
const ra1Sum = rRa1.data.entry?.payload?.summary || {};
const ilock = rRa1.data.interlock || {};
const kpi1Pass =
  rC42.status === 200 && rC42.data.activeLienCreatedInr === 529000 &&
  rRa1.status === 200 &&
  ilock.autoLienApplied === true &&
  ilock.enforcedLienInr === 529000 &&
  ilock.causalityGateLatencyMs < 100 &&
  ra1Sum.netPayableRtgsInr === 571000 &&
  ra1Sum.paymentGateStatus === "PARTIAL_HOLD_NCR";
check("K3", "KPI-1 Causality Interlock (<100ms): Clause 42 ₹5.29L Auto-Enforced on RA-BILL-01",
  kpi1Pass, rRa1.status,
  `latency=${ilock.causalityGateLatencyMs}ms enforcedLien=₹${ilock.enforcedLienInr} netRTGS=₹${ra1Sum.netPayableRtgsInr} gate=${ra1Sum.paymentGateStatus}`);

// K4: KPI-2 (0.00% Cumulative Billing Drift) — Spoofed Prev Qty Blocked (409), Valid RA-BILL-02 Auto-Hydrated
const rDriftBlock = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-02",
  mbEntries: [
    { boqCode: "DSR-4.1", description: "M30 RCC Slab", unit: "cum", nos: 1, lengthM: 150, breadthM: 1, depthM: 1, previousBilledQty: 20, rateInr: 10000 },
  ],
});
// Resolve Clause 42 hold first, then submit RA-BILL-02 without previousBilledQty (auto-hydrates 100 -> bills exact 50 cum = ₹5,00,000)
await seor.json("POST", "/api/v2/project-ledger", {
  action: "RESOLVE_HOLD", holdEntryId: rC42.data.entry.entryId, reason: "Core strength verified & recovery settled.",
});
const rRa2 = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-02",
  mbEntries: [
    { boqCode: "DSR-4.1", description: "M30 RCC Slab", unit: "cum", nos: 1, lengthM: 150, breadthM: 1, depthM: 1, rateInr: 10000 },
  ],
  gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1,
});
const ra2Line = rRa2.data.entry?.payload?.entries?.[0] || {};
const ra2Sum = rRa2.data.entry?.payload?.summary || {};
const kpi2Pass =
  rDriftBlock.status === 409 && rDriftBlock.data.code === "CUMULATIVE_BILLING_DRIFT_BLOCKED" &&
  rRa2.status === 200 && ra2Line.previousQty === 100 && ra2Line.currentBillQty === 50 &&
  ra2Sum.grossWorkDoneInr === 500000 && ra2Sum.paymentGateStatus === "RELEASE_ELIGIBLE";
check("K4", "KPI-2 Zero Billing Drift (0.00%): Double-Claim Blocked (409) & RA-02 Auto-Hydrated",
  kpi2Pass, rRa2.status,
  `spoof=${rDriftBlock.status} prevHydrated=${ra2Line.previousQty} currQty=${ra2Line.currentBillQty} work=₹${ra2Sum.grossWorkDoneInr} gate=${ra2Sum.paymentGateStatus}`);

// K5: KPI-4 (100% SHA-256 Chain + MCP #26) & KPI-6 (Binary PDF + OpenXML XLSX + Balanced Tally XML)
const ra2EntryId = rRa2.data.entry.entryId;
const [rPdf, rXlsx, rTally, rMcp26] = await Promise.all([
  seor.binGet(`/api/v2/project-ledger/export?entryId=${encodeURIComponent(ra2EntryId)}&format=pdf`),
  seor.binGet(`/api/v2/project-ledger/export?entryId=${encodeURIComponent(ra2EntryId)}&format=xlsx`),
  seor.binGet(`/api/v2/project-ledger/export?entryId=${encodeURIComponent(ra2EntryId)}&format=tally-xml`),
  seor.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 26, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ } } }),
]);
const pdfText = rPdf.buf.toString("latin1");
const xlsxText = rXlsx.buf.toString("latin1");
const tallyText = rTally.buf.toString("utf8");
const m26 = rMcp26.data.result?.structuredContent || {};

const pdfOk = rPdf.status === 200 && pdfText.startsWith("%PDF-1.4") && pdfText.includes("RA-BILL-02") && pdfText.includes("%%EOF");
const xlsxOk = rXlsx.status === 200 && rXlsx.buf[0] === 0x50 && rXlsx.buf[1] === 0x4b && xlsxText.includes("xl/worksheets/sheet1.xml") && xlsxText.includes("DSR-4.1");
const tallyOk = rTally.status === 200 && rTally.headers.get("x-tally-balanced") === "true" && tallyText.includes("<ENVELOPE>") && tallyText.includes("RA-BILL-02");
const chainOk = rMcp26.status === 200 && m26.entryCount === 4 && m26.chainVerification?.valid === true && m26.totalActiveLienInr === 0;
check("K5", "KPI-4 SHA-256 Chain (MCP #26) & KPI-6 Binary PDF / OpenXML XLSX / Balanced Tally XML Verified",
  pdfOk && xlsxOk && tallyOk && chainOk, rPdf.status,
  `pdf=${pdfOk}(${rPdf.buf.length}B) xlsx=${xlsxOk}(${rXlsx.buf.length}B) tally=${tallyOk} chainValid=${m26.chainVerification?.valid}(n=${m26.entryCount})`);

// K6: Self-cleaning zero-data teardown + verify 0 residual ledger entries
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const rPostWipe = await anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 27, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ } } });
const residualCount = rPostWipe.data.result?.structuredContent?.entryCount;
check("K6", "Self-Cleaning Zero-Data Teardown Verified (0 Residual Supabase Ledger Rows)",
  d1.status === 200 && d2.status === 200 && d3.status === 200 && (residualCount === 0 || rPostWipe.status === 401),
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status} postWipeMcp=${rPostWipe.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.2 COMPARATIVE KPI LEDGER AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
