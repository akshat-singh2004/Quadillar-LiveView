import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const QUADILLAR_CONSTRUCTION_KEYTERMS: string[] = [
  "shuttering", "deshuttering", "formwork", "honeycombing", "spalling", "stirrup",
  "rebar", "TMT", "Fe500D", "Fe550D", "cover block", "slump", "batching plant",
  "RMC", "M20", "M25", "M30", "M35", "M40", "M50", "plinth", "lintel", "chajja",
  "sunken slab", "shear wall", "column", "beam", "footing", "raft", "AAC block",
  "clay brick", "plaster", "waterproofing", "challan", "NABL", "IS 456",
];

export interface SarvamSttResult {
  provider: "SARVAM_SAARAS_V4" | "DIRECT_TEXT_INPUT";
  transcript: string;
  languageCode: string;
  languageProbability?: number;
}

export interface GroundedBimVoiceLog {
  timestampUtc: string;
  projectId: string;
  stt: SarvamSttResult;
  extracted: {
    ifcType: string;
    defectCategory: string;
    concreteGrade: string | null;
    measuredDeviationMm: number | null;
    severity: "CRITICAL_NCR" | "WARNING" | "OBSERVATION";
    actionRequired: "HOLD_ESCROW_NCR" | "INSPECT_AND_VERIFY" | "LOG_ONLY";
  };
  bimGrounding: {
    matchedGlobalIds: string[];
    sourceAuditFile: string | null;
    matchReason: string;
  };
  evidenceSha256: string;
}

export async function transcribeWithSarvamSaarasV4(
  audioBuffer: Buffer,
  filename: string,
  mimeType: string,
  mode: "translate" | "codemix" | "transcribe" = "translate"
): Promise<SarvamSttResult> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("SARVAM_API_KEY is not configured in environment variables.");
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || "audio/wav" });
  form.append("file", blob, filename || "site_voice_note.wav");
  form.append("model", "saaras:v4");
  form.append("mode", mode);
  form.append("language_code", "unknown");
  form.append("keyterms", JSON.stringify(QUADILLAR_CONSTRUCTION_KEYTERMS));

  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": apiKey },
    body: form,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Sarvam Saaras V4 HTTP ${res.status}: ${errBody.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    transcript?: string;
    language_code?: string;
    language_probability?: number;
  };

  return {
    provider: "SARVAM_SAARAS_V4",
    transcript: String(data.transcript || "").trim(),
    languageCode: String(data.language_code || "unknown"),
    languageProbability: typeof data.language_probability === "number" ? data.language_probability : undefined,
  };
}

function loadLatestIfcElements(): { elements: Array<{ global_id: string; ifc_type: string; name: string; status: string }>; file: string | null } {
  const candidate = path.join(process.cwd(), "public", "models", "latest_bim_scan_audit.json");
  if (!fs.existsSync(candidate)) return { elements: [], file: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(candidate, "utf-8")) as {
      ifc_file?: string;
      all_elements?: Array<{ global_id: string; ifc_type: string; name: string; status: string }>;
    };
    return {
      elements: Array.isArray(parsed.all_elements) ? parsed.all_elements : [],
      file: parsed.ifc_file || "latest_bim_scan_audit.json",
    };
  } catch {
    return { elements: [], file: null };
  }
}

