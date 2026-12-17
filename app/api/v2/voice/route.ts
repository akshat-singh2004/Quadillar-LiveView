import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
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

export async function POST(req: NextRequest) {
  try {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active role session required for voice notes." }, { status: 401 });
    }

    const form = await req.formData();
    const audio = form.get("audio");
    const gateTitle = String(form.get("gateTitle") || "Construction Stage").slice(0, 100);

    if (!(audio instanceof File)) {
      return NextResponse.json({ ok: false, error: "Attach recorded audio under field 'audio'." }, { status: 400 });
    }
    if (audio.size <= 0 || audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ ok: false, error: "Audio clip must be between 1 byte and 10 MB." }, { status: 400 });
    }

    const rawMime = (audio.type || "audio/webm").split(";")[0].trim().toLowerCase();
    const mimeType =
      rawMime === "audio/mp3"
        ? "audio/mpeg"
        : rawMime === "audio/m4a" || rawMime === "audio/x-m4a"
        ? "audio/mp4"
        : rawMime || "audio/webm";

    const audioBuf = Buffer.from(await audio.arrayBuffer());
    const attempts: string[] = [];

    // Rail 1: Sarvam AI (when SARVAM_API_KEY is live)
    const sarvamKey = process.env.SARVAM_API_KEY;
    if (isLiveEnv(sarvamKey)) {
      try {
        const sForm = new FormData();
        sForm.append("file", new Blob([audioBuf], { type: mimeType }), audio.name || "site-note.webm");
        sForm.append("model", "saaras:v2.5");
        const sRes = await withTimeout(
          fetch("https://api.sarvam.ai/speech-to-text-translate", {
      signal: AbortSignal.timeout(25000),
            method: "POST",
            headers: { "api-subscription-key": sarvamKey! },
            body: sForm,
          }),
          8000,
          "sarvam"
        );
        if (sRes.ok) {
          const sJson = await sRes.json();
          const transcript = String(sJson?.transcript || "").trim();
          return NextResponse.json({
            ok: true,
            engine: "SARVAM_AI",
            model: "saaras:v2.5",
            transcript: transcript || "[No speech detected]",
            language: sJson?.language_code || "hi-IN",
          });
        }
        attempts.push(`sarvam:http_${sRes.status}`);
      } catch (e: any) {
        attempts.push(`sarvam:${String(e?.message || "err").slice(0, 32)}`);
      }
    }

    // Rail 2: Fast Gemini Audio chain (gemini-3.1-flash-lite -> gemini-3.5-flash-lite -> gemini-4-hydrogen)
    const geminiKey = process.env.GEMINI_API_KEY;
    if (isLiveEnv(geminiKey)) {
      const ai = new GoogleGenAI({ apiKey: geminiKey! });
      const models = Array.from(
        new Set([
          process.env.GEMINI_LITE_MODEL || "gemini-3.1-flash-lite",
          "gemini-3.5-flash-lite",
          process.env.GEMINI_FAST_MODEL || "gemini-4-hydrogen",
        ])
      );

      const prompt = `Transcribe this construction site voice note for "${gateTitle}" (speaker may use Hindi, Hinglish, or English). Return ONLY a single clean, concise English/Hinglish site log sentence (no quotes or markdown). If no speech is audible, return an empty string.`;

      for (const model of models) {
        try {
          const res = await withTimeout(
            ai.models.generateContent({
              model,
              contents: [
                {
                  role: "user",
                  parts: [
                    { inlineData: { data: audioBuf.toString("base64"), mimeType } },
                    { text: prompt },
                  ],
                },
              ],
            }),
            11000,
            model
          );
          const transcript = String(res.text || "")
            .trim()
            .replace(/^["']|["']$/g, "");
          return NextResponse.json({
            ok: true,
            engine: "GEMINI_AUDIO",
            model,
            transcript: transcript || "[No speech detected]",
          });
        } catch (e: any) {
          attempts.push(`${model}:${String(e?.message || "err").slice(0, 40)}`);
        }
      }
    }

    return NextResponse.json(
      { ok: false, code: "VOICE_RAIL_STANDBY", error: "Voice transcription rail unavailable — type site notes manually.", attempts },
      { status: 503 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Voice transcription failed." },
      { status: 500 }
    );
  }
}
