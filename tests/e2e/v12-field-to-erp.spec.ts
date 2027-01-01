import { test, expect, type Page } from "@playwright/test";

const DEMO_URL = (process.env.PLAYWRIGHT_DEMO_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const PROD_URL = (process.env.PLAYWRIGHT_PROD_URL || "https://www.quadillarcontech.me").replace(/\/$/, "");

function attachPageErrorTrap(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    errors.push(err.message || String(err));
  });
  return errors;
}

test.describe("Quadillar LiveView v12 • Field-to-3D-to-ERP E2E Verification", () => {
  test("1. /quality/ncr hydrates Voice-to-NCR bar, .BCFZIP export & ?globalId= deep-link prefill", async ({ page }) => {
    const pageErrors = attachPageErrorTrap(page);
    const testGuid = "2O2Fr$t4X7Zf8NOew3FLOH";

    await page.goto(
      `${DEMO_URL}/quality/ncr?globalId=${encodeURIComponent(testGuid)}&element=${encodeURIComponent("IfcColumn C2")}`,
      { waitUntil: "domcontentloaded" }
    );

    await expect(page.getByRole("heading", { name: /NCR Quality Holds/i })).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-voice-to-ncr-bar="true"]')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /Record Voice Note/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Ground to NCR Draft/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Export \.BCFZIP/i })).toBeVisible();

    await expect
      .poll(
        async () => {
          const textHit = await page.getByText(testGuid, { exact: false }).count();
          if (textHit > 0) return true;
          const values = await page.locator("input, textarea").evaluateAll((els) =>
            els.map((el) => ("value" in el ? String((el as HTMLInputElement).value) : ""))
          );
          return values.some((v) => v.includes(testGuid));
        },
        { timeout: 15000 }
      )
      .toBe(true);

    expect(pageErrors, `Uncaught page errors on /quality/ncr: ${pageErrors.join(" | ")}`).toEqual([]);
  });

  test("2. /quality/scan-vs-bim mounts Dual-Mode QOS Workbench (LiDAR IS 456 & 3DCP Slic3r)", async ({ page }) => {
    const pageErrors = attachPageErrorTrap(page);

    await page.goto(`${DEMO_URL}/quality/scan-vs-bim`, { waitUntil: "domcontentloaded" });

    await expect(page.getByText(/LiDAR Scan vs BIM Deviation/i).first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/QOS/i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/3DCP/i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('input[type="file"]').first()).toBeAttached();

    expect(pageErrors, `Uncaught page errors on /quality/scan-vs-bim: ${pageErrors.join(" | ")}`).toEqual([]);
  });

  test("3. /finance/ra-bills mounts Zero-Ghost RA Billing Hub & TallyPrime Port-9000 Sync Panel", async ({ page }) => {
    const pageErrors = attachPageErrorTrap(page);

    await page.goto(`${DEMO_URL}/finance/ra-bills`, { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /Running Account \(RA\) Bills/i })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/TallyPrime/i).first()).toBeVisible({ timeout: 15000 });

    await expect
      .poll(
        async () => {
          const values = await page.locator("input").evaluateAll((els) =>
            els.map((el) => ("value" in el ? String((el as HTMLInputElement).value) : ""))
          );
          return values.some((v) => v.includes("127.0.0.1:9000"));
        },
        { timeout: 15000 }
      )
      .toBe(true);

    expect(pageErrors, `Uncaught page errors on /finance/ra-bills: ${pageErrors.join(" | ")}`).toEqual([]);
  });

  test("4. /site/digital-twin renders cleanly without uncaught errors (Zero-Ghost / Artifact Gate safe)", async ({ page }) => {
    const pageErrors = attachPageErrorTrap(page);

    await page.goto(`${DEMO_URL}/site/digital-twin`, { waitUntil: "domcontentloaded" });

    await expect(page.getByText(/3D BIM Digital Twin/i).first()).toBeVisible({ timeout: 20000 });
    expect(pageErrors, `Uncaught page errors on /site/digital-twin: ${pageErrors.join(" | ")}`).toEqual([]);
  });

  test("5. DEMO and PROD /api/v2/readiness report live v12.x API parity", async ({ request }) => {
    for (const host of [DEMO_URL, PROD_URL]) {
      const res = await request.get(`${host}/api/v2/readiness?t=${Date.now()}`);
      expect(res.status(), `Readiness status on ${host}`).toBe(200);
      const json = (await res.json()) as { ok?: boolean; apiVersion?: string };
      expect(json.ok, `Readiness ok on ${host}`).toBe(true);
      expect(String(json.apiVersion || ""), `Readiness apiVersion on ${host}`).toMatch(/^12\.\d+\.\d+/);
    }
  });

  test("6. PROD enforces hard /login?next= browser auth wall and HTTP 401 across v11.7-v12.1 APIs", async ({ page, request }) => {
    await page.goto(`${PROD_URL}/quality/ncr`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?next=%2Fquality%2Fncr/i, { timeout: 20000 });

    const checks = [
      { label: "GET /api/v2/tally-sync", fn: () => request.get(`${PROD_URL}/api/v2/tally-sync`) },
      { label: "POST /api/v2/qos-audit", fn: () => request.post(`${PROD_URL}/api/v2/qos-audit`, { data: {} }) },
      { label: "POST /api/v2/voice-to-ncr", fn: () => request.post(`${PROD_URL}/api/v2/voice-to-ncr`, { data: {} }) },
      {
        label: "POST /api/v2/bcf-export",
        fn: () => request.post(`${PROD_URL}/api/v2/bcf-export`, { data: { topics: [{ title: "probe", description: "probe" }] } }),
      },
    ];

    for (const c of checks) {
      const r = await c.fn();
      expect(r.status(), `${c.label} must fail-closed with 401 on PROD`).toBe(401);
    }
  });
});
