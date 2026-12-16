import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUCKET = "v2-evidence";

interface SuggestedFinding {
  xPct: number;
  yPct: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
  label: string;
  instruction: string;
}

const isLiveEnv = (v?: string) => Boolean(v && v.trim().length > 0 && v.trim() !== "[SENSITIVE]");

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_timeout_${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function clampPct(n: unknown, fallback = 50): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.max(4, Math.min(96, num)).toFixed(1));
}

function readPngDimensions(buf: Buffer): { w: number; h: number } | null {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w > 0 && h > 0) return { w, h };
  }
  return null;
}

function normalizeFindings(raw: unknown): SuggestedFinding[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .map((item: any) => ({
      xPct: clampPct(item?.xPct ?? item?.x_pct ?? item?.x),
      yPct: clampPct(item?.yPct ?? item?.y_pct ?? item?.y),
      severity: (["HIGH", "MEDIUM", "LOW"].includes(String(item?.severity || "").toUpperCase())
        ? String(item.severity).toUpperCase()
        : "MEDIUM") as "HIGH" | "MEDIUM" | "LOW",
      label: String(item?.label || item?.defect_type || "Inspection Observation").slice(0, 80),
      instruction: String(
        item?.instruction || item?.recommendation || item?.note || "Inspect area on site before sign-off."
      ).slice(0, 240),
    }))
    .filter((f) => f.instruction.trim().length > 0);
}

function extractFirstJsonObject(raw: string): Record<string, any> | null {
  const stripped = raw.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
  try {
    const direct = JSON.parse(stripped);
    if (direct && typeof direct === "object" && !Array.isArray(direct)) return direct;
  } catch {
    // Try extracting the outermost {...} slice
  }
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(stripped.slice(start, end + 1));
      if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) return sliced;
    } catch {
      return null;
    }
  }
  return null;
}

