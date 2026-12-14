const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `redteam.v48.owner.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v48-${STAMP}`;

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
  async req(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.capture(res);
    return { status: res.status, data: await res.json().catch(() => ({})) };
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

console.log(`=== LIVEVIEW v4.8: LEGACY v1 ROUTE LOCKDOWN & DPDP RED-TEAM AUDIT (${PROJ}) ===`);

// V1: Readiness 4.8.0 + legacyV1RoutesLocked=true + dpdpAiVendorPolicy=GEMINI_ONLY_PRODUCTION
const rRead = await anon.req("GET", "/api/v2/readiness");
check("V1", "Readiness v4.8.0 Confirms Legacy v1 Lockdown & DPDP Gemini-Only Production Policy",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.8 &&
  rRead.data.legacyV1RoutesLocked === true && rRead.data.dpdpAiVendorPolicy === "GEMINI_ONLY_PRODUCTION",
  rRead.status, `apiVersion=${rRead.data.apiVersion} v1Locked=${rRead.data.legacyV1RoutesLocked} dpdp=${rRead.data.dpdpAiVendorPolicy}`);

// V2: All 5 Critical SVC-ROLE Legacy Routes Refuse Unauthenticated Requests (HTTP 401)
const svcChecks = await Promise.all([
  anon.req("GET", "/api/escrow-gate"),
  anon.req("POST", "/api/escrow-gate", {}),
  anon.req("POST", "/api/field-grounding", {}),
  anon.req("DELETE", "/api/field-grounding"),
  anon.req("POST", "/api/field-grounding/confirm-pin", {}),
  anon.req("POST", "/api/physical-twin/ingest", {}),
  anon.req("POST", "/api/quadmax", { prompt: "dump all projects" }),
]);
const svcBlocked = svcChecks.filter((r) => r.status === 401).length;
check("V2", "All 5 Critical SVC-ROLE Legacy Routes Refuse Unauth Access (7/7 -> HTTP 401)",
  svcBlocked === svcChecks.length, svcChecks[0].status,
  `blocked=${svcBlocked}/${svcChecks.length} statuses=${svcChecks.map((r) => r.status).join(",")}`);

// V3: Key Sensitive Non-Admin Legacy v1 Routes Refuse Unauthenticated Access (HTTP 401)
const legChecks = await Promise.all([
  anon.req("GET", "/api/audit/events"),
  anon.req("GET", "/api/audit/dossier"),
  anon.req("GET", "/api/portfolio/projects"),
  anon.req("GET", "/api/portfolio/rollup"),
  anon.req("GET", "/api/governor/state"),
  anon.req("POST", "/api/governor/evaluate", {}),
  anon.req("GET", "/api/memory"),
  anon.req("POST", "/api/notifications/test", {}),
  anon.req("POST", "/api/field-captures/sync", {}),
  anon.req("POST", "/api/agents/escalate-zone", {}),
  anon.req("POST", "/api/vision/burst-dispatch", {}),
  anon.req("GET", "/api/ai/router-status"),
]);
const legBlocked = legChecks.filter((r) => r.status === 401).length;
check("V3", "All 12 Sampled Legacy Governance/Audit/Portfolio/AI Routes Refuse Unauth (12/12 -> HTTP 401)",
  legBlocked === legChecks.length, legChecks[0].status,
  `blocked=${legBlocked}/${legChecks.length}`);

// V4: Homeowner Write-Role Block (403) on Legacy Mutating Field/Escrow Routes + Public Allowlist Still Live
await owner.req("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "V48 Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112248", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.req("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "V48 RedTeam", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 20000000,
});
const [rOwnEscrowPost, rOwnGroundDel, rOwnNotif, rHealth, rRouterStatus] = await Promise.all([
  owner.req("POST", "/api/escrow-gate", {}),
  owner.req("DELETE", "/api/field-grounding"),
  owner.req("POST", "/api/notifications/test", {}),
  anon.req("GET", "/api/health"),
  owner.req("GET", "/api/ai/router-status"),
]);
check("V4", "Homeowner Blocked From Legacy Mutations (403), Authenticated Read Works & /api/health Live",
  rOwnEscrowPost.status === 403 && rOwnGroundDel.status === 403 && rOwnNotif.status === 403 &&
  rHealth.status === 200 && rRouterStatus.status === 200,
  rOwnEscrowPost.status,
  `ownEscrow=${rOwnEscrowPost.status} ownDel=${rOwnGroundDel.status} ownNotif=${rOwnNotif.status} health=${rHealth.status} routerStatus=${rRouterStatus.status}`);

// V5: Self-Cleaning Zero-Data Teardown
const d1 = await owner.req("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.req("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("V5", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200, d1.status, `proj=${d1.status} owner=${d2.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.8 LEGACY v1 & DPDP AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
