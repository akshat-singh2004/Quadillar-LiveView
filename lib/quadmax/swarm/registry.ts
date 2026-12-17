export type SwarmAgentId =
  | "supervisor"
  | "qa_bim_sentinel"
  | "site_physics_safety"
  | "materials_clause42"
  | "commercial_escrow"
  | "schedule_eot"
  | "field_intake_bsa63";

export interface SwarmAgentSpec {
  id: SwarmAgentId;
  name: string;
  shortLabel: string;
  objectives: string[];
  ownedRoutes: string[];
  permittedTools: string[];
  autonomyCeiling: string;
  directive: string;
  defaultSpatialFocus: string[];
}

export interface SwarmDispatchDecision {
  primary: SwarmAgentSpec;
  secondary: SwarmAgentSpec | null;
  matchedSignals: string[];
  spatialFocusIds: string[];
}

export const SWARM_AGENTS: Record<SwarmAgentId, SwarmAgentSpec> = {
  supervisor: {
    id: "supervisor",
    name: "Quadmax Operations Supervisor",
    shortLabel: "Supervisor",
    objectives: [
      "Triage executive status check-ins and cross-module operational questions",
      "Synthesize active holds across quality, materials, safety, and RA billing",
      "Enforce strict Quadillar LiveView domain boundaries",
    ],
    ownedRoutes: ["/", "/console", "/workspace", "/sandbox", "/executive/war-room"],
    permittedTools: ["project_ledger_summary", "defense_gate_status", "readiness_snapshot"],
    autonomyCeiling: "Read-only synthesis and specialist routing; never overrides hard interlocks.",
    directive:
      "Lead with active blockers (open NCR liens, material variance, schedule holds) in 2-3 sharp sentences and offer one concrete next module action.",
    defaultSpatialFocus: ["GRID-C3-GIRDER", "CORE-SW-B2", "WB-HQ-2026-0608"],
  },
  qa_bim_sentinel: {
    id: "qa_bim_sentinel",
    name: "QA-BIM Sentinel",
    shortLabel: "QA-BIM",
    objectives: [
      "Track open NCR holds, pour cards, IS 13311 NDT/UPV tests, and 28-day cube compliance",
      "Audit IFC4 / buildingSMART IDS 1.0 violations and coordinate BCF 3.0 pin handoffs",
      "Verify 4K vision defect scans and anti-spoof evidence checks",
    ],
    ownedRoutes: [
      "/quality/ncr",
      "/quality/pour-cards",
      "/quality/governance-hub",
      "/quality/scan-vs-bim",
      "/site/ndt",
      "/site/digital-twin",
      "/engineering/clashes",
    ],
    permittedTools: [
      "/api/v2/ifc-ids-audit",
      "/api/v2/bcf-export",
      "/api/v2/media/ai-audit",
      "/api/vision-spoof-check",
    ],
    autonomyCeiling: "Can draft NCRs and BCF 3.0 topics; closing NCR holds requires QA/Admin sign-off.",
    directive:
      "Cite exact NCR IDs, structural grid locations (e.g., Grid C-3 Girder, Core Shear Wall Grid B-2), IS 456 / IS 13311 test values, and required closure proof.",
    defaultSpatialFocus: ["GRID-C3-GIRDER", "CORE-SW-B2"],
  },
  site_physics_safety: {
    id: "site_physics_safety",
    name: "Site Physics & Safety Sentinel",
    shortLabel: "Physics & HSE",
    objectives: [
      "Enforce ASTM C1074 concrete maturity deshuttering thresholds",
      "Monitor IS 6403 geotechnical bearing capacity and IS 875 15 m/s tower-crane wind lockouts",
      "Govern Permit-to-Work (PTW) clearances and active site safety interlocks",
    ],
    ownedRoutes: [
      "/safety/ptw",
      "/site/wind-stability",
      "/engineering/concrete-maturity",
      "/engineering/geotechnical",
      "/operations/plant-machinery",
    ],
    permittedTools: ["/api/v2/site-physics", "/api/weather/live", "/api/telemetry/lorawan-maturity"],
    autonomyCeiling: "Can recommend immediate safety/deshutter holds; never relaxes physics cutoffs.",
    directive:
      "State deterministic engineering cutoffs clearly (e.g., 15 m/s crane wind stop, ASTM C1074 strength maturity) and flag any open safety prerequisite before execution.",
    defaultSpatialFocus: ["TC-01", "CORE-SW-B2"],
  },
  materials_clause42: {
    id: "materials_clause42",
    name: "Materials & Clause 42 Auditor",
    shortLabel: "Materials / Cl.42",
    objectives: [
      "Audit weighbridge inward tickets against IS 2502 / IS 13920 Rebar BBS theoretical tonnage",
      "Enforce CPWD Clause 42 tolerances (Cement ±3%, Steel ±2%) and 2x penal recovery",
      "Flag lean-mix IS 456 quality holds and e-Way/ULIP supply-chain mismatches",
    ],
    ownedRoutes: [
      "/materials/reconciliation",
      "/site/gate-inward",
      "/engineering/bbs",
    ],
    permittedTools: [
      "/api/v2/clause42-eot",
      "/api/v2/rebar-bbs",
      "/api/supply-chain/eway-ulip-audit",
    ],
    autonomyCeiling: "Automated variance calculation and hold flagging; commercial recovery requires review.",
    directive:
      "Quantify exact tonnage/percentage variance against CPWD Clause 42 limits (±2% steel, ±3% cement), cite weighbridge slip IDs (e.g., WB-HQ-2026-0608), and state penal recovery exposure.",
    defaultSpatialFocus: ["WB-HQ-2026-0608"],
  },
  commercial_escrow: {
    id: "commercial_escrow",
    name: "Commercial & Escrow Controller",
    shortLabel: "Commercial / RA",
    objectives: [
      "Maintain zero-drift parity between IS 1200 e-MB takeoffs, RA Bills, and TallyPrime XML",
      "Enforce non-bypassable NCR and Clause 42 escrow withholding liens on RA Bill payouts",
      "Compute CPWD Clause 10CA/10CC WPI price escalation and GST/TDS/BOCW/Retention cascades",
    ],
    ownedRoutes: [
      "/finance/measurement-book",
      "/finance/ra-bills",
      "/finance/payment-applications",
      "/finance/price-escalation",
      "/system/commercial-gates",
    ],
    permittedTools: [
      "/api/v2/cpwd-billing",
      "/api/v2/project-ledger/export",
      "/api/escrow-gate",
    ],
    autonomyCeiling: "Strictly read/draft and lien-enforcement only (MONEY_ACTIONS disabled; zero autonomous payouts).",
    directive:
      "Show exact withholding rupees in Indian format (₹), identify which NCR or Clause 42 holds block RA Bill release, and point to e-MB/XLSX/TallyPrime export readiness.",
    defaultSpatialFocus: ["GRID-C3-GIRDER", "CORE-SW-B2", "WB-HQ-2026-0608"],
  },
  schedule_eot: {
    id: "schedule_eot",
    name: "Schedule & EOT Strategist",
    shortLabel: "Schedule / EOT",
    objectives: [
      "Run topological CPM critical-path audits, Primavera P6 .XER ingestion, and DCMA-14 checks",
      "Track ISO 21508 Earned Value Management (EVM) S-Curves, SPI, and CPI",
      "Resolve SCL Delay Protocol concurrency and CPWD Clause 2/5 Extension of Time (EOT) exposure",
    ],
    ownedRoutes: [
      "/schedule/gantt",
      "/executive/evm-scurve",
      "/commercial/hindrance-eot",
      "/engineering/4d-simulator",
      "/contracts/claims-disputes",
      "/contracts/variations",
      "/milestones",
    ],
    permittedTools: ["/api/v2/schedule-cpm", "/api/v2/clause42-eot"],
    autonomyCeiling: "Computes critical-path slippage and drafts Clause 2/5 notices for Director approval.",
    directive:
      "Focus on critical-path float impact, concurrency ownership (employer vs. contractor), and verifiable hindrance records required for Clause 2/5 EOT.",
    defaultSpatialFocus: ["L3-L4-FRAME", "TC-01"],
  },
  field_intake_bsa63: {
    id: "field_intake_bsa63",
    name: "Field Intake & BSA-63 Vault",
    shortLabel: "Field / BSA-63",
    objectives: [
      "Parse Hinglish WhatsApp site intake and offline PWA outbox logs into the SHA-256 ledger",
      "Verify cryptographic hash chains, RFC 3161 TSA timestamps, and BSA Section 63 certificates",
      "Package one-click Bank & Arbitration Dossier (.zip) bundles",
    ],
    ownedRoutes: [
      "/closeout/audit-vault",
      "/closeout/bsa-certificate",
      "/closeout/verify-dossier",
      "/site/dpr",
      "/voice",
      "/handover/as-built",
      "/handover/punch-list",
    ],
    permittedTools: [
      "/api/v2/project-ledger/dossier",
      "/api/v2/offline-sync",
      "/api/v2/vernacular-intake",
      "/api/audit/verify-chain",
    ],
    autonomyCeiling: "Appends hashed field evidence and builds dossiers; cannot mutate or delete sealed hashes.",
    directive:
      "Confirm cryptographic chain integrity (SHA-256 + RFC 3161 TSA), BSA Section 63 admissibility readiness, and offline-sync deduplication status.",
    defaultSpatialFocus: ["B1-RAFT-01", "CORE-SW-B2"],
  },
};

