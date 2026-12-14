import crypto from "node:crypto";

const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v43.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v43.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v43-${STAMP}`;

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

console.log(`=== LIVEVIEW v4.3: KPI-3 DIRECT-TO-S3 500 MB+ MULTIPART BIM AUDIT (${PROJ}) ===`);

// S1: Readiness 4.3.0 + maxBimPayloadMb=2048 + direct_s3_bim_500mb=LIVE + MCP 4.3.0 (27 tools)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const s3Rail = (rRead.data.rails || []).find((r) => r.id === "direct_s3_bim_500mb");
check("S1", "Readiness v4.3.0 (2048 MB Ceiling) & MCP Kernel Expose 27 Tools + Direct-S3 Rail",
  rRead.status === 200 && parseFloat(String(rRead.data.apiVersion || "0")) >= 4.3 && rRead.data.maxBimPayloadMb === 2048 &&
  s3Rail?.status === "LIVE" && parseFloat(String(rMcp.data.serverInfo?.version || "0")) >= 4.3 && Number(rMcp.data.toolCount) >= 27,
  rRead.status, `apiVersion=${rRead.data.apiVersion} maxMb=${rRead.data.maxBimPayloadMb} rail=${s3Rail?.status} mcpTools=${rMcp.data.toolCount}`);

// Setup ephemeral Owner + Project + SEOR
const rAnonInit = await anon.json("POST", "/api/v2/autodesk-aps", { action: "INIT_DIRECT_S3_UPLOAD", fileName: "test.rvt", fileSizeBytes: 524288000 });
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral Direct-S3 BIM", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 25000000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9943",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v43", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9943",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// S2: Auth Wall (401/403) + Live 500 MiB (50-Part) Multi-Batch AWS S3 Presigned URL Orchestration
const rOwnInit = await owner.json("POST", "/api/v2/autodesk-aps", { action: "INIT_DIRECT_S3_UPLOAD", fileName: "Tower-A-500MB.rvt", fileSizeBytes: 524288000 });
const rInit500 = await seor.json("POST", "/api/v2/autodesk-aps", {
  action: "INIT_DIRECT_S3_UPLOAD",
  fileName: "Tower-A-500MB.rvt",
  fileSizeBytes: 524288000, // Exact 500 MiB -> 50 parts x 10 MiB (2 signing batches of 25)
});
const rBatch2 = await seor.json("POST", "/api/v2/autodesk-aps", {
  action: "SIGN_PART_BATCH",
  objectKey: rInit500.data.objectKey,
  uploadKey: rInit500.data.uploadKey,
  firstPart: 26,
  parts: 25,
});
const rCrossTenantBlock = await seor.json("POST", "/api/v2/autodesk-aps", {
  action: "SIGN_PART_BATCH",
  objectKey: "foreign-project-123-model.rvt",
  uploadKey: "fake",
  firstPart: 1,
  parts: 1,
});
const batch500Ok =
  rAnonInit.status === 401 && rOwnInit.status === 403 && rCrossTenantBlock.status === 403 &&
  rInit500.status === 200 && rInit500.data.totalParts === 50 && rInit500.data.urls?.length === 25 &&
  rBatch2.status === 200 && rBatch2.data.urls?.length === 25 &&
  rInit500.data.urls[0].includes("amazonaws.com") && rBatch2.data.urls[24].includes("amazonaws.com");
check("S2", "500 MiB .RVT Live S3 Multipart Signing (50 Parts Across 2 Batches) + RBAC/Tenant Isolation",
  batch500Ok, rInit500.status,
  `anon=${rAnonInit.status} own=${rOwnInit.status} crossTenant=${rCrossTenantBlock.status} parts=${rInit500.data.totalParts} batch1=${rInit500.data.urls?.length} batch2=${rBatch2.data.urls?.length}`);

// S3: REAL 6.00 MiB (6,291,456 B > 4.5 MB Vercel Cap) 2-Part Direct-to-S3 Binary Transfer + Assembly + SVF2 + Ledger Seal
const TARGET_BYTES = 6 * 1024 * 1024; // 6.00 MiB = Part 1 (5 MiB) + Part 2 (1 MiB)
const ifcHead = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('kpi3_6mb.ifc','2026-12-13T18:00:00',('Quadillar'),('Quadillar ConTech'),'LiveView v4.3','LiveView','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCCOLUMN('2O2Fr$t4X7Zf8NOew3FLOH',$,'C-101','Col','M40',$,$,'C1');\n/* ";
const ifcTail = " */\nENDSEC;\nEND-ISO-10303-21;\n";
const padLen = TARGET_BYTES - Buffer.byteLength(ifcHead, "utf8") - Buffer.byteLength(ifcTail, "utf8");
const ifcBuf = Buffer.concat([Buffer.from(ifcHead, "utf8"), Buffer.alloc(padLen, 0x41), Buffer.from(ifcTail, "utf8")]);
const ifcSha256 = crypto.createHash("sha256").update(ifcBuf).digest("hex");

const rInit6 = await seor.json("POST", "/api/v2/autodesk-aps", {
  action: "INIT_DIRECT_S3_UPLOAD",
  fileName: "KPI3-DirectS3-6MiB.ifc",
  fileSizeBytes: ifcBuf.length,
});
const part1 = ifcBuf.subarray(0, rInit6.data.chunkSizeBytes);
const part2 = ifcBuf.subarray(rInit6.data.chunkSizeBytes);
const [put1, put2] = await Promise.all([
  fetch(rInit6.data.urls[0], { method: "PUT", body: new Uint8Array(part1) }),
  fetch(rInit6.data.urls[1], { method: "PUT", body: new Uint8Array(part2) }),
]);
const rComp6 = await seor.json("POST", "/api/v2/autodesk-aps", {
  action: "COMPLETE_DIRECT_S3_UPLOAD",
  objectKey: rInit6.data.objectKey,
  uploadKey: rInit6.data.uploadKey,
  fileName: "KPI3-DirectS3-6MiB.ifc",
  totalParts: rInit6.data.totalParts,
  chunkSizeBytes: rInit6.data.chunkSizeBytes,
  fileSha256: ifcSha256,
  triggerSvf2: true,
  persistToLedger: true,
});
const s3LiveOk =
  rInit6.status === 200 && rInit6.data.totalParts === 2 &&
  put1.ok && put2.ok &&
  rComp6.status === 200 &&
  rComp6.data.assembledSizeBytes === TARGET_BYTES &&
  Boolean(rComp6.data.urn) &&
  Boolean(rComp6.data.ledgerEntry?.chainSha256);
check("S3", "KPI-3 Proof: Real 6.00 MiB (2-Part) Direct-to-S3 Transfer > 4.5 MB Vercel Cap + SVF2 + Ledger Seal",
  s3LiveOk, rComp6.status,
  `put1=${put1.status} put2=${put2.status} assembledBytes=${rComp6.data.assembledSizeBytes} svf2=${rComp6.data.translationResult} ledgerSeq=${rComp6.data.ledgerEntry?.seq}`);

// S4: Verify Live APS Manifest Status & Scoped Viewer Token For Assembled 6 MiB URN
const [rMan, rTok] = await Promise.all([
  seor.json("POST", "/api/v2/autodesk-aps", { action: "MANIFEST_STATUS", urn: rComp6.data.urn }),
  seor.json("GET", "/api/v2/autodesk-aps/viewer-token"),
]);
check("S4", "Assembled 6 MiB Model URN Recognized By APS Model Derivative + Scoped Viewer Token Live",
  rMan.status === 200 && Boolean(rMan.data.manifest?.status) && rTok.status === 200 && Boolean(rTok.data.access_token || rTok.data.accessToken),
  rMan.status, `manifestStatus=${rMan.data.manifest?.status} progress=${rMan.data.manifest?.progress} viewerToken=${Boolean((rTok.data.access_token || rTok.data.accessToken))}`);

// S5: MCP Tool #27 (550 MB .RVT Plan) + MCP Tool #26 (Canonical SHA-256 Ledger Verifies BIM_MODEL_UPLOAD)
const [rMcp27, rMcp26] = await Promise.all([
  anon.json("POST", "/api/mcp", {
    jsonrpc: "2.0", id: 27, method: "tools/call",
    params: { name: "plan_direct_s3_bim_upload", arguments: { file_name: "Mega-Tower-550MB.rvt", file_size_bytes: 576716800 } },
  }),
  seor.json("POST", "/api/mcp", {
    jsonrpc: "2.0", id: 26, method: "tools/call",
    params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ } },
  }),
]);
const m27 = rMcp27.data.result?.structuredContent || {};
const m26 = rMcp26.data.result?.structuredContent || {};
check("S5", "MCP Tool #27 (550 MiB Plan = 55 Parts / 3 Batches) & MCP #26 Canonical Ledger Verified",
  rMcp27.status === 200 && m27.totalParts === 55 && m27.signingBatches === 3 &&
  rMcp26.status === 200 && m26.entryCount === 1 && m26.chainVerification?.valid === true,
  rMcp27.status, `parts550=${m27.totalParts} batches=${m27.signingBatches} ledgerEntries=${m26.entryCount} chainValid=${m26.chainVerification?.valid}`);

// S6: Self-Cleaning OSS + Supabase Zero-Data Teardown
const rDelOss = await seor.json("POST", "/api/v2/autodesk-aps", { action: "DELETE_OBJECT", objectKey: rInit6.data.objectKey });
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const rPostWipe = await anon.json("POST", "/api/mcp", { jsonrpc: "2.0", id: 28, method: "tools/call", params: { name: "audit_project_ledger_kpis", arguments: { project_id: PROJ } } });
const residualRows = rPostWipe.data.result?.structuredContent?.entryCount;
check("S6", "Self-Cleaning OSS Object & Supabase Zero-Data Teardown Complete",
  rDelOss.status === 200 && d1.status === 200 && d2.status === 200 && d3.status === 200 && (residualRows === 0 || rPostWipe.status === 401),
  d1.status, `ossDelete=${rDelOss.data.status} proj=${d1.status} owner=${d2.status} seor=${d3.status} postWipeMcp=${rPostWipe.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v4.3 KPI-3 DIRECT-S3 BIM AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
