#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";

const BASE_URL = (process.env.UX_AUDIT_BASE_URL || "https://demo.quadillarcontech.me").replace(/\/$/, "");
const MODEL = process.env.VISION_MODEL || "qwen2.5vl:3b";
const OLLAMA_URL = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/$/, "");
const OUT_DIR = path.join(process.cwd(), "test-results", "visual-critic");
fs.mkdirSync(OUT_DIR, { recursive: true });

const SHOTS = [
  {
    id: "01-sandbox-hero-desktop",
    path: "/sandbox",
    vp: { width: 1440, height: 900 },
    focus: "Landing hero, top navigation hierarchy, visual clutter, and whether an interactive Quadmax AI preview is visibly discoverable.",
  },
  {
    id: "02-sandbox-cinema-stage",
    path: "/sandbox/workspace",
    vp: { width: 1440, height: 900 },
    scrollToSelector: "[data-hybrid-cinema-video='true'], canvas",
    focus: "3D HQ model vs HQ video framing, alignment/sync visual quality, control bar placement, and caption/HUD readability.",
  },
  {
    id: "03-sandbox-workspace-top",
    path: "/sandbox/workspace",
    vp: { width: 1440, height: 900 },
    focus: "Role workspace layout, Quadmax AI rail placement, card spacing, and CTA hierarchy.",
  },
  {
    id: "04-digital-twin-desktop",
    path: "/site/digital-twin",
    vp: { width: 1440, height: 900 },
    focus: "3D viewport breathing room, toolbar overcrowding, overlapping buttons/inputs, and panel balance.",
  },
  {
    id: "05-scan-vs-bim-desktop",
    path: "/quality/scan-vs-bim",
    vp: { width: 1440, height: 900 },
    focus: "Header button wrapping, emoji/color noise, visual consistency, and primary vs secondary button hierarchy.",
  },
  {
    id: "06-ncr-mobile",
    path: "/quality/ncr",
    vp: { width: 390, height: 844 },
    focus: "Mobile ergonomics: top bar crowding, bottom dock overlapping form controls, tap target sizes, and readability.",
  },
];

async function shrinkForVision(page, rawPngBuffer, maxDim = 896) {
  const b64In = rawPngBuffer.toString("base64");
  const resizedB64 = await page.evaluate(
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
          const dataUrl = c.toDataURL("image/jpeg", 0.82);
          resolve(dataUrl.split(",")[1]);
        };
        img.onerror = () => reject(new Error("Canvas image decode failed"));
        img.src = `data:image/png;base64,${b64}`;
      }),
    { b64: b64In, limit: maxDim }
  );
  return resizedB64;
}

async function critiqueImage(jpegBase64, shot) {
  const prompt = [
    "You are an independent, blunt Principal Product Designer (Apple HIG matte minimalist standard) and Construction Tech buyer.",
    "You have NEVER seen the source code. Critique ONLY what is visibly rendered in this screenshot.",
    `Screen: ${shot.id} (${shot.path}, ${shot.vp.width}x${shot.vp.height})`,
    `Focus: ${shot.focus}`,
    "Return strictly 4 concise bullet points:",
    "- Visual Rating (1-10) & first-impression polish.",
    "- Exact misaligned, overlapping, clipped, wrapped, or cramped buttons/elements visible.",
    "- Hierarchy/clutter issues (competing CTAs, loud badges, weak spacing, missing expected controls).",
    "- Single highest-impact ergonomic redesign for this screen.",
    "Be specific about screen locations (top-left, bottom-right, header, sidebar). No fluff.",
  ].join("\n");

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      options: { temperature: 0.2, num_ctx: 8192 },
      messages: [{ role: "user", content: prompt, images: [jpegBase64] }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama ${res.status}: ${(await res.text()).slice(0, 220)}`);
  }
  const json = await res.json();
  return String(json?.message?.content || "(empty response)").trim();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const lines = [
    `=== INDEPENDENT BLIND VISUAL CRITIC REPORT (model=${MODEL} | target=${BASE_URL}) ===`,
    `Screenshots saved in: test-results/visual-critic/`,
    "",
  ];

  for (const shot of SHOTS) {
    process.stdout.write(`[CAPTURE] ${shot.id} (${shot.vp.width}x${shot.vp.height}) ... `);
    const ctx = await browser.newContext({
      viewport: shot.vp,
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}${shot.path}`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1400);

    if (shot.scrollToSelector) {
      const target = page.locator(shot.scrollToSelector).first();
      if ((await target.count()) > 0) {
        await target.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(900);
      }
    }

    const mediaInfo = await page.evaluate(() => {
      const vids = Array.from(document.querySelectorAll("video")).map((v) => ({
        src: v.currentSrc || v.getAttribute("src") || "(none)",
        readyState: v.readyState,
        duration: Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : null,
        w: v.videoWidth,
        h: v.videoHeight,
        paused: v.paused,
      }));
      const canvases = document.querySelectorAll("canvas").length;
      return { vids, canvases };
    });

    const imgPath = path.join(OUT_DIR, `${shot.id}.png`);
    const pngBuf = await page.screenshot({ path: imgPath, fullPage: false });
    const visionJpegB64 = await shrinkForVision(page, pngBuf, 896);
    await ctx.close();

    process.stdout.write(`critiquing via ${MODEL} ... `);
    let critique = "";
    try {
      critique = await critiqueImage(visionJpegB64, shot);
      console.log("done");
    } catch (err) {
      critique = `[CRITIC ERROR] ${err instanceof Error ? err.message : String(err)}`;
      console.log("error");
    }

    lines.push(`## ${shot.id} (${shot.path} @ ${shot.vp.width}x${shot.vp.height})`);
    if (mediaInfo.vids.length > 0 || mediaInfo.canvases > 0) {
      lines.push(`Media telemetry: canvases=${mediaInfo.canvases} | videos=${JSON.stringify(mediaInfo.vids)}`);
    }
    lines.push(critique);
    lines.push("");
  }

  await browser.close();

  const dump = (file, start, end) => {
    if (!fs.existsSync(file)) return;
    const arr = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n");
    const e = Math.min(end, arr.length);
    lines.push(`\n===== ${file} (L${start}-${e} of ${arr.length}) =====`);
    for (let i = start - 1; i < e; i++) lines.push(`${i + 1}: ${arr[i]}`);
  };

  dump("lib/demo/cinemaVideoManifest.ts", 1, 90);
  dump("lib/demo/cinemaAudioDirector.ts", 1, 140);
  dump("scripts/audio/render-cinema-studio-audio.mjs", 1, 120);
  dump("scripts/generate-cinema-audio.py", 1, 100);

  const report = lines.join("\n");
  const reportPath = path.join(OUT_DIR, "visual-report.md");
  fs.writeFileSync(reportPath, report, "utf8");

  if (process.platform === "win32") {
    spawnSync("powershell", ["-NoProfile", "-Command", `Get-Content -Raw -Encoding UTF8 "${reportPath}" | Set-Clipboard`]);
  } else if (process.platform === "darwin") {
    spawnSync("pbcopy", [], { input: report, encoding: "utf8" });
  }
  console.log(`\n[DONE] Visual Critic + Media report saved (${report.length} bytes) and copied to clipboard. Press Ctrl+V in chat.`);
})();
