const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `rbac.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `rbac.seor.${STAMP}@quadillar.test`;
const CONTRACTOR_EMAIL = `rbac.cont.${STAMP}@quadillar.test`;
const LENDER_EMAIL = `rbac.lender.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v49-${STAMP}`;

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
      body: body !== undefined ? JSON.stringify(body) : undefined,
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

const owner = new BrowserDevice();
const seor = new BrowserDevice();
const contractor = new BrowserDevice();
const lender = new BrowserDevice();

console.log(`=== LIVEVIEW v4.9: 3-LAYER DELEGATED AUTHORITY & ANTI-ESCALATION AUDIT (${PROJ}) ===`);

// Setup Owner (PRIMARY_OWNER), SEOR, Contractor, and Lender Valuer
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Pilot Sponsor", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112290", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
const rBoot = await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Lucknow Delegated Authority Test", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
const ownerActorId = rBoot.data.sessionActorId;

await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Lead SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543291", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9949",
});
const invSeor = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v49", displayName: "Lead SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9949",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invSeor.data.inviteToken });

await contractor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Site Contractor", email: CONTRACTOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543292", designationCode: "GENERAL_CONTRACTOR", organizationName: "Anandeshwar Civil", cityState: "Lucknow, UP", credentialNumber: "GSTIN-09AABCA9949Z1",
});
const invCont = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_cont_v49", displayName: "Site Contractor", designationCode: "GENERAL_CONTRACTOR", contactEmail: CONTRACTOR_EMAIL,
});
await contractor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invCont.data.inviteToken });

await lender.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Bank Valuer", email: LENDER_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543293", designationCode: "LENDER_VALUER", organizationName: "HDFC Technical Desk", cityState: "Lucknow, UP", credentialNumber: "IBBI-VAL-9949",
});
const invLender = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_lender_v49", displayName: "Bank Valuer", designationCode: "LENDER_VALUER", contactEmail: LENDER_EMAIL,
});
await lender.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invLender.data.inviteToken });

// D1: Readiness v4.9 + Contextual Sponsor Label + Lender Valuer Strictly Read-Only (403 on write & payout)
const [rRead, rGov, rLenderWrite, rLenderPay] = await Promise.all([
  owner.json("GET", "/api/v2/readiness"),
  owner.json("GET", "/api/v2/governance"),
  lender.json("POST", "/api/v2/vernacular-intake", { text: "B2 C4 crack 50000 hold", commitToLedger: true }),
  lender.json("POST", "/api/escrow-gate/razorpayx", { projectId: PROJ, milestoneId: "MS-1", fundAccountId: "fa_live_test_9949", amountInr: 10000 }),
]);
check("D1", "Readiness v4.9, Contextual Sponsor Label & Read-Only Oversight Lock on Lender Valuer (403)",
  parseFloat(String(rRead.data.apiVersion || "0")) >= 4.9 && rRead.data.delegatedAuthorityEnabled === true &&
  rGov.data.viewer?.authorityTier === "PRIMARY_OWNER" &&
  rGov.data.viewer?.contextualRoleLabel === "Developer / Project Sponsor" &&
  rLenderWrite.status === 403 && rLenderPay.status === 403,
  rLenderPay.status,
  `api=${rRead.data.apiVersion} label=${rGov.data.viewer?.contextualRoleLabel} lenderWrite=${rLenderWrite.status} lenderPay=${rLenderPay.status}`);

// D2: PRIMARY_OWNER Endorses SEOR as ENDORSED_ADMIN & Grants Custom ISSUE_NCR_AND_LIEN To Contractor (SHA-256 Logged)
const rContLienBefore = await contractor.json("POST", "/api/v2/vernacular-intake", {
  text: "B2 Column C11 mein honeycombing mila, 40000 hold lagao", commitToLedger: true,
});
const rEndorse = await owner.json("POST", "/api/v2/governance", {
  action: "ENDORSE_ADMIN", targetActorId: "usr_seor_v49", reason: "Delegated PMC site control",
});
const rGrantCont = await owner.json("POST", "/api/v2/governance", {
  action: "UPDATE_MEMBER_PERMISSIONS", targetActorId: "usr_cont_v49", grants: ["ISSUE_NCR_AND_LIEN"], reason: "QA lead hold authority",
});
const rContLienAfter = await contractor.json("POST", "/api/v2/vernacular-intake", {
  text: "B2 Column C11 mein honeycombing mila, 40000 hold lagao", commitToLedger: true,
});
check("D2", "Endorse Admin (SEOR) & Custom Grant (Contractor Lien) Work Live & Seal SHA-256 Audit",
  rContLienBefore.status === 403 && rEndorse.status === 200 && rEndorse.data.authorityTier === "ENDORSED_ADMIN" &&
  Boolean(rEndorse.data.chainSha256) && rGrantCont.status === 200 && rContLienAfter.status === 200,
  rContLienAfter.status,
  `contBefore=${rContLienBefore.status} endorse=${rEndorse.status} contAfter=${rContLienAfter.status}`);

// D3: Anti-Escalation — ENDORSED_ADMIN Refused Touching PRIMARY_OWNER, Self-Escalating, or Granting AUTHORIZE_PAYOUT
const [rTouchOwner, rSelfEsc, rGrantPay] = await Promise.all([
  seor.json("POST", "/api/v2/governance", { action: "REVOKE_MEMBER_ACCESS", targetActorId: ownerActorId }),
  seor.json("POST", "/api/v2/governance", { action: "UPDATE_MEMBER_PERMISSIONS", targetActorId: "usr_seor_v49", grants: ["AUTHORIZE_PAYOUT"] }),
  seor.json("POST", "/api/v2/governance", { action: "UPDATE_MEMBER_PERMISSIONS", targetActorId: "usr_cont_v49", grants: ["AUTHORIZE_PAYOUT"] }),
]);
check("D3", "Anti-Escalation Enforced: Endorsed Admin Blocked From Owner/Self/Payout Escalation (3/3 -> 403)",
  rTouchOwner.status === 403 && rSelfEsc.status === 403 && rGrantPay.status === 403,
  rGrantPay.status,
  `touchOwner=${rTouchOwner.status}/${rTouchOwner.data.code} selfEsc=${rSelfEsc.status}/${rSelfEsc.data.code} grantPay=${rGrantPay.status}/${rGrantPay.data.code}`);

// D4: Endorsed Admin Successfully Delegates Within Own Ceiling (Grants RESOLVE_NCR_LIEN To Contractor)
const rDelegWithin = await seor.json("POST", "/api/v2/governance", {
  action: "UPDATE_MEMBER_PERMISSIONS", targetActorId: "usr_cont_v49", mode: "MERGE", grants: ["RESOLVE_NCR_LIEN"], reason: "Site QA remediation signoff",
});
check("D4", "Endorsed Admin Delegates Capability Within Own Ceiling (200)",
  rDelegWithin.status === 200 && (rDelegWithin.data.effectiveCapabilities || []).includes("RESOLVE_NCR_LIEN"),
  rDelegWithin.status, `caps=${(rDelegWithin.data.effectiveCapabilities || []).length}`);

// D5: Turnkey Principal Mode — PRIMARY_OWNER Self-Grants Field/Console Rights & Unlocks /executive/war-room (200)
const rOwnIntakeBefore = await owner.json("POST", "/api/v2/vernacular-intake", {
  text: "Slab L1 casting complete, 12 mazdoor on site", commitToLedger: true,
});
const rTurnkey = await owner.json("POST", "/api/v2/governance", {
  action: "UPDATE_MEMBER_PERMISSIONS",
  targetActorId: ownerActorId,
  grants: ["VIEW_PRO_CONSOLE", "LOG_FIELD_DPR_WHATSAPP", "ISSUE_NCR_AND_LIEN", "CERTIFY_EMB_AND_RABILL"],
  reason: "Turnkey principal pilot mode",
});
const [rOwnIntakeAfter, rOwnWarRoom] = await Promise.all([
  owner.json("POST", "/api/v2/vernacular-intake", { text: "Slab L1 casting complete, 12 mazdoor on site", commitToLedger: true }),
  owner.textGet("/executive/war-room"),
]);
check("D5", "Turnkey Principal Self-Elevation Unlocks Field Intake & /executive/war-room (HTTP 200)",
  rOwnIntakeBefore.status === 403 && rTurnkey.status === 200 && rOwnIntakeAfter.status === 200 && rOwnWarRoom.status === 200,
  rOwnWarRoom.status,
  `before=${rOwnIntakeBefore.status} afterIntake=${rOwnIntakeAfter.status} warRoom=${rOwnWarRoom.status}`);

// D6: Instant Live Mid-Session Revocation — Contractor's Unexpired Cookie Immediately Blocked (403)
const rRevoke = await owner.json("POST", "/api/v2/governance", {
  action: "REVOKE_MEMBER_ACCESS", targetActorId: "usr_cont_v49", reason: "Contract demobilized",
});
const [rContAfterLedger, rContAfterIntake] = await Promise.all([
  contractor.json("GET", "/api/v2/project-ledger"),
  contractor.json("POST", "/api/v2/vernacular-intake", { text: "unauthorized post after firing", commitToLedger: true }),
]);
check("D6", "Instant Mid-Session Revocation Blocks Unexpired Cookie Immediately (403 MEMBER_REVOKED_OR_INACTIVE)",
  rRevoke.status === 200 && rContAfterLedger.status === 403 && rContAfterIntake.status === 403 &&
  rContAfterLedger.data.code === "MEMBER_REVOKED_OR_INACTIVE",
  rContAfterLedger.status,
  `revoke=${rRevoke.status} postLedger=${rContAfterLedger.status}/${rContAfterLedger.data.code} postIntake=${rContAfterIntake.status}`);

// D7: Primary Owner Anti-Lockout (403) & Clean Ownership Transfer To SEOR (200)
const rSelfRevoke = await owner.json("POST", "/api/v2/governance", { action: "REVOKE_MEMBER_ACCESS", targetActorId: ownerActorId });
const rTransfer = await owner.json("POST", "/api/v2/governance", {
  action: "TRANSFER_PRIMARY_OWNERSHIP", targetActorId: "usr_seor_v49", reason: "Handover to Managing Director",
});
const rFormerDeleteBlocked = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
check("D7", "Anti-Lockout Enforced (403) & Ownership Transfer Hands Root Control To SEOR (200)",
  rSelfRevoke.status === 403 && rTransfer.status === 200 && rTransfer.data.newPrimaryOwnerActorId === "usr_seor_v49" &&
  rFormerDeleteBlocked.status === 403,
  rFormerDeleteBlocked.status,
  `selfRevoke=${rSelfRevoke.status} transfer=${rTransfer.status} formerDelBlocked=${rFormerDeleteBlocked.status}`);

// D8: Self-Cleaning Zero-Data Teardown Via New Primary Owner (SEOR)
const dProj = await seor.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const [u1, u2, u3, u4] = await Promise.all([
  owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  contractor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  lender.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
]);
check("D8", "Self-Cleaning Zero-Data Teardown Via New Primary Owner Complete",
  dProj.status === 200 && u1.status === 200 && u2.status === 200 && u3.status === 200 && u4.status === 200,
  dProj.status, `proj=${dProj.status} accounts=${u1.status}/${u2.status}/${u3.status}/${u4.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.9 DELEGATED AUTHORITY AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
