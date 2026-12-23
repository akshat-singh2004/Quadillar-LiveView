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
  scopeClassification?: "IN_SCOPE" | "OUT_OF_SCOPE_RFI" | "TEMPORARY_WORKS" | "SPECIAL_STAKEHOLDER_REQUEST";
  rippleTargets?: Array<"SAFETY_PTW" | "QUALITY_NCR_LIEN" | "SCHEDULE_HINDRANCE" | "COMMERCIAL_VO" | "BIM_BCF_RFI" | "MATERIAL_CLAUSE42">;
  overcomeStrategy?: string | null;
  ingressMode?: "SEMANTIC_NLU_GEMINI" | "DETERMINISTIC_OFFLINE_FALLBACK";
  needsSemanticEnrichment?: boolean;
}

const HINGLISH_MARKERS =
  /\b(mein|me|hai|hain|mila|mili|lagao|roko|kaam|mazdoor|mistri|sariya|darar|kharab|toot|nahi|karo|hua|hui|the|par|aur|se|ka|ki|ke|bhai|sir|ji)\b/i;

const DEFECT_KEYWORDS: Array<{ rx: RegExp; tag: string; code: string }> = [
  { rx: /\b(honeycomb(?:ing)?|chhidra|khokhla)\b/i, tag: "HONEYCOMBING", code: "IS 456:2000 Cl. 13.3" },
  { rx: /\b(exposed\s+rebar|exposed\s+steel|sariya\s+dikh|rebar\s+dikh|cover\s+fail|stirrup)\b/i, tag: "EXPOSED_REBAR", code: "IS 456:2000 / IS 13920:2016" },
  { rx: /\b(crack|cracks|darar|fissure|spall(?:ing)?)\b/i, tag: "STRUCTURAL_CRACK", code: "IS 456:2000 Cl. 17" },
  { rx: /\b(segregation|bleeding|slump\s+fail|lean\s+mix|kam\s+cement)\b/i, tag: "CONCRETE_MIX_DEFECT", code: "IS 456:2000 / CPWD Cl. 42" },
  { rx: /\b(leakage|seepage|dampness|paani\s+(?:tapak|aa\s+raha|beh\s+raha|ris\s+raha)|waterproofing\s+fail)\b/i, tag: "WATERPROOFING_LEAK", code: "IS 3067 / CPWD Spec" },
  { rx: /\b(jang|rust(?:ing|ed)?|corro(?:sion|ded))\b/i, tag: "REBAR_CORROSION", code: "IS 456:2000 Cl. 8.2" },
  { rx: /\b(ncr|reject(?:ed)?|defect|kharab|fail(?:ed)?|hold\s+lagao|payment\s+roko)\b/i, tag: "NCR_QUALITY_HOLD", code: "IS 456:2000 QA Gate" },
];

const SAFETY_KEYWORDS = /\b(harness|helmet|ppe|scaffold(?:ing)?|gangplank|footbridge|temp(?:orary)?\s+(?:walkway|bridge|decking|shoring)|chalne\s+ka\s+rasta|pedestrian\s+(?:path|access|bridge|walkway)|unsafe|fall\s+risk|safety|bijli|shock|barricade|guardrail|hse|cyclone|toofan|aandhi|wind\s*gust|high\s*wind|hawa\s+(?:bahut\s+)?tez|hook\s+hil|load\s+nahi\s+utha|crane\s+(?:stop|lockout|kaam\s+roko|roko)|kaam\s+roko|stop\s*work|ptw|permit\s+to\s+work|evacuate|trench\s+collapse|utility\s+strike|water\s+main|uncharted\s+(?:line|pipe|utility)|rfi)\b/i;
const MEASUREMENT_KEYWORDS = /\b(cum|sqm|rmt|mt|kg|boq|dsr-\d|casting|pour(?:ed)?|plaster|brickwork|masonry|excavation|measurement|e-mb|mb\b)\b/i;

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

