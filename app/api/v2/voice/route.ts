import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB
const isLiveEnv = (v?: string) => Boolean(v && v.trim().length > 0 && v.trim() !== "[SENSITIVE]");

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
      return NextResponse.json({ ok: false, error: "Audio clip must be between 1 byte and 5 MB." }, { status: 400 });
    }

    const audioBuf = Buffer.from(await audio.arrayBuffer());
    const mimeType = audio.type || "audio/webm";

    // Rail 1: Sarvam AI (Hindi / Hinglish / Indian regional languages)
    const sarvamKey = process.env.SARVAM_API_KEY;
    if (isLiveEnv(sarvamKey)) {
      try {
        const sForm = new FormData();
        sForm.append("file", new Blob([audioBuf], { type: mimeType }), audio.name || "site-note.webm");
        sForm.append("model", "saaras:v2.5");
        const sRes = await fetch("https://api.sarvam.ai/speech-to-text-translate", {
          method: "POST",
          headers: { "api-subscription-key": sarvamKey! },
          body: sForm,
        });
        if (sRes.ok) {
          const sJson = await sRes.json();
          const transcript = String(sJson?.transcript || "").trim();
          if (transcript) {
            return NextResponse.json({
              ok: true,
              engine: "SARVAM_AI",
              transcript,
              language: sJson?.language_code || "hi-IN",
            });
          }
        }
      } catch {
        // Fall through to Gemini audio rail
      }
    }

    // Rail 2: Gemini 2.5 Flash Native Audio Transcription (Hindi / Hinglish / English -> clean site note)
    const geminiKey = process.env.GEMINI_API_KEY;
    if (isLiveEnv(geminiKey)) {
      try {
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey!)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Transcribe this construction site voice note for "${gateTitle}" (speaker may use Hindi, Hinglish, or English). Return ONLY a single clean, concise English site log sentence (max 35 words). If the audio is silent or unintelligible, return "[No speech detected]".`,
                    },
                    {
                      inline_data: {
                        mime_type: mimeType.split(";")[0] || "audio/webm",
                        data: audioBuf.toString("base64"),
                      },
                    },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1 },
            }),
          }
        );

        if (gRes.ok) {
          const gJson = await gRes.json();
          const transcript = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
          return NextResponse.json({
            ok: true,
            engine: "GEMINI_AUDIO",
            transcript: transcript || "[No speech detected]",
          });
        }
      } catch {
        // Fall through cleanly
      }
    }

    return NextResponse.json(
      { ok: false, code: "VOICE_RAIL_STANDBY", error: "Voice transcription rail is on standby — type site notes manually." },
      { status: 503 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Voice transcription failed." },
      { status: 500 }
    );
  }
}
