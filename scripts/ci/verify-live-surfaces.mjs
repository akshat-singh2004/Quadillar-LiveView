#!/usr/bin/env node
/**
 * Quadillar LiveView — Post-Deploy Live Website & Security Surface Verifier
 * Audits all public routes + /api/v2/readiness manifest lockstep +
 * sandbox 200 vs production fail-closed 401 parity + Track B/C/D hardening probes
 * + optional live Supabase anon-key RLS lockdown verification.
 */
import fs from "node:fs";

const manifestSrc = fs.readFileSync("lib/v2/platformManifest.ts", "utf8");
const expectedVersion = manifestSrc.match(/export const PLATFORM_VERSION = "([^"]+)"/)?.[1];
const expectedGates = Number(manifestSrc.match(/ciGateCount:\s*(\d+)/)?.[1] || 0);
const expectedChecks = Number(manifestSrc.match(/phaseChecksCount:\s*(\d+)/)?.[1] || 0);
const expectedIot = Number(manifestSrc.match(/iotStreamCount:\s*(\d+)/)?.[1] || 0);

const DEMO_HOST = process.env.QUADILLAR_DEMO_URL || "https://demo.quadillarcontech.me";
const PROD_HOST = process.env.QUADILLAR_PROD_URL || "https://www.quadillarcontech.me";

const PUBLIC_PAGES = ["/", "/sandbox", "/deck", "/changelog", "/manual"];
const PROTECTED_APIS = [
  "/api/v2/ripple-cascade",
  "/api/v2/defense-gate",
  "/api/v2/signal-fusion",
  "/api/v2/project-ledger/dossier",
  "/api/v2/project-ledger",
];
const RETIRED_V1_ROUTES = [
  { path: "/api/governor/simulate", method: "POST" },
  { path: "/api/ontology/graph", method: "GET" },
  { path: "/api/transcribe", method: "POST" },
];
const SUPABASE_LOCKED_TABLES = [
  "v2_users",
  "v2_projects",
  "v2_document_claims",
  "project_ledger_heads",
];

