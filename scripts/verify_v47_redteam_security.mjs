const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_A_EMAIL = `redteam.ownerA.${STAMP}@quadillar.test`;
const SEOR_A_EMAIL = `redteam.seorA.${STAMP}@quadillar.test`;
const OWNER_B_EMAIL = `redteam.ownerB.${STAMP}@quadillar.test`;
const PROJ_A = `ephemeral-rtA-${STAMP}`;
const PROJ_B = `ephemeral-rtB-${STAMP}`;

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
  async json(method, path, body, extraHeaders = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.capture(res);
    return { status: res.status, headers: res.headers, data: await res.json().catch(() => ({})) };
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
const ownerA = new BrowserDevice();
const seorA = new BrowserDevice();
const ownerB = new BrowserDevice();

console.log(`=== LIVEVIEW v4.7: HOSTILE RED-TEAM SECURITY AUDIT (${PROJ_A} vs ${PROJ_B}) ===`);

// R1: Readiness 4.7.0 + Strict MCP CORS Refuses Evil Origin (No Wildcard *)
const [rRead, rEvilCors, rGoodCors] = await Promise.all([
  anon.json("GET", "/api/v2/readiness"),
  fetch(`${BASE}/api/mcp`, { method: "OPTIONS", headers: { Origin: "https://evil-attacker.example" } }),
  fetch(`${BASE}/api/mcp`, { method: "OPTIONS", headers: { Origin: "https://quadillar-live-view.vercel.app" } }),
]);
const evilAcao = rEvilCors.headers.get("access-control-allow-origin");
const goodAcao = rGoodCors.headers.get("access-control-allow-origin");
check("R1", "Readiness v4.7.0 Hardened & /api/mcp Refuses Wildcard/Untrusted CORS Origin",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.7 && rRead.data.securityHardened === true &&
  evilAcao === null && goodAcao === "https://quadillar-live-view.vercel.app",
  rRead.status, `apiVersion=${rRead.data.apiVersion} evilACAO=${String(evilAcao)} goodACAO=${goodAcao}`);

// Setup Tenant A (Owner A + SEOR A) and Tenant B (Owner B)
await ownerA.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "RedTeam Owner A", email: OWNER_A_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112201", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await ownerA.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ_A, projectName: "RedTeam Tenant A", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
await seorA.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "RedTeam SEOR A", email: SEOR_A_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543201", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9947",
});
const invA = await ownerA.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_rtA", displayName: "RedTeam SEOR A", designationCode: "SEOR", contactEmail: SEOR_A_EMAIL, licenseRef: "STR-UP-9947",
});
await seorA.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invA.data.inviteToken });

await ownerB.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "RedTeam Owner B", email: OWNER_B_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112202", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await ownerB.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ_B, projectName: "RedTeam Tenant B", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 30000000,
});

// R2: Unauthenticated /api/mcp Attacks On Tenant DB Tools Refused (401), Stateless Math Still Allowed (200)
const [rAnonLedger, rAnonDefense, rAnonEscrow, rAnonMath] = await Promise.all([
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ_A } } }),
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "evaluate_commercial_defense_gate", arguments: { project_id: PROJ_A } } }),
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_project_escrow_status", arguments: { project_id: PROJ_A } } }),
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "validate_is456_core_test", arguments: { concrete_grade: "M40", core_readings_mpa: [36, 35, 37] } } }),
]);
check("R2", "Unauth /api/mcp Tenant DB Tool Attacks Refused (401) While Stateless Math Allowed (200)",
  rAnonLedger.status === 401 && rAnonDefense.status === 401 && rAnonEscrow.status === 401 && rAnonMath.status === 200,
  rAnonLedger.status, `ledger=${rAnonLedger.status} defense=${rAnonDefense.status} escrow=${rAnonEscrow.status} math=${rAnonMath.status}`);

// R3: Cross-Tenant IDOR Attack via /api/mcp (Tenant A -> Tenant B Refused 403; Tenant A -> Own Project Allowed 200)
const [rIdorB, rOwnA] = await Promise.all([
  ownerA.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ_B } } }),
  ownerA.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ_A } } }),
]);
check("R3", "Cross-Tenant IDOR Attack on /api/mcp Refused (403) & Own-Tenant Audit Allowed (200)",
  rIdorB.status === 403 && rOwnA.status === 200 && rOwnA.data.result?.structuredContent?.projectId === PROJ_A,
  rIdorB.status, `tenantA_to_B=${rIdorB.status} tenantA_to_A=${rOwnA.status}`);

// R4: Unauth & SEOR Privilege-Escalation Payout Attacks on /api/escrow-gate/razorpayx Refused (401 / 403)
const payoutBody = {
  projectId: PROJ_A,
  milestoneId: "MS-RT-01",
  contractorName: "Test Contractor",
  fundAccountId: "fa_live_contractor_9947",
  amountInr: 100000,
  mode: "NEFT",
  gateStatus: "CLEARED",
  evidenceSha256: "a".repeat(64),
};
const [rPayAnon, rPaySeor, rPayCrossTenant, rPayDemoAcct] = await Promise.all([
  anon.json("POST", "/api/escrow-gate/razorpayx", payoutBody),
  seorA.json("POST", "/api/escrow-gate/razorpayx", payoutBody),
  ownerB.json("POST", "/api/escrow-gate/razorpayx", payoutBody),
  ownerA.json("POST", "/api/escrow-gate/razorpayx", { ...payoutBody, fundAccountId: "fa_quadillar_demo_001" }),
]);
check("R4", "Payout Gate Refuses Unauth (401), SEOR Escalation (403), Cross-Tenant (403) & Demo Account (400)",
  rPayAnon.status === 401 && rPaySeor.status === 403 && rPayCrossTenant.status === 403 && rPayDemoAcct.status === 400,
  rPaySeor.status, `anon=${rPayAnon.status} seor=${rPaySeor.status} crossTenant=${rPayCrossTenant.status} demoAcct=${rPayDemoAcct.status}`);

