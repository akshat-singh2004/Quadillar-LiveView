import { runRoutedCompletion } from "@/lib/ai/modelRouter";
import { safeJsonParse } from "@/lib/v2/safeIngestion";
import {
  parseVernacularFieldUpdate,
  type ParsedVernacularFieldUpdate,
} from "@/lib/v2/vernacularFieldParser";
import type { OfflineCaptureType } from "@/lib/v2/projectLedger";

const VALID_CAPTURE_TYPES = new Set<OfflineCaptureType>([
  "NCR_DEFECT",
  "SAFETY_OBSERVATION",
  "MB_MEASUREMENT",
  "DPR_SHIFT",
]);

const VALID_SCOPES = new Set([
  "IN_SCOPE",
  "OUT_OF_SCOPE_RFI",
  "TEMPORARY_WORKS",
  "SPECIAL_STAKEHOLDER_REQUEST",
]);

const VALID_RIPPLES = new Set([
  "SAFETY_PTW",
  "QUALITY_NCR_LIEN",
  "SCHEDULE_HINDRANCE",
  "COMMERCIAL_VO",
  "BIM_BCF_RFI",
  "MATERIAL_CLAUSE42",
]);

const SEMANTIC_SYSTEM_PROMPT = `You are Quadillar LiveView's Whole-Language Construction Site Ingress Engine for Indian infrastructure & mega-EPC projects.
Understand ANY natural phrasing in Hindi, Hinglish, Marathi, Tamil, Telugu, Bengali, or English — including colloquial currency slang ("peti" = 100000 INR, "khokha" = 10000000 INR, "hazaar" = 1000 INR), implicit safety lockouts (e.g., crane hook swinging in high wind), structural defects, and out-of-scope requests (temporary pedestrian gangplanks, municipal/BMC demands, uncharted utility strikes / RFIs).

Return ONLY strict valid JSON (no markdown fences) matching:
{
  "detectedLanguage": "HINGLISH" | "HINDI_DEVANAGARI" | "ENGLISH",
  "captureType": "NCR_DEFECT" | "SAFETY_OBSERVATION" | "MB_MEASUREMENT" | "DPR_SHIFT",
  "zoneRef": "uppercase structural/site zone code or SITE-GENERAL",
  "severity": "CRITICAL_HOLD" | "HIGH" | "STANDARD",
  "indianCodeRef": "relevant IS / CPWD / ISO 19650 / BOCW reference",
  "withholdingLienInr": number (>= 0, 0 if not a commercial hold/defect),
  "measuredQty": number | null,
  "measuredUnit": string | null,
  "boqCodeHint": string | null,
  "workforceCount": number | null,
  "defectTags": string[],
  "scopeClassification": "IN_SCOPE" | "OUT_OF_SCOPE_RFI" | "TEMPORARY_WORKS" | "SPECIAL_STAKEHOLDER_REQUEST",
  "rippleTargets": Array<"SAFETY_PTW" | "QUALITY_NCR_LIEN" | "SCHEDULE_HINDRANCE" | "COMMERCIAL_VO" | "BIM_BCF_RFI" | "MATERIAL_CLAUSE42">,
  "overcomeStrategy": string | null,
  "normalizedSummary": "concise technical English summary"
}`;

