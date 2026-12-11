import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "v2-evidence";

interface SuggestedFinding {
  xPct: number;
  yPct: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
  label: string;
  instruction: string;
}

const isLiveEnv = (v?: string) => Boolean(v && v.trim().length > 0 && v.trim() !== "[SENSITIVE]");

function clampPct(n: unknown, fallback = 50): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.max(4, Math.min(96, num)).toFixed(1));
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
      instruction: String(item?.instruction || item?.recommendation || item?.note || "Inspect area on site before sign-off.").slice(0, 240),
    }))
    .filter((f) => f.instruction.trim().length > 0);
}

export async function POST(req: NextRequest) {
  try {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active role session required." }, { status: 401 });
    }

    // Strict separation of duties: only dedicated technical reviewers can run AI defect pre-checks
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
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(asset.storage_path, 900);

    // Rail 1: Live Modal 4K Vision GPU Worker
    const modalUrl = process.env.MODAL_AUDIT_4K_URL;
    if (isLiveEnv(modalUrl)) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        const mRes = await fetch(modalUrl!, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            project_id: session.projectId,
            gate_id: asset.gate_id,
            room_or_zone: asset.room_or_zone,
            image_url: signed?.signedUrl || null,
            image_base64: imgBase64,
            mime_type: asset.mime_type,
            reviewer_role: session.role,
          }),
        });
        clearTimeout(timer);

        if (mRes.ok) {
          const mJson = await mRes.json().catch(() => null);
          const findings = normalizeFindings(mJson?.findings || mJson?.defects || mJson?.pins);
          if (mJson && (findings.length > 0 || typeof mJson.summary === "string" || mJson.verdict)) {
            return NextResponse.json({
              ok: true,
              assetId,
              engine: "MODAL_4K_VISION_GPU",
              advisoryOnly: true,
              verdict: findings.length > 0 ? "DEFECTS_FOUND" : String(mJson.verdict || "CLEAN"),
              summary: String(mJson.summary || (findings.length > 0 ? `Modal 4K Vision flagged ${findings.length} area(s) for engineer review.` : "Modal 4K Vision found no obvious surface defects. Verify manually before sign-off.")),
              findings,
            });
          }
        }
      } catch {
        // Fall through smoothly to Gemini Vision rail
      }
    }

    // Rail 2: Live Gemini Multimodal Vision Pre-Check
    const geminiKey = process.env.GEMINI_API_KEY;
    if (isLiveEnv(geminiKey)) {
      try {
        const prompt = [
          `You are a strict Indian civil/construction inspection assistant supporting a licensed ${session.role}.`,
          `Inspect this site photo for zone "${asset.room_or_zone}" (gate "${asset.gate_id}").`,
          `Look for real visible defects: missing cover blocks, rebar congestion/rust, honeycombing, cracks, dampness/seepage, uncapped conduits, or incomplete work.`,
          `If the photo is blank, abstract, too small, or shows no clear construction defect, return findings: [] and verdict: "MANUAL_REVIEW_REQUIRED" or "CLEAN".`,
          `Return ONLY valid JSON with this exact shape:`,
          `{"verdict":"CLEAN"|"DEFECTS_FOUND"|"MANUAL_REVIEW_REQUIRED","summary":"1 concise sentence","findings":[{"xPct":50,"yPct":50,"severity":"HIGH"|"MEDIUM"|"LOW","label":"short tag","instruction":"exact site rectification step"}]}`,
        ].join(" ");

        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey!)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: asset.mime_type, data: imgBase64 } },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: "application/json",
              },
            }),
          }
        );

        if (gRes.ok) {
          const gJson = await gRes.json();
          const text = gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";
          const parsedAi = JSON.parse(text);
          const findings = normalizeFindings(parsedAi?.findings);
          return NextResponse.json({
            ok: true,
            assetId,
            engine: "GEMINI_2_5_FLASH_VISION",
            advisoryOnly: true,
            verdict: String(parsedAi?.verdict || (findings.length > 0 ? "DEFECTS_FOUND" : "MANUAL_REVIEW_REQUIRED")),
            summary: String(parsedAi?.summary || "AI visual pre-check completed. Human engineer sign-off remains mandatory."),
            findings,
          });
        }
      } catch {
        // Fall through to deterministic standby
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
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "AI audit failed." },
      { status: 500 }
    );
  }
}
