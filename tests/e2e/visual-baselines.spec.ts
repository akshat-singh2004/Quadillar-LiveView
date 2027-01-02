import { test, expect } from "@playwright/test";

const TARGET = (process.env.QA_TARGET_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");

const ROUTES = [
  { name: "sandbox-landing", path: "/sandbox" },
  { name: "sandbox-workspace", path: "/sandbox/workspace" },
  { name: "console", path: "/console" },
  { name: "digital-twin", path: "/site/digital-twin" },
  { name: "scan-vs-bim", path: "/quality/scan-vs-bim" },
  { name: "quality-ncr", path: "/quality/ncr" },
  { name: "ra-bills", path: "/finance/ra-bills" },
  { name: "reconciliation", path: "/materials/reconciliation" },
];

const VIEWPORTS = [
  { label: "w1440", width: 1440, height: 900 },
  { label: "w390", width: 390, height: 844 },
];

for (const vp of VIEWPORTS) {
  test.describe(`Visual Baselines [${vp.label}]`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const r of ROUTES) {
      test(`${r.name} (${vp.label})`, async ({ page }) => {
        await page.addInitScript(() => {
          try {
            localStorage.setItem("ql_ui_surface_theme", "dark");
          } catch {}
        });
        await page.goto(`${TARGET}${r.path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(800);

        await expect(page).toHaveScreenshot(`${r.name}-${vp.label}.png`, {
          animations: "disabled",
          maxDiffPixelRatio: 0.02,
        });
      });
    }
  });
}
