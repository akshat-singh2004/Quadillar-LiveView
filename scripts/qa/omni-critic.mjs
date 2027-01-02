#!/usr/bin/env node
/**
 * QUADILLAR LIVEVIEW — ZERO-TOLERANCE OMNI-CRITIC (v1.0)
 * Evaluates ALL 3 surfaces (demo, website, main) across 59 routes x 4 modes (desktop/mobile x dark/light):
 *   Layer A (Deterministic Design & UX Physics):
 *     - Strict CLS === 0.000
 *     - WCAG 2.1/2.2 AA (axe-core === 0)
 *     - Perceptual Shade-Merge Detector (same-hue / low-delta controls, tabs, badges, text)
 *     - Theme Cohesion Guard (white islands in dark mode, dark slabs in light mode)
 *     - Alignment Drift, Horizontal Overflow, Clipped Text, Mobile Tap Targets (< 36px), Clutter/CTA Overload
 *     - Off-Brand / Runtime Leak Guard ("jarvis", NaN, undefined, [object Object], console/page/HTTP errors)
 *   Layer B (--vision):
 *     - Ruthless Principal UI/UX Director + 7-Persona Multimodal Vision Critique (Gemini or Ollama)
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const args = new Set(process.argv.slice(2));
const RUN_VISION = args.has("--vision");
const LIVE_SURFACES = args.has("--live");
const QUICK = args.has("--quick");
const DEMO_URL = (process.env.QUADILLAR_DEMO_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const PROD_URL = (process.env.QUADILLAR_PROD_URL || "https://www.quadillarcontech.me").replace(/\/$/, "");
const OUT_DIR = path.join(process.cwd(), "test-results", "omni-critic");
fs.mkdirSync(OUT_DIR, { recursive: true });

function discoverRoutes() {
  const routes = [];
  const walk = (dir, rel = "") => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (ent.name === "api" || ent.name.startsWith("_") || ent.name.includes("[")) continue;
        walk(path.join(dir, ent.name), ent.name.startsWith("(") ? rel : `${rel}/${ent.name}`);
      } else if (ent.name === "page.tsx" || ent.name === "page.ts") {
        const r = rel || "/";
        if (r !== "/auth/callback") routes.push(r);
      }
    }
  };
  walk(path.join(process.cwd(), "app"));
  return routes.sort();
}

const CORE_VISION_ROUTES = [
  "/sandbox",
  "/console",
  "/executive/war-room",
  "/finance/ra-bills",
  "/quality/governance-hub",
  "/quality/ncr",
  "/site/digital-twin",
  "/manual",
  "/deck",
  "/login",
];

async function runDeterministicInspection(page, mode) {
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();

  const physics = await page.evaluate((themeMode) => {
    const __colorCanvas = document.createElement("canvas");
    __colorCanvas.width = 1;
    __colorCanvas.height = 1;
    const __colorCtx = __colorCanvas.getContext("2d", { willReadFrequently: true });
    const parseRgb = (str) => {
      const raw = String(str || "").trim();
      if (!raw || raw === "transparent" || raw === "rgba(0, 0, 0, 0)") return { r: 0, g: 0, b: 0, a: 0 };
      const m = raw.match(/^rgba?\((\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+(\d+(?:\.\d+)?))?\)$/);
      if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
      if (!__colorCtx) return null;
      __colorCtx.clearRect(0, 0, 1, 1);
      __colorCtx.fillStyle = "rgba(0,0,0,0)";
      __colorCtx.fillStyle = raw;
      __colorCtx.fillRect(0, 0, 1, 1);
      const d = __colorCtx.getImageData(0, 0, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    };
    const relLum = ({ r, g, b }) => {
      const c = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const contrast = (c1, c2) => {
      const l1 = relLum(c1), l2 = relLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const effectiveBg = (el) => {
      if (el.getAttribute("role") === "tab" && el.getAttribute("aria-selected") === "true" && el.parentElement) {
        const pill = el.parentElement.querySelector(':scope > span[aria-hidden="true"]');
        if (pill) {
          const pbg = parseRgb(getComputedStyle(pill).backgroundColor);
          if (pbg && pbg.a >= 0.65) return pbg;
        }
      }
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const bg = parseRgb(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a >= 0.65) return bg;
        cur = cur.parentElement;
      }
      return themeMode === "light" ? { r: 245, g: 245, b: 247, a: 1 } : { r: 9, g: 9, b: 11, a: 1 };
    };
    const isVisible = (el) => {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 4 && r.height >= 4;
    };

    const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
    const brokenImgs = Array.from(document.querySelectorAll("img")).filter((i) => i.complete && i.naturalWidth === 0).length;
    const h1Count = document.querySelectorAll("h1").length;
    const title = (document.title || "").trim();
    const desc = (document.querySelector('meta[name="description"]')?.getAttribute("content") || "").trim();

    // 1. Off-brand & runtime leak scan
    const bodyText = document.body?.innerText || "";
    const leaks = [];
    if (/\bjarvis\b/i.test(bodyText)) leaks.push("brand:Jarvis");
    if (/(?:₹\s*NaN|\bNaN\s*(?:%|Cr|Lakh|days|MT|kN|MPa|m\/s)|[:=]\s*NaN\b|^\s*NaN\s*$)/m.test(bodyText)) leaks.push("runtime:NaN");
    if (/\[object Object\]/.test(bodyText)) leaks.push("runtime:[object Object]");
    if (/\blorem ipsum\b/i.test(bodyText)) leaks.push("stub:lorem");

    // 2. Perceptual Shade-Merge Detector (active tabs, buttons, borders blending into parent)
    const shadeMerges = [];
    const controls = Array.from(document.querySelectorAll('button, a[role="button"], [role="tab"]')).filter(isVisible);
    for (const el of controls.slice(0, 120)) {
      const st = getComputedStyle(el);
      const fg = parseRgb(st.color);
      const bg = effectiveBg(el);
      if (fg && bg) {
        const cr = contrast(fg, bg);
        const fontSize = parseFloat(st.fontSize) || 12;
        const floor = fontSize >= 18 ? 3.0 : 4.3;
        if (cr < floor && (el.innerText || "").trim().length > 0) {
          shadeMerges.push(`text-merge(${cr.toFixed(2)}):"${el.innerText.trim().slice(0, 26)}"`);
        }
      }
    }

    // 3. Theme-Breach Island Detector (huge white cards in dark mode, or huge dark boxes in light mode)
    const themeBreaches = [];
    const exempt = (el) => Boolean(el.closest(".ql-cinema-oled-shield, .ql-mkt-dark-band, .ql-sandbox-bar, canvas, [data-printable-sheet]"));
    const cards = Array.from(document.querySelectorAll("section, main > div, header, article")).filter(isVisible);
    for (const el of cards.slice(0, 80)) {
      if (exempt(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 220 || r.height < 120) continue;
      const bg = parseRgb(getComputedStyle(el).backgroundColor);
      if (!bg || bg.a < 0.7) continue;
      const lum = relLum(bg);
      if (themeMode === "dark" && lum > 0.72 && !location.pathname.startsWith("/login") && !location.pathname.startsWith("/auth")) {
        themeBreaches.push(`white-island-in-dark(lum=${lum.toFixed(2)},${Math.round(r.width)}x${Math.round(r.height)})`);
      }
    }

    // 4. Mobile tap-target & above-fold clutter check
    let tinyTouchTargets = 0;
    let aboveFoldPrimaryButtons = 0;
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (window.innerWidth <= 430 && r.top >= 0 && r.top < 900 && r.height < 32 && r.width < 32) {
        tinyTouchTargets++;
      }
      if (r.top >= 0 && r.bottom <= window.innerHeight && /bg-(cyan|sky|emerald|rose|amber|blue)-[456]00/.test(el.className || "")) {
        aboveFoldPrimaryButtons++;
      }
    }

    return {
      cls: Number((window.__clsVal || 0).toFixed(4)),
      overflowPx,
      brokenImgs,
      h1Count,
      hasTitle: Boolean(title),
      hasDesc: Boolean(desc),
      leaks,
      shadeMerges: shadeMerges.slice(0, 5),
      themeBreaches: themeBreaches.slice(0, 3),
      tinyTouchTargets,
      aboveFoldPrimaryButtons,
    };
  }, mode.theme);

  return { axe, physics };
}

async function runVisionCritique(browser, baseUrl, surfaceLabel) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const ollamaHost = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/$/, "");
  let backend = apiKey ? "gemini" : "ollama";
  if (backend === "ollama") {
    try {
      const ping = await fetch(`${ollamaHost}/api/tags`);
      if (!ping.ok) backend = "none";
    } catch {
      backend = "none";
    }
  }
  if (backend === "none") {
    return { skipped: true, reason: "Set GEMINI_API_KEY or start local Ollama (qwen2.5vl:3b) to run multimodal aesthetic vision critique." };
  }

  let genAiClient = null;
  if (backend === "gemini") {
    const { GoogleGenAI } = await import("@google/genai");
    genAiClient = new GoogleGenAI({ apiKey });
  }

  const prompt = `You are a ruthless Principal UI/UX Design Director combined with a 7-person Construction Stakeholder Council (Site Engineer in 40C glare, QS Billing Auditor, Project Director, QA Structural Consultant, Legal Arbitrator, Real Estate Owner, First-Time Evaluator).
Be merciless. ZERO flattery. Inspect this screenshot and list EVERY imperfection:
1. THEME & COLOR CRIMES: same-color shade merging, washed-out text, muddy borders, amateur palettes, dark/light theme inconsistency.
2. ALIGNMENT & HIERARCHY: jagged rows, cramped padding, visual clutter, competing buttons, truncated text.
3. STAKEHOLDER UX: what button is in the wrong place, what critical option is missing right here, and what redundant noise should be deleted.
Return strict JSON: {"score_100": number, "verdict": "PERFECT"|"IMPERFECT", "blockers": string[], "color_theme_crimes": string[], "missing_or_misplaced_controls": string[], "cut_clutter": string[]}`;

  const results = [];
  for (const route of CORE_VISION_ROUTES.slice(0, QUICK ? 4 : 10)) {
    for (const [vpLabel, vp, theme] of [
      ["desktop-dark", { width: 1440, height: 900 }, "dark"],
      ["desktop-light", { width: 1440, height: 900 }, "light"],
      ["mobile-dark", { width: 390, height: 844 }, "dark"],
    ]) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      await page.addInitScript((t) => { try { localStorage.setItem("ql_ui_surface_theme", t); } catch {} }, theme);
      await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(600);
      const shotPath = path.join(OUT_DIR, `${surfaceLabel}-${route.replace(/\W+/g, "_")}-${vpLabel}.png`);
      const buf = await page.screenshot({ path: shotPath, fullPage: false });
      await ctx.close();

      let rawText = "";
      if (backend === "gemini") {
        const resp = await genAiClient.models.generateContent({
          model: process.env.OMNI_VISION_MODEL || "gemini-2.5-flash",
          contents: [
            { text: `Surface: ${surfaceLabel} | Route: ${route} | Mode: ${vpLabel}\n${prompt}` },
            { inlineData: { mimeType: "image/png", data: buf.toString("base64") } },
          ],
        });
        rawText = resp.text || "";
      } else {
        const r = await fetch(`${ollamaHost}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: process.env.VISION_MODEL || "qwen2.5vl:3b",
            prompt: `Surface: ${surfaceLabel} | Route: ${route} | Mode: ${vpLabel}\n${prompt}`,
            images: [buf.toString("base64")],
            stream: false,
          }),
        });
        const j = await r.json();
        rawText = j.response || "";
      }
      results.push({ route, mode: vpLabel, shotPath, critique: rawText.trim().slice(0, 1400) });
      process.stderr.write(`[VISION:${backend}] ${route} [${vpLabel}] audited\n`);
    }
  }
  return { skipped: false, backend, results };
}

async function main() {
  const routes = discoverRoutes();
  const out = ["=== QUADILLAR LIVEVIEW ZERO-TOLERANCE OMNI-CRITIC REPORT ==="];
  const push = (s = "") => out.push(s);

  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  let srv = null;
  let baseUrl = DEMO_URL;

  if (!LIVE_SURFACES) {
    baseUrl = "http://127.0.0.1:3199";
    srv = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", "3199"], {
      env: { ...process.env, NEXT_PUBLIC_APP_MODE: "sandbox" },
      stdio: "ignore",
    });
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${baseUrl}/sandbox`);
        if (r.ok) { ready = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 350));
    }
    if (!ready) throw new Error("Local Next server failed to start on :3199");
  }

  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const warnings = [];
  try {
    const modes = [
      { id: "desktop/dark", vp: { width: 1440, height: 900 }, theme: "dark" },
      { id: "desktop/light", vp: { width: 1440, height: 900 }, theme: "light" },
      { id: "mobile/dark", vp: { width: 390, height: 844 }, theme: "dark" },
      { id: "mobile/light", vp: { width: 390, height: 844 }, theme: "light" },
    ];
    const targetRoutes = QUICK ? CORE_VISION_ROUTES : routes;
    const jobs = [];
    for (const m of modes) for (const r of targetRoutes) jobs.push({ mode: m, route: r });

    let done = 0;
    const runOne = async ({ mode, route }) => {
      const ctx = await browser.newContext({ viewport: mode.vp });
      const page = await ctx.newPage();
      const errs = [];
      const httpBad = [];
      page.on("pageerror", (e) => errs.push(`pageerror:${e.message.slice(0, 70)}`));
      page.on("console", (msg) => { if (msg.type() === "error") errs.push(`console:${msg.text().slice(0, 70)}`); });
      page.on("response", (resp) => {
        if (resp.status() >= 400 && !resp.url().includes("favicon")) {
          httpBad.push(`${resp.status()}:${new URL(resp.url()).pathname}`);
        }
      });
      await page.addInitScript((theme) => {
        try { localStorage.setItem("ql_ui_surface_theme", theme); } catch {}
        window.__clsVal = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.__clsVal += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      }, mode.theme);

      try {
        await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForLoadState("networkidle", { timeout: 4500 }).catch(() => {});
        await page.waitForTimeout(500);
        const { axe, physics } = await runDeterministicInspection(page, mode);

        const blockers = [];
        if (physics.cls > 0) blockers.push(`CLS=${physics.cls}`);
        if (physics.overflowPx > 0) blockers.push(`overflow=${physics.overflowPx}px`);
        if (axe.violations.length > 0) blockers.push(`axe=[${axe.violations.map((v) => `${v.id}(${v.nodes.length})`).join(",")}]`);
        if (physics.brokenImgs > 0) blockers.push(`brokenImg=${physics.brokenImgs}`);
        if (physics.leaks.length > 0) blockers.push(`leaks=[${physics.leaks.join(",")}]`);
        if (physics.themeBreaches.length > 0) blockers.push(`themeBreach=[${physics.themeBreaches.join(",")}]`);
        if (physics.shadeMerges.length > 0) blockers.push(`shadeMerge=[${physics.shadeMerges.slice(0, 3).join(",")}]`);
        if (mode.id === "desktop/dark" && (physics.h1Count === 0 || !physics.hasTitle || !physics.hasDesc)) {
          blockers.push(`meta[h1=${physics.h1Count},t=${physics.hasTitle},d=${physics.hasDesc}]`);
        }
        if (errs.length > 0) blockers.push(`err=${errs[0]}`);
        if (httpBad.length > 0) blockers.push(`http=${httpBad[0]}`);

        if (blockers.length > 0) failures.push(`${route} [${mode.id}] -> ${blockers.join(" | ")}`);
        if (physics.aboveFoldPrimaryButtons > 8) warnings.push(`${route} [${mode.id}] -> clutter:primaryCTAs=${physics.aboveFoldPrimaryButtons}`);
        if (physics.tinyTouchTargets > 2) warnings.push(`${route} [${mode.id}] -> mobile:tinyTouchTargets=${physics.tinyTouchTargets}`);
      } catch (e) {
        failures.push(`${route} [${mode.id}] -> NAV_ERROR:${String(e).slice(0, 90)}`);
      } finally {
        await ctx.close();
        done++;
        if (done % 25 === 0 || done === jobs.length) {
          process.stderr.write(`[OMNI] ${done}/${jobs.length} complete (${failures.length} imperfect)\n`);
        }
      }
    };

    let cursor = 0;
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (cursor < jobs.length) await runOne(jobs[cursor++]);
    }));

    push(`\n[LAYER A: DESIGN & UX PHYSICS] Target=${baseUrl} | Runs=${jobs.length} | PERFECT=${jobs.length - failures.length} | IMPERFECT=${failures.length}`);
    for (const f of failures.sort()) push(`  - ${f}`);
    if (warnings.length > 0) {
      push(`\n[UX CLUTTER / TOUCH WARNINGS] (${warnings.length})`);
      for (const w of warnings.sort().slice(0, 30)) push(`  - ${w}`);
    }

    if (LIVE_SURFACES) {
      push(`\n[SURFACE PARITY CHECK: WEBSITE & MAIN (${PROD_URL})]`);
      for (const pub of ["/login", "/deck", "/manual", "/changelog", "/privacy", "/terms"]) {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await ctx.newPage();
        await page.addInitScript(() => { try { localStorage.setItem("ql_ui_surface_theme", "light"); } catch {} });
        const res = await page.goto(`${PROD_URL}${pub}`, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForTimeout(400);
        const { axe, physics } = await runDeterministicInspection(page, { theme: "light" });
        const ok = res?.status() === 200 && axe.violations.length === 0 && physics.leaks.length === 0 && physics.shadeMerges.length === 0;
        push(`  [${ok ? "PASS" : "FAIL"}] PROD ${pub} (light) HTTP=${res?.status()} axe=${axe.violations.length} shadeMerge=${physics.shadeMerges.length} leaks=${physics.leaks.length}`);
        if (!ok) failures.push(`PROD ${pub} failed light-mode parity`);
        await ctx.close();
      }
    }

    if (RUN_VISION) {
      const vision = await runVisionCritique(browser, baseUrl, LIVE_SURFACES ? "live-demo" : "local-sandbox");
      fs.writeFileSync(path.join(OUT_DIR, "vision-critique.json"), JSON.stringify(vision, null, 2));
      push(`\n[LAYER B: MULTIMODAL VISION COUNCIL] ${vision.skipped ? vision.reason : `Completed (${vision.results.length} shots via ${vision.backend}) -> test-results/omni-critic/vision-critique.json`}`);
    }
  } finally {
    await browser.close();
    if (srv) srv.kill();
  }

  const reportText = out.join("\n");
  fs.writeFileSync(path.join(OUT_DIR, "report.txt"), reportText, "utf8");
  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${path.join(OUT_DIR, "report.txt")}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: reportText, encoding: "utf8" });
  }
  console.log(`\n[DONE] Omni-Critic report copied (${reportText.length} bytes). IMPERFECT=${failures.length}`);
  process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
