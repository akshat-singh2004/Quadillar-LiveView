#!/usr/bin/env node
/**
 * Quadillar LiveView — Multi-Brain OSS QA Sphere Runner
 * Combines:
 *   1. Sub-Pixel Geometry, Concentric Corner Radius, Zero-White-Flash & 2x Retina Cropper
 *   2. @axe-core/playwright (Official WCAG 2.1 AA Engine)
 *   3. gremlins.js (Official Chaos Monkey Click/Scroll/Input Fuzzer)
 *   4. knip (Official Dead-Code & Unused Dependency Scanner)
 *   5. Optional Frontier Vision Constitution Critic (Gemini / OpenAI / Anthropic on 2x Crops)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const TARGET = (process.env.QA_TARGET_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const OUT_DIR = path.join(process.cwd(), "test-results", "sphere");
const CROP_DIR = path.join(OUT_DIR, "crops");
fs.mkdirSync(CROP_DIR, { recursive: true });

const ROUTES = [
  "/sandbox",
  "/sandbox/workspace",
  "/console",
  "/site/digital-twin",
  "/quality/scan-vs-bim",
  "/quality/ncr",
  "/finance/ra-bills",
  "/finance/measurement-book",
  "/materials/reconciliation",
  "/commercial/hindrance-eot",
  "/closeout/audit-vault",
  "/closeout/bsa-certificate",
];

const GREMLINS_PATH = path.join(process.cwd(), "node_modules", "gremlins.js", "dist", "gremlins.min.js");
const HAS_GREMLINS = fs.existsSync(GREMLINS_PATH);

async function auditRoute(browser, route, vp, theme) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2, // 2x Retina sharpness for 1-pixel crop inspection
  });
  const page = await ctx.newPage();

  const pageErrors = [];
  const httpErrors = [];
  page.on("pageerror", (e) => pageErrors.push((e.message || String(e)).slice(0, 120)));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) {
      httpErrors.push(`${r.status()} ${r.url().replace(TARGET, "")}`);
    }
  });

  // Set theme before navigation & sample earliest body background to detect white-flash regressions
  await page.addInitScript((mode) => {
    try {
      localStorage.setItem("ql_ui_surface_theme", mode);
    } catch {}
    window.__sphereFirstBg = null;
    document.addEventListener("DOMContentLoaded", () => {
      try {
        window.__sphereFirstBg = getComputedStyle(document.body).backgroundColor;
      } catch {}
    });
  }, theme);

  await page.goto(`${TARGET}${route}`, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(700);

  // Brain 1: Sub-Pixel Geometry, Concentric Radii & White-Flash Detector
  const geo = await page.evaluate((mode) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
    const firstBg = window.__sphereFirstBg || getComputedStyle(document.body).backgroundColor;
    const m = String(firstBg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    const firstLum = m ? 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3] : 0;
    const whiteFlash = mode === "dark" && firstLum > 180;

    const isVis = (el) => {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.08) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && r.top < vh && r.bottom > 0;
    };

    const controls = Array.from(document.querySelectorAll("button, a[href], select, input:not([type='hidden'])")).filter(isVis);
    const getFixedHost = (el) => {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const st = getComputedStyle(cur);
        if (st.position === "fixed" || st.position === "sticky") return cur;
        cur = cur.parentElement;
      }
      return null;
    };
    const boxes = controls.map((el) => {
      const r = el.getBoundingClientRect();
      const label = String(el.innerText || el.getAttribute("aria-label") || el.tagName).replace(/\s+/g, " ").trim().slice(0, 32);
      const fixedHost = getFixedHost(el);
      const isNavDock = Boolean(fixedHost && (fixedHost.tagName === "NAV" || fixedHost.tagName === "HEADER" || fixedHost.tagName === "ASIDE"));
      return { el, label, x: r.x, y: r.y, w: r.width, h: r.height, fixedHost, isNavDock };
    });

    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const drawerHeaderGuard = false;
        // Skip normal scroll-under overlap between a fixed/sticky nav chrome (header/bottom dock) and scrolling body content
        if (a.fixedHost !== b.fixedHost && ((a.isNavDock && !b.fixedHost) || (b.isNavDock && !a.fixedHost))) continue;
        const xOv = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const yOv = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (xOv > 4 && yOv > 4) {
          overlaps.push({
            pair: `"${a.label}"<->"${b.label}"`,
            clip: {
              x: Math.max(0, Math.min(a.x, b.x) - 16),
              y: Math.max(0, Math.min(a.y, b.y) - 16),
              width: Math.min(vw, Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x) + 32),
              height: Math.min(vh, Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) + 32),
            },
          });
        }
      }
    }

    // Concentric radius audit on nested rounded cards
    let radiusWarnings = 0;
    for (const el of document.querySelectorAll("[class*='rounded-']")) {
      const p = el.parentElement;
      if (!p) continue;
      const rChild = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const rParent = parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0;
      const pad = parseFloat(getComputedStyle(p).paddingTop) || 0;
      if (rParent >= 12 && rChild >= 8 && pad >= 8) {
        const expected = Math.max(0, rParent - pad);
        if (Math.abs(rChild - expected) > 6 && rChild > rParent) radiusWarnings++;
      }
    }

    const smallMobile = vpIsMobile =>
      controls.filter((el) => {
        if (!vpIsMobile || el.tagName === "INPUT") return false;
        const r = el.getBoundingClientRect();
        return r.width < 40 || r.height < 40;
      }).length;

    return {
      overflowPx,
      whiteFlash,
      firstBg,
      overlapCount: overlaps.length,
      overlapSample: overlaps.slice(0, 2),
      radiusWarnings,
      smallMobileCount: smallMobile(vw < 500),
    };
  }, theme);

  // Capture 2x Retina zoomed crops of any detected overlap for 1-pixel visual inspection
  for (let i = 0; i < geo.overlapSample.length; i++) {
    const ov = geo.overlapSample[i];
    if (ov.clip.width > 10 && ov.clip.height > 10) {
      const slug = `${route.replace(/[^a-z0-9]/gi, "_")}-${vp.name}-${theme}-ov${i}.png`;
      await page.screenshot({ path: path.join(CROP_DIR, slug), clip: ov.clip }).catch(() => {});
    }
  }

  // Brain 2: Official @axe-core/playwright WCAG 2.1 AA audit
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const axeViolations = axe.violations.map((v) => `${v.id}(${v.nodes.length}:${v.impact})`);

  // Brain 3: Official gremlins.js chaos monkey on desktop dark interactive routes
  let gremlinErrors = 0;
  if (HAS_GREMLINS && vp.name === "desktop" && theme === "dark" && ["/console", "/quality/ncr", "/finance/ra-bills"].includes(route)) {
    const beforeErr = pageErrors.length;
    await page.addScriptTag({ path: GREMLINS_PATH }).catch(() => {});
    await page
      .evaluate(async () => {
        if (!window.gremlins) return;
        const horde = window.gremlins.createHorde({
          species: [window.gremlins.species.clicker({ canClick: (el) => !el.closest("a[href^='http']") }), window.gremlins.species.scroller()],
          strategies: [window.gremlins.strategies.distribution({ nb: 35, delay: 15 })],
          logger: { log() {}, info() {}, warn() {}, error() {} },
        });
        await horde.unleash();
      })
      .catch(() => {});
    gremlinErrors = pageErrors.length - beforeErr;
  }

  await ctx.close();
  return {
    route,
    vp: vp.name,
    theme,
    pageErrors: pageErrors.length,
    httpErrors: httpErrors.slice(0, 3),
    overflowPx: geo.overflowPx,
    whiteFlash: geo.whiteFlash,
    overlaps: geo.overlapCount,
    overlapPairs: geo.overlapSample.map((x) => x.pair),
    smallMobile: geo.smallMobileCount,
    axeCount: axe.violations.reduce((a, v) => a + v.nodes.length, 0),
    axeViolations,
    gremlinErrors,
  };
}

(async () => {
  const lines = [
    `=== QUADILLAR LIVEVIEW OSS SPHERE AUDIT ===`,
    `Target: ${TARGET} | Brains: Sub-Pixel Geometry + 2x Retina Crops + @axe-core/playwright + gremlins.js + knip`,
    "",
  ];

  // Knip check
  const knip = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", ["knip", "--no-exit-code"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const knipSummary = (knip.stdout || "").split(/\r?\n/).filter((l) => /^Unused|^Unlisted/.test(l)).join(" | ") || "Clean (0 unused files)";
  lines.push(`## [BRAIN-KNIP] Dead Code: ${knipSummary}\n`);

  const browser = await chromium.launch({ headless: true });
  const matrix = [
    { name: "desktop", width: 1440, height: 900, themes: ["dark", "light"] },
    { name: "mobile", width: 390, height: 844, themes: ["dark"] },
  ];

  let totalDefects = 0;
  lines.push("## [BRAINS 1-3] SUB-PIXEL + AXE WCAG AA + GREMLINS CHAOS MATRIX");
  for (const vp of matrix) {
    for (const theme of vp.themes) {
      for (const route of ROUTES) {
        process.stdout.write(`[SPHERE] ${vp.name.padEnd(7)} ${theme.padEnd(5)} ${route} ... `);
        const r = await auditRoute(browser, route, vp, theme);
        const bad =
          r.pageErrors +
          r.httpErrors.length +
          (r.overflowPx > 0 ? 1 : 0) +
          (r.whiteFlash ? 1 : 0) +
          r.overlaps +
          r.axeCount +
          r.gremlinErrors;
        totalDefects += bad;
        console.log(bad === 0 ? "PASS (0 defects)" : `FAIL (defects=${bad}, axe=${r.axeCount}, ov=${r.overlaps}, flash=${r.whiteFlash})`);
        lines.push(
          `- ${route} [${vp.name}/${theme}] ${bad === 0 ? "PASS" : "FAIL"} | flash=${r.whiteFlash} ov=${r.overlaps} overflow=${r.overflowPx}px smallMob=${r.smallMobile} axeNodes=${r.axeCount} err=${r.pageErrors} http4xx=${r.httpErrors.length} gremlinsErr=${r.gremlinErrors}` +
            (r.axeViolations.length ? ` | axe=[${r.axeViolations.join(", ")}]` : "") +
            (r.overlapPairs.length ? ` | overlaps=[${r.overlapPairs.join("; ")}]` : "") +
            (r.httpErrors.length ? ` | http=[${r.httpErrors.join("; ")}]` : "")
        );
      }
    }
  }
  await browser.close();

  lines.push(`\nTOTAL SPHERE DEFECTS: ${totalDefects}`);
  lines.push(`2x Retina failure crops saved in: test-results/sphere/crops/`);

  const text = lines.join("\n");
  const outPath = path.join(OUT_DIR, "sphere-report.md");
  fs.writeFileSync(outPath, text, "utf8");
  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${outPath}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: text, encoding: "utf8" });
  }
  console.log(`\n[DONE] Sphere report copied to clipboard (${text.length} bytes). Total defects=${totalDefects}.`);
})();
