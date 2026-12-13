const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v38.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v38.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v38-${STAMP}`;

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

console.log(`=== LIVEVIEW v3.8: CPWD 10CA/10CC & IS 1200 e-MB / RA BILL AUDIT (${PROJ}) ===`);

// C1: Readiness 3.8.0 + cpwd_billing_engine=LIVE + MCP 3.8.0 (20 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const billRail = (rRead.data.rails || []).find((r) => r.id === "cpwd_billing_engine");
check("C1", "Readiness v3.8.0 & MCP Kernel Expose 20 Tools + CPWD Billing Rail",
  rRead.status === 200 && rRead.data.apiVersion === "3.8.0" && billRail?.status === "LIVE" &&
  rMcp.data.serverInfo?.version === "3.8.0" && rMcp.data.toolCount === 20,
  rRead.status, `apiVersion=${rRead.data.apiVersion} rail=${billRail?.status} mcpTools=${rMcp.data.toolCount}`);

// C2: Unauthenticated /api/v2/cpwd-billing blocked (401)
const rAnon = await anon.json("POST", "/api/v2/cpwd-billing", { action: "ESCALATION", clause10CaItems: [] });
check("C2", "Unauthenticated /api/v2/cpwd-billing Blocked (401 SESSION_REQUIRED)",
  rAnon.status === 401, rAnon.status, `code=${rAnon.data.code}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral CPWD Billing Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 12000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9980",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v38", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9980",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// C3: Homeowner blocked (403); SEOR computes exact CPWD Clause 10CA + 10CC Escalation
const escPayload = {
  action: "ESCALATION",
  clause10CaItems: [
    { material: "Cement", unit: "MT", quantity: 100, baseRateInr: 7000, baseIndex: 140, currentIndex: 154 },
    { material: "Steel Fe-550D", unit: "MT", quantity: 20, baseRateInr: 60000, baseIndex: 150, currentIndex: 165 },
  ],
  clause10Cc: {
    workValueInr: 10000000, effectiveFactor: 0.85,
    materialPct: 40, materialBaseIndex: 100, materialCurrentIndex: 110,
    labourPct: 25, labourBaseIndex: 200, labourCurrentIndex: 220,
    polPct: 10, polBaseIndex: 100, polCurrentIndex: 105,
  },
};
const rOwnEsc = await owner.json("POST", "/api/v2/cpwd-billing", escPayload);
const rSeorEsc = await seor.json("POST", "/api/v2/cpwd-billing", escPayload);
const escExact =
  rOwnEsc.status === 403 &&
  rSeorEsc.status === 200 &&
  rSeorEsc.data.clause10Ca?.total10CaInr === 190000 &&
  rSeorEsc.data.clause10Cc?.total10CcInr === 595000 &&
  rSeorEsc.data.grandTotalEscalationInr === 785000 &&
  Boolean(rSeorEsc.data.certificateSha256);
check("C3", "Role-Gated CPWD Clause 10CA + 10CC Exact Math (₹1,90,000 + ₹5,95,000 = ₹7,85,000)",
  escExact, rSeorEsc.status,
  `owner=${rOwnEsc.status} 10CA=₹${rSeorEsc.data.clause10Ca?.total10CaInr} 10CC=₹${rSeorEsc.data.clause10Cc?.total10CcInr} total=₹${rSeorEsc.data.grandTotalEscalationInr}`);

// C4: Exact IS 1200 Measurement Book + RA Bill Cascade With NCR Escrow Hold
const raPayload = {
  action: "RA_BILL",
  raBillNumber: "RA-BILL-04",
  mbEntries: [
    { boqCode: "DSR-4.1", description: "M30 RCC Footing", unit: "cum", nos: 4, lengthM: 2.5, breadthM: 2.5, depthM: 0.6, deductionQty: 0, previousBilledQty: 5, rateInr: 8000 },
    { boqCode: "DSR-6.1", description: "230mm Brick Masonry", unit: "cum", nos: 2, lengthM: 10, breadthM: 0.23, depthM: 3, deductionQty: 1.8, previousBilledQty: 0, rateInr: 6000 },
    { boqCode: "DSR-13.1", description: "12mm Cement Plaster", unit: "sqm", nos: 1, lengthM: 40, breadthM: 3, deductionQty: 20, previousBilledQty: 0, rateInr: 480 },
  ],
  escalationAddedInr: 0,
  gstPct: 18, retentionPct: 5, tdsPct: 2, gstTdsPct: 0, labourCessPct: 1,
  mobilizationRecoveryInr: 10000,
  ncrHoldInr: 25000,
};
const rRa = await seor.json("POST", "/api/v2/cpwd-billing", raPayload);
const s = rRa.data.summary || {};
const raExact =
  rRa.status === 200 &&
  s.grossWorkDoneInr === 200000 &&
  s.gstInr === 36000 &&
  s.grossBillWithGstInr === 236000 &&
  s.deductions?.totalDeductionsInr === 51000 &&
  s.netPayableRtgsInr === 185000 &&
  s.paymentGateStatus === "PARTIAL_HOLD_NCR" &&
  Boolean(rRa.data.certificateSha256);
check("C4", "IS 1200 e-MB & RA Bill Commercial Cascade + NCR Hold Exact Match",
  raExact, rRa.status,
  `work=₹${s.grossWorkDoneInr} gst=₹${s.gstInr} ded=₹${s.deductions?.totalDeductionsInr} netRTGS=₹${s.netPayableRtgsInr} gate=${s.paymentGateStatus}`);

// C5: MCP Tools #19 & #20 + Zero-Ghost /finance/* Pages Live
const rMcp19 = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 19, method: "tools/call",
  params: { name: "compute_cpwd_escalation_10ca_10cc", arguments: { clause10CaItems: escPayload.clause10CaItems, clause10Cc: escPayload.clause10Cc } },
});
const rMcp20 = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 20, method: "tools/call",
  params: { name: "compute_is1200_mb_ra_bill", arguments: raPayload },
});
const [pEsc, pMb, pRa] = await Promise.all([
  seor.textGet("/finance/price-escalation"),
  seor.textGet("/finance/measurement-book"),
  seor.textGet("/finance/ra-bills"),
]);
const m19 = rMcp19.data.result?.structuredContent || {};
const m20 = rMcp20.data.result?.structuredContent || {};
const noGhost = (t) => !/Vanguard|TG-03|JPNIC/i.test(t);
const pagesOk = pEsc.status === 200 && pMb.status === 200 && pRa.status === 200 && noGhost(pEsc.text) && noGhost(pMb.text) && noGhost(pRa.text);
check("C5", "MCP Tools #19 & #20 + All 3 Zero-Ghost /finance/* Workbenches Live",
  rMcp19.status === 200 && m19.grandTotalEscalationInr === 785000 &&
  rMcp20.status === 200 && m20.summary?.netPayableRtgsInr === 185000 && pagesOk,
  rMcp20.status, `mcp19=₹${m19.grandTotalEscalationInr} mcp20=₹${m20.summary?.netPayableRtgsInr} financePagesZeroGhost=${pagesOk}`);

// C6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("C6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.8 CPWD BILLING & e-MB AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
