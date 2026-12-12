const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const OWNER_EMAIL = `audit.v37.owner.${STAMP}@quadillar.test`;
const SEOR_EMAIL = `audit.v37.seor.${STAMP}@quadillar.test`;
const PROJ = `ephemeral-v37-${STAMP}`;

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
  async binPost(path, body) {
    const res = await fetch(BASE + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}),
      },
      body: JSON.stringify(body),
    });
    this.capture(res);
    return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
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

console.log(`=== LIVEVIEW v3.7: BCF 3.0 & IS 2502 REBAR BBS AUDIT (${PROJ}) ===`);

// B1: Readiness 3.7.0 & MCP 3.7.0 (18 tools + bcf3_interop + is2502_bbs_engine)
const rRead = await anon.json("GET", "/api/v2/readiness");
const rMcp = await anon.json("GET", "/api/mcp");
const bcfRail = (rRead.data.rails || []).find((r) => r.id === "bcf3_interop");
const bbsRail = (rRead.data.rails || []).find((r) => r.id === "is2502_bbs_engine");
check("B1", "Readiness v3.7.0 & MCP Kernel Expose 18 Tools + BCF 3.0 & IS 2502 Rails",
  rRead.status === 200 && rRead.data.apiVersion === "3.7.0" && bcfRail?.status === "LIVE" && bbsRail?.status === "LIVE" &&
  rMcp.data.serverInfo?.version === "3.7.0" && rMcp.data.toolCount === 18,
  rRead.status, `apiVersion=${rRead.data.apiVersion} bcf=${bcfRail?.status} bbs=${bbsRail?.status} mcpTools=${rMcp.data.toolCount}`);

// B2: Unauthenticated /api/v2/bcf-export & /api/v2/rebar-bbs blocked (401)
const rAnonBcf = await anon.json("POST", "/api/v2/bcf-export", { topics: [{ title: "Test", description: "Test" }] });
const rAnonBbs = await anon.json("POST", "/api/v2/rebar-bbs", { items: [{ barMark: "B1", memberRef: "C1", shapeCode: "STRAIGHT", diaMm: 16, count: 1, dimAMm: 6000 }] });
check("B2", "Unauthenticated BCF 3.0 & IS 2502 BBS Blocked (401 SESSION_REQUIRED)",
  rAnonBcf.status === 401 && rAnonBbs.status === 401,
  rAnonBcf.status, `bcf=${rAnonBcf.status} bbs=${rAnonBbs.status}`);

// Setup ephemeral Owner + Project + SEOR
await owner.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit Owner", email: OWNER_EMAIL, password: "StrongPassword#2026",
  phone: "+919811112222", designationCode: "HOMEOWNER", cityState: "Lucknow, UP",
});
await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT", projectId: PROJ, projectName: "Ephemeral BCF BBS Build", scaleTier: "COMMERCIAL_MIDRISE", contractValueInr: 4500000,
});
await seor.json("POST", "/api/v2/account", {
  action: "SIGNUP", fullName: "Audit SEOR", email: SEOR_EMAIL, password: "StrongPassword#2026",
  phone: "+919876543210", designationCode: "SEOR", organizationName: "Mehta Structurals", cityState: "Lucknow, UP", credentialNumber: "STR-UP-9940",
});
const inv = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor_v37", displayName: "Audit SEOR", designationCode: "SEOR", contactEmail: SEOR_EMAIL, licenseRef: "STR-UP-9940",
});
await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: inv.data.inviteToken });

// B3: Homeowner blocked (403); SEOR downloads valid binary BCF 3.0 .bcf ZIP archive
const rOwnBcf = await owner.json("POST", "/api/v2/bcf-export", { topics: [{ title: "T", description: "D" }] });
const rOwnBbs = await owner.json("POST", "/api/v2/rebar-bbs", { items: [{ barMark: "B1", memberRef: "C1", shapeCode: "STRAIGHT", diaMm: 16, count: 1, dimAMm: 6000 }] });
const rSeorBcf = await seor.binPost("/api/v2/bcf-export?format=binary", {
  format: "binary",
  topics: [{
    title: "[IDS-03] Column C-102 Missing ConcreteGrade",
    description: "Assign M40 ConcreteGrade in Pset_StructuralRCC before GFC Freeze.",
    ifcGlobalIds: ["3P3Gs$u5Y8Ag9OPfx4GMPI"],
  }],
});
const zipStr = rSeorBcf.buf.toString("latin1");
const isValidBcfZip =
  rSeorBcf.status === 200 &&
  rSeorBcf.buf[0] === 0x50 && rSeorBcf.buf[1] === 0x4b && rSeorBcf.buf[2] === 0x03 && rSeorBcf.buf[3] === 0x04 &&
  zipStr.includes("bcf.version") &&
  zipStr.includes("markup.bcf") &&
  zipStr.includes("viewpoint.bcfv") &&
  zipStr.includes("3P3Gs$u5Y8Ag9OPfx4GMPI");
