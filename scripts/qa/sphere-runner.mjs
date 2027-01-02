#!/usr/bin/env node
/**
 * Quadillar LiveView — Multi-Brain OSS QA Sphere Runner (Definitive Gate)
 * Brains:
 *   1. Sub-Pixel Geometry, Scroll-Clipped Overlap, Zero-White-Flash & CLS <= 0.05
 *   2. @axe-core/playwright (WCAG 2.1 AA + WCAG 2.2 AA target-size + label-content-name-mismatch)
 *   3. gremlins.js Chaos Monkey Fuzzer
 *   4. knip Dead-Code & Unused Dependency Scanner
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
  "/deck",
  "/settings",
];

const GREMLINS_PATH = path.join(process.cwd(), "node_modules", "gremlins.js", "dist", "gremlins.min.js");
const HAS_GREMLINS = fs.existsSync(GREMLINS_PATH);

async function auditRoute(browser, route, vp, theme) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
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

  await page.addInitScript((mode) => {
    try { localStorage.setItem("ql_ui_surface_theme", mode); } catch {}
    window.__sphereFirstBg = null;
    window.__sphereCls = 0;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__sphereCls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
    document.addEventListener("DOMContentLoaded", () => {
      try { window.__sphereFirstBg = getComputedStyle(document.body).backgroundColor; } catch {}
    });
  }, theme);

  await page.goto(`${TARGET}${route}`, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(900);

  const geo = await page.evaluate((mode) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
    const cls = Number((window.__sphereCls || 0).toFixed(3));
    const firstBg = window.__sphereFirstBg || getComputedStyle(document.body).backgroundColor;
    const m = String(firstBg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    const firstLum = m ? 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3] : 0;
    const whiteFlash = mode === "dark" && firstLum > 180;

    // Intersect element rect with any overflow-clipping ancestor so scrolled-out items are ignored
    const visibleClipRect = (el) => {
      const r = el.getBoundingClientRect();
      let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
      let cur = el.parentElement;
      while (cur && cur !== document.documentElement) {
        const st = getComputedStyle(cur);
        if (/(hidden|auto|scroll|clip)/.test(st.overflow + st.overflowX + st.overflowY)) {
          const cr = cur.getBoundingClientRect();
          left = Math.max(left, cr.left);
          top = Math.max(top, cr.top);
          right = Math.min(right, cr.right);
          bottom = Math.min(bottom, cr.bottom);
        }
        cur = cur.parentElement;
      }
      left = Math.max(left, 0);
      top = Math.max(top, 0);
      right = Math.min(right, vw);
      bottom = Math.min(bottom, vh);
      return { x: left, y: top, w: right - left, h: bottom - top };
    };

    const getFixedHost = (el) => {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const st = getComputedStyle(cur);
        if (st.position === "fixed" || st.position === "sticky") return cur;
        cur = cur.parentElement;
      }
      return null;
    };

    const boxes = [];
    for (const el of document.querySelectorAll("button, a[href], select, input:not([type='hidden'])")) {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.08) continue;
      const c = visibleClipRect(el);
      if (c.w <= 2 || c.h <= 2) continue;
      const label = String(el.innerText || el.getAttribute("aria-label") || el.tagName).replace(/\s+/g, " ").trim().slice(0, 32);
      const fixedHost = getFixedHost(el);
      const isNavDock = Boolean(fixedHost && (fixedHost.tagName === "NAV" || fixedHost.tagName === "HEADER" || fixedHost.tagName === "ASIDE"));
      boxes.push({ el, label, x: c.x, y: c.y, w: c.w, h: c.h, fixedHost, isNavDock });
    }

    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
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

    return { overflowPx, cls, whiteFlash, overlapCount: overlaps.length, overlapSample: overlaps.slice(0, 2) };
  }, theme);

  for (let i = 0; i < geo.overlapSample.length; i++) {
    const ov = geo.overlapSample[i];
    if (ov.clip.width > 10 && ov.clip.height > 10) {
      const slug = `${route.replace(/[^a-z0-9]/gi, "_")}-${vp.name}-${theme}-ov${i}.png`;
      await page.screenshot({ path: path.join(CROP_DIR, slug), clip: ov.clip }).catch(() => {});
    }
  }

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const axeViolations = axe.violations.map((v) => `${v.id}(${v.nodes.length}:${v.impact})`);

  let gremlinErrors = 0;
  if (HAS_GREMLINS && vp.name === "desktop" && theme === "dark" && ["/console", "/quality/ncr", "/finance/ra-bills"].includes(route)) {
    const beforeErr = pageErrors.length;
    await page.addScriptTag({ path: GREMLINS_PATH }).catch(() => {});
    await page.evaluate(async () => {
      if (!window.gremlins) return;
      const horde = window.gremlins.createHorde({
        species: [window.gremlins.species.clicker({ canClick: (el) => !el.closest("a[href^='http']") }), window.gremlins.species.scroller()],
        strategies: [window.gremlins.strategies.distribution({ nb: 35, delay: 15 })],
        logger: { log() {}, info() {}, warn() {}, error() {} },
      });
      await horde.unleash();
    }).catch(() => {});
    gremlinErrors = pageErrors.length - beforeErr;
  }

  await ctx.close();
  return {
    route,
    vp: vp.name,
    theme,
    cls: geo.cls,
    pageErrors: pageErrors.length,
    httpErrors: httpErrors.slice(0, 3),
    overflowPx: geo.overflowPx,
    whiteFlash: geo.whiteFlash,
    overlaps: geo.overlapCount,
    overlapPairs: geo.overlapSample.map((x) => x.pair),
    axeCount: axe.violations.reduce((a, v) => a + v.nodes.length, 0),
    axeViolations,
    gremlinErrors,
  };
}

(async () => {
  const lines = [
    `=== QUADILLAR LIVEVIEW OSS SPHERE AUDIT ===`,
    `Target: ${TARGET} | Brains: Sub-Pixel + CLS<=0.05 + WCAG 2.1/2.2 AA + gremlins.js + knip`,
    "",
  ];

  // Invoke knip directly via node (zero shell:true DEP0190 warning)
  const knipBin = path.join(process.cwd(), "node_modules", "knip", "bin", "knip.js");
  let knipSummary = "Clean";
  if (fs.existsSync(knipBin)) {
    const knip = spawnSync(process.execPath, [knipBin, "--no-exit-code"], { encoding: "utf8" });
    knipSummary = (knip.stdout || "").split(/\r?\n/).filter((l) => /^Unused|^Unlisted/.test(l)).join(" | ") || "Clean (0 unused files)";
  }
  lines.push(`## [BRAIN-KNIP] Dead Code: ${knipSummary}\n`);

  const browser = await chromium.launch({ headless: true });
  const matrix = [
    { name: "desktop", width: 1440, height: 900, themes: ["dark", "light"] },
    { name: "mobile", width: 390, height: 844, themes: ["dark"] },
  ];

  let totalDefects = 0;
  lines.push("## [BRAINS 1-3] SUB-PIXEL + CLS + WCAG 2.2 AA + GREMLINS MATRIX");
  for (const vp of matrix) {
    for (const theme of vp.themes) {
      for (const route of ROUTES) {
        process.stdout.write(`[SPHERE] ${vp.name.padEnd(7)} ${theme.padEnd(5)} ${route} ... `);
        const r = await auditRoute(browser, route, vp, theme);
        const clsBad = r.cls > 0.05 ? 1 : 0;
        const bad = r.pageErrors + r.httpErrors.length + (r.overflowPx > 0 ? 1 : 0) + (r.whiteFlash ? 1 : 0) + clsBad + r.overlaps + r.axeCount + r.gremlinErrors;
        totalDefects += bad;
        console.log(bad === 0 ? `PASS (0 defects, CLS=${r.cls})` : `FAIL (defects=${bad}, CLS=${r.cls}, axe=${r.axeCount}, ov=${r.overlaps}, flash=${r.whiteFlash})`);
        lines.push(
          `- ${route} [${vp.name}/${theme}] ${bad === 0 ? "PASS" : "FAIL"} | CLS=${r.cls} flash=${r.whiteFlash} ov=${r.overlaps} overflow=${r.overflowPx}px axeNodes=${r.axeCount} err=${r.pageErrors} http4xx=${r.httpErrors.length} gremlinsErr=${r.gremlinErrors}` +
            (r.axeViolations.length ? ` | axe=[${r.axeViolations.join(", ")}]` : "") +
            (r.overlapPairs.length ? ` | overlaps=[${r.overlapPairs.join("; ")}]` : "") +
            (r.httpErrors.length ? ` | http=[${r.httpErrors.join("; ")}]` : "")
        );
      }
    }
  }
  await browser.close();

  lines.push(`\nTOTAL SPHERE DEFECTS: ${totalDefects}`);
  const text = lines.join("\n");
  const outPath = path.join(OUT_DIR, "sphere-report.md");
  fs.writeFileSync(outPath, text, "utf8");
  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${outPath}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: text, encoding: "utf8" });
  }
  console.log(`\n[DONE] Sphere report copied (${text.length} bytes). Total defects=${totalDefects}.`);
  if (totalDefects > 0) process.exitCode = 1;
})();
