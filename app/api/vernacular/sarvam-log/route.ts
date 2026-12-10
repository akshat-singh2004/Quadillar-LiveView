import { NextRequest, NextResponse } from "next/server";
import {
  groundTranscriptToBim,
  transcribeWithSarvamSaarasV4,
} from "@/lib/governance/sarvamVoiceToBim";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // Mode 1: Multipart audio upload -> Sarvam Saaras V4 STT -> BIM Grounding
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const projectId = String(form.get("project_id") || "vanguard-tower-a");
      const modeRaw = String(form.get("mode") || "translate");
      const mode = modeRaw === "codemix" || modeRaw === "transcribe" ? modeRaw : "translate";
      const file = form.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json({ ok: false, error: "Missing audio 'file' field in multipart form." }, { status: 400 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const stt = await transcribeWithSarvamSaarasV4(buf, file.name, file.type, mode);
      const grounded = groundTranscriptToBim(projectId, stt);
      return NextResponse.json({ ok: true, grounded });
    }

    // Mode 2: JSON transcript (for direct Hinglish/Hindi text testing or client-side STT)
    const body = (await req.json()) as { project_id?: string; transcript?: string; language_code?: string };
    if (!body?.transcript?.trim()) {
      return NextResponse.json({ ok: false, error: "Provide multipart 'file' (audio) or JSON 'transcript'." }, { status: 400 });
    }
    const grounded = groundTranscriptToBim(String(body.project_id || "vanguard-tower-a"), {
      provider: "DIRECT_TEXT_INPUT",
      transcript: body.transcript.trim(),
      languageCode: String(body.language_code || "hi-IN"),
    });
    return NextResponse.json({ ok: true, grounded });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Vernacular BIM logging failed." },
      { status: 500 }
    );
  }
}