const SPOKEN_HINDI_NUMS: Record<string, string> = {
  ek: "1", do: "2", teen: "3", tin: "3", chaar: "4", char: "4", paanch: "5", panch: "5",
  chhe: "6", saat: "7", aath: "8", nau: "9", das: "10", bees: "20", pachees: "25",
  tees: "30", chaalis: "40", pachas: "50", pachaas: "50", sau: "100", dedh: "1.5", dhai: "2.5",
};

function normalizeSpokenNumbers(text: string): string {
  return text.replace(
    /\b(ek|do|teen|tin|chaar|char|paanch|panch|chhe|saat|aath|nau|das|bees|pachees|tees|chaalis|pachas|pachaas|sau|dedh|dhai)\b(?=\s*(?:crore|crores|cr|khokha|khokhe|lakh|lakhs|lac|lacs|peti|petiya|hazaar|hazar|thousand|k\b|cum|m3|sqm|m2|mt|kg|bags?))/gi,
    (m) => SPOKEN_HINDI_NUMS[m.toLowerCase()] || m
  );
}

function extractHoldInr(rawInput: string): number {
  const text = normalizeSpokenNumbers(rawInput);
  const khokhaMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:khokha|khokhe)\b/i);
  if (khokhaMatch) return round2(parseFloat(khokhaMatch[1].replace(/,/g, "")) * 10000000);

  const petiMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:peti|petiya)\b/i);
  if (petiMatch) return round2(parseFloat(petiMatch[1].replace(/,/g, "")) * 100000);
  const croreMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:crore|crores|cr)\b/i);
  if (croreMatch) return round2(parseFloat(croreMatch[1].replace(/,/g, "")) * 10000000);

  const lakhMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/i);
  if (lakhMatch) return round2(parseFloat(lakhMatch[1].replace(/,/g, "")) * 100000);

  const hazaarMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:hazaar|hazar|thousand)\b/i);
  if (hazaarMatch && /(?:₹|rs|inr|hold|lien|roko|katoti|ncr|defect|penalty|rupay|rupees)/i.test(text)) {
    return round2(parseFloat(hazaarMatch[1].replace(/,/g, "")) * 1000);
  }

  const kMatch = text.match(/(?:₹|rs\.?|inr|hold|lien|roko|katoti)?\s*(\d[\d,]*(?:\.\d+)?)\s*k\b/i);
  if (kMatch && /(?:₹|rs|inr|hold|lien|roko|katoti|ncr|defect|penalty)/i.test(text)) {
    return round2(parseFloat(kMatch[1].replace(/,/g, "")) * 1000);
  }

  // Exclude duration/physical units after roko/hold (e.g. "crane roko 2 hours" is NOT a ₹2 lien)
  const prefixAmt = text.match(
    /(?:₹|rs\.?\s*|inr\s*|hold\s+|lien\s+|roko\s+|rok\s+(?:lo|do)\s+|penalty\s+)(\d[\d,]*(?:\.\d+)?)(?!\s*(?:hours?|hrs?|hr|mins?|minutes?|days?|din|shifts?|workers?|mazdoor|cum|m3|sqm|m2|mt|kg|bags?|mm|cm|m\b))/i
  );
  if (prefixAmt) return round2(parseFloat(prefixAmt[1].replace(/,/g, "")));

  const suffixAmt = text.match(/(\d[\d,]{3,}(?:\.\d+)?)\s*(?:hold|lien|roko|ka\s+hold|rupay|rupees|rs\b|inr\b)/i);
  if (suffixAmt) return round2(parseFloat(suffixAmt[1].replace(/,/g, "")));

  return 0;
}

