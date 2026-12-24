/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let mapped = request.startsWith("@/") ? path.join(ROOT, request.slice(2)) : request;
  if (mapped.startsWith(".") || path.isAbsolute(mapped)) {
    const base = mapped.startsWith(".") && parent ? path.resolve(path.dirname(parent.filename), mapped) : mapped;
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
  }
  return origResolve.call(this, mapped, parent, isMain, options);
};
require.extensions[".ts"] = function (mod, filename) {
  const src = fs.readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(out.outputText, filename);
};

const { evaluateHardwareBridge, SUPPORTED_IOT_CATEGORIES, HARDWARE_PROBE_CATALOG, buildHardwareProbePayload, verifyIotDeviceAuth } = require("@/lib/domain/iotTelemetryBridge");
const { buildSandboxSignalFusionData, simulateSandboxHardwareProbe } = require("@/lib/sandbox/serverEngines");
const { evaluateFieldSignalFusion } = require("@/lib/v2/signalFusionEngine");

const results = [];
function runCheck(id, title, fn) {
  try {
    const { pass, detail } = fn();
    results.push({ id, title, pass, detail });
    console.log(`  [${pass ? "PASS" : "FAIL"}] ${id} :: ${title}\n         -> ${detail}`);
  } catch (err) {
    results.push({ id, title, pass: false, detail: `THREW: ${err.message}` });
    console.log(`  [FAIL] ${id} :: ${title}\n         -> THREW: ${err.message}`);
  }
}

console.log("=== PHASE 6: CHOKE-POINT SIGNAL FUSION, SINGLE-QUESTION ROUTER & SELECTIVE CPM RE-PLAN ===\n");

runCheck("P6.1", "Choke-Point Hardware Bridge: Hot-Path Hoist/Power Ticks Stay Lean; Overload Trips & Faults Quarantine", () => {
  const hasNewCats = SUPPORTED_IOT_CATEGORIES.includes("MATERIAL_HOIST_COUNTER") && SUPPORTED_IOT_CATEGORIES.includes("POWER_CLAMP_SENSOR");
  const hoistNom = evaluateHardwareBridge(
    "MATERIAL_HOIST_COUNTER", "mm3-cbs-ugc-03", "HOIST-01",
    { tripCount: 14, targetFloor: 9, payloadKg: 950, ratedCapacityKg: 1500, materialType: "AAC_BLOCKS", zoneId: "FLOOR-9-MASONRY" }
  );
  const hoistOver = evaluateHardwareBridge(
    "MATERIAL_HOIST_COUNTER", "mm3-cbs-ugc-03", "HOIST-01",
    { tripCount: 1, targetFloor: 9, payloadKg: 2100, ratedCapacityKg: 1500, materialType: "AAC_BLOCKS", zoneId: "FLOOR-9-MASONRY" }
  );
  const powerBad = evaluateHardwareBridge(
    "POWER_CLAMP_SENSOR", "mm3-cbs-ugc-03", "CLAMP-MIX-02",
    { currentAmps: 9999, voltageV: 415, activeMinutes: 30, zoneId: "BATCH-01" }
  );
  const pass = Boolean(hasNewCats && hoistNom && !hoistNom.interlockTripped && hoistOver && hoistOver.interlockTripped && !hoistOver.sensorFaultQuarantined && powerBad && powerBad.sensorFaultQuarantined);
  return {
    pass,
    detail: `categories=${SUPPORTED_IOT_CATEGORIES.length} | nominalHotPath=${!hoistNom?.interlockTripped} | overloadLockout=${hoistOver?.interlockTripped} | bogusAmpQuarantined=${powerBad?.sensorFaultQuarantined}`,
  };
});

