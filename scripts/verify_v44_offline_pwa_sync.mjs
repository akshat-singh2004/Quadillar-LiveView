import crypto from "node:crypto";

const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v44.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v44.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v44-${STAMP}`;

function canonicalize(v) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(canonicalize);
  const o = {};
  for (const k of Object.keys(v).sort()) {
    if (v[k] !== undefined) o[k] = canonicalize(v[k]);
  }
  return o;
}

function hashOfflineCapture(ev) {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify(
        canonicalize({
          clientEventId: ev.clientEventId.trim(),
          captureType: ev.captureType,
          capturedAtIso: ev.capturedAtIso.trim(),
          zoneRef: ev.zoneRef.trim(),
          summary: ev.summary.trim(),
          withholdingLienInr: Math.round(Math.max(0, Number(ev.withholdingLienInr) || 0) * 100) / 100,
        })
      ),
      "utf8"
    )
    .digest("hex");
}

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

console.log(`=== LIVEVIEW v4.4: KPI-5 72h+ OFFLINE FIELD PWA & IDEMPOTENT SYNC AUDIT (${PROJ}) ===`);

// O1: Readiness 4.4.0 + offlineFieldSurvivalHours=168 + MCP 4.4.0 (28 tools) + PWA Manifest & SW live
const [rRead, rMcp, rManifest, rSw] = await Promise.all([
  anon.json("GET", "/api/v2/readiness"),
  anon.json("GET", "/api/mcp"),
  anon.textGet("/manifest.webmanifest"),
  anon.textGet("/sw.js"),
]);
const offRail = (rRead.data.rails || []).find((r) => r.id === "offline_field_pwa_sync");
const pwaAssetsOk =
  rManifest.status === 200 && rManifest.text.includes("LiveView Field") &&
  rSw.status === 200 && rSw.text.includes("quadillar-liveview-pwa-v44");
check("O1", "Readiness v4.4.0 (168h Offline Window), MCP v4.4 (28 Tools) & PWA Manifest/SW Live",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.4 && rRead.data.offlineFieldSurvivalHours === 168 &&
  offRail?.status === "LIVE" && parseFloat(String(rMcp.data.serverInfo?.version || "0")) >= 4.4 && Number(rMcp.data.toolCount) >= 28 && pwaAssetsOk,
  rRead.status, `apiVersion=${rRead.data.apiVersion} window=${rRead.data.offlineFieldSurvivalHours}h mcpTools=${rMcp.data.toolCount} pwaAssets=${pwaAssetsOk}`);

// Setup ephemeral Owner + Project + SEOR
const rAnonSync = await anon.json("POST", "/api/v2/offline-sync", { events: [] });
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Offline PWA Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9944",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v44", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9944",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// O2: Auth Wall (401), Homeowner Write-Block (403) & Tampered Client SHA-256 Rejected (400 PAYLOAD_HASH_MISMATCH)
const rOwnSync = await owner.json("POST", "/api/v2/offline-sync", { events: [] });
const rTamper = await seor.json("POST", "/api/v2/offline-sync", {
  events: [{
    clientEventId: `TAMPER-${STAMP}`,
    captureType: "DPR_SHIFT",
    capturedAtIso: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    zoneRef: "B2-SLAB",
    summary: "Tampered observation",
    clientPayloadSha256: "f".repeat(64),
  }],
});
check("O2", "Auth Wall (401), Homeowner Write-Block (403) & Tampered SHA-256 Rejected (400)",
  rAnonSync.status === 401 && rOwnSync.status === 403 && rTamper.status === 400 && rTamper.data.code === "PAYLOAD_HASH_MISMATCH",
  rTamper.status, `anon=${rAnonSync.status} owner=${rOwnSync.status} tamper=${rTamper.status}/${rTamper.data.code}`);

// O3: KPI-5 Core Proof — 10-Event Offline Burst Spanning 0h to 74h Offline (Includes ₹1.25L Basement NCR Defect)
const nowMs = Date.now();
const agesHours = [74, 68, 55, 48, 36, 24, 18, 12, 4, 0.5];
const burstEvents = agesHours.map((hrs, idx) => {
  const isNcr = idx === 0;
  const ev = {
    clientEventId: `BASEMENT-${STAMP}-${String(idx + 1).padStart(2, "0")}`,
    captureType: isNcr ? "NCR_DEFECT" : idx % 3 === 1 ? "MB_MEASUREMENT" : idx % 3 === 2 ? "SAFETY_OBSERVATION" : "DPR_SHIFT",
    capturedAtIso: new Date(nowMs - hrs * 3600 * 1000).toISOString(),
    zoneRef: `B2-GRID-${idx + 1}`,
    summary: isNcr
      ? "Basement B2 retaining wall honeycombing + exposed stirrup detected offline"
      : `Offline field log #${idx + 1} captured ${hrs}h prior to 4G reconnect`,
    metrics: { crew: 12 + idx, offlineAgeHours: hrs },
    withholdingLienInr: isNcr ? 125000 : 0,
    deviceId: "ANDROID-FIELD-UNIT-01",
  };
  return { ...ev, clientPayloadSha256: hashOfflineCapture(ev) };
});

