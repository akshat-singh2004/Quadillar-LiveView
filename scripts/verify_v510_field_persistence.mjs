import assert from "node:assert/strict";

const BASE = (process.env.LIVEVIEW_URL || "https://quadillar-live-view.vercel.app").replace(/\/+$/, "");
const STAMP = String(Date.now()).slice(-6);
const PROJ = `ephemeral-v510-${STAMP}`;
const OWNER_EMAIL = `field.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `field.seor.${STAMP}@quadillar.test`;
const LENDER_EMAIL = `field.lender.${STAMP}@quadillar.test`;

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
      cache: "no-store",
    });
    this.capture(res);
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }
}

console.log(`=== LIVEVIEW v5.1.0: CROSS-DEVICE FIELD PERSISTENCE & ESCROW INTERLOCK AUDIT (${PROJ}) ===`);

let passed = 0;
function pass(label, detail) {
  passed++;
  console.log(`  [PASS] ${label} -> ${detail}`);
}

const anon = new BrowserDevice();
const owner = new BrowserDevice();
const seor = new BrowserDevice();
const lender = new BrowserDevice();
const ncrId = `ncr_${Date.now().toString(36)}`;
let projectCreated = false;
let fieldCreated = false;
let cleanedInMain = false;

try {
  // F1. Unauthenticated /api/v2/field-logs must refuse (401)
  const unauthGet = await anon.json("GET", "/api/v2/field-logs?domain=NCR");
  const unauthPost = await anon.json("POST", "/api/v2/field-logs", {
    action: "UPSERT",
    domain: "NCR",
    record: { id: "x" },
  });
  assert.equal(unauthGet.status, 401);
  assert.equal(unauthPost.status, 401);
  pass("F1. Unauthenticated /api/v2/field-logs Refused (401)", `get=${unauthGet.status} post=${unauthPost.status}`);

  // F2. Provision ephemeral project + SEOR + Read-Only Lender Valuer
  const ownerSign = await owner.json("POST", "/api/v2/account", {
    action: "SIGNUP",
    fullName: "Field Audit Sponsor",
    email: OWNER_EMAIL,
    password: "StrongPassword#2026",
    phone: "+919811112295",
    designationCode: "HOMEOWNER",
    cityState: "Lucknow, UP",
  });
  assert.equal(ownerSign.status, 200);

  const boot = await owner.json("POST", "/api/v2/governance", {
    action: "BOOTSTRAP_PROJECT",
    projectId: PROJ,
    projectName: "Lucknow Field Persistence Audit",
    scaleTier: "COMMERCIAL_MIDRISE",
    contractValueInr: 25000000,
  });
  assert.equal(boot.status, 200);
  projectCreated = true;

  await seor.json("POST", "/api/v2/account", {
    action: "SIGNUP",
    fullName: "Site SEOR",
    email: SEOR_EMAIL,
    password: "StrongPassword#2026",
    phone: "+919876543295",
    designationCode: "SEOR",
    organizationName: "Mehta Structurals",
    cityState: "Lucknow, UP",
    credentialNumber: "STR-UP-5100",
  });
  const invSeor = await owner.json("POST", "/api/v2/governance", {
    action: "ADD_MEMBER",
    newActorId: "usr_seor_v510",
    displayName: "Site SEOR",
    designationCode: "SEOR",
    contactEmail: SEOR_EMAIL,
    licenseRef: "STR-UP-5100",
  });
  assert.equal(invSeor.status, 200);
  const claimSeor = await seor.json("POST", "/api/v2/session", {
    action: "CLAIM_INVITE",
    token: invSeor.data.inviteToken,
  });
  assert.equal(claimSeor.status, 200);

  await lender.json("POST", "/api/v2/account", {
    action: "SIGNUP",
    fullName: "Bank Valuer",
    email: LENDER_EMAIL,
    password: "StrongPassword#2026",
    phone: "+919876543296",
    designationCode: "LENDER_VALUER",
    organizationName: "HDFC Technical Desk",
    cityState: "Lucknow, UP",
    credentialNumber: "IBBI-VAL-5100",
  });
  const invLender = await owner.json("POST", "/api/v2/governance", {
    action: "ADD_MEMBER",
    newActorId: "usr_lender_v510",
    displayName: "Bank Valuer",
    designationCode: "LENDER_VALUER",
    contactEmail: LENDER_EMAIL,
  });
  assert.equal(invLender.status, 200);
  const claimLender = await lender.json("POST", "/api/v2/session", {
    action: "CLAIM_INVITE",
    token: invLender.data.inviteToken,
  });
  assert.equal(claimLender.status, 200);
  pass("F2. Ephemeral Multi-Actor Tenant Provisioned", `projectId=${PROJ}`);

  // F3. SEOR opens NCR (INR 1,25,000) -> persists in Supabase & locks Escrow Gate in project-ledger
  const createNcr = await seor.json("POST", "/api/v2/field-logs", {
    action: "UPSERT",
    domain: "NCR",
    record: {
      id: ncrId,
      ncrNo: "NCR-2026-001",
      zoneOrElement: "Grid B-4 Shear Wall",
      severity: "MAJOR",
      status: "OPEN",
      summary: "Honeycombing observed at lift joint",
      contractorRep: "Site Contractor",
      withholdingInr: 125000,
      upvKmPerSec: 3.18,
    },
  });
  assert.equal(createNcr.status, 200);
  fieldCreated = true;
  assert.equal(createNcr.data.escrowSynced, true);
  assert.equal(createNcr.data.escrowGateStatus, "LOCKED");

  const ownerRead = await owner.json("GET", "/api/v2/field-logs?domain=NCR");
  assert.equal(ownerRead.status, 200);
  assert.equal(ownerRead.data.records.length, 1);
  assert.equal(ownerRead.data.records[0].ncrNo, "NCR-2026-001");

  const ledgerLocked = await seor.json("GET", "/api/v2/project-ledger");
  assert.equal(ledgerLocked.status, 200);
  assert.equal(ledgerLocked.data.totalActiveLienInr, 125000);
  pass(
    "F3. Cross-Device Supabase Persistence & Automatic Escrow Lock Verified",
    `records=${ownerRead.data.records.length} activeLienInr=₹${ledgerLocked.data.totalActiveLienInr}`
  );

  // F4. Read-only Lender Valuer blocked from field register mutation (403)
  const lenderWrite = await lender.json("POST", "/api/v2/field-logs", {
    action: "UPSERT",
    domain: "PTW",
    record: { id: "ptw_bad", permitNumber: "PTW-999", title: "Unauthorized" },
  });
  assert.equal(lenderWrite.status, 403);
  pass("F4. Read-Only Oversight Role Blocked From Field Register Mutation (403)", `status=${lenderWrite.status}`);

  // F5. SEOR verifies & closes NCR -> releases Escrow Gate to INR 0
  const closeNcr = await seor.json("POST", "/api/v2/field-logs", {
    action: "UPSERT",
    domain: "NCR",
    record: {
      id: ncrId,
      ncrNo: "NCR-2026-001",
      zoneOrElement: "Grid B-4 Shear Wall",
      severity: "MAJOR",
      status: "VERIFIED_CLOSED",
      summary: "Pressure grouting & UPV verification passed",
      contractorRep: "Site Contractor",
      withholdingInr: 125000,
      upvKmPerSec: 4.52,
    },
  });
  assert.equal(closeNcr.status, 200);
  assert.equal(closeNcr.data.escrowGateStatus, "RELEASED");

  const ledgerCleared = await seor.json("GET", "/api/v2/project-ledger");
  assert.equal(ledgerCleared.status, 200);
  assert.equal(ledgerCleared.data.totalActiveLienInr, 0);
  pass("F5. NCR Closure Automatically Releases Escrow Gate to INR 0", `activeLienInr=₹${ledgerCleared.data.totalActiveLienInr}`);

  // F6. Delete field record + self-cleaning zero-data teardown
  const delField = await seor.json("POST", "/api/v2/field-logs", {
    action: "DELETE",
    domain: "NCR",
    recordId: ncrId,
  });
  assert.equal(delField.status, 200);
  fieldCreated = false;

  const delProj = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
  assert.equal(delProj.status, 200);
  projectCreated = false;

  const [u1, u2, u3] = await Promise.all([
    owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
    seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
    lender.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }),
  ]);
  assert.equal(u1.status, 200);
  assert.equal(u2.status, 200);
  assert.equal(u3.status, 200);
  cleanedInMain = true;

  pass(
    "F6. Delete Endpoint & Self-Cleaning Zero-Data Teardown Complete",
    `fieldDel=${delField.status} proj=${delProj.status} accounts=${u1.status}/${u2.status}/${u3.status}`
  );

  console.log("\n============================================================");
  console.log(`LIVEVIEW v5.1.0 FIELD PERSISTENCE AUDIT: ${passed} PASSED / 0 FAILED`);
  console.log("============================================================");
} finally {
  if (!cleanedInMain) {
    if (fieldCreated) {
      await seor.json("POST", "/api/v2/field-logs", { action: "DELETE", domain: "NCR", recordId: ncrId }).catch(() => {});
    }
    if (projectCreated) {
      await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" }).catch(() => {});
    }
    await Promise.all([
      owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }).catch(() => {}),
      seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }).catch(() => {}),
      lender.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" }).catch(() => {}),
    ]);
  }
}