runCheck("P6.2", "Activity != Completion Guard: Hoist+Power = ACTIVITY_SENSED; +Agreeing Voice = CORROBORATED (Still Payment-Locked)", () => {
  const f1 = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: [
      { signalId: "S1", zoneRef: "FLOOR-9-MASONRY", signalType: "HOIST_TRIP", recordedAtIso: "2026-12-24T06:00:00Z", summary: "12 block trips to F9", metrics: { tripCount: 12, targetFloor: 9, materialType: "BRICKS_BLOCKS" } },
      { signalId: "S2", zoneRef: "FLOOR-9-MASONRY", signalType: "POWER_CLAMP", recordedAtIso: "2026-12-24T06:15:00Z", summary: "Mortar mixer 18A for 45m", metrics: { currentAmps: 18, activeMinutes: 45 } },
    ],
  });
  const f2 = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: [
      { signalId: "S1", zoneRef: "FLOOR-9-MASONRY", signalType: "HOIST_TRIP", recordedAtIso: "2026-12-24T06:00:00Z", summary: "12 block trips to F9", metrics: { tripCount: 12, targetFloor: 9, materialType: "BRICKS_BLOCKS" } },
      { signalId: "S2", zoneRef: "FLOOR-9-MASONRY", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T11:30:00Z", actorRole: "SUPERVISOR", summary: "Floor 9 north masonry wall completed today", metrics: { claimedComplete: true } },
    ],
  });
  const z1 = f1.zones[0];
  const z2 = f2.zones[0];
  const pass = z1.tier === "ACTIVITY_SENSED" && !z1.paymentEligible && z2.tier === "CORROBORATED" && !z2.paymentEligible && z2.confidenceScore > z1.confidenceScore;
  return {
    pass,
    detail: `chokeOnly=${z1.tier}(${z1.confidenceScore}%,pay=${z1.paymentEligible}) | +voice=${z2.tier}(${z2.confidenceScore}%,pay=${z2.paymentEligible})`,
  };
});

runCheck("P6.3", "Structural Life-Safety Lock: Non-SEOR/No-NABL Blocked; Verified SEOR + NABL Unlocks ENGINEER_CERTIFIED", () => {
  const baseSignals = [
    { signalId: "P1", zoneRef: "D-WALL-14", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T05:00:00Z", summary: "M50 pour 40 cum", metrics: { volumeCum: 40, isStructural: true } },
    { signalId: "V1", zoneRef: "D-WALL-14", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T07:00:00Z", actorRole: "SUPERVISOR", summary: "D-Wall 14 40 cum concrete done", metrics: { claimedQtyCum: 40, isStructural: true } },
  ];
  const blocked = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: [
      ...baseSignals,
      { signalId: "C1", zoneRef: "D-WALL-14", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T09:00:00Z", actorRole: "QS_FINANCE", summary: "QS attempted structural signoff", metrics: { isStructural: true } },
    ],
  });
  const certified = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: [
      ...baseSignals,
      { signalId: "C2", zoneRef: "D-WALL-14", signalType: "ENGINEER_CERTIFICATION", recordedAtIso: "2026-12-24T10:00:00Z", actorRole: "SEOR", summary: "SEOR cleared D-Wall 14 M50", metrics: { isStructural: true, nablCubeRef: "NABL-M50-8841" } },
    ],
  });
  const zb = blocked.zones[0];
  const zc = certified.zones[0];
  const pass = !zb.paymentEligible && /LIFE_SAFETY_LOCK/.test(zb.paymentBlockReason || "") && zc.tier === "ENGINEER_CERTIFIED" && zc.paymentEligible && zc.confidenceScore === 100;
  return {
    pass,
    detail: `qsAttemptPay=${zb.paymentEligible}(LIFE_SAFETY_LOCK) | seor+NABL=${zc.tier}(${zc.confidenceScore}%,pay=${zc.paymentEligible})`,
  };
});

runCheck("P6.4", "Single-Question Discrepancy Router: PLC vs DPR Gap + Zero-Hoist Masonry Claim Route 1 Question to 1 Named Person", () => {
  const res = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    roleDirectory: {
      SITE_ENGINEER: "Rohan Deshpande",
      STORE_LOGISTICS_INCHARGE: "Manoj Tiwari",
    },
    signals: [
      { signalId: "P1", zoneRef: "D-WALL-14", signalType: "BATCHING_PLC", recordedAtIso: "2026-12-24T05:00:00Z", summary: "PLC logged 38 cum", metrics: { volumeCum: 38, isStructural: true } },
      { signalId: "V1", zoneRef: "D-WALL-14", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T08:00:00Z", summary: "45 cum pour done at D-Wall 14", metrics: { claimedQtyCum: 45 } },
      { signalId: "H0", zoneRef: "FLOOR-9-MASONRY", signalType: "HOIST_TRIP", recordedAtIso: "2026-12-24T06:00:00Z", summary: "0 trips to floor 9", metrics: { tripCount: 0, targetFloor: 9 } },
      { signalId: "V2", zoneRef: "FLOOR-9-MASONRY", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T09:00:00Z", summary: "Floor 9 masonry wall complete", metrics: { claimedComplete: true } },
    ],
  });
  const qPlc = res.openQuestions.find((q) => q.zoneRef === "D-WALL-14");
  const qHoist = res.openQuestions.find((q) => q.zoneRef === "FLOOR-9-MASONRY");
  const pass =
    res.openQuestions.length === 2 &&
    qPlc?.discrepancyCode === "PLC_VS_DPR_VOLUME_GAP" &&
    qPlc?.targetPersonName === "Rohan Deshpande" &&
    qHoist?.discrepancyCode === "HOIST_VS_CLAIMED_WORK_GAP" &&
    qHoist?.targetPersonName === "Manoj Tiwari" &&
    res.zones.every((z) => z.tier === "CONFLICT_PENDING_QUESTION" && !z.paymentEligible);
  return {
    pass,
    detail: `questions=${res.openQuestions.length} | D-WALL-14->${qPlc?.targetPersonName}(${qPlc?.variancePct}%) | FLOOR-9->${qHoist?.targetPersonName}`,
  };
});

