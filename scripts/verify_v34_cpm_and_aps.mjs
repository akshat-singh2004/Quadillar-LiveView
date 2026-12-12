const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v34.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v34.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v34-${STAMP}`;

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

console.log(`=== LIVEVIEW v3.4: DETERMINISTIC CPM/XER/EVM & AUTODESK APS AUDIT (${PROJ}) ===`);

// D1: Readiness 3.4.0 exposes deterministic_cpm_evm (LIVE) and autodesk_aps
const rRead = await anon.json("GET", "/api/v2/readiness");
const cpmRail = (rRead.data.rails || []).find((r) => r.id === "deterministic_cpm_evm");
const apsRail = (rRead.data.rails || []).find((r) => r.id === "autodesk_aps");
check("D1", "Readiness v3.4.0 Reports CPM/EVM (LIVE) & Autodesk APS Rails",
  rRead.status === 200 && rRead.data.apiVersion === "3.4.0" && cpmRail?.status === "LIVE" && Boolean(apsRail),
  rRead.status, `apiVersion=${rRead.data.apiVersion} cpm=${cpmRail?.status} aps=${apsRail?.status}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral CPM APS Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 4000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9920",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v34", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9920",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// D2: Homeowner blocked from both /api/v2/schedule-cpm and /api/v2/autodesk-aps (403)
const rOwnCpm = await owner.json("GET", "/api/v2/schedule-cpm");
const rOwnAps = await owner.json("GET", "/api/v2/autodesk-aps");
check("D2", "Homeowner Blocked From Engineering CPM & Autodesk APS Rails (403)",
  rOwnCpm.status === 403 && rOwnAps.status === 403,
  rOwnCpm.status, `cpm=${rOwnCpm.status} aps=${rOwnAps.status}`);

// D3: Primavera P6 .XER Deterministic CPM + DCMA-14 + ISO 21508 EVM calculation
const sampleXer = [
  "%T\tTASK",
  "%F\ttask_id\ttask_code\ttask_name\ttarget_drtn_hr_cnt\tphys_complete_pct\ttarget_cost\tact_work_cost",
  "%R\t101\tA100\tExcavation & Footing\t80\t100\t1000000\t950000",
  "%R\t102\tA200\tPlinth & Columns\t120\t50\t1500000\t800000",
  "%R\t103\tA300\tRoof Slab Pour\t80\t0\t1200000\t0",
  "%R\t104\tA210\tBoundary Wall (Parallel)\t40\t100\t300000\t300000",
  "%T\tTASKPRED",
  "%F\ttask_id\tpred_task_id\tpred_type\tlag_hr_cnt",
  "%R\t102\t101\tPR_FS\t0",
  "%R\t103\t102\tPR_FS\t0",
  "%R\t104\t101\tPR_FS\t0",
].join("\n");

const rXer = await seor.json("POST", "/api/v2/schedule-cpm", { xerText: sampleXer, dataDateDay: 18 });
const xerOk =
  rXer.status === 200 &&
  rXer.data.sourceFormat === "XER" &&
  rXer.data.dcma?.projectDurationDays === 35 && // 10d + 15d + 10d = 35d critical path
  rXer.data.evm?.bacInr === 4000000 &&
  rXer.data.evm?.evInr === 2050000 && // 1M + 750k + 300k
  Array.isArray(rXer.data.criticalPathIds) &&
  rXer.data.criticalPathIds.includes("101") &&
  rXer.data.criticalPathIds.includes("102") &&
  rXer.data.criticalPathIds.includes("103") &&
  !rXer.data.criticalPathIds.includes("104"); // 104 has 20 days float!
check("D3", "Primavera P6 .XER Forward/Backward Pass, Float & EVM Exact Match",
  xerOk, rXer.status,
  `dur=${rXer.data.dcma?.projectDurationDays}d crit=[${(rXer.data.criticalPathIds || []).join(",")}] ev=₹${rXer.data.evm?.evInr} dcma=${rXer.data.dcma?.healthScore}/${rXer.data.dcma?.grade}`);

// D4: Live Autodesk APS OAuth2 v2 Token Probe against developer.api.autodesk.com
const rApsProbe = await seor.json("GET", "/api/v2/autodesk-aps?probe=1");
const apsLive = rApsProbe.status === 200 && rApsProbe.data.status === "LIVE" && rApsProbe.data.engine === "AUTODESK_APS_OAUTH2_V2";
check("D4", "Live Autodesk APS OAuth2 v2 Token Handshake Verified (Free Tier)",
  apsLive, rApsProbe.status,
  `status=${rApsProbe.data.status} bucket=${rApsProbe.data.bucketKey || "n/a"} err=${rApsProbe.data.error || "none"}`);

// D5: /schedule/gantt and /executive/evm-scurve render with ZERO Vanguard ghost strings
const rGantt = await seor.textGet("/schedule/gantt");
const rEvm = await seor.textGet("/executive/evm-scurve");
const zeroGhost =
  rGantt.status === 200 &&
  rEvm.status === 200 &&
  !/Vanguard|UP-LDA-VANGUARD|DPR #084|6 Architectural Bits/i.test(rGantt.text + rEvm.text);
check("D5", "/schedule/gantt & /executive/evm-scurve Live With ZERO Vanguard Ghost Data",
  zeroGhost, rGantt.status, `gantt=${rGantt.status} evm=${rEvm.status} zeroGhost=${zeroGhost}`);

// D6: Self-cleaning zero-data teardown
const t1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const t2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const t3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("D6", "Self-Cleaning Zero-Data Teardown Complete",
  t1.status === 200 && t2.status === 200 && t3.status === 200,
  t1.status, `proj=${t1.status} owner=${t2.status} seor=${t3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.4 CPM/XER & AUTODESK APS AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
