import type { OfflineCaptureType } from "@/lib/v2/projectLedger";

export interface ParsedVernacularFieldUpdate {
  engine: "QUADILLAR_VERNACULAR_FIELD_PARSER_V1";
  rawText: string;
  detectedLanguage: "HINGLISH" | "HINDI_DEVANAGARI" | "ENGLISH";
  captureType: OfflineCaptureType;
  zoneRef: string;
  severity: "CRITICAL_HOLD" | "HIGH" | "STANDARD";
  indianCodeRef: string;
  withholdingLienInr: number;
  measuredQty: number | null;
  measuredUnit: string | null;
  boqCodeHint: string | null;
  workforceCount: number | null;
  defectTags: string[];
  normalizedSummary: string;
  confidenceScore: number;
}

const HINGLISH_MARKERS =
  /\b(mein|me|hai|hain|mila|mili|lagao|roko|kaam|mazdoor|mistri|sariya|darar|kharab|toot|nahi|karo|hua|hui|the|par|aur|se|ka|ki|ke|bhai|sir|ji)\b/i;

const DEFECT_KEYWORDS: Array<{ rx: RegExp; tag: string; code: string }> = [
  { rx: /\b(honeycomb(?:ing)?|chhidra|khokhla)\b/i, tag: "HONEYCOMBING", code: "IS 456:2000 Cl. 13.3" },
  { rx: /\b(exposed\s+rebar|exposed\s+steel|sariya\s+dikh|rebar\s+dikh|cover\s+fail|stirrup)\b/i, tag: "EXPOSED_REBAR", code: "IS 456:2000 / IS 13920:2016" },
  { rx: /\b(crack|cracks|darar|fissure|spall(?:ing)?)\b/i, tag: "STRUCTURAL_CRACK", code: "IS 456:2000 Cl. 17" },
  { rx: /\b(segregation|bleeding|slump\s+fail|lean\s+mix|kam\s+cement)\b/i, tag: "CONCRETE_MIX_DEFECT", code: "IS 456:2000 / CPWD Cl. 42" },
  { rx: /\b(leakage|seepage|dampness|paani\s+tapak|waterproofing\s+fail)\b/i, tag: "WATERPROOFING_LEAK", code: "IS 3067 / CPWD Spec" },
  { rx: /\b(ncr|reject(?:ed)?|defect|kharab|fail(?:ed)?|hold\s+lagao|payment\s+roko)\b/i, tag: "NCR_QUALITY_HOLD", code: "IS 456:2000 QA Gate" },
];

const SAFETY_KEYWORDS = /\b(harness|helmet|ppe|scaffold(?:ing)?|unsafe|fall\s+risk|safety|bijli|shock|barricade|guardrail|hse)\b/i;
const MEASUREMENT_KEYWORDS = /\b(cum|sqm|rmt|mt|kg|boq|dsr-\d|casting|pour(?:ed)?|plaster|brickwork|masonry|excavation|measurement|e-mb|mb\b)\b/i;

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function extractHoldInr(text: string): number {
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/i);
  if (lakhMatch) return round2(parseFloat(lakhMatch[1]) * 100000);

  const kMatch = text.match(/(?:₹|rs\.?|inr|hold|lien|roko|katoti)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch && /(?:₹|rs|inr|hold|lien|roko|katoti|ncr|defect|penalty)/i.test(text)) {
    return round2(parseFloat(kMatch[1]) * 1000);
  }

  const prefixAmt = text.match(/(?:₹|rs\.?\s*|inr\s*|hold\s+|lien\s+|roko\s+|penalty\s+)(\d[\d,]*(?:\.\d+)?)/i);
  if (prefixAmt) return round2(parseFloat(prefixAmt[1].replace(/,/g, "")));

  const suffixAmt = text.match(/(\d[\d,]{3,}(?:\.\d+)?)\s*(?:hold|lien|roko|ka\s+hold|rupay|rupees|rs\b|inr\b)/i);
  if (suffixAmt) return round2(parseFloat(suffixAmt[1].replace(/,/g, "")));

  return 0;
}

function extractZoneRef(text: string, defaultZone?: string): string {
  const levelMatch = text.match(/\b(B\d+|L\d+|GF|TF|\d+F)\b/i);
  const elemMatch = text.match(/\b(C\d+|COL-?\d+|F\d+|GRID-?[A-Z0-9-]+|PIER-?\d+|GIRDER-?[A-Z0-9-]+|SW-?\d+)\b/i);
  const slabMatch = /\bslab\b/i.test(text);

  if (levelMatch && elemMatch) {
    const lvl = levelMatch[1].toUpperCase();
    const el = elemMatch[1].toUpperCase();
    return lvl === el ? lvl : `${lvl}-${el}`;
  }
  if (slabMatch && levelMatch) return `SLAB-${levelMatch[1].toUpperCase()}`;
  if (elemMatch) return elemMatch[1].toUpperCase();
  if (levelMatch) return `ZONE-${levelMatch[1].toUpperCase()}`;
  return (defaultZone || "SITE-GENERAL").trim().toUpperCase();
}