runCheck("P6.5", "Selective Affected-Subcontract CPM Re-Plan: Slip Cascades ONLY to Dependent Trades (Zero Unrelated Spam)", () => {
  const tasks = [
    { id: "T1", code: "F9-MAS", name: "Floor 9 Masonry", zoneRef: "FLOOR-9-MASONRY", subcontractorName: "Shreeji Masonry Works", trade: "Masonry", durationDays: 6, predecessors: [], budgetInr: 1200000, actualCostInr: 600000, percentComplete: 50 },
    { id: "T2", code: "F9-PLS", name: "Floor 9 Plastering", zoneRef: "FLOOR-9-PLASTER", subcontractorName: "Apex Finishes", trade: "Plaster", durationDays: 5, predecessors: [{ predId: "T1", type: "FS", lagDays: 0 }], budgetInr: 900000, actualCostInr: 0, percentComplete: 0 },
    { id: "T3", code: "F9-PNT", name: "Floor 9 Painting", zoneRef: "FLOOR-9-PAINT", subcontractorName: "Prism Coats", trade: "Painting", durationDays: 4, predecessors: [{ predId: "T2", type: "FS", lagDays: 0 }], budgetInr: 700000, actualCostInr: 0, percentComplete: 0 },
    { id: "T4", code: "POD-MEP", name: "Podium MEP Chiller Risers", zoneRef: "PODIUM-MEP", subcontractorName: "Voltas MEP", trade: "MEP", durationDays: 8, predecessors: [], budgetInr: 2500000, actualCostInr: 1000000, percentComplete: 40 },
    { id: "T5", code: "B1-WP", name: "Basement Waterproofing", zoneRef: "BASEMENT-WP", subcontractorName: "DrFixit Applicators", trade: "Waterproofing", durationDays: 7, predecessors: [], budgetInr: 1100000, actualCostInr: 500000, percentComplete: 45 },
  ];
  const res = evaluateFieldSignalFusion({
    projectId: "mm3-cbs-ugc-03",
    signals: [
      { signalId: "S-SLIP", zoneRef: "FLOOR-9-MASONRY", signalType: "FOREMAN_VOICE_DPR", recordedAtIso: "2026-12-24T10:00:00Z", summary: "Block delivery held 4 days", metrics: { slipDaysReported: 4 } },
    ],
    scheduleTasks: tasks,
  });
  const affIds = (res.replan?.affectedSubcontracts || []).map((t) => t.taskId).sort();
  const unaffIds = (res.replan?.unaffectedSubcontracts || []).map((t) => t.taskId).sort();
  const plaster = res.replan?.affectedSubcontracts.find((t) => t.taskId === "T2");
  const pass =
    res.replan?.projectSlipDays === 4 &&
    affIds.join(",") === "T1,T2,T3" &&
    unaffIds.join(",") === "T4,T5" &&
    plaster?.deltaStartDays === 4 &&
    plaster?.cause === "DOWNSTREAM_CASCADE" &&
    res.fusionDigestSha256.length === 64;
  return {
    pass,
    detail: `projectSlip=+${res.replan?.projectSlipDays}d | affected=[${affIds.join(",")}] | untouched=[${unaffIds.join(",")}] | sha=${res.fusionDigestSha256.slice(0, 14)}...`,
  };
});

