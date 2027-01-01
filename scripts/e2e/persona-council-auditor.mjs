#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";

const BASE_URL = (process.env.UX_AUDIT_BASE_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const MODEL = process.env.VISION_MODEL || "qwen2.5vl:3b";
const OLLAMA_URL = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/$/, "");
const OUT_DIR = path.join(process.cwd(), "test-results", "persona-council");
fs.mkdirSync(OUT_DIR, { recursive: true });

const PERSONAS = {
  SITE_ENGINEER: {
    title: "Site Engineer (28, dusty phone in 40°C sun, Hinglish)",
    lens: "Wants 1-tap voice/photo logging and big thumb targets. Hates dense text tables, tiny icons, academic jargon, and anything slower than 5 seconds.",
  },
  ARCHITECT: {
    title: "Principal Architect (Minimalist aesthetic, Apple HIG eye)",
    lens: "Obsesses over typography, alignment, breathing room, matte restraint, and 80%+ unobstructed 3D/visual canvas. Hates emoji pills, loud badges, and misaligned toolbars.",
  },
  QS_AUDITOR: {
    title: "QS / Commercial Auditor (Numbers & ₹ cashflow first)",
    lens: "Wants instant variance graphs, burn/retention charts, and unambiguous ₹ hold breakdowns. Calls out walls of text where a visual chart or KPI strip would work 5x better.",
  },
  VC_BUYER: {
    title: "VC / Enterprise Developer Buyer (30-second patience)",
    lens: "Evaluating product craft, AI differentiation (Quadmax AI), and executive polish. Calls out confusing first impressions, buried flagship features, and amateur visual clutter.",
  },
  SKEPTIC_CLIENT: {
    title: "Non-Technical Homeowner / Board Executive (Easily overwhelmed)",
    lens: "Immediately flags 'too much data on screen to focus on' and 'this widget has no use here'. Demands plain visual progress indicators over engineering noise.",
  },
};

const SCREENS = [
  {
    id: "01-sandbox-landing",
    path: "/sandbox",
    vp: { width: 1440, height: 900 },
    personas: ["VC_BUYER", "ARCHITECT", "SKEPTIC_CLIENT"],
  },
  {
    id: "02-sandbox-workspace",
    path: "/sandbox/workspace",
    vp: { width: 1440, height: 900 },
    personas: ["VC_BUYER", "QS_AUDITOR", "SITE_ENGINEER"],
  },
  {
    id: "03-digital-twin-3d",
    path: "/site/digital-twin",
    vp: { width: 1440, height: 900 },
    personas: ["ARCHITECT", "SITE_ENGINEER", "SKEPTIC_CLIENT"],
  },
  {
    id: "04-scan-vs-bim",
    path: "/quality/scan-vs-bim",
    vp: { width: 1440, height: 900 },
    personas: ["ARCHITECT", "QS_AUDITOR", "SITE_ENGINEER"],
  },
  {
    id: "05-ra-bills-finance",
    path: "/finance/ra-bills",
    vp: { width: 1440, height: 900 },
    personas: ["QS_AUDITOR", "SKEPTIC_CLIENT", "VC_BUYER"],
  },
  {
    id: "06-ncr-mobile",
    path: "/quality/ncr",
    vp: { width: 390, height: 844 },
    personas: ["SITE_ENGINEER", "ARCHITECT", "QS_AUDITOR"],
  },
];

async function shrinkForVision(page, rawPngBuffer, maxDim = 896) {
  const b64In = rawPngBuffer.toString("base64");
  return page.evaluate(
    ({ b64, limit }) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, limit / Math.max(img.width, img.height));
          const w = Math.max(28, Math.round((img.width * scale) / 28) * 28);
          const h = Math.max(28, Math.round((img.height * scale) / 28) * 28);
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", 0.82).split(",")[1]);
        };
        img.onerror = () => reject(new Error("Canvas decode failed"));
        img.src = `data:image/png;base64,${b64}`;
      }),
    { b64: b64In, limit: maxDim }
  );
}

