import assert from "node:assert/strict";

const TARGETS = [
  { name: "PROD", base: "https://quadillar-live-view.vercel.app" },
  { name: "SANDBOX", base: "https://demo.quadillarcontech.me" },
];

const ROUTES = [
  "/",
  "/login",
  "/auth",
  "/projects",
  "/console",
  "/quality/ncr",
  "/quality/pour-cards",
  "/safety/ptw",
  "/site/gate-inward",
  "/site/ndt",
  "/site/dpr",
  "/voice",
  "/quality/governance-hub",
  "/quality/scan-vs-bim",
  "/site/labor",
  "/operations/plant-machinery",
  "/finance/measurement-book",
  "/finance/ra-bills",
  "/finance/payment-applications",
  "/finance/price-escalation",
  "/materials/reconciliation",
  "/commercial/hindrance-eot",
  "/contracts/variations",
  "/contracts/claims-disputes",
  "/milestones",
  "/system/commercial-gates",
  "/settings",
  "/sandbox",
];

console.log("=== LIVEVIEW PRODUCTION & SANDBOX UI SMOKE AUDIT ===");

let passed = 0;
for (const target of TARGETS) {
  for (const route of ROUTES) {
    const res = await fetch(`${target.base}${route}`, {
      cache: "no-store",
      redirect: "follow",
    });
    const html = await res.text();
    assert.equal(res.status, 200, `${target.name} ${route} returned HTTP ${res.status}`);
    assert.ok(
      !html.includes("NEXT_HTTP_ERROR_FALLBACK") && !html.includes("Application error: a client-side exception"),
      `${target.name} ${route} rendered Next.js error boundary`
    );
    assert.ok(
      !html.includes("Stress Sim") && !html.includes("IOT BURST"),
      `${target.name} ${route} still contains removed legacy chrome`
    );
    passed++;
  }
  console.log(`  [PASS] ${target.name}: ${ROUTES.length}/${ROUTES.length} routes HTTP 200, clean SSR, zero legacy chrome`);
}

console.log(`\nLIVEVIEW UI SMOKE AUDIT: ${passed} PASSED / 0 FAILED`);