function mapModalDetections(detections: unknown, dims: { w: number; h: number } | null): SuggestedFinding[] {
  if (!Array.isArray(detections)) return [];
  return detections.slice(0, 6).map((d: any) => {
    const bbox = Array.isArray(d?.bbox_px) && d.bbox_px.length >= 4 ? d.bbox_px.map(Number) : null;
    let xPct = 50;
    let yPct = 50;
    if (bbox && dims) {
      const cx = (bbox[0] + bbox[2]) / 2;
      const cy = (bbox[1] + bbox[3]) / 2;
      xPct = clampPct((cx / dims.w) * 100);
      yPct = clampPct((cy / dims.h) * 100);
    }
    const score = Number(d?.score ?? 0.5);
    const label = String(d?.label || "Surface Anomaly").slice(0, 80);
    return {
      xPct,
      yPct,
      severity: score >= 0.75 ? "HIGH" : score >= 0.45 ? "MEDIUM" : "LOW",
      label,
      instruction: `Modal 4K Vision detected '${label}' (${Math.round(score * 100)}% confidence). Verify on site and rectify before sign-off.`,
    };
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active role session required." }, { status: 401 });
    }

    if (!["SEOR", "ARCHITECT", "MEP_ENGINEER"].includes(session.role)) {
      return NextResponse.json(
        {
          ok: false,
          code: "AI_AUDIT_FORBIDDEN",
          error: `Role '${session.role}' cannot trigger AI engineering pre-checks. Restricted to SEOR / Architect / MEP Engineer.`,
        },
        { status: 403 }
      );
    }

    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const assetId = String(parsed.data.assetId || "").trim();
    if (!assetId) {
      return NextResponse.json({ ok: false, error: "assetId is required." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
    }

    const { data: asset } = await supabase
      .from("v2_media_assets")
      .select("*")
      .eq("project_id", session.projectId)
      .eq("asset_id", assetId)
      .maybeSingle();

    if (!asset) {
      return NextResponse.json({ ok: false, error: "Media asset not found in your active project." }, { status: 404 });
    }
    if (!String(asset.mime_type || "").startsWith("image/")) {
      return NextResponse.json({ ok: false, error: "AI visual pre-check supports image uploads (JPEG, PNG, WEBP)." }, { status: 400 });
    }

    const { data: downloaded, error: dlErr } = await supabase.storage.from(BUCKET).download(asset.storage_path);
    if (dlErr || !downloaded) {
      return NextResponse.json({ ok: false, error: `Could not read private image bytes: ${dlErr?.message || "missing"}` }, { status: 500 });
    }

    const imgBytes = Buffer.from(await downloaded.arrayBuffer());
    const imgBase64 = imgBytes.toString("base64");
    const dims = readPngDimensions(imgBytes);
    const attempts: string[] = [];

    // Rail 1: Warm Modal 4K Vision GPU fast-path (6.5s cap so cold boot fails over immediately)
    const modalUrl = process.env.MODAL_AUDIT_4K_URL;
    if (isLiveEnv(modalUrl)) {
      try {
        const mRes = await withTimeout(
          fetch(modalUrl!.trim(), {
      signal: AbortSignal.timeout(25000),
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              task: "AUDIT_4K_DEFECTS",
              project_id: session.projectId,
              unit_id: asset.room_or_zone || asset.gate_id,
              image_b64: imgBase64,
            }),
          }),
          6500,
          "modal_4k"
        );

        if (mRes.ok) {
          const mJson = await mRes.json().catch(() => null);
          if (mJson && mJson.ok !== false) {
            const findings = mapModalDetections(mJson.detections, dims);
            const detCount = Number(mJson.detections_count ?? findings.length);
            return NextResponse.json({
              ok: true,
              assetId,
              engine: "MODAL_4K_VISION_GPU",
              model: String(mJson.model || "modal-4k-worker"),
              advisoryOnly: true,
              verdict: detCount > 0 ? "DEFECTS_FOUND" : "CLEAN",
              summary:
                detCount > 0
                  ? `Modal 4K Vision (${mJson.tiles_processed || 1} tile(s)) flagged ${detCount} potential defect(s) for engineer review.`
                  : `Modal 4K Vision (${mJson.tiles_processed || 1} tile(s)) found no obvious surface defects. Human engineer verification remains mandatory.`,
              findings,
            });
          }
          attempts.push("modal:ok_false");
        } else {
          attempts.push(`modal:http_${mRes.status}`);
        }
      } catch (e: any) {
        attempts.push(`modal:${String(e?.message || "err").slice(0, 32)}`);
      }
    }

    // Rail 2: Live Gemini Multimodal Vision (exact working @google/genai pattern without fragile responseMimeType)
    const geminiKey = process.env.GEMINI_API_KEY;
    if (isLiveEnv(geminiKey)) {
      const ai = new GoogleGenAI({ apiKey: geminiKey! });
      const models = Array.from(
        new Set([
          process.env.GEMINI_LITE_MODEL || "gemini-3.5-flash-lite",
          process.env.GEMINI_VISION_MODEL || "gemini-4-hydrogen",
          process.env.GEMINI_REASONING_MODEL || "gemini-3.8-flash",
          "gemini-2.5-flash",
        ])
      );

      const prompt = [
        `You are a strict Indian construction inspection assistant supporting a licensed ${session.role}.`,
        `Inspect this site photo for zone "${asset.room_or_zone}" (gate "${asset.gate_id}").`,
        `Look for visible defects: missing cover blocks, rebar rust/congestion, honeycombing, cracks, dampness/seepage, or uncapped conduits.`,
        `If the image is blank, flat/solid color, abstract, or shows no clear construction defect, return findings: [] and verdict: "MANUAL_REVIEW_REQUIRED".`,
        `Reply ONLY with compact JSON: {"verdict":"CLEAN"|"DEFECTS_FOUND"|"MANUAL_REVIEW_REQUIRED","summary":"1 concise sentence","findings":[{"xPct":50,"yPct":50,"severity":"HIGH"|"MEDIUM"|"LOW","label":"short tag","instruction":"exact rectification step"}]}`,
      ].join(" ");

      for (const model of models) {
        try {
          const gRes = await withTimeout(
            ai.models.generateContent({
              model,
              contents: [
                {
                  role: "user",
                  parts: [
                    { inlineData: { data: imgBase64, mimeType: asset.mime_type } },
                    { text: prompt },
                  ],
                },
              ],
            }),
            10000,
            model
          );
          const rawText = String(gRes.text || "").trim();
          if (!rawText) {
            attempts.push(`${model}:empty_text`);
            continue;
          }
          const parsedAi = extractFirstJsonObject(rawText);
          if (parsedAi) {
            const findings = normalizeFindings(parsedAi.findings);
            return NextResponse.json({
              ok: true,
              assetId,
              engine: "GEMINI_VISION",
              model,
              advisoryOnly: true,
              verdict: String(parsedAi.verdict || (findings.length > 0 ? "DEFECTS_FOUND" : "MANUAL_REVIEW_REQUIRED")),
              summary: String(parsedAi.summary || "AI visual pre-check completed. Human engineer sign-off remains mandatory."),
              findings,
              attempts,
            });
          }
          // Preserve live Gemini Vision response even if returned as plain text
          return NextResponse.json({
            ok: true,
            assetId,
            engine: "GEMINI_VISION",
            model,
            advisoryOnly: true,
            verdict: "MANUAL_REVIEW_REQUIRED",
            summary: rawText.slice(0, 240),
            findings: [],
            attempts,
          });
        } catch (e: any) {
          attempts.push(`${model}:${String(e?.message || "err").slice(0, 48)}`);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      assetId,
      engine: "DETERMINISTIC_STANDBY",
      advisoryOnly: true,
      verdict: "MANUAL_REVIEW_REQUIRED",
      summary: "External Vision AI rail is currently on standby. Click directly on the photo to place official engineer fault pins manually.",
      findings: [],
      attempts,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "AI audit failed." },
      { status: 500 }
    );
  }
}