async function askPersona(jpegBase64, screen, personaKey) {
  const p = PERSONAS[personaKey];
  const prompt = [
    `ROLEPLAY STRICTLY AS THIS REAL USER: ${p.title}`,
    `YOUR MINDSET: ${p.lens}`,
    `SCREEN: ${screen.path} (${screen.vp.width}x${screen.vp.height}). You are seeing this for the first time with zero code knowledge.`,
    "Speak like a candid real user—not a polite AI. Reply in EXACTLY these 5 short lines:",
    "SCORE: X/10 — <one blunt first-person reaction>",
    "KILL: <exact button/widget/badge/text that has NO use here for you and should be cut or hidden>",
    "VISUALIZE: <exact spot where a graph, sparkline, progress bar, or visual diagram would beat the current text/numbers—or 'None needed'>",
    "FONT_AND_FOCUS: <specific font size/weight/contrast issue or where there is too much data on screen to focus on>",
    "PLACEMENT: <exact misaligned, cramped, buried, or awkwardly placed button/panel and where you expect it>",
  ].join("\n");

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      keep_alive: "10m",
      options: { temperature: 0.35, num_ctx: 8192, num_predict: 260 },
      messages: [{ role: "user", content: prompt, images: [jpegBase64] }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const json = await res.json();
  return String(json?.message?.content || "(empty)").trim();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const lines = [
    `=== MULTI-PERSONA USER-COUNCIL VISUAL AUDIT (model=${MODEL} | target=${BASE_URL}) ===`,
    `Screens: ${SCREENS.length} | Independent Persona Verdicts: ${SCREENS.reduce((a, s) => a + s.personas.length, 0)}`,
    `Screenshots: test-results/persona-council/*.png`,
    "",
  ];

  const summaryRows = [];

  for (const screen of SCREENS) {
    process.stdout.write(`\n[SCREEN] ${screen.id} (${screen.path} @ ${screen.vp.width}x${screen.vp.height}) capturing ... `);
    const ctx = await browser.newContext({ viewport: screen.vp, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}${screen.path}`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1300);

    const imgPath = path.join(OUT_DIR, `${screen.id}.png`);
    const pngBuf = await page.screenshot({ path: imgPath, fullPage: false });
    const jpegB64 = await shrinkForVision(page, pngBuf, 896);
    await ctx.close();
    console.log("ok");

    lines.push(`## ${screen.id} (${screen.path} @ ${screen.vp.width}x${screen.vp.height})`);
    const scores = [];

    for (const pKey of screen.personas) {
      process.stdout.write(`  -> ${pKey.padEnd(15)} ... `);
      try {
        const verdict = await askPersona(jpegB64, screen, pKey);
        const m = verdict.match(/SCORE:\s*(\d+(?:\.\d+)?)\s*\/\s*10/i);
        if (m) scores.push(`${pKey}:${m[1]}`);
        lines.push(`### [${pKey}] ${PERSONAS[pKey].title}`);
        lines.push(verdict);
        lines.push("");
        console.log(m ? `${m[1]}/10` : "done");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lines.push(`### [${pKey}] ERROR: ${msg}\n`);
        console.log("error");
      }
    }
    summaryRows.push(`- ${screen.id}: ${scores.join(" | ") || "n/a"}`);
  }

  await browser.close();

  lines.splice(3, 0, "### Scoreboard Across Personas", ...summaryRows, "");
  const report = lines.join("\n");
  const reportPath = path.join(OUT_DIR, "council-report.md");
  fs.writeFileSync(reportPath, report, "utf8");

  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${reportPath}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: report, encoding: "utf8" });
  }

  console.log(`\n[DONE] Multi-Persona Council report (${report.length} bytes) saved to ${reportPath} and copied to clipboard.`);
  console.log("Click into chat and press Ctrl+V.");
})();
