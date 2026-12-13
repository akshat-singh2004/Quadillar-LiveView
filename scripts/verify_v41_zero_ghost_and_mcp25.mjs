const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v41.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v41.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v41-${STAMP}`;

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

async function mcpCall(id, name, args = {}) {
  const r = await anon.json("POST", "/api/mcp", {
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: args },
  });
  return { status: r.status, out: r.data.result?.structuredContent || {}, err: r.data.error };
}

console.log(`=== LIVEVIEW v4.1: REPO-WIDE ZERO-GHOST & 25-TOOL MCP MASTER AUDIT (${PROJ}) ===`);

// Z1: Readiness 4.1.0 + repoZeroGhost=true + MCP 4.1.0 (25 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const zgRail = (rRead.data.rails || []).find((r) => r.id === "zero_ghost_audit");
check("Z1", "Readiness v4.1.0 (repoZeroGhost=true) & MCP v4.1.0 Expose All 25 Tools",
  rRead.status === 200 && rRead.data.apiVersion === "4.1.0" && rRead.data.repoZeroGhost === true &&
  zgRail?.status === "LIVE" && rMcp.data.serverInfo?.version === "4.1.0" && rMcp.data.toolCount === 25,
  rRead.status, `apiVersion=${rRead.data.apiVersion} repoZeroGhost=${rRead.data.repoZeroGhost} mcpTools=${rMcp.data.toolCount}`);

// Setup ephemeral Owner + Project + SEOR for authenticated route sweep
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Zero-Ghost Audit", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 10000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9941",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v41", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9941",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// Z2: 20-Route Live Authenticated Zero-Ghost HTML Sweep
const ROUTES = [
  "/console", "/schedule/gantt", "/executive/evm-scurve", "/executive/war-room",
  "/engineering/bbs", "/engineering/concrete-maturity", "/engineering/geotechnical",
  "/finance/price-escalation", "/finance/measurement-book", "/finance/ra-bills",
  "/materials/reconciliation", "/commercial/hindrance-eot",
  "/site/gis", "/site/dpr", "/site/wind-stability", "/site/ndt",
  "/site/digital-twin", "/site/360-tour", "/voice", "/workspace",
];
const GHOST_RX = /(UP-LDA-VANGUARD|VANGUARD-LKO|TG-03|JPNIC|DPR #084|Project Vanguard)/i;
const routeResults = await Promise.all(ROUTES.map(async (rt) => {
  const res = await seor.textGet(rt);
  const match = res.text.match(GHOST_RX);
  return { route: rt, status: res.status, ghost: match ? match[0] : null };
}));
const dirtyRoutes = routeResults.filter((r) => r.status !== 200 || r.ghost !== null);
check("Z2", "20-Route Authenticated Production Sweep Returns HTTP 200 With ZERO Ghost Strings",
  dirtyRoutes.length === 0, dirtyRoutes[0]?.status || 200,
  `clean=${ROUTES.length - dirtyRoutes.length}/${ROUTES.length}${dirtyRoutes.length ? " dirty=" + dirtyRoutes.map((d) => `${d.route}(${d.status}:${d.ghost})`).join(",") : ""}`);

// Z3: Master MCP Sweep Part A (9 Engineering, Schedule, BIM & APS Tools)
const sampleTasks = [
  { id: "T1", code: "A1", name: "Foundation", durationDays: 10, predecessors: [], budgetInr: 1000000, actualCostInr: 950000, percentComplete: 100 },
  { id: "T2", code: "A2", name: "Superstructure", durationDays: 15, predecessors: [{ predId: "T1", type: "FS", lagDays: 0 }], budgetInr: 1500000, actualCostInr: 800000, percentComplete: 50 },
];
const sampleIfc = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#10=IFCCOLUMN('2O2Fr$t4X7Zf8NOew3FLOH',$,'C-101','Col','M40',$,$,'C1');\n#20=IFCPROPERTYSINGLEVALUE('ConcreteGrade',$,IFCLABEL('M40'),$);\n#21=IFCPROPERTYSET('4Q4Ht$v6Z9Bh0PQgy5HNQJ',$,'Pset_RCC',$,(#20));\n#22=IFCRELDEFINESBYPROPERTIES('5R5Iu$w7A0Ci1QRhz6IORK',$,$,$,(#10),#21);\nENDSEC;\nEND-ISO-10303-21;";

const partA = await Promise.all([
  mcpCall(1, "validate_is456_core_test", { concrete_grade: "M50", core_readings_mpa: [44.2, 43.8, 44.21] }),
  mcpCall(2, "evaluate_is456_cube_batch", { concrete_grade: "M40", failure_loads_kn: [1020, 1040, 1030] }),
  mcpCall(3, "analyze_primavera_xer_cpm", { tasks: sampleTasks, data_date_day: 15 }),
  mcpCall(4, "compute_iso21508_evm", { tasks: sampleTasks, data_date_day: 15 }),
  mcpCall(5, "audit_dcma14_schedule", { tasks: sampleTasks }),
  mcpCall(6, "query_autodesk_aps_model", { action: "STATUS", verify_oauth: true }),
  mcpCall(7, "audit_ifc_ids_compliance", { ifc_text: sampleIfc }),
  mcpCall(8, "generate_bcf3_issue_package", { project_id: PROJ, topics: [{ title: "Audit", description: "Check", ifcGlobalIds: ["2O2Fr$t4X7Zf8NOew3FLOH"] }] }),
  mcpCall(9, "compute_is2502_rebar_bbs", { items: [{ barMark: "B1", memberRef: "Beam", shapeCode: "STRAIGHT", diaMm: 16, count: 4, dimAMm: 6000 }] }),
]);
const aPass =
  partA.every((r) => r.status === 200 && !r.err) &&
  partA[2].out.dcma?.projectDurationDays === 25 &&
  partA[3].out.evm?.bacInr === 2500000 &&
  partA[5].out.status === "LIVE" &&
  partA[6].out.idsAudit?.gateVerdict === "GFC_READY" &&
  partA[7].out.bcfVersion === "3.0" &&
  partA[8].out.totals?.netWeightKg > 30;
check("Z3", "Master MCP Sweep Part A: 9/9 Engineering, CPM/EVM, APS, IDS, BCF & BBS Tools Passed",
  aPass, 200, `okCount=${partA.filter((r) => r.status === 200 && !r.err).length}/9 aps=${partA[5].out.status} ids=${partA[6].out.idsAudit?.gateVerdict}`);

// Z4: Master MCP Sweep Part B (8 Commercial, Clause 42, SCL EOT, Site Physics & Weather Tools)
const partB = await Promise.all([
  mcpCall(10, "compute_cpwd_escalation_10ca_10cc", {
    clause10CaItems: [{ material: "Cement", unit: "MT", quantity: 100, baseRateInr: 7000, baseIndex: 140, currentIndex: 154 }],
  }),
  mcpCall(11, "compute_is1200_mb_ra_bill", {
    raBillNumber: "RA-01",
    mbEntries: [{ boqCode: "DSR-1", description: "RCC", unit: "cum", nos: 1, lengthM: 10, breadthM: 1, depthM: 1, rateInr: 8000 }],
  }),
  mcpCall(12, "audit_cpwd_clause42_reconciliation", {
    items: [{ material: "Cement", category: "CEMENT", unit: "MT", theoreticalQty: 100, actualIssuedQty: 101, issueRateInr: 7000 }],
  }),
  mcpCall(13, "compute_scl_hindrance_eot", {
    contractValueInr: 10000000, originalDurationDays: 180, actualOrForecastDurationDays: 190,
    hindrances: [{ id: "H1", title: "Drawing Delay", startDay: 1, endDay: 10, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true }],
  }),
  mcpCall(14, "compute_astm_c1074_maturity", { targetGradeMpa: 40, intervals: [{ tempC: 30, durationHours: 70 }, { tempC: 25, durationHours: 80 }] }),
  mcpCall(15, "compute_is6403_geotech_sbc", { footingShape: "SQUARE", widthM: 2, depthM: 1.5, cohesionKpa: 50, frictionAngleDeg: 0, unitWeightKnM3: 18 }),
  mcpCall(16, "compute_is875_wind_crane", { basicWindSpeedMs: 47, siteGustSpeedMs: 16 }),
  mcpCall(17, "get_live_site_weather", { latitude: 26.8467, longitude: 80.9462, location_label: "Lucknow Site" }),
]);
const bPass =
  partB.every((r) => r.status === 200 && !r.err) &&
  partB[0].out.grandTotalEscalationInr === 70000 &&
  partB[1].out.summary?.grossWorkDoneInr === 80000 &&
  partB[2].out.totals?.overallVerdict === "COMPLIANT" &&
  partB[3].out.justifiedEotDays === 10 &&
  partB[4].out.gateVerdict === "SAFE_TO_STRIP_FORMWORK" &&
  partB[5].out.grossSafeKpa === 180.69 &&
  partB[6].out.craneGateStatus === "CRANE_LOCKOUT_IS875" &&
  Boolean(partB[7].out.weather);
check("Z4", "Master MCP Sweep Part B: 8/8 Commercial, Clause 42, SCL EOT, Physics & Weather Tools Passed",
  bPass, 200, `okCount=${partB.filter((r) => r.status === 200 && !r.err).length}/8 weather=${Boolean(partB[7].out.weather)}`);

// Z5: Master MCP Sweep Part C (8 Stateful Tools Enforce Explicit Inputs With Zero Ghost Fallbacks)
const rList = await anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 18, method: "tools/list" });
const partC = await Promise.all([
  mcpCall(19, "get_project_escrow_status", {}),
  mcpCall(20, "get_live_governor_state", {}),
  mcpCall(21, "trace_causal_blast_radius", {}),
  mcpCall(22, "simulate_governor_shock", {}),
  mcpCall(23, "verify_audit_hash_chain", {}),
  mcpCall(24, "run_triangulation_audit", {}),
  mcpCall(25, "get_bim_zone_spec", {}),
  mcpCall(26, "verify_section_65b_hash", { hash_prefix: "abc" }),
]);
const cPass =
  (rList.data.result?.tools || []).length === 25 &&
  partC.every((r) => r.status === 200 && typeof r.out.error === "string" && r.out.error.length > 5);
check("Z5", "Master MCP Sweep Part C: 8/8 Stateful Tools Reject Empty Fallbacks (All 25/25 Tools Verified)",
  cPass, 200, `registered=${(rList.data.result?.tools || []).length} guarded=${partC.filter((r) => typeof r.out.error === "string").length}/8`);

// Z6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("Z6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.1 ZERO-GHOST & 25-TOOL MCP AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
