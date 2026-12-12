const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.aws.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.aws.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-aws-${STAMP}`;

class BrowserDevice {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
  }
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

console.log(`=== LIVEVIEW v3.3: AWS AEC COMPUTE BRIDGE AUDIT (${PROJ}) ===`);

// C1: Readiness reports 3.3.0 with aws_aec_sidecar rail
const rRead = await anon.json("GET", "/api/v2/readiness");
const awsRail = (rRead.data.rails || []).find((r) => r.id === "aws_aec_sidecar");
check("C1", "Readiness v3.3.0 Exposes AWS AEC Compute Sidecar Rail",
  rRead.status === 200 && rRead.data.apiVersion === "3.3.0" && Boolean(awsRail),
  rRead.status, `apiVersion=${rRead.data.apiVersion} awsRail=${awsRail?.status || "missing"}`);

// C2: Unauthenticated GET & POST to /api/v2/aec-compute blocked with 401
const rAnonGet = await anon.json("GET", "/api/v2/aec-compute");
const rAnonPost = await anon.json("POST", "/api/v2/aec-compute", { task: "HEALTH" });
check("C2", "Unauthenticated /api/v2/aec-compute Blocked (401 SESSION_REQUIRED)",
  rAnonGet.status === 401 && rAnonPost.status === 401,
  rAnonPost.status, `get=${rAnonGet.status} post=${rAnonPost.status}`);

// Setup ephemeral Homeowner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral AWS Bridge Test", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 5000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9910",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_aws", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9910",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// C3: Homeowner blocked from engineering compute (403 AEC_COMPUTE_FORBIDDEN)
const rOwnComp = await owner.json("POST", "/api/v2/aec-compute", { task: "HEALTH" });
check("C3", "Homeowner Blocked From Engineering Compute Rail (403 AEC_COMPUTE_FORBIDDEN)",
  rOwnComp.status === 403 && rOwnComp.data.code === "AEC_COMPUTE_FORBIDDEN",
  rOwnComp.status, `code=${rOwnComp.data.code}`);

// C4: SEOR accesses /api/v2/aec-compute cleanly (200 GET + clean STANDBY 503 or LIVE 200 on POST) & /console mounts Workbench
const rSeorGet = await seor.json("GET", "/api/v2/aec-compute");
const rSeorPost = await seor.json("POST", "/api/v2/aec-compute", { task: "HEALTH" });
const rSeorCons = await seor.textGet("/console");
const postValid = (rSeorPost.status === 503 && rSeorPost.data.code === "AWS_SIDECAR_STANDBY") || (rSeorPost.status === 200 && rSeorPost.data.ok === true);
const hasWorkbench = rSeorCons.status === 200 && rSeorCons.text.includes("AWS Deterministic AEC Compute Sidecar");
check("C4", "SEOR Reaches /api/v2/aec-compute & /console Renders AWS Workbench Cleanly",
  rSeorGet.status === 200 && postValid && hasWorkbench,
  rSeorPost.status, `status=${rSeorGet.data.status} postCode=${rSeorPost.data.code || "LIVE_200"} workbench=${hasWorkbench}`);

// C5: Zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("C5", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.3 AWS BRIDGE AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
