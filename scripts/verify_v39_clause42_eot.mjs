const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v39.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v39.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v39-${STAMP}`;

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
  async textGet(path) {
    const res = await fetch(BASE + path, {
      redirect: "manual",
      headers: this.cookieHeader() ? { Cookie: this.cookieHeader() } : {},
    });
    this.capture(res);
    return { status: res.status, text: await res.text() };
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

console.log(`=== LIVEVIEW v3.9: CPWD CLAUSE 42 & SCL HINDRANCE/EOT AUDIT (${PROJ}) ===`);

// R1: Readiness 3.9.0 + clause42 & scl_eot rails + MCP 3.9.0 (22 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const c42Rail = (rRead.data.rails || []).find((r) => r.id === "clause42_reconciliation");
const eotRail = (rRead.data.rails || []).find((r) => r.id === "scl_hindrance_eot");
check("R1", "Readiness v3.9.0 & MCP Kernel Expose 22 Tools + Clause 42 & SCL EOT Rails",
  rRead.status === 200 && rRead.data.apiVersion === "3.9.0" && c42Rail?.status === "LIVE" && eotRail?.status === "LIVE" &&
  rMcp.data.serverInfo?.version === "3.9.0" && rMcp.data.toolCount === 22,
  rRead.status, `apiVersion=${rRead.data.apiVersion} c42=${c42Rail?.status} eot=${eotRail?.status} mcpTools=${rMcp.data.toolCount}`);

// R2: Unauthenticated /api/v2/clause42-eot blocked (401)
const rAnon = await anon.json("POST", "/api/v2/clause42-eot", { action: "CLAUSE42", items: [] });
check("R2", "Unauthenticated /api/v2/clause42-eot Blocked (401 SESSION_REQUIRED)",
  rAnon.status === 401, rAnon.status, `code=${rAnon.data.code}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Clause42 EOT Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 10000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9990",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v39", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9990",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// R3: Homeowner blocked (403); SEOR runs exact CPWD Clause 42 Audit (Short Cement Hold + 2x Excess Steel Penal Recovery)
const c42Payload = {
  action: "CLAUSE42",
  items: [
    { material: "OPC 53 Cement", category: "CEMENT", unit: "MT", theoreticalQty: 100, actualIssuedQty: 90, issueRateInr: 7000, permissibleVarPct: 3, penalMultiplier: 2 },
    { material: "Fe-550D Rebar Steel", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 50, actualIssuedQty: 55, issueRateInr: 60000, permissibleVarPct: 2, penalMultiplier: 2 },
  ],
};
const rOwnC42 = await owner.json("POST", "/api/v2/clause42-eot", c42Payload);
const rSeorC42 = await seor.json("POST", "/api/v2/clause42-eot", c42Payload);
const t = rSeorC42.data.totals || {};
const c42Exact =
  rOwnC42.status === 403 &&
  rSeorC42.status === 200 &&
  t.totalPenalRecoveryInr === 480000 &&
  t.totalShortageDeductionInr === 49000 &&
  t.totalCommercialRecoveryInr === 529000 &&
  t.qualityHoldCount === 1 &&
  t.overallVerdict === "QUALITY_HOLD_IS456_AUDIT" &&
  Boolean(rSeorC42.data.certificateSha256);
check("R3", "Role-Gated CPWD Clause 42 Exact Penal Recovery & Lean-Mix Hold",
  c42Exact, rSeorC42.status,
  `owner=${rOwnC42.status} penal=₹${t.totalPenalRecoveryInr} short=₹${t.totalShortageDeductionInr} verdict=${t.overallVerdict}`);

// R4: Exact SCL Delay Protocol Day-by-Day Concurrency, EOT, Prolongation & CPWD Clause 2 LD
const eotPayload = {
  action: "HINDRANCE_EOT",
  contractValueInr: 10000000,
  originalDurationDays: 180,
  actualOrForecastDurationDays: 215,
  ldRatePerDayPct: 0.05,
  maxLdPct: 10,
  prolongationCostPerDayInr: 15000,
  hindrances: [
    { id: "H1", title: "GFC Drawing Delay", startDay: 11, endDay: 20, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true, weightageFactor: 1 },
    { id: "H2", title: "Monsoon Flood", startDay: 16, endDay: 25, attribution: "FORCE_MAJEURE_EXCUSABLE", onCriticalPath: true, weightageFactor: 1 },
    { id: "H3", title: "Contractor Labour Shortage", startDay: 21, endDay: 25, attribution: "CONTRACTOR_CULPABLE", onCriticalPath: true, weightageFactor: 1 },
    { id: "H4", title: "Non-Critical Boundary Wall", startDay: 30, endDay: 45, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: false, weightageFactor: 1 },
  ],
};
const rEot = await seor.json("POST", "/api/v2/clause42-eot", eotPayload);
const eotOk =
  rEot.status === 200 &&
  rEot.data.concurrencyBreakdown?.employerCompensableDays === 10 &&
  rEot.data.concurrencyBreakdown?.concurrentDelayDays === 5 &&
  rEot.data.justifiedEotDays === 15 &&
  rEot.data.revisedContractDurationDays === 195 &&
  rEot.data.netCulpableOverrunDays === 20 &&
  rEot.data.commercialImpact?.applicableLdInr === 100000 &&
  rEot.data.commercialImpact?.prolongationClaimInr === 150000 &&
  rEot.data.gateVerdict === "LD_RECOVERY_TRIGGERED";
check("R4", "SCL Day-by-Day Concurrency, EOT (15d), Prolongation (₹1.5L) & Clause 2 LD (₹1L) Exact Match",
  eotOk, rEot.status,
  `eot=${rEot.data.justifiedEotDays}d conc=${rEot.data.concurrencyBreakdown?.concurrentDelayDays}d overrun=${rEot.data.netCulpableOverrunDays}d ld=₹${rEot.data.commercialImpact?.applicableLdInr} prol=₹${rEot.data.commercialImpact?.prolongationClaimInr}`);

// R5: MCP Tools #21 & #22 + Zero-Ghost /materials/reconciliation & /commercial/hindrance-eot Pages
const rMcp21 = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 21, method: "tools/call",
  params: { name: "audit_cpwd_clause42_reconciliation", arguments: { items: c42Payload.items } },
});
const rMcp22 = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 22, method: "tools/call",
  params: { name: "compute_scl_hindrance_eot", arguments: eotPayload },
});
const [pMat, pEot] = await Promise.all([
  seor.textGet("/materials/reconciliation"),
  seor.textGet("/commercial/hindrance-eot"),
]);
const m21 = rMcp21.data.result?.structuredContent || {};
const m22 = rMcp22.data.result?.structuredContent || {};
const noGhost = (txt) => !/Vanguard|TG-03|JPNIC/i.test(txt);
const pagesOk = pMat.status === 200 && pEot.status === 200 && noGhost(pMat.text) && noGhost(pEot.text);
check("R5", "MCP Tools #21 & #22 + Zero-Ghost /materials/reconciliation & /commercial/hindrance-eot Live",
  rMcp21.status === 200 && m21.totals?.totalCommercialRecoveryInr === 529000 &&
  rMcp22.status === 200 && m22.justifiedEotDays === 15 && pagesOk,
  rMcp22.status, `mcp21=₹${m21.totals?.totalCommercialRecoveryInr} mcp22=${m22.justifiedEotDays}d pagesZeroGhost=${pagesOk}`);

// R6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("R6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.9 CLAUSE 42 & SCL EOT AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
