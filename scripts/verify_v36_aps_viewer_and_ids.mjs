const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v36.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v36.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v36-${STAMP}`;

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

const IFC_V1 = [
  "ISO-10303-21;",
  "HEADER;",
  "FILE_SCHEMA(('IFC4'));",
  "ENDSEC;",
  "DATA;",
  "#10=IFCCOLUMN('2O2Fr$t4X7Zf8NOew3FLOH',$,'C-101','RCC Column','M40-Col',$,$,'COL-01');",
  "#20=IFCPROPERTYSINGLEVALUE('ConcreteGrade',$,IFCLABEL('M40'),$);",
  "#21=IFCPROPERTYSET('4Q4Ht$v6Z9Bh0PQgy5HNQJ',$,'Pset_StructuralRCC',$,(#20));",
  "#22=IFCRELDEFINESBYPROPERTIES('5R5Iu$w7A0Ci1QRhz6IORK',$,$,$,(#10),#21);",
  "ENDSEC;",
  "END-ISO-10303-21;",
].join("\n");

const IFC_V2_NONCOMPLIANT = [
  "ISO-10303-21;",
  "HEADER;",
  "FILE_SCHEMA(('IFC4'));",
  "ENDSEC;",
  "DATA;",
  "#10=IFCCOLUMN('2O2Fr$t4X7Zf8NOew3FLOH',$,'C-101','RCC Column','M40-Col',$,$,'COL-01');",
  "#11=IFCCOLUMN('3P3Gs$u5Y8Ag9OPfx4GMPI',$,'C-102','RCC Column','M40-Col',$,$,'COL-02');",
  "#20=IFCPROPERTYSINGLEVALUE('ConcreteGrade',$,IFCLABEL('M40'),$);",
  "#21=IFCPROPERTYSET('4Q4Ht$v6Z9Bh0PQgy5HNQJ',$,'Pset_StructuralRCC',$,(#20));",
  "#22=IFCRELDEFINESBYPROPERTIES('5R5Iu$w7A0Ci1QRhz6IORK',$,$,$,(#10),#21);",
  "ENDSEC;",
  "END-ISO-10303-21;",
].join("\n");

const anon = new BrowserDevice();
const owner = new BrowserDevice();
const seor = new BrowserDevice();

console.log(`=== LIVEVIEW v3.6: APS 3D VIEWER & IFC IDS 1.0 AUDIT (${PROJ}) ===`);

// V1: Readiness 3.6.0 & MCP manifest reports 16 tools + ifc_ids_engine=LIVE
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const idsRail = (rRead.data.rails || []).find((r) => r.id === "ifc_ids_engine");
check("V1", "Readiness v3.6.0 & MCP Kernel Expose 16 Tools + Native IDS 1.0 Rail",
  rRead.status === 200 && rRead.data.apiVersion === "3.6.0" && idsRail?.status === "LIVE" &&
  rMcp.data.serverInfo?.version === "3.6.0" && rMcp.data.toolCount === 16,
  rRead.status, `apiVersion=${rRead.data.apiVersion} idsRail=${idsRail?.status} mcpTools=${rMcp.data.toolCount}`);

// V2: Unauthenticated requests to viewer-token and ifc-ids-audit blocked (401)
const rAnonTok = await anon.json("GET", "/api/v2/autodesk-aps/viewer-token");
const rAnonIds = await anon.json("POST", "/api/v2/ifc-ids-audit", { ifcText: IFC_V1 });
check("V2", "Unauthenticated Viewer Token & IFC IDS Audit Blocked (401 SESSION_REQUIRED)",
  rAnonTok.status === 401 && rAnonIds.status === 401,
  rAnonTok.status, `tok=${rAnonTok.status} ids=${rAnonIds.status}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral APS IDS Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 4500000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9930",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v36", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9930",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// V3: Authenticated project member gets live read-only APS Viewer token (viewables:read ONLY)
const rTok = await owner.json("GET", "/api/v2/autodesk-aps/viewer-token");
check("V3", "Live Read-Only Autodesk APS Viewer Token Minted (viewables:read)",
  rTok.status === 200 && rTok.data.ok === true && rTok.data.scope === "viewables:read" && typeof rTok.data.accessToken === "string" && rTok.data.accessToken.length > 20,
  rTok.status, `scope=${rTok.data.scope} expiresIn=${rTok.data.expiresIn}s`);

// V4: Homeowner blocked from IFC IDS Audit (403); SEOR runs GFC_READY + IDS_HOLD + Revision Diff
const rOwnIds = await owner.json("POST", "/api/v2/ifc-ids-audit", { ifcText: IFC_V1 });
const rSeorPass = await seor.json("POST", "/api/v2/ifc-ids-audit", { ifcText: IFC_V1 });
const rSeorHold = await seor.json("POST", "/api/v2/ifc-ids-audit", { ifcText: IFC_V2_NONCOMPLIANT, prevIfcText: IFC_V1 });
const idsOk =
  rOwnIds.status === 403 &&
  rSeorPass.status === 200 && rSeorPass.data.idsAudit?.gateVerdict === "GFC_READY" &&
  rSeorHold.status === 200 && rSeorHold.data.idsAudit?.gateVerdict === "IDS_HOLD" &&
  rSeorHold.data.revisionDiff?.addedCount === 1 &&
  rSeorHold.data.idsAudit?.criticalFailures === 1;
check("V4", "Role-Gated IFC IDS 1.0 Audit (GFC_READY vs IDS_HOLD + GlobalId Diff)",
  idsOk, rSeorHold.status,
  `owner=${rOwnIds.status} v1=${rSeorPass.data.idsAudit?.gateVerdict} v2=${rSeorHold.data.idsAudit?.gateVerdict} added=${rSeorHold.data.revisionDiff?.addedCount}`);

// V5: MCP Tool #16 (audit_ifc_ids_compliance) & /console renders both SVF2 Viewer + IDS Gate Card
const rMcpCall = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0",
  id: 16,
  method: "tools/call",
  params: { name: "audit_ifc_ids_compliance", arguments: { ifc_text: IFC_V2_NONCOMPLIANT, prev_ifc_text: IFC_V1 } },
});
const mcpOut = rMcpCall.data.result?.structuredContent || {};
const rCons = await seor.textGet("/console");
const hasUi = rCons.status === 200 && rCons.text.includes("SVF2 3D VIEWER") && rCons.text.includes("buildingSMART IDS 1.0 Gate");
check("V5", "MCP Tool #16 audit_ifc_ids_compliance & /console 3D Viewer + IDS Gate Live",
  rMcpCall.status === 200 && mcpOut.idsAudit?.gateVerdict === "IDS_HOLD" && Boolean(mcpOut.reportSha256) && hasUi,
  rMcpCall.status, `verdict=${mcpOut.idsAudit?.gateVerdict} hash=${String(mcpOut.reportSha256 || "").slice(0, 12)} ui=${hasUi}`);

// V6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("V6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.6 APS 3D VIEWER & IDS 1.0 AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