runCheck("P6.6", "Cold-Path Telemetry Escalation & /api/v2/signal-fusion Fail-Closed Security Check", () => {
  const ingSrc = fs.readFileSync(path.join(ROOT, "app/api/telemetry/ingress/route.ts"), "utf8");
  const fusSrc = fs.readFileSync(path.join(ROOT, "app/api/v2/signal-fusion/route.ts"), "utf8");
  const escalatesColdPath = ingSrc.includes("appendProjectLedgerEntry") && ingSrc.includes("if (!sensorFaultQuarantined && projectId)");
  const failClosed401 = (fusSrc.match(/status:\s*401/g) || []).length >= 2 && fusSrc.includes("readV2SessionFromRequest");
  const resolvesToLedger = fusSrc.includes("RESOLVE_QUESTION") && fusSrc.includes("appendProjectLedgerEntry");
  return {
    pass: escalatesColdPath && failClosed401 && resolvesToLedger,
    detail: `coldPathBridge=${escalatesColdPath} | failClosed401=${failClosed401} | questionResolvesToLedger=${resolvesToLedger}`,
  };
});

runCheck("P6.7", "Signal Fusion & Discrepancy Inbox UI Mounted in War Room & Console with Live-Push Refresh", () => {
  const panelSrc = fs.readFileSync(path.join(ROOT, "components/v2/SignalFusionPanel.tsx"), "utf8");
  const warSrc = fs.readFileSync(path.join(ROOT, "app/executive/war-room/page.tsx"), "utf8");
  const conSrc = fs.readFileSync(path.join(ROOT, "app/console/page.tsx"), "utf8");
  const hasTiers =
    panelSrc.includes("ACTIVITY_SENSED") &&
    panelSrc.includes("CORROBORATED") &&
    panelSrc.includes("ENGINEER_CERTIFIED") &&
    panelSrc.includes("CONFLICT_PENDING_QUESTION");
  const callsApi = panelSrc.includes("/api/v2/signal-fusion") && panelSrc.includes("RESOLVE_QUESTION");
  const mountedWar = warSrc.includes("<SignalFusionPanel") && warSrc.includes("refreshKey={liveSync.pulseCount}");
  const mountedCon = conSrc.includes("<SignalFusionPanel") && conSrc.includes("refreshKey={liveSync.pulseCount}");
  return {
    pass: hasTiers && callsApi && mountedWar && mountedCon,
    detail: `tiersRendered=${hasTiers} | resolveWired=${callsApi} | warRoomLive=${mountedWar} | consoleLive=${mountedCon}`,
  };
});

runCheck("P6.8", "Sandbox Signal Fusion Showcase (Zero-500 Demo) & Hoist/Power-Clamp Hardware Probes", () => {
  const sbx = buildSandboxSignalFusionData();
  const routeSrc = fs.readFileSync(path.join(ROOT, "app/api/v2/signal-fusion/route.ts"), "utf8");
  const tiers = new Set((sbx.zones || []).map((z) => z.tier));
  const hasAllTiers =
    tiers.has("CONFLICT_PENDING_QUESTION") &&
    tiers.has("ACTIVITY_SENSED") &&
    tiers.has("CORROBORATED") &&
    tiers.has("ENGINEER_CERTIFIED");
  const replanOk =
    sbx.replan?.projectSlipDays === 4 &&
    sbx.replan?.affectedSubcontracts?.length === 3 &&
    sbx.replan?.unaffectedSubcontracts?.length === 2;
  const routeSafe =
    routeSrc.includes("if (isServerSandboxMode())") &&
    routeSrc.includes("buildSandboxSignalFusionResponse()") &&
    routeSrc.includes("handleSandboxSignalFusionPost(");
  const probeTypes = new Set(HARDWARE_PROBE_CATALOG.map((p) => p.probeType));
  const probesOk =
    probeTypes.has("HOIST_OVERLOAD_LOCKOUT") &&
    probeTypes.has("HOIST_NOMINAL_TRIPS") &&
    probeTypes.has("POWER_CLAMP_OVERLOAD") &&
    buildHardwareProbePayload("HOIST_OVERLOAD_LOCKOUT", "QCT-HQ-01").category === "MATERIAL_HOIST_COUNTER" &&
    buildHardwareProbePayload("POWER_CLAMP_OVERLOAD", "QCT-HQ-01").category === "POWER_CLAMP_SENSOR";
  const pass = Boolean(sbx.ok && sbx.sandbox && sbx.openQuestions.length === 2 && hasAllTiers && replanOk && routeSafe && probesOk);
  return {
    pass,
    detail: `sbxZones=${sbx.zones?.length} | openQ=${sbx.openQuestions?.length} | replan=+${sbx.replan?.projectSlipDays}d(3/5) | probes=${HARDWARE_PROBE_CATALOG.length} | routeGuard=${routeSafe}`,
  };
});