export function parseVernacularFieldUpdate(input: {
  text: string;
  defaultZone?: string;
}): ParsedVernacularFieldUpdate {
  const rawText = String(input.text || "").trim();
  if (!rawText) {
    throw new Error("Provide a non-empty Hindi, Hinglish, or English field update under 'text'.");
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(rawText);
  const detectedLanguage: ParsedVernacularFieldUpdate["detectedLanguage"] = hasDevanagari
    ? "HINDI_DEVANAGARI"
    : HINGLISH_MARKERS.test(rawText)
    ? "HINGLISH"
    : "ENGLISH";

  const defectTags: string[] = [];
  const codeRefs = new Set<string>();
  for (const rule of DEFECT_KEYWORDS) {
    if (rule.rx.test(rawText)) {
      defectTags.push(rule.tag);
      codeRefs.add(rule.code);
    }
  }

  const holdInr = extractHoldInr(rawText);
  const zoneRef = extractZoneRef(rawText, input.defaultZone);

  const qtyMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(cum|m3|sqm|m2|rmt|mt|kg|bags?)\b/i);
  const measuredQty = qtyMatch ? round2(parseFloat(qtyMatch[1])) : null;
  const measuredUnit = qtyMatch ? qtyMatch[2].toLowerCase() : null;

  const boqMatch = rawText.match(/\b((?:DSR|BOQ)-[A-Z0-9.]+)\b/i);
  const boqCodeHint = boqMatch ? boqMatch[1].toUpperCase() : null;

  const crewMatch = rawText.match(/(?:crew|team|labour|labor|workers?|fixers?|mazdoor|mistri)\s*[:=-]?\s*(\d+)|(\d+)\s*(?:workers?|fixers?|mazdoor|mistri|labour|labor|helpers?)/i);
  const workforceCount = crewMatch ? Number(crewMatch[1] || crewMatch[2]) : null;

  let captureType: OfflineCaptureType = "DPR_SHIFT";
  if (defectTags.length > 0 || holdInr > 0) {
    captureType = "NCR_DEFECT";
  } else if (SAFETY_KEYWORDS.test(rawText)) {
    captureType = "SAFETY_OBSERVATION";
    codeRefs.add("BOCW Act / IS 3696 Safety");
  } else if (measuredQty !== null || MEASUREMENT_KEYWORDS.test(rawText)) {
    captureType = "MB_MEASUREMENT";
    codeRefs.add("IS 1200 Measurement Book");
  } else {
    codeRefs.add("CPWD Daily Progress Register");
  }

  const withholdingLienInr = captureType === "NCR_DEFECT" ? holdInr : 0;
  const severity: ParsedVernacularFieldUpdate["severity"] =
    captureType === "NCR_DEFECT" && (withholdingLienInr > 0 || defectTags.includes("EXPOSED_REBAR") || defectTags.includes("HONEYCOMBING"))
      ? "CRITICAL_HOLD"
      : captureType === "SAFETY_OBSERVATION" || captureType === "NCR_DEFECT"
      ? "HIGH"
      : "STANDARD";

  const indianCodeRef = Array.from(codeRefs).slice(0, 2).join(" | ");
  const normalizedParts = [
    `[${captureType} • ${zoneRef}]`,
    defectTags.length > 0 ? `Flags: ${defectTags.join(", ")}.` : null,
    measuredQty !== null ? `Measured: ${measuredQty} ${measuredUnit}${boqCodeHint ? ` (${boqCodeHint})` : ""}.` : null,
    workforceCount !== null ? `Crew: ${workforceCount}.` : null,
    withholdingLienInr > 0 ? `Auto-Lien: INR ${withholdingLienInr}.` : null,
    `Field Note: ${rawText}`,
  ].filter(Boolean);

  const signalHits =
    (defectTags.length > 0 ? 1 : 0) +
    (zoneRef !== "SITE-GENERAL" ? 1 : 0) +
    (withholdingLienInr > 0 || measuredQty !== null || workforceCount !== null ? 1 : 0);
  const confidenceScore = round2(Math.min(0.99, 0.72 + signalHits * 0.09));

  return {
    engine: "QUADILLAR_VERNACULAR_FIELD_PARSER_V1",
    rawText,
    detectedLanguage,
    captureType,
    zoneRef,
    severity,
    indianCodeRef,
    withholdingLienInr,
    measuredQty,
    measuredUnit,
    boqCodeHint,
    workforceCount,
    defectTags,
    normalizedSummary: normalizedParts.join(" "),
    confidenceScore,
  };
}
