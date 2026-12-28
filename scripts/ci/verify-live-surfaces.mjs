#!/usr/bin/env node
/**
 * Quadillar LiveView — Post-Deploy Live Website & Security Surface Verifier
 * Audits all public routes + /api/v2/readiness manifest lockstep +
 * sandbox 200 vs production fail-closed 401 parity across demo & www.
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
];

if (allFailures.length > 0) {
  console.error("\n[VERIFY:LIVE FAILED]\n  - " + allFailures.join("\n  - "));
  process.exit(1);
}

console.log(`\n=== ALL LIVE SURFACE & SECURITY PARITY CHECKS PASSED FOR v${expectedVersion} ===\n`);
  process.exit(0);