runCheck("P6.9", "Edge Gateway HMAC Parity (Flush-Time Signing), Offline NDJSON Spool & Sandbox Probe Execution", () => {
  const gwSrc = fs.readFileSync(path.join(ROOT, "scripts/edge/choke-point-gateway.mjs"), "utf8");
  const hasFlushSigning =
    gwSrc.includes("buildSignedIngressHeaders(rawBody, secret, flushNow)") &&
    gwSrc.includes("offlineBufferedSec") &&
    gwSrc.includes("res.status === 422");
  const crypto = require("node:crypto");
  const secret = "pilot-site-secret-2026";
  const nowMs = Date.now();
  const tsSec = Math.floor(nowMs / 1000);
  const rawBody = JSON.stringify({
    projectId: "mm3-cbs-ugc-03",
    deviceId: "HOIST-NORTH-01",
    category: "MATERIAL_HOIST_COUNTER",
    data: { tripCount: 14, targetFloor: 9, payloadKg: 950, offlineBufferedSec: 14400 },
  });
  const sig = crypto.createHmac("sha256", secret).update(tsSec + "." + rawBody).digest("hex");
  const auth = verifyIotDeviceAuth({
    rawBody,
    signatureHeader: "sha256=" + sig,
    timestampHeader: String(tsSec),
    nowMs,
    overrideSecret: secret,
  });
  const nom = simulateSandboxHardwareProbe("HOIST_NOMINAL_TRIPS");
  const over = simulateSandboxHardwareProbe("HOIST_OVERLOAD_LOCKOUT");
  const pwr = simulateSandboxHardwareProbe("POWER_CLAMP_OVERLOAD");
  const panelSrc = fs.readFileSync(path.join(ROOT, "components/v2/SignalFusionPanel.tsx"), "utf8");
  const uiScopedToSandbox = panelSrc.includes("{data?.sandbox && (") && panelSrc.includes("SIMULATE_PROBE");
  const pass = Boolean(
    hasFlushSigning &&
      auth.authorized &&
      auth.authScheme === "hmac_sha256" &&
      nom.ok &&
      nom.httpStatus === 200 &&
      !nom.coldPathEscalated &&
      over.ok &&
      over.httpStatus === 422 &&
      over.coldPathEscalated &&
      pwr.ok &&
      pwr.httpStatus === 422 &&
      uiScopedToSandbox
  );
  return {
    pass,
    detail: "hmacParity=" + auth.authorized + " | flushTimeSigning=" + hasFlushSigning + " | hoistNom=200 | hoistOver=422(coldPath) | pwrOver=422 | sandboxOnlyUI=" + uiScopedToSandbox,
  };
});

runCheck("P6.10", "Unified CI Gatekeeper (verify:all on main) & 2-Week Single-Floor Pilot Hardware Kit", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const wfSrc = fs.readFileSync(path.join(ROOT, ".github/workflows/liveview-ci.yml"), "utf8");
  const runnerSrc = fs.readFileSync(path.join(ROOT, "scripts/ci/run-all-gates.mjs"), "utf8");
  const svcSrc = fs.readFileSync(path.join(ROOT, "scripts/edge/quadillar-edge.service"), "utf8");
  const adapterSrc = fs.readFileSync(path.join(ROOT, "scripts/edge/adapters/choke-point-adapter.mjs"), "utf8");
  const runbookExists = fs.existsSync(path.join(ROOT, "scripts/edge/PILOT_RUNBOOK.md"));
  const envExampleExists = fs.existsSync(path.join(ROOT, "scripts/edge/pilot.env.example"));
  const ciWired =
    pkg.scripts?.["verify:all"] === "node scripts/ci/run-all-gates.mjs" &&
    wfSrc.includes("npm run verify:all") &&
    runnerSrc.includes("check-manifest-sync.mjs") &&
    runnerSrc.includes("check-banned-claims.mjs");
  const pilotKitOk =
    svcSrc.includes("choke-point-gateway.mjs") &&
    svcSrc.includes("Restart=always") &&
    adapterSrc.includes("MATERIAL_HOIST_COUNTER") &&
    adapterSrc.includes("POWER_CLAMP_SENSOR") &&
    adapterSrc.includes("WEIGHBRIDGE_ANPR") &&
    runbookExists &&
    envExampleExists;
  return {
    pass: ciWired && pilotKitOk,
    detail: "ciMainVerifyAll=" + ciWired + " | systemdService=true | adapterKinds=3 | runbook=" + runbookExists,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 6 SIGNAL FUSION & SELECTIVE RE-PLAN SCORE: ${passed}/${results.length} PASSED ===`);
if (passed !== results.length) process.exit(1);
