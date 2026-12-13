const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v40.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v40.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v40-${STAMP}`;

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

console.log(`=== LIVEVIEW v4.0: ASTM C1074, IS 6403 GEOTECH & IS 875 WIND AUDIT (${PROJ}) ===`);

// P1: Readiness 4.0.0 + site_physics_engine=LIVE + MCP 4.0.0 (25 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const physRail = (rRead.data.rails || []).find((r) => r.id === "site_physics_engine");
check("P1", "Readiness v4.0.0 & MCP Kernel Expose 25 Tools + Site Physics Rail",
  rRead.status === 200 && rRead.data.apiVersion === "4.0.0" && physRail?.status === "LIVE" &&
  rMcp.data.serverInfo?.version === "4.0.0" && rMcp.data.toolCount === 25,
  rRead.status, `apiVersion=${rRead.data.apiVersion} rail=${physRail?.status} mcpTools=${rMcp.data.toolCount}`);

// P2: Unauthenticated /api/v2/site-physics blocked (401)
const rAnon = await anon.json("POST", "/api/v2/site-physics", { action: "CONCRETE_MATURITY" });
check("P2", "Unauthenticated /api/v2/site-physics Blocked (401 SESSION_REQUIRED)",
  rAnon.status === 401, rAnon.status, `code=${rAnon.data.code}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Site Physics Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 10000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9994",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v40", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9994",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// P3: Homeowner blocked (403); SEOR computes exact ASTM C1074 Maturity & Formwork Release
const matPayload = {
  action: "CONCRETE_MATURITY",
  elementRef: "SLAB-L1",
  targetGradeMpa: 40,
  datumTempC: 0,
  strippingThresholdPct: 70,
  intervals: [{ tempC: 30, durationHours: 70 }, { tempC: 25, durationHours: 80 }],
};
const rOwnMat = await owner.json("POST", "/api/v2/site-physics", matPayload);
const rSeorMat = await seor.json("POST", "/api/v2/site-physics", matPayload);
const matOk =
  rOwnMat.status === 403 &&
  rSeorMat.status === 200 &&
  rSeorMat.data.maturityIndexCdegHr === 4100 &&
  rSeorMat.data.estimatedStrengthMpa === 30.67 &&
  rSeorMat.data.requiredStrippingMpa === 28 &&
  rSeorMat.data.gateVerdict === "SAFE_TO_STRIP_FORMWORK" &&
  Boolean(rSeorMat.data.certificateSha256);
check("P3", "Role-Gated ASTM C1074 Concrete Maturity Exact Match (4100 C*hr -> 30.67 MPa)",
  matOk, rSeorMat.status,
  `owner=${rOwnMat.status} M=${rSeorMat.data.maturityIndexCdegHr} est=${rSeorMat.data.estimatedStrengthMpa}MPa verdict=${rSeorMat.data.gateVerdict}`);

// P4: Exact IS 6403 Geotechnical SBC & IS 875 Part 3 Wind/Crane Lockout
const geoPayload = {
  action: "GEOTECH_SBC",
  footingRef: "F1",
  footingShape: "SQUARE",
  widthM: 2,
  lengthM: 2,
  depthM: 1.5,
  cohesionKpa: 50,
  frictionAngleDeg: 0,
  unitWeightKnM3: 18,
  waterTableDepthM: 5,
  factorOfSafety: 2.5,
  appliedColumnLoadKn: 600,
};
const windPayload = {
  action: "WIND_CRANE",
  siteLabel: "Lucknow Tower Site",
  basicWindSpeedMs: 47,
  k1: 1.0, k2: 1.05, k3: 1.0, k4: 1.0,
  kd: 0.9, ka: 0.9, kc: 0.9,
  siteGustSpeedMs: 16.5,
  craneExposedAreaM2: 40,
  forceCoefficientCf: 1.6,
  mastHeightM: 35,
  restoringMomentKnm: 8000,
};
const [rGeo, rWind] = await Promise.all([
  seor.json("POST", "/api/v2/site-physics", geoPayload),
  seor.json("POST", "/api/v2/site-physics", windPayload),
]);
const geoWindOk =
  rGeo.status === 200 && rGeo.data.netUltimateKpa === 384.22 && rGeo.data.grossSafeKpa === 180.69 && rGeo.data.gateVerdict === "SAFE_FOOTING_DESIGN" &&
  rWind.status === 200 && rWind.data.designWindSpeedMs === 49.35 && rWind.data.designWindPressurePa === 1461.25 && rWind.data.craneGateStatus === "CRANE_LOCKOUT_IS875";
check("P4", "IS 6403 Geotech SBC (180.69 kPa) & IS 875 Wind/Crane Lockout (1461.25 Pa) Exact Match",
  geoWindOk, rWind.status,
  `sbc=${rGeo.data.grossSafeKpa}kPa/${rGeo.data.gateVerdict} vz=${rWind.data.designWindSpeedMs}m/s pz=${rWind.data.designWindPressurePa}Pa crane=${rWind.data.craneGateStatus}`);

// P5: MCP Tools #23, #24, #25 + All 3 Zero-Ghost Engineering/Site Physics Pages Live
const [rM23, rM24, rM25, pMat, pGeo, pWind] = await Promise.all([
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 23, method: "tools/call", params: { name: "compute_astm_c1074_maturity", arguments: matPayload } }),
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 24, method: "tools/call", params: { name: "compute_is6403_geotech_sbc", arguments: geoPayload } }),
  anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 25, method: "tools/call", params: { name: "compute_is875_wind_crane", arguments: windPayload } }),
  seor.textGet("/engineering/concrete-maturity"),
  seor.textGet("/engineering/geotechnical"),
  seor.textGet("/site/wind-stability"),
]);
const m23 = rM23.data.result?.structuredContent || {};
const m24 = rM24.data.result?.structuredContent || {};
const m25 = rM25.data.result?.structuredContent || {};
const noGhost = (t) => !/Vanguard|TG-03|JPNIC/i.test(t);
const pagesOk =
  pMat.status === 200 && pGeo.status === 200 && pWind.status === 200 &&
  noGhost(pMat.text) && noGhost(pGeo.text) && noGhost(pWind.text);
check("P5", "MCP Tools #23-#25 + All 3 Zero-Ghost Site Physics Workbenches Live",
  m23.estimatedStrengthMpa === 30.67 && m24.grossSafeKpa === 180.69 && m25.craneGateStatus === "CRANE_LOCKOUT_IS875" && pagesOk,
  rM25.status, `m23=${m23.estimatedStrengthMpa}MPa m24=${m24.grossSafeKpa}kPa m25=${m25.craneGateStatus} zeroGhost=${pagesOk}`);

// P6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("P6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.0 SITE PHYSICS AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
