/** @type {import('lost-pixel').CustomProjectConfig} */
module.exports = {
  pageShots: {
    pages: [
      { path: "/sandbox", name: "sandbox-landing" },
      { path: "/sandbox/workspace", name: "sandbox-workspace" },
      { path: "/console", name: "console" },
      { path: "/site/digital-twin", name: "digital-twin" },
      { path: "/quality/scan-vs-bim", name: "scan-vs-bim" },
      { path: "/quality/ncr", name: "quality-ncr" },
      { path: "/finance/ra-bills", name: "ra-bills" },
      { path: "/materials/reconciliation", name: "reconciliation" },
    ],
    baseUrl: process.env.QA_TARGET_URL || "https://demo.quadillarcontech.me",
    breakpoints: [390, 1440],
  },
  generateOnly: true,
  failOnDifference: true,
  threshold: 0.001,
};
