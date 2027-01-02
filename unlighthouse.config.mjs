export default {
  site: process.env.QA_TARGET_URL || "https://demo.quadillarcontech.me",
  scanner: {
    device: process.env.QA_DEVICE || "desktop",
    throttle: false,
    exclude: ["/api/*", "/verify/*"],
  },
  ci: {
    budget: {
      performance: 85,
      accessibility: 95,
      "best-practices": 95,
      seo: 90,
    },
    buildStatic: false,
  },
};