export function groundTranscriptToBim(projectId: string, stt: SarvamSttResult): GroundedBimVoiceLog {
  const t = stt.transcript.toLowerCase();

  // 1) Infer IFC Element Type from Hindi/Hinglish/English construction terms
  let ifcType = "IfcWall";
  if (/(column|pillar|stambh|khamba|col[-\s]?[a-z0-9]+)/i.test(t)) ifcType = "IfcColumn";
  else if (/(beam|girder|lintel|bheem)/i.test(t)) ifcType = "IfcBeam";
  else if (/(slab|chhat|deck|podium|floor|raft|chajja)/i.test(t)) ifcType = "IfcSlab";
  else if (/(footing|foundation|neev|pile)/i.test(t)) ifcType = "IfcFooting";
  else if (/(wall|diwar|deewar|brick|aac|masonry|partition)/i.test(t)) ifcType = "IfcWall";

  // 2) Infer Defect Category
  let defectCategory = "GENERAL_SITE_OBSERVATION";
  let severity: "CRITICAL_NCR" | "WARNING" | "OBSERVATION" = "OBSERVATION";
  if (/(honeycomb|void|khokhla|segregation|cavity)/i.test(t)) {
    defectCategory = "CONCRETE_HONEYCOMBING";
    severity = "CRITICAL_NCR";
  } else if (/(spall|chip|toot|broken|crack|darar|bulge|bahar nikal|out of plumb|tedha|plumb)/i.test(t)) {
    defectCategory = "STRUCTURAL_DEVIATION_OR_SPALLING";
    severity = "CRITICAL_NCR";
  } else if (/(aac|brick swap|wrong material|badal diya|duplicat|nakli|low grade|paani mila)/i.test(t)) {
    defectCategory = "MATERIAL_SUBSTITUTION_OR_ADULTERATION";
    severity = "CRITICAL_NCR";
  } else if (/(rebar|sariya|cover|rust|jang|exposed steel)/i.test(t)) {
    defectCategory = "REBAR_COVER_OR_CORROSION";
    severity = "CRITICAL_NCR";
  } else if (/(leak|seepage|damp|seelan|water)/i.test(t)) {
    defectCategory = "WATERPROOFING_SEEPAGE";
    severity = "WARNING";
  } else if (/(shuttering|formwork|prop|staging)/i.test(t)) {
    defectCategory = "FORMWORK_SHUTTERING_CHECK";
    severity = "WARNING";
  }

  // 3) Extract concrete grade & numeric deviation (mm / cm)
  const gradeMatch = stt.transcript.match(/\b(M\s*[2-6][05])\b/i);
  const concreteGrade = gradeMatch ? gradeMatch[1].replace(/\s+/g, "").toUpperCase() : null;

  let measuredDeviationMm: number | null = null;
  const mmMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:mm|millimeter|milli)/i);
  const cmMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:cm|centimeter)/i);
  if (mmMatch) measuredDeviationMm = Number(mmMatch[1]);
  else if (cmMatch) measuredDeviationMm = Number((Number(cmMatch[1]) * 10).toFixed(1));

  if (measuredDeviationMm !== null && measuredDeviationMm > 12.0) {
    severity = "CRITICAL_NCR";
  }

  // 4) Ground to live IFC GlobalIds from Bit 1/2 audit output
  const { elements, file } = loadLatestIfcElements();
  const sameType = elements.filter((e) => e.ifc_type.toLowerCase() === ifcType.toLowerCase());
  const failedFirst = sameType.filter((e) => e.status === "NCR_FAIL");
  const matched = (failedFirst.length > 0 ? failedFirst : sameType).slice(0, 3);

  const actionRequired: GroundedBimVoiceLog["extracted"]["actionRequired"] =
    severity === "CRITICAL_NCR"
      ? "HOLD_ESCROW_NCR"
      : severity === "WARNING"
      ? "INSPECT_AND_VERIFY"
      : "LOG_ONLY";

  const payload = {
    timestampUtc: new Date().toISOString(),
    projectId,
    stt,
    extracted: {
      ifcType,
      defectCategory,
      concreteGrade,
      measuredDeviationMm,
      severity,
      actionRequired,
    },
    bimGrounding: {
      matchedGlobalIds: matched.map((m) => m.global_id),
      sourceAuditFile: file,
      matchReason: matched.length
        ? `Grounded to ${matched.length} ${ifcType} element(s) in ${file} (${failedFirst.length ? "prioritized active NCR failure" : "type match"}).`
        : `No ${ifcType} elements found in local audit cache; tagged by IFC class only.`,
    },
  };

  const evidenceSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");

  return { ...payload, evidenceSha256 };
}
