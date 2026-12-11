import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const QUADILLAR_CONSTRUCTION_KEYTERMS: string[] = [
  "shuttering", "deshuttering", "formwork", "honeycombing", "spalling", "stirrup",
  "rebar", "TMT", "Fe500D", "Fe550D", "cover block", "slump", "batching plant",
  "RMC", "M15", "M20", "M25", "M30", "M35", "M40", "M50", "M60", "M70", "M80",
  "plinth", "lintel", "chajja", "sunken slab", "shear wall", "column", "beam",
  "footing", "raft", "AAC block", "clay brick", "plaster", "waterproofing", "challan", "NABL", "IS 456",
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

function loadProjectIfcElements(projectId: string): {
  elements: Array<{ global_id: string; ifc_type: string; name: string; status: string }>;
  file: string | null;
  projectScoped: boolean;
} {
  const modelsDir = path.join(process.cwd(), "public", "models");
  const slug = projectId.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const projectSpecific = path.join(modelsDir, `${slug}_bim_scan_audit.json`);
  const defaultCache = path.join(modelsDir, "latest_bim_scan_audit.json");
  const candidate = fs.existsSync(projectSpecific) ? projectSpecific : defaultCache;

  if (!fs.existsSync(candidate)) return { elements: [], file: null, projectScoped: false };
  try {
    const parsed = JSON.parse(fs.readFileSync(candidate, "utf-8")) as {
      project_id?: string;
      ifc_file?: string;
      all_elements?: Array<{ global_id: string; ifc_type: string; name: string; status: string }>;
    };
    const isScoped =
      candidate === projectSpecific ||
      (typeof parsed.project_id === "string" && parsed.project_id.toLowerCase() === projectId.toLowerCase());
    return {
      elements: Array.isArray(parsed.all_elements) ? parsed.all_elements : [],
      file: parsed.ifc_file || path.basename(candidate),
      projectScoped: isScoped,
    };
  } catch {
    return { elements: [], file: null, projectScoped: false };
  }
}

function hasNegatedDefectPhrase(lowerText: string): boolean {
  // Hinglish/English negation guards for clean sign-off notes (e.g. "koi honeycombing nahi hai", "no crack found")
  return /(no\s+(?:honeycomb|crack|bulge|spall|void|defect|leak|seepage|corrosion)|koi\s+(?:honeycomb|crack|darar|bulge|defect|seelan)[^.,;]{0,28}(?:nahi|nahin)|(?:honeycomb|crack|darar|bulge|defect)[^.,;]{0,20}(?:nahi\s+hai|nahin\s+hai|nil|zero|cleared|not\s+found)|within\s+(?:\d+\s*mm\s+)?tolerance)/i.test(
    lowerText
  );
}

export function groundTranscriptToBim(projectId: string, stt: SarvamSttResult): GroundedBimVoiceLog {
  const t = stt.transcript.toLowerCase();

  // Split into independent clauses so a negated clause ("koi crack nahi") NEVER silences a defect clause ("lekin 35mm bulge")
  const clauses = t
    .split(/(?:[,;]|\.(?=\s|$)|\b(?:but|however|lekin|magar|parantu|par|except|although)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const activeClauses = clauses.filter((c) => !hasNegatedDefectPhrase(c));
  const activeText = activeClauses.join(" ; ");
  const hasAnyCleanClause = clauses.some((c) => hasNegatedDefectPhrase(c));

  // 1) Infer IFC Element Type (prefer active defect clause if present, else full transcript)
  const typeSource = activeText || t;
  let ifcType = "IfcWall";
  if (/(column|pillar|stambh|khamba|col[-\s]?[a-z0-9]+|कॉलम|स्तंभ|ખાંભો|કોલમ)/i.test(typeSource)) ifcType = "IfcColumn";
  else if (/(beam|girder|lintel|bheem|बीम|गर्डर|બીમ)/i.test(typeSource)) ifcType = "IfcBeam";
  else if (/(slab|chhat|deck|podium|floor|raft|chajja|स्लैब|छत|સ્લેબ)/i.test(typeSource)) ifcType = "IfcSlab";
  else if (/(footing|foundation|neev|pile)/i.test(typeSource)) ifcType = "IfcFooting";
  else if (/(wall|diwar|deewar|brick|aac|masonry|partition|दीवार|દિવાલ)/i.test(typeSource)) ifcType = "IfcWall";

  // 2) Infer Defect Category strictly from un-negated clauses
  let defectCategory = hasAnyCleanClause ? "COMPLIANT_INSPECTION_SIGNOFF" : "GENERAL_SITE_OBSERVATION";
  let severity: "CRITICAL_NCR" | "WARNING" | "OBSERVATION" = "OBSERVATION";

  if (activeText) {
    if (/(honeycomb|void|khokhla|segregation|cavity|हनीकॉम्ब|खोखला|हनीकोम्ब)/i.test(activeText)) {
      defectCategory = "CONCRETE_HONEYCOMBING";
      severity = "CRITICAL_NCR";
    } else if (/(spall|chip|toot|broken|crack|darar|bulge|bahar nikal|out of plumb|tedha|plumb|दरार|झुकाव|टेढ़ा|टूटा|તિરાડ|તડ)/i.test(activeText)) {
      defectCategory = "STRUCTURAL_DEVIATION_OR_SPALLING";
      severity = "CRITICAL_NCR";
    } else if (/(aac|brick swap|wrong material|badal diya|duplicat|nakli|low grade|paani mila)/i.test(activeText)) {
      defectCategory = "MATERIAL_SUBSTITUTION_OR_ADULTERATION";
      severity = "CRITICAL_NCR";
    } else if (/(rebar|sariya|cover\s*(?:kam|less|low|short)|rust|jang|exposed steel)/i.test(activeText)) {
      defectCategory = "REBAR_COVER_OR_CORROSION";
      severity = "CRITICAL_NCR";
    } else if (
      /(leak|seepage|damp|seelan|water\s*logging)/i.test(activeText) &&
      !/water\s*curing|curing\s*water/i.test(activeText)
    ) {
      defectCategory = "WATERPROOFING_SEEPAGE";
      severity = "WARNING";
    } else if (!hasAnyCleanClause && /(shuttering|formwork|prop|staging)/i.test(activeText)) {
      defectCategory = "FORMWORK_SHUTTERING_CHECK";
      severity = "WARNING";
    }
  }

  // 3) Extract concrete grade (M15..M100) & numeric deviation from active clauses (fallback full text)
  const gradeMatch = stt.transcript.match(/\b(M\s*(?:100|[1-9][05]))\b/i);
  const concreteGrade = gradeMatch ? gradeMatch[1].replace(/\s+/g, "").toUpperCase() : null;

  const devSource = activeText || t;
  let measuredDeviationMm: number | null = null;
  const mmMatch = devSource.match(/(\d+(?:\.\d+)?)\s*(?:mm|millimeter|milli|मिमी)/i);
  const cmMatch = devSource.match(/(\d+(?:\.\d+)?)\s*(?:cm|centimeter|सेमी)/i);
  const inMatch = devSource.match(/(\d+(?:\.\d+)?)\s*(?:inches|inch|in\b|इंच)/i);
  if (mmMatch) measuredDeviationMm = Number(mmMatch[1]);
  else if (cmMatch) measuredDeviationMm = Number((Number(cmMatch[1]) * 10).toFixed(1));
  else if (inMatch) measuredDeviationMm = Number((Number(inMatch[1]) * 25.4).toFixed(1));

  // Any >12mm deviation in an un-negated clause escalates to CRITICAL_NCR
  if (activeText && measuredDeviationMm !== null && measuredDeviationMm > 12.0) {
    severity = "CRITICAL_NCR";
    if (defectCategory === "COMPLIANT_INSPECTION_SIGNOFF" || defectCategory === "GENERAL_SITE_OBSERVATION") {
      defectCategory = "STRUCTURAL_DEVIATION_OR_SPALLING";
    }
  }

  // 4) Ground to project-scoped IFC GlobalIds (avoid silently binding foreign project GUIDs)
  const { elements, file, projectScoped } = loadProjectIfcElements(projectId);
  const sameType = projectScoped
    ? elements.filter((e) => e.ifc_type.toLowerCase() === ifcType.toLowerCase())
    : [];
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
      sourceAuditFile: projectScoped ? file : null,
      matchReason: matched.length
        ? `Grounded to ${matched.length} ${ifcType} element(s) in ${file} (${failedFirst.length ? "prioritized active NCR failure" : "type match"}).`
        : `No project-scoped IFC audit cache found for '${projectId}'; tagged by IFC class (${ifcType}) without cross-project GUID leakage.`,
    },
  };

  const evidenceSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");

  return { ...payload, evidenceSha256 };
}