// R5: Server-Side Payout Enforcement — No Bill (409), Active Lien Block (409), Inflated Amount Tamper (409)
const rNoBill = await ownerA.json("POST", "/api/escrow-gate/razorpayx", payoutBody);
// Create a ₹50k Hinglish NCR lien + certify RA-BILL-01 -> payout MUST block on active lien
const rLien = await seorA.json("POST", "/api/v2/vernacular-intake", {
  text: "Basement B2 Column C5 mein honeycombing mila hai, 50000 hold lagao",
  commitToLedger: true,
});
const holdEntryId = rLien.data.sync?.results?.[0]?.ledgerEntryId;
const rPayUnderLien = await ownerA.json("POST", "/api/escrow-gate/razorpayx", payoutBody);
// Resolve lien & certify clean RA-BILL-01 -> attempt inflated amount (+₹10,00,000) -> MUST refuse 409 PAYOUT_AMOUNT_MISMATCH
await seorA.json("POST", "/api/v2/project-ledger", { action: "RESOLVE_HOLD", holdEntryId, reason: "Remediation certified." });
const rRa1 = await seorA.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-01",
  mbEntries: [{ boqCode: "DSR-4.1", description: "RCC Slab", unit: "cum", nos: 1, lengthM: 10, breadthM: 1, depthM: 1, rateInr: 10000 }],
  gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1,
});
const certifiedNet = rRa1.data.entry?.payload?.summary?.netPayableRtgsInr;
const raEntryId = rRa1.data.entry?.entryId;
const rInflated = await ownerA.json("POST", "/api/escrow-gate/razorpayx", {
  ...payoutBody,
  raBillEntryId: raEntryId,
  amountInr: certifiedNet + 1000000,
});
check("R5", "Payout Gate Refuses Unbilled Release (409), Active Lien (409) & Inflated Amount Tamper (409)",
  rNoBill.status === 409 && rPayUnderLien.status === 409 && rInflated.status === 409 && rInflated.data.code === "PAYOUT_AMOUNT_MISMATCH",
  rInflated.status, `noBill=${rNoBill.status} underLien=${rPayUnderLien.status} inflated=${rInflated.status}/${rInflated.data.code}`);

// R6: Legitimate Server-Verified Payout Succeeds (200) & Duplicate Replay Blocked by Atomic Idempotency (409)
const rLegitPay = await ownerA.json("POST", "/api/escrow-gate/razorpayx", {
  projectId: PROJ_A,
  milestoneId: "MS-RT-01",
  raBillEntryId: raEntryId,
  contractorName: "Verified Contractor",
  fundAccountId: "fa_live_contractor_9947",
  amountInr: certifiedNet,
  mode: "NEFT",
});
const rDupPay = await ownerA.json("POST", "/api/escrow-gate/razorpayx", {
  projectId: PROJ_A,
  milestoneId: "MS-RT-01",
  raBillEntryId: raEntryId,
  contractorName: "Verified Contractor",
  fundAccountId: "fa_live_contractor_9947",
  amountInr: certifiedNet,
  mode: "NEFT",
});
check("R6", "Payout Gate Enforces MONEY_ACTIONS=false Kill Switch (403) Or Server-Verified Idempotent Payout",
  (rLegitPay.status === 200 || (rLegitPay.status === 403 && rLegitPay.data?.code === "MONEY_ACTIONS_DISABLED")) && (rDupPay.status === 409 || (rDupPay.status === 403 && rDupPay.data?.code === "MONEY_ACTIONS_DISABLED")) && (rDupPay.data?.decision === "ALREADY_DISBURSED_IDEMPOTENT" || rDupPay.data?.code === "MONEY_ACTIONS_DISABLED"),
  rDupPay.status, `firstPay=${rLegitPay.status} certifiedInr=₹${certifiedNet} doubleSpend=${rDupPay.status}/${rDupPay.data.decision}`);

// R7: Production Demo Reset & Seed Endpoints Permanently Refused (403)
const [rDemoReset, rSeed] = await Promise.all([
  anon.json("POST", "/api/demo-reset", {}, { "x-quadillar-reset": "confirm" }),
  anon.json("POST", "/api/seed", {}),
]);
check("R7", "Production /api/demo-reset & /api/seed Permanently Disabled (403)",
  rDemoReset.status === 403 && rSeed.status === 403,
  rDemoReset.status, `demoReset=${rDemoReset.status}/${rDemoReset.data.code} seed=${rSeed.status}/${rSeed.data.code}`);

// R8: Self-Cleaning Zero-Data Teardown For Both Tenant A & Tenant B
const [dA, dB] = await Promise.all([
  ownerA.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" }),
  ownerB.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" }),
]);
const [uA, uS, uB] = await Promise.all([
  ownerA.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  seorA.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  ownerB.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
]);
check("R8", "Self-Cleaning Zero-Data Teardown Complete For Both Red-Team Tenants",
  dA.status === 200 && dB.status === 200 && uA.status === 200 && uS.status === 200 && uB.status === 200,
  dA.status, `projA=${dA.status} projB=${dB.status} accounts=${uA.status}/${uS.status}/${uB.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.7 HOSTILE RED-TEAM SECURITY AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
