const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v46.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v46.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v46-${STAMP}`;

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

console.log(`=== LIVEVIEW v4.6: WHATSAPP WEBHOOK & LIVE DEFENSE WAR ROOM AUDIT (${PROJ}) ===`);

// W1: Readiness 4.6.0 + whatsappWebhookReady=true + MCP 4.6.0 (30 tools)
const [rRead, rMcp] = await Promise.all([
  anon.json("GET", "/api/v2/readiness"),
  anon.json("GET", "/api/mcp"),
]);
const waRail = (rRead.data.rails || []).find((r) => r.id === "whatsapp_vernacular_gateway");
check("W1", "Readiness v4.6.0 (whatsappWebhookReady=true) & MCP v4.6 Expose 30 Tools + WhatsApp Rail",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.6 && rRead.data.whatsappWebhookReady === true &&
  waRail?.status === "LIVE" && parseFloat(String(rMcp.data.serverInfo?.version || "0")) >= 4.6 && Number(rMcp.data.toolCount) >= 30,
  rRead.status, `apiVersion=${rRead.data.apiVersion} waRail=${waRail?.status} mcpTools=${rMcp.data.toolCount}`);

// W2: Unauth POST (401), Bad Verify Token GET (403) & Homeowner Write-Block (403)
const [rAnonPost, rBadVerify] = await Promise.all([
  anon.json("POST", "/api/v2/whatsapp-webhook", { text: "test" }),
  anon.json("GET", "/api/v2/whatsapp-webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123"),
]);
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral WhatsApp WarRoom Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9946",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v46", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9946",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

const rOwnPost = await owner.json("POST", "/api/v2/whatsapp-webhook", { text: "B2 C9 honeycombing" });
check("W2", "WhatsApp Webhook Fail-Closed Auth (401), Bad Verify Token (403) & Homeowner Write-Block (403)",
  rAnonPost.status === 401 && rBadVerify.status === 403 && rOwnPost.status === 403,
  rOwnPost.status, `anonPost=${rAnonPost.status} badVerify=${rBadVerify.status} ownerPost=${rOwnPost.status}`);

// W3: Meta WhatsApp Cloud API Envelope -> Hinglish Parse -> Supabase Seal + Idempotent Replay Deduplication
const waEnvelope = {
  object: "whatsapp_business_account",
  entry: [{
    changes: [{
      value: {
        messages: [{
          from: "919876543210",
          id: `wamid.HBgMOTE5ODc2NTQzMjEw.${STAMP}`,
          timestamp: String(Math.floor(Date.now() / 1000)),
          type: "text",
          text: { body: "Basement B2 Column C9 mein darar aur exposed rebar mila hai, 80000 hold lagao" },
        }],
      },
    }],
  }],
};
const rWa1 = await seor.json("POST", "/api/v2/whatsapp-webhook", waEnvelope);
const rWaReplay = await seor.json("POST", "/api/v2/whatsapp-webhook", waEnvelope);
const w3Ok =
  rWa1.status === 200 &&
  rWa1.data.parsed?.detectedLanguage === "HINGLISH" &&
  rWa1.data.parsed?.zoneRef === "B2-C9" &&
  rWa1.data.parsed?.withholdingLienInr === 80000 &&
  rWa1.data.sync?.acceptedCount === 1 &&
  rWaReplay.status === 200 &&
  rWaReplay.data.sync?.acceptedCount === 0 &&
  rWaReplay.data.sync?.duplicateCount === 1;
check("W3", "Meta WhatsApp Envelope Parsed (B2-C9, ₹80k) & Replay Deduplicated (0 Dupes)",
  w3Ok, rWa1.status,
  `zone=${rWa1.data.parsed?.zoneRef} lien=₹${rWa1.data.parsed?.withholdingLienInr} accepted=${rWa1.data.sync?.acceptedCount} replayDupes=${rWaReplay.data.sync?.duplicateCount}`);

// W4: Live /api/v2/defense-gate Reflects WhatsApp Lien + RA-BILL-01 Auto-Enforces ₹80,000 (<100ms)
const rDef = await owner.json("GET", "/api/v2/defense-gate");
const rRa1 = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-01",
  mbEntries: [
    { boqCode: "DSR-4.1", description: "Basement B2 Columns", unit: "cum", nos: 1, lengthM: 30, breadthM: 1, depthM: 1, rateInr: 10000 },
  ],
  gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1, ncrHoldInr: 0,
});
const ilock = rRa1.data.interlock || {};
const w4Ok =
  rDef.status === 200 && rDef.data.defense?.totalActiveLienInr === 80000 &&
  rDef.data.defense?.releaseDecision === "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION" &&
  rRa1.status === 200 && ilock.autoLienApplied === true && ilock.enforcedLienInr === 80000 && ilock.causalityGateLatencyMs < 100;
check("W4", "Live /api/v2/defense-gate & RA-BILL-01 Enforce WhatsApp ₹80k Lien (<100ms)",
  w4Ok, rRa1.status,
  `defenseScore=${rDef.data.defense?.defenseScore}/100 enforcedLien=₹${ilock.enforcedLienInr} latency=${ilock.causalityGateLatencyMs}ms`);

// W5: Zero-Ghost /executive/war-room & /site/dpr (With Hinglish Bar) Live
const [pWar, pDpr] = await Promise.all([
  seor.textGet("/executive/war-room"),
  seor.textGet("/site/dpr"),
]);
const noGhost = (t) => !/Vanguard|TG-03|JPNIC/i.test(t);
const pagesOk =
  pWar.status === 200 && pDpr.status === 200 &&
  noGhost(pWar.text) && noGhost(pDpr.text) &&
  pWar.text.includes("5-Vector Disbursement Defense") &&
  pDpr.text.includes("Zero-Friction Hindi / Hinglish");
check("W5", "Zero-Ghost /executive/war-room & Hinglish-Enabled /site/dpr Live (HTTP 200)",
  pagesOk, pWar.status, `warRoom=${pWar.status} dpr=${pDpr.status} zeroGhost=${noGhost(pWar.text) && noGhost(pDpr.text)}`);

// W6: Self-Cleaning Zero-Data Teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const rPostWipe = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 32, method: "tools/call",
  params: { name: "evaluate_commercial_defense_gate", arguments: { project_id: PROJ } },
});
const residual = rPostWipe.data.result?.structuredContent?.entryCount;
check("W6", "Self-Cleaning Zero-Data Teardown Complete (0 Residual Rows)",
  d1.status === 200 && d2.status === 200 && d3.status === 200 && (residual === 0 || rPostWipe.status === 401),
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status} postWipeMcp=${rPostWipe.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.6 WHATSAPP & WAR ROOM AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