const SIGNAL_RULES: Array<{ agent: SwarmAgentId; pattern: RegExp; weight: number; tag: string }> = [
  { agent: "qa_bim_sentinel", pattern: /\b(ncr|honeycomb|cube|upv|ndt|sonreb|is\s*13311|is\s*456|pour\s*card|ifc|ids|bcf|bim|clash|snag|girder|shear\s*wall|3d|digital\s*twin)\b/i, weight: 3, tag: "qa_bim" },
  { agent: "materials_clause42", pattern: /\b(weighbridge|wb-|steel|tmt|fe550|cement|clause\s*42|rebar|bbs|is\s*2502|shortage|variance|reconciliation|gate\s*inward|eway|ulip|penal\s*recovery)\b/i, weight: 3, tag: "materials_cl42" },
  { agent: "commercial_escrow", pattern: /\b(ra\s*bill|e-?mb|measurement\s*book|escrow|lien|withhold|billing|payout|tally|10ca|10cc|gst|tds|bocw|retention|invoice|payment)\b/i, weight: 3, tag: "commercial" },
  { agent: "site_physics_safety", pattern: /\b(wind|crane|15\s*m\/s|is\s*875|ptw|permit|safety|maturity|deshutter|astm\s*c1074|geotech|sbc|is\s*6403|hse)\b/i, weight: 3, tag: "physics_hse" },
  { agent: "schedule_eot", pattern: /\b(cpm|gantt|xer|primavera|dcma|evm|s-?curve|spi|cpi|eot|hindrance|delay|scl|clause\s*[25]|critical\s*path|float|milestone)\b/i, weight: 3, tag: "schedule_eot" },
  { agent: "field_intake_bsa63", pattern: /\b(bsa|section\s*63|dossier|arbitration|sha-?256|hash\s*chain|rfc\s*3161|whatsapp|hinglish|offline|outbox|pwa|dpr|voice|audit\s*vault)\b/i, weight: 3, tag: "field_bsa63" },
];