check("B3", "Role-Gated Binary BCF 3.0 (.bcf) ZIP Archive Verified For Revit/Navisworks",
  rOwnBcf.status === 403 && rOwnBbs.status === 403 && isValidBcfZip,
  rSeorBcf.status, `owner=${rOwnBcf.status}/${rOwnBbs.status} zipBytes=${rSeorBcf.buf.length} validPKZip=${isValidBcfZip}`);

// B4: Deterministic IS 2502 / IS 13920 Rebar BBS Exact Cut Length, Bend Deduction & 50d Lap Check
const bbsPayload = {
  wastagePct: 3,
  ratePerMtInr: 65000,
  items: [
    { barMark: "B1", memberRef: "Beam-1", shapeCode: "STRAIGHT", diaMm: 16, count: 10, dimAMm: 6000 },
    { barMark: "B2", memberRef: "Col-Starter", shapeCode: "L_BEND", diaMm: 12, count: 4, dimAMm: 2000, dimBMm: 500 },
    { barMark: "B3", memberRef: "Beam-Stirrup", shapeCode: "STIRRUP_RECT", diaMm: 8, count: 20, dimAMm: 230, dimBMm: 450, coverMm: 40 },
    { barMark: "B4", memberRef: "Long-Girder", shapeCode: "STRAIGHT", diaMm: 20, count: 2, dimAMm: 15000 },
  ],
};
const rBbs = await seor.json("POST", "/api/v2/rebar-bbs", bbsPayload);
const bRows = rBbs.data.rows || [];
const bbsExact =
  rBbs.status === 200 &&
  bRows[0]?.cutLengthMm === 6000 && bRows[0]?.lapCount === 0 &&
  bRows[1]?.cutLengthMm === 2476 && bRows[1]?.bendDeductionMm === 24 &&
  bRows[2]?.cutLengthMm === 1104 && bRows[2]?.bendDeductionMm === 96 &&
  bRows[3]?.cutLengthMm === 16000 && bRows[3]?.lapCount === 1 && bRows[3]?.lapLengthMm === 1000 &&
  Boolean(rBbs.data.scheduleSha256);
check("B4", "IS 2502 / IS 13920 Rebar BBS Cut Lengths, Bend Deductions & 50d Lap Exact Match",
  bbsExact, rBbs.status,
  `cuts=[${bRows.map((r) => r.cutLengthMm).join(",")}] netKg=${rBbs.data.totals?.netWeightKg} grossKg=${rBbs.data.totals?.grossWeightKg}`);

// B5: MCP Tools #17 & #18 + Zero-Ghost /engineering/bbs Page
const rMcpBcf = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 17, method: "tools/call",
  params: { name: "generate_bcf3_issue_package", arguments: { project_id: PROJ, topics: [{ title: "NCR-1", description: "Core test hold", ifcGlobalIds: ["2O2Fr$t4X7Zf8NOew3FLOH"] }] } },
});
const rMcpBbs = await anon.json("POST", "/api/mcp", {
  jsonrpc: "2.0", id: 18, method: "tools/call",
  params: { name: "compute_is2502_rebar_bbs", arguments: { items: bbsPayload.items } },
});
const rBbsPage = await seor.textGet("/engineering/bbs");
const bcfOut = rMcpBcf.data.result?.structuredContent || {};
const bbsOut = rMcpBbs.data.result?.structuredContent || {};
const pageZeroGhost = rBbsPage.status === 200 && rBbsPage.text.includes("Deterministic Rebar Bar Bending Schedule") && !/Vanguard|TG-03|JPNIC/i.test(rBbsPage.text);
check("B5", "MCP Tools #17 (BCF 3.0) & #18 (IS 2502 BBS) + Zero-Ghost /engineering/bbs Live",
  rMcpBcf.status === 200 && bcfOut.bcfVersion === "3.0" && Boolean(bcfOut.sha256) &&
  rMcpBbs.status === 200 && bbsOut.totals?.netWeightKg > 190 && pageZeroGhost,
  rMcpBcf.status, `bcfBytes=${bcfOut.byteLength} bbsNetKg=${bbsOut.totals?.netWeightKg} zeroGhostPage=${pageZeroGhost}`);

// B6: Self-cleaning zero-data teardown
const d1 = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const d2 = await owner.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
const d3 = await seor.json("POST", "/api/v2/account", { action: "DELETE_ACCOUNT" });
check("B6", "Self-Cleaning Zero-Data Teardown Complete",
  d1.status === 200 && d2.status === 200 && d3.status === 200,
  d1.status, `proj=${d1.status} owner=${d2.status} seor=${d3.status}`);

console.log("\n============================================================");
console.log(`LIVEVIEW v3.7 BCF 3.0 & IS 2502 BBS AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