function readEnvFile(p) {
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

async function checkHost(label, baseUrl, isDemo) {
  const failures = [];
  console.log(`\n--- Checking ${label} (${baseUrl}) ---`);

  // 1. Public pages HTTP 200
  for (const route of PUBLIC_PAGES) {
    const res = await fetch(`${baseUrl}${route}`, { redirect: "follow" });
    const ok = res.status === 200;
    console.log(`  [${ok ? "PASS" : "FAIL"}] GET ${route} -> HTTP ${res.status}`);
    if (!ok) failures.push(`${label} ${route} returned HTTP ${res.status}`);
  }

  // 2. /api/v2/readiness exact manifest lockstep
  const rRes = await fetch(`${baseUrl}/api/v2/readiness`, { cache: "no-store" });
  const rJson = await rRes.json().catch(() => ({}));
  const versionOk = rRes.status === 200 && rJson.apiVersion === expectedVersion;
  const metricsOk =
    rJson.platformMetrics?.ciGateCount === expectedGates &&
    rJson.platformMetrics?.phaseChecksCount === expectedChecks &&
    (rJson.iotStreamCount ?? rJson.platformMetrics?.iotStreamCount) === expectedIot;
  console.log(
    `  [${versionOk && metricsOk ? "PASS" : "FAIL"}] GET /api/v2/readiness -> v${rJson.apiVersion} (expected v${expectedVersion}) | gates=${rJson.platformMetrics?.ciGateCount}/${expectedGates} | checks=${rJson.platformMetrics?.phaseChecksCount}/${expectedChecks} | iot=${rJson.iotStreamCount}/${expectedIot}`
  );
  if (!versionOk || !metricsOk) {
    failures.push(`${label} /api/v2/readiness manifest drift (got v${rJson.apiVersion})`);
  }
  if (!isDemo) {
    const rpcOk = rJson.o1LedgerRpcLive === true && rJson.o1LedgerRpcStatus === "LIVE";
    console.log(
      `  [${rpcOk ? "PASS" : "FAIL"}] PROD O(1) Ledger RPC Live Probe -> status=${rJson.o1LedgerRpcStatus} (live=${rJson.o1LedgerRpcLive})`
    );
    if (!rpcOk) {
      failures.push(`PROD O(1) Ledger RPC probe not LIVE (got ${rJson.o1LedgerRpcStatus})`);
    }
  }

  // 3. Protected APIs: HTTP 200 on DEMO sandbox vs fail-closed HTTP 401 on PROD
  const expectedStatus = isDemo ? 200 : 401;
  for (const api of PROTECTED_APIS) {
    const res = await fetch(`${baseUrl}${api}`, { cache: "no-store" });
    const ok = res.status === expectedStatus;
    console.log(
      `  [${ok ? "PASS" : "FAIL"}] GET ${api} -> HTTP ${res.status} (expected ${expectedStatus})`
    );
    if (!ok) failures.push(`${label} ${api} returned HTTP ${res.status} (expected ${expectedStatus})`);
  }

  // 4. Track B / C / D Production Hardening Boundaries
  if (!isDemo) {
    for (const r of RETIRED_V1_ROUTES) {
      const res = await fetch(`${baseUrl}${r.path}`, { method: r.method, cache: "no-store" });
      const ok = res.status === 404;
      console.log(`  [${ok ? "PASS" : "FAIL"}] Retired ${r.method} ${r.path} -> HTTP ${res.status} (expected 404)`);
      if (!ok) failures.push(`PROD retired route ${r.path} returned HTTP ${res.status}`);
    }

    const postGuards = [
      { label: "POST /api/escrow-gate/razorpayx", path: "/api/escrow-gate/razorpayx", body: "{}" },
      {
        label: "POST /api/v2/account (COMPLETE_OAUTH_SIGNUP)",
        path: "/api/v2/account",
        body: JSON.stringify({ action: "COMPLETE_OAUTH_SIGNUP" }),
      },
      {
        label: "Unsigned POST /api/telemetry/ingress",
        path: "/api/telemetry/ingress",
        body: JSON.stringify({ category: "WEATHER_ANEMOMETER" }),
      },
    ];
    for (const g of postGuards) {
      const res = await fetch(`${baseUrl}${g.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: g.body,
        cache: "no-store",
      });
      const ok = res.status === 401;
      console.log(`  [${ok ? "PASS" : "FAIL"}] ${g.label} -> HTTP ${res.status} (expected 401)`);
      if (!ok) failures.push(`PROD ${g.label} returned HTTP ${res.status} (expected 401)`);
    }

    const cbRes = await fetch(`${baseUrl}/auth/callback?next=//evil.com`, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
    });
    const cbLoc = cbRes.headers.get("location") || "";
    const cbOk = cbRes.status >= 300 && cbRes.status < 400 && !cbLoc.includes("evil.com");
    console.log(
      `  [${cbOk ? "PASS" : "FAIL"}] Open-redirect /auth/callback?next=//evil.com -> HTTP ${cbRes.status} (${cbLoc})`
    );
    if (!cbOk) failures.push(`PROD /auth/callback open-redirect check failed (${cbRes.status} -> ${cbLoc})`);
  }

  return failures;
}

async function checkSupabaseAnonRls() {
  const env = { ...readEnvFile(".env"), ...readEnvFile(".env.local"), ...process.env };
  const sbUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!sbUrl || !anonKey) {
    console.log("\n--- Live Supabase Anon RLS Probe: SKIPPED (no NEXT_PUBLIC_SUPABASE_URL/ANON_KEY in env) ---");
    return [];
  }

  console.log(`\n--- Checking Live Supabase Anon-Key RLS (${sbUrl}) ---`);
  const failures = [];
  for (const tbl of SUPABASE_LOCKED_TABLES) {
    const res = await fetch(`${sbUrl.replace(/\/+$/, "")}/rest/v1/${tbl}?select=*&limit=1`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      cache: "no-store",
    });
    const txt = await res.text();
    let rows = null;
    try {
      rows = JSON.parse(txt);
    } catch {}
    const locked = res.status === 401 || res.status === 403 || (res.status === 200 && Array.isArray(rows) && rows.length === 0);
    console.log(
      `  [${locked ? "PASS" : "FAIL"}] anon SELECT public.${tbl} -> HTTP ${res.status} (${Array.isArray(rows) ? `rows=${rows.length}` : txt.slice(0, 64)})`
    );
    if (!locked) failures.push(`Supabase anon SELECT leaked rows on public.${tbl} (HTTP ${res.status})`);
  }
  return failures;
}

if (process.argv.includes("--dry-run")) {
  console.log(
    `[VERIFY:LIVE DRY-RUN OK] target=v${expectedVersion} | gates=${expectedGates} | checks=${expectedChecks} | iot=${expectedIot} | pages=${PUBLIC_PAGES.length} | apis=${PROTECTED_APIS.length}`
  );
  process.exit(0);
}

const allFailures = [
  ...(await checkHost("DEMO", DEMO_HOST, true)),
  ...(await checkHost("PROD", PROD_HOST, false)),
  ...(await checkSupabaseAnonRls()),
];

if (allFailures.length > 0) {
  console.error("\n[VERIFY:LIVE FAILED]\n  - " + allFailures.join("\n  - "));
  process.exit(1);
}

console.log(`\n=== ALL LIVE SURFACE & SECURITY PARITY CHECKS PASSED FOR v${expectedVersion} ===\n`);
process.exit(0);
