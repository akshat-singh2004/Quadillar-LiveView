const BASE = "https://quadillar-live-view.vercel.app";

const passed = [];
const failed = [];
const check = (id, title, ok, st, detail) => {
  const line = `${id}. ${title} -> HTTP ${st} | ${detail}`;
  (ok ? passed : failed).push(line);
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${line}`);
};

async function rpc(id, method, params = {}) {
  const res = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

console.log("=== LIVEVIEW v3.5: ZERO-GHOST MCP KERNEL PRODUCTION AUDIT ===");

// M1: Readiness 3.5.0 & GET /api/mcp has 15 tools + zero Vanguard ghost strings
const rRead = await fetch(`${BASE}/api/v2/readiness`).then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }));
const rManifest = await fetch(`${BASE}/api/mcp`).then(async (r) => ({ status: r.status, text: await r.text() }));
const manifestJson = JSON.parse(rManifest.text || "{}");
const zeroGhost = !/Vanguard|TG-03|UP-LDA-VANGUARD|VANGUARD-LKO/i.test(rManifest.text);
const mcpRail = (rRead.data.rails || []).find((r) => r.id === "mcp_kernel");
check("M1", "Readiness v3.5.0 & MCP Manifest Expose 15 Tools With ZERO Vanguard Ghost Strings",
  rRead.status === 200 && rRead.data.apiVersion === "3.5.0" && mcpRail?.status === "LIVE" &&
  manifestJson.serverInfo?.version === "3.5.0" && manifestJson.toolCount === 15 && zeroGhost,
  rManifest.status, `apiVersion=${rRead.data.apiVersion} mcpVersion=${manifestJson.serverInfo?.version} tools=${manifestJson.toolCount} zeroGhost=${zeroGhost}`);

// M2: JSON-RPC tools/list exposes all 4 new deterministic tools
const rList = await rpc(1, "tools/list");
const names = (rList.data.result?.tools || []).map((t) => t.name);
const hasNew = ["analyze_primavera_xer_cpm", "compute_iso21508_evm", "audit_dcma14_schedule", "query_autodesk_aps_model"]
  .every((n) => names.includes(n));
check("M2", "JSON-RPC tools/list Registers All 4 New CPM/EVM/DCMA-14/APS Tools",
  rList.status === 200 && hasNew && names.length === 15,
  rList.status, `count=${names.length} all4Registered=${hasNew}`);

// M3: tools/call analyze_primavera_xer_cpm computes exact P6 .XER CPM + EVM
const sampleXer = [
  "%T\tTASK",
  "%F\ttask_id\ttask_code\ttask_name\ttarget_drtn_hr_cnt\tphys_complete_pct\ttarget_cost\tact_work_cost",
  "%R\t101\tA100\tExcavation\t80\t100\t1000000\t950000",
  "%R\t102\tA200\tPlinth & Columns\t120\t50\t1500000\t800000",
  "%R\t103\tA300\tRoof Slab\t80\t0\t1200000\t0",
  "%R\t104\tA210\tBoundary Wall\t40\t100\t300000\t300000",
  "%T\tTASKPRED",
  "%F\ttask_id\tpred_task_id\tpred_type\tlag_hr_cnt",
  "%R\t102\t101\tPR_FS\t0",
  "%R\t103\t102\tPR_FS\t0",
  "%R\t104\t101\tPR_FS\t0",
].join("\n");

const rCpm = await rpc(2, "tools/call", {
  name: "analyze_primavera_xer_cpm",
  arguments: { xer_text: sampleXer, data_date_day: 18 },
});
const cpmOut = rCpm.data.result?.structuredContent || {};
check("M3", "MCP analyze_primavera_xer_cpm Exact Forward/Backward Pass & EVM",
  rCpm.status === 200 && cpmOut.dcma?.projectDurationDays === 35 && cpmOut.evm?.bacInr === 4000000 &&
  cpmOut.evm?.evInr === 2050000 && (cpmOut.criticalPathIds || []).join(",") === "101,102,103",
  rCpm.status, `dur=${cpmOut.dcma?.projectDurationDays}d crit=[${(cpmOut.criticalPathIds || []).join(",")}] ev=₹${cpmOut.evm?.evInr}`);

// M4: tools/call audit_dcma14_schedule detects circular dependency & penalizes health score
const rDcma = await rpc(3, "tools/call", {
  name: "audit_dcma14_schedule",
  arguments: {
    tasks: [
      { id: "A", code: "A", name: "Task A", durationDays: 10, predecessors: [{ predId: "B", type: "FS", lagDays: 0 }], budgetInr: 100000, actualCostInr: 0, percentComplete: 0 },
      { id: "B", code: "B", name: "Task B", durationDays: 10, predecessors: [{ predId: "A", type: "FS", lagDays: 0 }], budgetInr: 100000, actualCostInr: 0, percentComplete: 0 },
    ],
  },
});
const dcmaOut = rDcma.data.result?.structuredContent || {};
check("M4", "MCP audit_dcma14_schedule Detects Circular Logic Loop Deterministically",
  rDcma.status === 200 && dcmaOut.dcma?.cycleDetected === true && dcmaOut.dcma?.healthScore <= 65,
  rDcma.status, `cycleDetected=${dcmaOut.dcma?.cycleDetected} score=${dcmaOut.dcma?.healthScore}/${dcmaOut.dcma?.grade}`);

// M5: tools/call query_autodesk_aps_model (Live OAuth2) + validate_is456_core_test regression check
const rAps = await rpc(4, "tools/call", {
  name: "query_autodesk_aps_model",
  arguments: { action: "STATUS", verify_oauth: true },
});
const rCore = await rpc(5, "tools/call", {
  name: "validate_is456_core_test",
  arguments: { concrete_grade: "M50", core_readings_mpa: [44.2, 43.8, 44.21] },
});
const apsOut = rAps.data.result?.structuredContent || {};
const coreOut = rCore.data.result?.structuredContent || {};
const noSecretLeak = !JSON.stringify(apsOut).includes("APS_CLIENT_SECRET");
check("M5", "MCP Live Autodesk APS OAuth2 Handshake & IS 456 Core Test Verified",
  rAps.status === 200 && apsOut.status === "LIVE" && apsOut.engine === "AUTODESK_APS_OAUTH2_V2" && noSecretLeak &&
  rCore.status === 200 && Boolean(coreOut),
  rAps.status, `aps=${apsOut.status} bucket=${apsOut.bucketKey} is456Keys=${Object.keys(coreOut).length}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.5 MCP KERNEL AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