export function routeToSwarmAgent(prompt: string, pathname = "/"): SwarmDispatchDecision {
  const scores: Record<SwarmAgentId, number> = {
    supervisor: 0,
    qa_bim_sentinel: 0,
    site_physics_safety: 0,
    materials_clause42: 0,
    commercial_escrow: 0,
    schedule_eot: 0,
    field_intake_bsa63: 0,
  };
  const matchedSignals: string[] = [];

  for (const rule of SIGNAL_RULES) {
    if (rule.pattern.test(prompt)) {
      scores[rule.agent] += rule.weight;
      matchedSignals.push(rule.tag);
    }
  }

  // Soft contextual boost (+1) from the user's active LiveView route
  const cleanPath = (pathname || "/").toLowerCase();
  for (const spec of Object.values(SWARM_AGENTS)) {
    if (spec.id === "supervisor") continue;
    if (spec.ownedRoutes.some((r) => cleanPath === r || cleanPath.startsWith(`${r}/`))) {
      scores[spec.id] += 1;
      matchedSignals.push(`route:${spec.id}`);
    }
  }

  const ranked = (Object.keys(scores) as SwarmAgentId[])
    .filter((id) => id !== "supervisor" && scores[id] > 0)
    .sort((a, b) => scores[b] - scores[a]);

  // If no domain signal matched strongly (e.g., general check-in or off-topic test), route to Supervisor
  const primaryId: SwarmAgentId =
    ranked.length > 0 && scores[ranked[0]] >= 2
      ? ranked[0]
      : ranked.length > 0 && scores[ranked[0]] >= 1 && prompt.trim().length > 24
        ? ranked[0]
        : "supervisor";

  const secondaryId: SwarmAgentId | null =
    ranked.length > 1 && scores[ranked[1]] >= 2 && ranked[1] !== primaryId ? ranked[1] : null;

  const primary = SWARM_AGENTS[primaryId];
  const secondary = secondaryId ? SWARM_AGENTS[secondaryId] : null;

  // Derive targeted 3D spatial element focus tags from prompt mentions + primary agent defaults
  const focus = new Set<string>();
  if (/ncr-hq-2026-001|c-3|girder|honeycomb/i.test(prompt)) focus.add("GRID-C3-GIRDER");
  if (/ncr-hq-2026-002|b-2|shear\s*wall|cube|upv|sonreb/i.test(prompt)) focus.add("CORE-SW-B2");
  if (/wb-hq-2026-0608|weighbridge|steel|tmt|2\.84|560/i.test(prompt)) focus.add("WB-HQ-2026-0608");
  if (/crane|wind|15\s*m\/s|tc-01/i.test(prompt)) focus.add("TC-01");
  if (focus.size === 0) {
    primary.defaultSpatialFocus.forEach((id) => focus.add(id));
  }

  return {
    primary,
    secondary,
    matchedSignals,
    spatialFocusIds: Array.from(focus),
  };
}
