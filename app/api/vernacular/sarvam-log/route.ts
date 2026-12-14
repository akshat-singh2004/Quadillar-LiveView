import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { NextRequest, NextResponse } from "next/server";
import {
  groundTranscriptToBim,
  transcribeWithSarvamSaarasV4,
} from "@/lib/governance/sarvamVoiceToBim";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const contentType = req.headers.get("content-type") || "";
    let grounded;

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
      grounded = groundTranscriptToBim(projectId, stt);
    } else {
      const __parsed = await parseJsonObject(req);
    if (!__parsed.ok) return __parsed.response;
    const body = __parsed.data as { project_id?: unknown; transcript?: unknown; language_code?: unknown };
      if (typeof body?.transcript !== "string" || !body.transcript.trim()) {
        return NextResponse.json({ ok: false, error: "Provide multipart 'file' (audio) or non-empty JSON string 'transcript'." }, { status: 400 });
      }
      if (body.transcript.length > 8000) {
        return NextResponse.json({ ok: false, error: "Transcript exceeds 8,000-character governance limit." }, { status: 400 });
      }
      const pid = typeof body.project_id === "string" && body.project_id.trim() ? body.project_id.trim().toLowerCase() : "unassigned-project";
      grounded = groundTranscriptToBim(pid, {
        provider: "DIRECT_TEXT_INPUT",
        transcript: body.transcript.trim(),
        languageCode: typeof body.language_code === "string" ? body.language_code : "hi-IN",
      });
    }

    const isHold = grounded.extracted.actionRequired === "HOLD_ESCROW_NCR";
    const guid = grounded.bimGrounding.matchedGlobalIds[0] || grounded.extracted.ifcType;

    const persistence = await persistGovernanceEvent({
      projectId: grounded.projectId,
      governor: "SARVAM-VOICE-BIM",
      summary: `[${grounded.extracted.actionRequired}] ${grounded.extracted.defectCategory} on ${grounded.extracted.ifcType} (${guid}) • "${grounded.stt.transcript.slice(0, 180)}"`,
      evidenceSha256: grounded.evidenceSha256,
      lockEscrow: isHold,
      ncrId: isHold ? `NCR-VOICE-${grounded.evidenceSha256.slice(0, 8).toUpperCase()}` : undefined,
      bimZoneId: guid,
      bitId: "BIT-3",
      structuralElement: `${grounded.extracted.ifcType} (${guid}) — Vernacular Field Report`,
      concreteGrade: grounded.extracted.concreteGrade || "M30",
      isCodeClause: "IS 456:2000 Field Inspection / Sarvam Saaras V4",
      withholdingLienInr: isHold ? 320000 : 0,
      blockingReason: `${grounded.extracted.defectCategory}: ${grounded.stt.transcript}`,
    });

    return NextResponse.json({ ok: true, grounded, persistence });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Vernacular BIM logging failed." },
      { status: 500 }
    );
  }
}
