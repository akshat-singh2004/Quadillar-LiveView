import fs from "node:fs";
import path from "node:path";

function assertCheck(label, ok, detail = "") {
  if (!ok) {
    console.error(`[FAIL] Security gate check failed: ${label}${detail ? ` (${detail})` : ""}`);
    process.exit(1);
  }
}

// 1. v5.7.0 B0 Swarm Migration RLS / Immutability Checks
const migPath = "supabase/migrations/20261217_v570_agent_swarm_telemetry.sql";
const sql = fs.readFileSync(migPath, "utf8");
for (const [label, rx] of [
  ["ENABLE RLS", /ENABLE ROW LEVEL SECURITY/i],
  ["FORCE RLS", /FORCE ROW LEVEL SECURITY/i],
  ["REVOKE ANON", /REVOKE ALL ON public\.agent_telemetry_runs FROM anon/i],
  ["PINNED SEARCH_PATH", /SET search_path = pg_catalog, public/i],
  ["APPEND-ONLY TRIGGER", /BEFORE UPDATE OR DELETE ON public\.agent_telemetry_runs/i],
  ["ROLLBACK NOTE", /-- Rollback note:/i],
]) {
  assertCheck(`v570 SQL ${label}`, rx.test(sql));
}

// 2. v47 + B0 Core Identity & Table RLS Lockdown (v2_users + FORCE RLS)
const v47Sql = fs.readFileSync("supabase/migrations/20261214_v47_rls_and_append_only_lockdown.sql", "utf8");
const b0Sql = fs.readFileSync("supabase/migrations/20261215_b0_bible_db_hardening.sql", "utf8");
assertCheck("v47 REVOKE anon", /REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon/i.test(v47Sql));
assertCheck("v47 v2_users RLS", /'v2_users'/.test(v47Sql) && /ENABLE ROW LEVEL SECURITY/i.test(v47Sql));
assertCheck("B0 FORCE RLS all public tables", /FORCE ROW LEVEL SECURITY/i.test(b0Sql));

// 3. Swarm Telemetry Route Fail-Closed Check
const swarmRoute = fs.readFileSync("app/api/v2/swarm-telemetry/route.ts", "utf8");
assertCheck(
  "/api/v2/swarm-telemetry fail-closed 401",
  /readV2SessionFromRequest/.test(swarmRoute) && /status:\s*401/.test(swarmRoute)
);

// 4. Universal Non-Public V1 API Auth Coverage Check
function walkRoutes(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkRoutes(full, acc);
    else if (e.name === "route.ts") acc.push(full.replace(/\\/g, "/"));
  }
  return acc;
}
const PUBLIC_V1_ALLOWLIST = new Set(["/api/health", "/api/verify-artifact", "/api/weather/live"]);
const AUTH_GUARD_RX =
  /(requireV1ApiSession|authorizeProjectMemberCapability|verifyIotDeviceAuth|authorizeOperatorAction|readAccountSessionFromRequest|readV2SessionFromRequest|verifyServerSecret|CRON_SECRET|resolveOperatorIdentity)/;

const v1Routes = walkRoutes("app/api").filter((f) => !f.startsWith("app/api/v2/"));
for (const rf of v1Routes) {
  const endpoint = "/" + rf.replace(/^app\//, "").replace(/\/route\.ts$/, "");
  if (PUBLIC_V1_ALLOWLIST.has(endpoint)) continue;
  const src = fs.readFileSync(rf, "utf8");
  assertCheck(`V1 route auth guard ${endpoint}`, AUTH_GUARD_RX.test(src));
}

// 5. Track C Auth Bridge Security Invariants (OAuth, Email Verification, Open-Redirect)
const proxySrc = fs.readFileSync("proxy.ts", "utf8");
assertCheck("proxy.ts /auth allowlist + hard auth wall", proxySrc.includes('"/auth"') && /if\s*\(!account\)/.test(proxySrc));

const cbSrc = fs.readFileSync("app/auth/callback/route.ts", "utf8");
assertCheck(
  "/auth/callback open-redirect guard",
  cbSrc.includes('!trimmed.startsWith("/") || trimmed.startsWith("//")') && cbSrc.includes("exchangeCodeForSession")
);

const acctSrc = fs.readFileSync("app/api/v2/account/route.ts", "utf8");
assertCheck(
  "/api/v2/account PENDING_VERIFICATION 403 block",
  acctSrc.includes("EMAIL_NOT_VERIFIED") && /status:\s*403/.test(acctSrc)
);
assertCheck(
  "/api/v2/account COMPLETE_OAUTH_SIGNUP server-verified 401 guard",
  acctSrc.includes("OAUTH_SESSION_REQUIRED") && acctSrc.includes("authConfirmed")
);

// 6. Commercial Write-Gate & RazorpayX Disbursement Rail Hardening
const plSrc = fs.readFileSync("app/api/v2/project-ledger/route.ts", "utf8");
assertCheck(
  "PERSIST_RA_BILL seorReleaseRef bypass guard",
  plSrc.includes("autoDetectedLienInr === 0") && plSrc.includes("rawSeorRef.length >= 4")
);

const rzpSrc = fs.readFileSync("app/api/escrow-gate/razorpayx/route.ts", "utf8");
assertCheck(
  "RazorpayX reversed-bill replay block + live HTTP 423 interlock",
  rzpSrc.includes("RA_BILL_REVERSED_BLOCKED") &&
    rzpSrc.includes("evaluateLiveProjectInterlocks") &&
    rzpSrc.includes("evaluateRaBillWriteGate") &&
    rzpSrc.includes("authorizeProjectMemberCapability")
);

console.log(
  `[PASS] v5.7.0 B0 migration RLS/immutability, ${v1Routes.length} V1 auth routes, OAuth/email-verification bridge & RazorpayX interlock checks passed.`
);
