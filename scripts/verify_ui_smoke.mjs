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
  "/sandbox",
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
  "/site/digital-twin",
  "/site/gis",
  "/site/360-tour",
  "/site/vr-walkthrough",
  "/site/qr-anchors",
  "/site/wind-stability",
  "/drawings/redlines",
  "/engineering/4d-simulator",
  "/engineering/bbs",
  "/engineering/clashes",
  "/engineering/concrete-maturity",
  "/engineering/geotechnical",
  "/schedule/gantt",
  "/executive/evm-scurve",
  "/executive/war-room",
  "/telemetry/live",
  "/closeout/audit-vault",
  "/closeout/bsa-certificate",
  "/closeout/verify-dossier",
  "/compliance/rera",
  "/handover/as-built",
  "/handover/punch-list",
  "/settings",
  "/manual",
  "/changelog",
  "/deck",
];

const DOC_ROUTES = new Set(["/manual", "/changelog", "/deck"]);

console.log("=== LIVEVIEW v5.6.0: PRODUCTION & SANDBOX FULL 53-ROUTE UI SMOKE AUDIT ===");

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
    if (!DOC_ROUTES.has(route)) {
      assert.ok(
        !html.includes("Stress Sim") && !html.includes("IOT BURST"),
        `${target.name} ${route} still contains removed legacy chrome`
      );
    }
    passed++;
  }
  console.log(`  [PASS] ${target.name}: ${ROUTES.length}/${ROUTES.length} routes HTTP 200, clean SSR, zero legacy chrome`);
}

console.log(`\nLIVEVIEW UI SMOKE AUDIT: ${passed} PASSED / 0 FAILED`);