export async function analyzeFieldIngressSemantic(input: {
  text: string;
  defaultZone?: string;
  allowAi?: boolean;
}): Promise<ParsedVernacularFieldUpdate> {
  // Always compute Tier-2 deterministic baseline first (zero-crash offline guarantee)
  const baseline = parseVernacularFieldUpdate({
    text: input.text,
    defaultZone: input.defaultZone,
  });

  const hasAiKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );
  if (input.allowAi === false || !hasAiKey) {
    return baseline;
  }

  try {
    const completion = await runRoutedCompletion({
      tier: "fast_sensory",
      systemPrompt: SEMANTIC_SYSTEM_PROMPT,
      userPrompt: `Default Zone: ${input.defaultZone || "SITE-GENERAL"}\nField Message: ${input.text}`,
      temperature: 0.1,
      maxTokens: 600,
      timeoutMs: 6500,
      deterministicFallback: () => "",
    });

    if (completion.provider === "deterministic_fallback" || !completion.text) {
      return baseline;
    }

    const cleaned = completion.text
      .replace(/^\s*```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim();

    const ai = safeJsonParse<Record<string, unknown> | null>(cleaned, null);
    if (!ai || typeof ai !== "object") return baseline;

    const captureType = VALID_CAPTURE_TYPES.has(ai.captureType as OfflineCaptureType)
      ? (ai.captureType as OfflineCaptureType)
      : baseline.captureType;

    const rawLien = typeof ai.withholdingLienInr === "number" && Number.isFinite(ai.withholdingLienInr)
      ? Math.max(0, Math.round(ai.withholdingLienInr * 100) / 100)
      : baseline.withholdingLienInr;
    const withholdingLienInr = captureType === "NCR_DEFECT" ? rawLien : 0;

    const scopeClassification = VALID_SCOPES.has(String(ai.scopeClassification))
      ? (ai.scopeClassification as ParsedVernacularFieldUpdate["scopeClassification"])
      : baseline.scopeClassification;

    const rippleTargets = Array.isArray(ai.rippleTargets)
      ? Array.from(
          new Set(
            ai.rippleTargets
              .map((r) => String(r).trim().toUpperCase())
              .filter((r) => VALID_RIPPLES.has(r))
          )
        ) as ParsedVernacularFieldUpdate["rippleTargets"]
      : baseline.rippleTargets;

    const zoneRef =
      typeof ai.zoneRef === "string" && ai.zoneRef.trim().length >= 2
        ? ai.zoneRef.trim().toUpperCase().slice(0, 48)
        : baseline.zoneRef;

    return {
      ...baseline,
      detectedLanguage:
        ai.detectedLanguage === "HINDI_DEVANAGARI" ||
        ai.detectedLanguage === "HINGLISH" ||
        ai.detectedLanguage === "ENGLISH"
          ? ai.detectedLanguage
          : baseline.detectedLanguage,
      captureType,
      zoneRef,
      severity:
        ai.severity === "CRITICAL_HOLD" || ai.severity === "HIGH" || ai.severity === "STANDARD"
          ? ai.severity
          : baseline.severity,
      indianCodeRef:
        typeof ai.indianCodeRef === "string" && ai.indianCodeRef.trim()
          ? ai.indianCodeRef.trim().slice(0, 120)
          : baseline.indianCodeRef,
      withholdingLienInr,
      measuredQty:
        typeof ai.measuredQty === "number" && Number.isFinite(ai.measuredQty) && ai.measuredQty >= 0
          ? ai.measuredQty
          : baseline.measuredQty,
      measuredUnit:
        typeof ai.measuredUnit === "string" && ai.measuredUnit.trim()
          ? ai.measuredUnit.trim().toLowerCase()
          : baseline.measuredUnit,
      boqCodeHint:
        typeof ai.boqCodeHint === "string" && ai.boqCodeHint.trim()
          ? ai.boqCodeHint.trim().toUpperCase()
          : baseline.boqCodeHint,
      workforceCount:
        typeof ai.workforceCount === "number" && Number.isFinite(ai.workforceCount) && ai.workforceCount >= 0
          ? Math.round(ai.workforceCount)
          : baseline.workforceCount,
      defectTags: Array.isArray(ai.defectTags)
        ? ai.defectTags.map((t) => String(t).trim().toUpperCase()).filter(Boolean).slice(0, 8)
        : baseline.defectTags,
      normalizedSummary:
        typeof ai.normalizedSummary === "string" && ai.normalizedSummary.trim()
          ? ai.normalizedSummary.trim().slice(0, 500)
          : baseline.normalizedSummary,
      confidenceScore: Math.max(baseline.confidenceScore, 0.92),
      scopeClassification,
      rippleTargets: rippleTargets && rippleTargets.length > 0 ? rippleTargets : baseline.rippleTargets,
      overcomeStrategy:
        typeof ai.overcomeStrategy === "string" && ai.overcomeStrategy.trim()
          ? ai.overcomeStrategy.trim().slice(0, 320)
          : baseline.overcomeStrategy,
      ingressMode: "SEMANTIC_NLU_GEMINI",
      needsSemanticEnrichment: false,
    };
  } catch {
    return baseline;
  }
}