function extractZoneRef(text: string, defaultZone?: string): string {
  const levelMatch = text.match(/\b(B\d+|L\d+|GF|TF|\d+F)\b/i);
  const elemMatch = text.match(/\b(D-?WALL-?[A-Z0-9-]+|SHAFT-?[A-Z0-9-]+|TBM-?[A-Z0-9-]+|TUNNEL-?[A-Z0-9-]+|PILE-?[A-Z0-9-]+|RING-?[A-Z0-9-]+|C\d+|COL-?\d+|F\d+|GRID-?[A-Z0-9-]+|PIER-?\d+|GIRDER-?[A-Z0-9-]+|SW-?\d+)\b/i);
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

  const qtyMatch = rawText.match(/(\d[\d,]*(?:\.\d+)?)\s*(cum|m3|sqm|m2|rmt|mt|kg|bags?)\b/i);
  const measuredQty = qtyMatch ? round2(parseFloat(qtyMatch[1].replace(/,/g, ""))) : null;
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
    if (/\b(cyclone|toofan|aandhi|wind\s*gust|high\s*wind|crane)\b/i.test(rawText)) {
      codeRefs.add("IS 875 (Part 3) / IS 4573 Crane Lockout");
    } else if (/\b(rfi|uncharted|water\s+main|utility\s+strike|gangplank|temp(?:orary)?\s+(?:walkway|bridge|decking|shoring))\b/i.test(rawText)) {
      codeRefs.add("ISO 19650 Field RFI / Temporary Works PTW");
    } else {
      codeRefs.add("BOCW Act / IS 3696 Safety");
    }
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

  const isTempWorks = /\b(gangplank|footbridge|temp(?:orary)?\s+(?:walkway|bridge|decking|shoring)|chalne\s+ka\s+rasta|pedestrian\s+(?:path|access|bridge|walkway)|acoustic\s+shroud)\b/i.test(rawText);
  const isRfi = /\b(rfi|uncharted|water\s+main|utility\s+strike|drawing\s+clarification|design\s+conflict)\b/i.test(rawText);
  const isSpecialReq = /\b(bmc|municipal|resident|vip|heritage|special\s+request)\b/i.test(rawText);
  const scopeClassification: ParsedVernacularFieldUpdate["scopeClassification"] = isTempWorks
    ? "TEMPORARY_WORKS"
    : isRfi
    ? "OUT_OF_SCOPE_RFI"
    : isSpecialReq
    ? "SPECIAL_STAKEHOLDER_REQUEST"
    : "IN_SCOPE";

  const rippleSet = new Set<NonNullable<ParsedVernacularFieldUpdate["rippleTargets"]>[number]>();
  if (captureType === "SAFETY_OBSERVATION") rippleSet.add("SAFETY_PTW");
  if (/\b(cyclone|toofan|aandhi|wind|hawa\s+(?:bahut\s+)?tez|hook\s+hil|water\s+main|uncharted|kaam\s+roko|stop\s*work)\b/i.test(rawText)) {
    rippleSet.add("SCHEDULE_HINDRANCE");
  }
  if (captureType === "NCR_DEFECT" || withholdingLienInr > 0) rippleSet.add("QUALITY_NCR_LIEN");
  if (isTempWorks || isRfi || isSpecialReq) {
    rippleSet.add("BIM_BCF_RFI");
    rippleSet.add("COMMERCIAL_VO");
  }
  if (/\b(cement|sariya|steel|rebar|kam\s+cement|bags?)\b/i.test(rawText)) {
    rippleSet.add("MATERIAL_CLAUSE42");
  }

  const overcomeStrategy =
    scopeClassification === "TEMPORARY_WORKS"
      ? "Track via BCF 3.0 Spatial Pin (non-permanent BIM) + Temporary Works PTW (IS 875 linked) + Quarantined Extra Item VO requiring PMC & Employer dual sign-off."
      : scopeClassification === "OUT_OF_SCOPE_RFI"
      ? "Raise BCF 3.0 Field RFI anchored to zone + log Employer-Compensable Hindrance (SCL EOT) + pause affected CPM critical activity."
      : scopeClassification === "SPECIAL_STAKEHOLDER_REQUEST"
      ? "Log auditable Special Stakeholder Request -> route through Variation Gate (ARCHITECT + HOMEOWNER approval) before commercial inclusion."
      : null;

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
    scopeClassification,
    rippleTargets: Array.from(rippleSet),
    overcomeStrategy,
    ingressMode: "DETERMINISTIC_OFFLINE_FALLBACK",
    needsSemanticEnrichment: true,
  };
}
