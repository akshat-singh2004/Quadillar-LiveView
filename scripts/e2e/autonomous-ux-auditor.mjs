#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";

const BASE_URL = (process.env.UX_AUDIT_BASE_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const OUT_DIR = path.join(process.cwd(), "test-results", "ux-audit");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ROUTES = [
  { key: "sandbox", path: "/sandbox", label: "Sandbox Landing" },
  { key: "console", path: "/console", label: "Command Console" },
  { key: "war-room", path: "/executive/war-room", label: "Executive War Room" },
  { key: "digital-twin", path: "/site/digital-twin", label: "3D BIM Digital Twin" },
  { key: "scan-vs-bim", path: "/quality/scan-vs-bim", label: "LiDAR / 3DCP QOS" },
  { key: "ncr", path: "/quality/ncr", label: "NCR Quality Holds" },
  { key: "ra-bills", path: "/finance/ra-bills", label: "RA Bills & TallyPrime" },
  { key: "reconciliation", path: "/materials/reconciliation", label: "Materials Reconciliation" },
  { key: "variations", path: "/contracts/variations", label: "Variations & Claims" },
  { key: "telemetry", path: "/telemetry/live", label: "Live Field Telemetry" },
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

function discoverRoleSwitchers() {
  const grep = spawnSync(
    "git",
    ["grep", "-l", "-E", "SEOR|MEP_ENGINEER|QS_FINANCE|sandbox.*role|switchRole|setRole", "components/", "context/", "lib/sandbox/", "lib/rbac/"],
    { encoding: "utf8" }
  );
  return (grep.stdout || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
}

async function inspectViewport(page, route, vp) {
  const consoleErrors = [];
  const pageErrors = [];
  const onConsole = (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 140));
  };
  const onPageErr = (err) => pageErrors.push((err.message || String(err)).slice(0, 140));

  page.on("console", onConsole);
  page.on("pageerror", onPageErr);

  const url = `${BASE_URL}${route.path}`;
  let httpStatus = 0;
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    httpStatus = resp ? resp.status() : 0;
    await page.waitForLoadState("networkidle", { timeout: 4500 }).catch(() => {});
    await page.waitForTimeout(900);
  } catch (err) {
    page.off("console", onConsole);
    page.off("pageerror", onPageErr);
    return {
      route: route.path,
      viewport: vp.name,
      httpStatus,
      finalPath: page.url(),
      fatal: err instanceof Error ? err.message : String(err),
      issues: [],
      metrics: null,
      topControls: [],
      roleControls: [],
    };
  }

  const shotPath = path.join(OUT_DIR, `${route.key}-${vp.name}.png`);
  await page.screenshot({ path: shotPath, fullPage: false }).catch(() => {});

  const data = await page.evaluate((isMobile) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docOverflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));

    const isVisible = (el) => {
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };

    const parseRgb = (str) => {
      const m = String(str || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!m) return null;
      return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
    };

    const isHighEmphasisBg = (rgb) => {
      if (!rgb || rgb.a < 0.45) return false;
      const max = Math.max(rgb.r, rgb.g, rgb.b);
      const min = Math.min(rgb.r, rgb.g, rgb.b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
      // High saturation accent fill or bright light pill/button on dark matte canvas
      return (sat > 0.35 && max > 110) || lum > 0.78;
    };

    const cleanText = (el) =>
      String(el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 48);

    const interactiveEls = Array.from(
      document.querySelectorAll("button, a[href], [role='button'], [role='tab'], select, input:not([type='hidden'])")
    ).filter(isVisible);

    const aboveFold = [];
    const headerControls = [];
    const primaryCtas = [];
    const smallTargets = [];
    const clippedControls = [];
    const wrappedButtons = [];
    const offscreenControls = [];
    const roleControls = [];

    for (const el of interactiveEls) {
      const r = el.getBoundingClientRect();
      const st = window.getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      const label = cleanText(el) || `<${tag}>`;
      const bg = parseRgb(st.backgroundColor);
      const highEmphasis = (tag === "button" || tag === "a" || el.getAttribute("role") === "button") && isHighEmphasisBg(bg);

      if (/seor|architect|mep|qs|contractor|executive|role|persona|perspective/i.test(label)) {
        roleControls.push(`${label} (${tag}@${Math.round(r.x)},${Math.round(r.y)})`);
      }

      if (r.top < vh && r.bottom > 0) {
        const info = {
          tag,
          label,
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          primary: highEmphasis,
          inHeader: Boolean(el.closest("header, nav")) || r.top < 110,
          bg: st.backgroundColor,
        };
        aboveFold.push(info);
        if (info.inHeader) headerControls.push(info);
        if (highEmphasis && r.width >= 60 && r.height >= 26) primaryCtas.push(info);

        const minH = isMobile ? 42 : 30;
        const minW = isMobile ? 42 : 30;
        if ((r.height < minH || r.width < minW) && tag !== "input") {
          smallTargets.push(`${label} (${info.w}x${info.h})`);
        }
        if (r.right > vw + 2 || r.left < -2) {
          offscreenControls.push(`${label} (x=${info.x}, right=${Math.round(r.right)} vs vw=${vw})`);
        }
        if (el.scrollWidth > el.clientWidth + 3 && st.overflowX !== "visible") {
          clippedControls.push(`${label} (scrollW=${el.scrollWidth} > clientW=${el.clientWidth})`);
        }
        if ((tag === "button" || tag === "a") && r.height > 46 && r.width < 170 && label.length > 6) {
          wrappedButtons.push(`${label} (${info.w}x${info.h})`);
        }
      }
    }

    // Check cramped or overlapping interactive siblings above the fold
    const crowdedPairs = [];
    for (let i = 0; i < aboveFold.length; i++) {
      for (let j = i + 1; j < aboveFold.length; j++) {
        const a = aboveFold[i];
        const b = aboveFold[j];
        const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (yOverlap < 8) continue;
        const xGap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        if (xGap < 4 && xGap > -Math.min(a.w, b.w)) {
          crowdedPairs.push(`"${a.label}" <-> "${b.label}" (gap=${xGap}px)`);
        }
      }
    }

    // Count small pills / badges above fold (visual noise proxy)
    const pillsAboveFold = Array.from(document.querySelectorAll("span, div"))
      .filter((el) => {
        if (el.children.length > 1) return false;
        const st = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const radius = parseFloat(st.borderTopLeftRadius) || 0;
        return r.top >= 0 && r.top < vh && r.height >= 14 && r.height <= 30 && r.width >= 28 && r.width <= 220 && radius >= 10 && st.backgroundColor !== "rgba(0, 0, 0, 0)";
      }).length;

    const h1 = document.querySelector("h1");
    const h1Text = h1 ? cleanText(h1) : "(none)";

    const issues = [];
    if (docOverflowPx > 0) issues.push(`OVERFLOW: horizontal scroll +${docOverflowPx}px`);
    if (offscreenControls.length > 0) issues.push(`OFFSCREEN(${offscreenControls.length}): ${offscreenControls.slice(0, 3).join("; ")}`);
    if (primaryCtas.length > 3) issues.push(`CTA_COMPETITION: ${primaryCtas.length} high-emphasis buttons above fold (${primaryCtas.slice(0, 5).map((c) => c.label).join(", ")})`);
    if (headerControls.length > (isMobile ? 5 : 9)) issues.push(`HEADER_CROWDING: ${headerControls.length} controls in top chrome`);
    if (crowdedPairs.length > 0) issues.push(`CRAMPED_SPACING(${crowdedPairs.length}): ${crowdedPairs.slice(0, 3).join("; ")}`);
    if (clippedControls.length > 0) issues.push(`TEXT_CLIPPED(${clippedControls.length}): ${clippedControls.slice(0, 3).join("; ")}`);
    if (wrappedButtons.length > 0) issues.push(`MULTILINE_BTN(${wrappedButtons.length}): ${wrappedButtons.slice(0, 3).join("; ")}`);
    if (smallTargets.length > 0) issues.push(`SMALL_TARGETS(${smallTargets.length}, <${isMobile ? 42 : 30}px): ${smallTargets.slice(0, 4).join("; ")}`);
    if (pillsAboveFold > 12) issues.push(`BADGE_CLUTTER: ${pillsAboveFold} pills/badges above fold`);
    if (aboveFold.length > (isMobile ? 16 : 28)) issues.push(`HIGH_DENSITY: ${aboveFold.length} interactive controls above fold`);

    const topControls = aboveFold
      .filter((c) => c.tag === "button" || c.tag === "a" || c.primary)
      .slice(0, 12)
      .map((c) => `${c.primary ? "[PRIMARY]" : "[sec]"} "${c.label}" @(${c.x},${c.y} ${c.w}x${c.h})`);

    return {
      h1Text,
      metrics: {
        docOverflowPx,
        aboveFoldInteractive: aboveFold.length,
        headerControls: headerControls.length,
        primaryCtas: primaryCtas.length,
        pillsAboveFold,
      },
      issues,
      topControls,
      roleControls: Array.from(new Set(roleControls)).slice(0, 8),
    };
  }, vp.name === "mobile");

  page.off("console", onConsole);
  page.off("pageerror", onPageErr);

  if (pageErrors.length > 0) data.issues.unshift(`PAGE_ERROR(${pageErrors.length}): ${pageErrors[0]}`);
  if (consoleErrors.length > 0) data.issues.push(`CONSOLE_ERR(${consoleErrors.length}): ${consoleErrors[0]}`);

  return {
    route: route.path,
    label: route.label,
    viewport: vp.name,
    httpStatus,
    finalPath: new URL(page.url()).pathname,
    ...data,
  };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.name === "mobile" ? 2 : 1,
    });
    const page = await context.newPage();

    for (const route of ROUTES) {
      process.stdout.write(`[AUDIT] ${vp.name.padEnd(7)} ${route.path} ... `);
      const res = await inspectViewport(page, route, vp);
      results.push(res);
      console.log(`${res.issues.length} findings (HTTP ${res.httpStatus}, landed=${res.finalPath})`);
    }
    await context.close();
  }

  await browser.close();

  const roleFiles = discoverRoleSwitchers();
  const lines = [
    `=== QUADILLAR LIVEVIEW AUTONOMOUS UI/UX AUDIT (${BASE_URL}) ===`,
    `Routes crawled: ${ROUTES.length} | Viewports: desktop (1440x900), mobile (390x844)`,
    `Screenshots saved in: test-results/ux-audit/*.png`,
    `Role/Perspective codebase anchors: ${roleFiles.join(", ") || "(none found)"}`,
    "",
  ];

  for (const r of results) {
    const m = r.metrics
      ? `interactive=${r.metrics.aboveFoldInteractive} header=${r.metrics.headerControls} primaryCTAs=${r.metrics.primaryCtas} pills=${r.metrics.pillsAboveFold} overflow=${r.metrics.docOverflowPx}px`
      : `FATAL=${r.fatal}`;
    lines.push(`## ${r.route} [${r.viewport.toUpperCase()}] -> landed:${r.finalPath} | H1:"${r.h1Text || ""}" | ${m}`);
    if (r.issues.length === 0) {
      lines.push(`  - [CLEAN] No automated layout/density/CTA issues flagged.`);
    } else {
      for (const issue of r.issues) lines.push(`  - ${issue}`);
    }
    if (r.roleControls && r.roleControls.length > 0) {
      lines.push(`  - Role controls detected: ${r.roleControls.join(" | ")}`);
    }
    if (r.viewport === "desktop" && r.topControls && r.topControls.length > 0) {
      lines.push(`  - Above-fold controls: ${r.topControls.join(" ; ")}`);
    }
    lines.push("");
  }

  const report = lines.join("\n");
  const reportPath = path.join(OUT_DIR, "report.md");
  fs.writeFileSync(reportPath, report, "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(results, null, 2), "utf8");

  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${reportPath}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: report, encoding: "utf8" });
  }

  console.log(`\n[DONE] Autonomous UX audit complete (${report.length} bytes).`);
  console.log(`Report saved to ${reportPath} and copied to clipboard — press Ctrl+V in chat.`);
})();
