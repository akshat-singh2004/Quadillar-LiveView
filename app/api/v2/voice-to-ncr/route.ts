import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import {
  groundTranscriptToBim,
  transcribeWithSarvamSaarasV4,
  type GroundedBimVoiceLog,
  type SarvamSttResult,
} from "@/lib/governance/sarvamVoiceToBim";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

export interface VoiceNcrDraft {
  zoneOrElement: string;
  severity: "MINOR" | "MAJOR" | "CRITICAL";
  summary: string;
  recommendedWithholdingInr: number;
  matchedGlobalId: string | null;
  evidenceSha256: string;
}

function buildDraftFromGrounded(grounded: GroundedBimVoiceLog): VoiceNcrDraft {
  const { extracted, bimGrounding, stt, evidenceSha256 } = grounded;
  const primaryGuid = bimGrounding.matchedGlobalIds[0] || null;
  const zoneOrElement = primaryGuid
    ? `${extracted.ifcType} [IFC:${primaryGuid}]`
    : extracted.ifcType;

  const severity: VoiceNcrDraft["severity"] =
    extracted.severity === "CRITICAL_NCR"
      ? "CRITICAL"
      : extracted.severity === "WARNING"
        ? "MAJOR"
        : "MINOR";

  let recommendedWithholdingInr = 0;
  if (extracted.severity === "CRITICAL_NCR") {
    const dev = extracted.measuredDeviationMm ?? 15;
    recommendedWithholdingInr = Math.round(Math.max(100000, dev * 10000));
  } else if (extracted.severity === "WARNING") {
    recommendedWithholdingInr = 50000;
  }

  const parts = [
    `[${extracted.defectCategory}]`,
    extracted.concreteGrade ? `Grade ${extracted.concreteGrade}` : null,
    extracted.measuredDeviationMm !== null ? `Measured deviation: ${extracted.measuredDeviationMm} mm` : null,
    `Transcript (${stt.languageCode}): "${stt.transcript}"`,
    `[Voice Evidence SHA-256: ${evidenceSha256.slice(0, 16)}]`,
  ].filter(Boolean);

  return {
    zoneOrElement,
    severity,
    summary: parts.join(" · "),
    recommendedWithholdingInr,
    matchedGlobalId: primaryGuid,
    evidenceSha256,
  };
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required for Voice-to-NCR intake." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "VOICE_NCR_FORBIDDEN",
        error: `Role '${session.role}' cannot submit Voice-to-NCR field logs.`,
      },
      { status: 403 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let stt: SarvamSttResult;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const audio = form.get("audio");
      const textFallback = form.get("transcript");
      const modeRaw = String(form.get("mode") || "translate").toLowerCase();
      const mode = modeRaw === "codemix" || modeRaw === "transcribe" ? modeRaw : "translate";

      if (audio && typeof audio === "object" && "arrayBuffer" in audio) {
        const file = audio as File;
        if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Audio clip must be between 1 byte and 12 MB." },
            { status: 400 }
          );
        }
        const buf = Buffer.from(await file.arrayBuffer());
        stt = await transcribeWithSarvamSaarasV4(
          buf,
          file.name || "field-note.webm",
          file.type || "audio/webm",
          mode
        );
      } else if (typeof textFallback === "string" && textFallback.trim()) {
        stt = {
          provider: "DIRECT_TEXT_INPUT",
          transcript: textFallback.trim(),
          languageCode: "hi-en",
        };
      } else {
        return NextResponse.json(
          { ok: false, error: "Attach an 'audio' recording or provide a Hinglish 'transcript'." },
          { status: 400 }
        );
      }
    } else {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
      const languageCode = typeof body?.languageCode === "string" && body.languageCode.trim()
        ? body.languageCode.trim()
        : "hi-en";
      if (!transcript) {
        return NextResponse.json(
          { ok: false, error: "Provide a non-empty Hinglish or English field note in 'transcript'." },
          { status: 400 }
        );
      }
      stt = {
        provider: "DIRECT_TEXT_INPUT",
        transcript,
        languageCode,
      };
    }

    const grounded = groundTranscriptToBim(session.projectId, stt);
    const ncrDraft = buildDraftFromGrounded(grounded);

    return NextResponse.json(
      {
        ok: true,
        projectId: session.projectId,
        invokedByRole: session.role,
        grounded,
        ncrDraft,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Voice-to-NCR grounding failed.";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