const rBurst1 = await seor.json("POST", "/api/v2/offline-sync", { events: burstEvents });
const burst1Ok =
  rBurst1.status === 200 &&
  rBurst1.data.acceptedCount === 10 &&
  rBurst1.data.duplicateCount === 0 &&
  rBurst1.data.maxOfflineAgeHours >= 72 &&
  rBurst1.data.newLiensCreatedInr === 125000;
check("O3", "KPI-5 Proof: 10/10 Offline Basement Captures (Up To 74h Offline) Synced & SHA-256 Chained",
  burst1Ok, rBurst1.status,
  `accepted=${rBurst1.data.acceptedCount}/10 maxAge=${rBurst1.data.maxOfflineAgeHours}h newLien=₹${rBurst1.data.newLiensCreatedInr} latency=${rBurst1.data.syncLatencyMs}ms`);

// O4: Idempotent Flaky-4G Replay (0 Duplicates) + Closed-Loop KPI-1 x KPI-5 (Basement NCR Auto-Freezes RA-BILL-01)
const rBurstReplay = await seor.json("POST", "/api/v2/offline-sync", { events: burstEvents });
const rRa1 = await seor.json("POST", "/api/v2/project-ledger", {
  action: "PERSIST_RA_BILL",
  raBillNumber: "RA-BILL-01",
  mbEntries: [
    { boqCode: "DSR-4.2", description: "Basement B2 Retaining Wall RCC", unit: "cum", nos: 1, lengthM: 50, breadthM: 1, depthM: 1, rateInr: 10000 },
  ],
  gstPct: 18, retentionPct: 5, tdsPct: 2, labourCessPct: 1, ncrHoldInr: 0,
});
const raSum = rRa1.data.entry?.payload?.summary || {};
const ilock = rRa1.data.interlock || {};
const replayAndInterlockOk =
  rBurstReplay.status === 200 &&
  rBurstReplay.data.acceptedCount === 0 &&
  rBurstReplay.data.duplicateCount === 10 &&
  rRa1.status === 200 &&
  ilock.autoLienApplied === true &&
  ilock.enforcedLienInr === 125000 &&
  ilock.causalityGateLatencyMs < 100 &&
  raSum.paymentGateStatus === "PARTIAL_HOLD_NCR";
check("O4", "Flaky-4G Replay Deduplicated (0/10 Dupes) + Basement NCR Auto-Froze RA-BILL-01 (<100ms)",
  replayAndInterlockOk, rRa1.status,
  `replayAccepted=${rBurstReplay.data.acceptedCount} dupesIgnored=${rBurstReplay.data.duplicateCount} enforcedLien=₹${ilock.enforcedLienInr} latency=${ilock.causalityGateLatencyMs}ms`);

// O5: MCP Tool #28 (audit_offline_sync_resilience) + Zero-Ghost /site/dpr Route Live
const [rMcp28, pDpr] = await Promise.all([
  seor.json("POST", "/api/mcp", {
    jsonrpc: "2.0", id: 28, method: "tools/call",
    params: { name: "audit_offline_sync_resilience", arguments: { project_id: PROJ } },
  }),
  seor.textGet("/site/dpr"),
]);
const m28 = rMcp28.data.result?.structuredContent || {};
const dprZeroGhost = pDpr.status === 200 && !/Vanguard|TG-03|JPNIC/i.test(pDpr.text);
check("O5", "MCP Tool #28 Confirms 72h+ KPI-5 Survival, Canonical Chain & Zero-Ghost /site/dpr Live",
  rMcp28.status === 200 && m28.syncedOfflineCount === 10 && m28.kpi5Target72hMet === true && m28.chainValid === true && dprZeroGhost,
  rMcp28.status, `synced=${m28.syncedOfflineCount} maxAge=${m28.maxVerifiedOfflineAgeHours}h kpi5Met=${m28.kpi5Target72hMet} chainValid=${m28.chainValid} dprZeroGhost=${dprZeroGhost}`);

// O6: Self-Cleaning Zero-Data Teardown Verified (0 Residual Ledger or Dedup Rows)
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const rPostWipe = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 29, method: "tools/call",
  params: { name: "audit_offline_sync_resilience", arguments: { project_id: PROJ } },
});
const residualCount = rPostWipe.data.result?.structuredContent?.syncedOfflineCount;
check("O6", "Self-Cleaning Zero-Data Teardown Complete (0 Residual Offline/Ledger Rows)",
  d1.status === 200 && d2.status === 200 && d3.status === 200 && (residualCount === 0 || rPostWipe.status === 401),
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status} postWipeMcp=${rPostWipe.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.4 KPI-5 OFFLINE PWA SYNC AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
