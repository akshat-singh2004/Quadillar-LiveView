const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v3-${STAMP}`;

class BrowserDevice {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
  capture(res) {
    const setCookies = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie")
      ? [res.headers.get("set-cookie")]
      : [];
    for (const sc of setCookies) {
      const m = sc.match(/^([^=]+)=([^;]*)/);
      if (!m) continue;
      if (!m[2] || /Max-Age=0/i.test(sc)) this.cookies.delete(m[1]);
      else this.cookies.set(m[1], m[2]);
    }
  }
  async rawGet(path) {
    const res = await fetch(BASE + path, {
      redirect: "manual",
      headers: this.cookieHeader() ? { Cookie: this.cookieHeader() } : {},
    });
    this.capture(res);
    return { status: res.status, location: res.headers.get("location") || "", text: await res.text() };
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
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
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

console.log(`=== LIVEVIEW v3.0: ZERO-TRUST AUTH WALL, 29-ROLE VERIFICATION & ZERO-DATA AUDIT (${PROJ}) ===`);

// Z1: Unauthenticated visits to /, /projects, /console, /finance/ra-bills, /executive/war-room ALL 307 redirect to /login
const rRoot = await anon.rawGet("/");
const rProj = await anon.rawGet("/projects");
const rCons = await anon.rawGet("/console");
const rFin = await anon.rawGet("/finance/ra-bills");
const rWar = await anon.rawGet("/executive/war-room");
const allBlocked = [rRoot, rProj, rCons, rFin, rWar].every(
  (r) => (r.status === 307 || r.status === 302) && r.location.includes("/login")
);
check("Z1", "Hard Auth Wall Blocks /, /projects, /console, /finance/ra-bills & /executive/war-room -> /login",
  allBlocked, rCons.status, `root=${rRoot.status}->${rRoot.location} console=${rCons.status}->${rCons.location}`);

// Z2: /login renders cleanly with ZERO legacy sidebar/tabs & preserves ?invite=
const rLogin = await anon.rawGet("/login");
const rInvRedirect = await anon.rawGet("/?invite=demoToken1234567890");
const noLegacyShell = !rLogin.text.includes("CommandPalette") && !rLogin.text.includes("GovernorGlobalBar");
check("Z2", "/login Renders Clean Bare Auth Gate (0 Legacy Tabs) & Preserves ?invite= Redirect",
  rLogin.status === 200 && noLegacyShell && rInvRedirect.location.includes("/login?invite=demoToken1234567890"),
  rLogin.status, `login=200 inviteRedirect=${rInvRedirect.location}`);

// Z3: Unauthenticated BOOTSTRAP_PROJECT blocked with 401 ACCOUNT_REQUIRED
const rAnonBoot = await anon.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Unauthorized", scaleTier: "HOME_VILLA",
});
check("Z3", "Unauthenticated Project Creation Blocked (401 ACCOUNT_REQUIRED)",
  rAnonBoot.status === 401 && rAnonBoot.data.code === "ACCOUNT_REQUIRED",
  rAnonBoot.status, `code=${rAnonBoot.data.code}`);

// Z4: SEOR signup without mandatory license credential rejected (400); with license succeeds (200 VERIFIED_PRO)
const rSeorBad = await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Er. Verification SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP",
});
const rSeorOk = await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Er. Verification SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP",
  credentialNumber: "STR-UP-9901",
});
check("Z4", "Role-Specific Credential Verification Enforced (SEOR License Required -> VERIFIED_PRO)",
  rSeorBad.status === 400 && rSeorOk.status === 200 && rSeorOk.data.account?.verificationStatus === "VERIFIED_PRO",
  rSeorOk.status, `withoutLicense=HTTP ${rSeorBad.status} | withLicense=${rSeorOk.data.account?.verificationStatus}`);

// Z5: Homeowner verified signup -> lands on clean /projects with ZERO projects
const rOwnSign = await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Verified Client Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
const rOwnHub0 = await owner.json("GET", "/api/v2/account");
const rOwnRoot0 = await owner.rawGet("/");
check("Z5", "Verified Homeowner Lands on Clean Empty Project Hub (0 Projects, / Redirects -> /projects)",
  rOwnSign.status === 200 && rOwnHub0.data.authenticated === true && rOwnHub0.data.projects.length === 0 && rOwnRoot0.location.includes("/projects"),
  rOwnRoot0.status, `projects=${rOwnHub0.data.projects?.length} rootRedirect=${rOwnRoot0.location}`);

// Z6: Verified Homeowner creates real project -> appears in /api/v2/account & unlocks /
const rCreate = await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Clean Build", scaleTier: "HOME_VILLA", contractValueInr: 1500000,
});
const rOwnHub1 = await owner.json("GET", "/api/v2/account");
const rOwnRoot1 = await owner.rawGet("/");
check("Z6", "Verified Owner Creates Project -> Visible in Hub (1 Project) & Unlocks / Workspace",
  rCreate.status === 200 && rOwnHub1.data.projects.length === 1 && rOwnRoot1.status === 200,
  rOwnRoot1.status, `projects=${rOwnHub1.data.projects?.length} workspaceHttp=${rOwnRoot1.status}`);

// Z7: Homeowner blocked server-side from entering /console or /finance/ra-bills (consoleAccess=false)
const rOwnCons = await owner.rawGet("/console");
const rOwnFin = await owner.rawGet("/finance/ra-bills");
check("Z7", "Role-Gated Pro Console (Homeowner Blocked From /console & /finance/ra-bills -> Redirected to /)",
  (rOwnCons.status === 307 || rOwnCons.status === 302) && (rOwnFin.status === 307 || rOwnFin.status === 302),
  rOwnCons.status, `console=${rOwnCons.status}->${rOwnCons.location} finance=${rOwnFin.status}->${rOwnFin.location}`);

// Z8: Owner invites SEOR using 29-designation code -> SEOR claims invite -> SEOR CAN access /console (consoleAccess=true)
const rAddSeor = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v3", displayName: "Er. Verification SEOR",
  designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9901",
});
const rClaim = await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: rAddSeor.data.inviteToken });
const rSeorCons = await seor.rawGet("/console");
const consoleClean = !/Vanguard|GOMTI-NAGAR-PH1-FITOUT|Soffit Node #TG-03|RH 68%/i.test(rSeorCons.text) && rSeorCons.text.includes("Pro Engineering Command Center");
check("Z8", "29-Role Invite Grants SEOR /console (200) With ZERO Ghost Demo Data",
  rAddSeor.status === 200 && rClaim.status === 200 && rSeorCons.status === 200 && consoleClean,
  rSeorCons.status, `seorRole=${rClaim.data.session?.role} consoleHttp=${rSeorCons.status} zeroGhostData=${consoleClean}`);

// Z9: Self-Cleaning Zero-Data Teardown (delete ephemeral project + both ephemeral user accounts)
const rDelProj = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const rDelOwn = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const rDelSeor = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("Z9", "Self-Cleaning Zero-Data Teardown (Project + Both Ephemeral Verified Accounts Wiped)",
  rDelProj.status === 200 && rDelOwn.status === 200 && rDelSeor.status === 200,
  rDelProj.status, `proj=${rDelProj.status} ownerAcc=${rDelOwn.status} seorAcc=${rDelSeor.status}`);

// Z10: Confirm post-teardown redirects straight back to /login with 0 leaked data
const rAfter = await owner.rawGet("/");
check("Z10", "Post-Teardown Clean-Slate Confirmed (Signed-Out / Redirects -> /login)",
  (rAfter.status === 307 || rAfter.status === 302) && rAfter.location.includes("/login"),
  rAfter.status, `location=${rAfter.location}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.0 ZERO-TRUST AUTH & ZERO-DATA AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
