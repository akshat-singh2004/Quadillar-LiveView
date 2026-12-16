import assert from "node:assert/strict";

const BASE = (process.env.LIVEVIEW_URL || "https://quadillar-live-view.vercel.app").replace(/\/+$/, "");
const TAG = `ephemeral-v510-${Date.now().toString().slice(-6)}`;

function extractCookie(res) {
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") || ""];
  for (const c of setCookies) {
    const m = c.match(/ql_v2_session=[^;]+/);
    if (m) return m[0];
  }
  return "";
}

async function req(path, { method = "GET", cookie = "", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, cookie: extractCookie(res) };
}

console.log(`=== LIVEVIEW v5.1.0: CROSS-DEVICE FIELD PERSISTENCE & ESCROW INTERLOCK AUDIT (${TAG}) ===`);

let passed = 0;
function pass(label, detail) {
  passed++;
  console.log(`  [PASS] ${label} -> ${detail}`);
}

// 1. Unauthenticated /api/v2/field-logs must refuse (401)
const unauthGet = await req("/api/v2/field-logs?domain=NCR");
const unauthPost = await req("/api/v2/field-logs", {
  method: "POST",
  body: { action: "UPSERT", domain: "NCR", record: { id: "x" } },
});
assert.equal(unauthGet.status, 401);
assert.equal(unauthPost.status, 401);
pass("F1. Unauthenticated /api/v2/field-logs Refused (401)", `get=${unauthGet.status} post=${unauthPost.status}`);

// 2. Provision ephemeral project + SEOR + Read-Only Lender Valuer
const ownerRes = await req("/api/v2/session", {
  method: "POST",
  body: {
    action: "CREATE_PROJECT",
    projectName: `Audit ${TAG}`,
    scaleTier: "COMMERCIAL_MIDRISE",
    actorName: "Director Owner",
    role: "HOMEOWNER",
  },
});
assert.equal(ownerRes.status, 200);
const projectId = ownerRes.json.session.projectId;
const ownerCookie = ownerRes.cookie;

const seorRes = await req("/api/v2/session", {
  method: "POST",
  body: {
    action: "JOIN_PROJECT",
    projectId,
    actorName: "Site SEOR",
    role: "SEOR",
  },
});
assert.equal(seorRes.status, 200);
const seorCookie = seorRes.cookie;

const lenderRes = await req("/api/v2/session", {
  method: "POST",
  body: {
    action: "JOIN_PROJECT",
    projectId,
    actorName: "Lender Valuer",
    role: "HOMEOWNER",
    designationLabel: "Lender Valuer",
  },
});
assert.equal(lenderRes.status, 200);
const lenderCookie = lenderRes.cookie;
pass("F2. Ephemeral Multi-Actor Tenant Provisioned", `projectId=${projectId}`);

// 3. SEOR creates an open NCR with INR 1,25,000 withholding -> persists in Supabase & locks Escrow Gate
const ncrId = `ncr_${Date.now().toString(36)}`;
const createNcr = await req("/api/v2/field-logs", {
  method: "POST",
  cookie: seorCookie,
  body: {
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
  },
});
assert.equal(createNcr.status, 200);
assert.equal(createNcr.json.escrowSynced, true);
assert.equal(createNcr.json.escrowGateStatus, "LOCKED");

// Cross-device read by Director Owner
const ownerRead = await req("/api/v2/field-logs?domain=NCR", { cookie: ownerCookie });
assert.equal(ownerRead.status, 200);
assert.equal(ownerRead.json.records.length, 1);
assert.equal(ownerRead.json.records[0].ncrNo, "NCR-2026-001");

// Verify project-ledger automatically detects the INR 1,25,000 escrow lien
const ledgerLocked = await req("/api/v2/project-ledger", { cookie: seorCookie });
assert.equal(ledgerLocked.status, 200);
assert.equal(ledgerLocked.json.totalActiveLienInr, 125000);
pass(
  "F3. Cross-Device Supabase Persistence & Automatic Escrow Lock Verified",
  `records=${ownerRead.json.records.length} activeLienInr=₹${ledgerLocked.json.totalActiveLienInr}`
);

// 4. Read-only Lender Valuer blocked from field register writes (403)
const lenderWrite = await req("/api/v2/field-logs", {
  method: "POST",
  cookie: lenderCookie,
  body: {
    action: "UPSERT",
    domain: "PTW",
    record: { id: "ptw_bad", permitNumber: "PTW-999", title: "Unauthorized" },
  },
});
assert.equal(lenderWrite.status, 403);
pass("F4. Read-Only Oversight Role Blocked From Field Register Mutation (403)", `status=${lenderWrite.status}`);

// 5. SEOR verifies & closes NCR -> releases Escrow Gate to INR 0
const closeNcr = await req("/api/v2/field-logs", {
  method: "POST",
  cookie: seorCookie,
  body: {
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
  },
});
assert.equal(closeNcr.status, 200);
assert.equal(closeNcr.json.escrowGateStatus, "RELEASED");

const ledgerCleared = await req("/api/v2/project-ledger", { cookie: seorCookie });
assert.equal(ledgerCleared.status, 200);
assert.equal(ledgerCleared.json.totalActiveLienInr, 0);
pass("F5. NCR Closure Automatically Releases Escrow Gate to INR 0", `activeLienInr=₹${ledgerCleared.json.totalActiveLienInr}`);

// 6. Clean up field record + self-cleaning tenant teardown
const delField = await req("/api/v2/field-logs", {
  method: "POST",
  cookie: seorCookie,
  body: { action: "DELETE", domain: "NCR", recordId: ncrId },
});
assert.equal(delField.status, 200);

const delProj = await req(`/api/v2/account?scope=PROJECT&projectId=${encodeURIComponent(projectId)}`, {
  method: "DELETE",
  cookie: ownerCookie,
});
assert.equal(delProj.status, 200);
const delOwner = await req("/api/v2/account?scope=ACCOUNT", { method: "DELETE", cookie: ownerCookie });
const delSeor = await req("/api/v2/account?scope=ACCOUNT", { method: "DELETE", cookie: seorCookie });
const delLender = await req("/api/v2/account?scope=ACCOUNT", { method: "DELETE", cookie: lenderCookie });
pass(
  "F6. Delete Endpoint & Self-Cleaning Zero-Data Teardown Complete",
  `fieldDel=${delField.status} proj=${delProj.status} accounts=${delOwner.status}/${delSeor.status}/${delLender.status}`
);

console.log("\n============================================================");
console.log(`LIVEVIEW v5.1.0 FIELD PERSISTENCE AUDIT: ${passed} PASSED / 0 FAILED`);
console.log("============================================================");
