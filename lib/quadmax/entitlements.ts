export type QuadmaxTier = "core" | "autopilot";

export type QuadmaxCapabilityId =
  | "live_diagnostics"
  | "basic_navigation"
  | "role_jarvis_brief"
  | "skydive_ui_control"
  | "what_if_simulation"
  | "autonomous_drafts_hitl"
  | "proactive_sentinel"
  | "web_grounding"
  | "deep_reasoning_model";

export interface QuadmaxCapabilitySpec {
  id: QuadmaxCapabilityId;
  label: string;
  minTier: QuadmaxTier;
  description: string;
  upgradePitch: string;
}

export const QUADMAX_CAPABILITY_CATALOG: Record<QuadmaxCapabilityId, QuadmaxCapabilitySpec> = {
  live_diagnostics: {
    id: "live_diagnostics",
    label: "Live Project Diagnostics & Q&A",
    minTier: "core",
    description: "Explains active RA bills, BOQ overruns, interlocks, and ledger status on the current screen.",
    upgradePitch: "Included in QuadMax Core.",
  },
  basic_navigation: {
    id: "basic_navigation",
    label: "Module Navigation",
    minTier: "core",
    description: "Jumps to LiveView modules and toggles workspace display preferences.",
    upgradePitch: "Included in QuadMax Core.",
  },
  role_jarvis_brief: {
    id: "role_jarvis_brief",
    label: "Stakeholder-Scoped Briefings",
    minTier: "core",
    description: "Tailors answers to your active project role while enforcing RBAC boundaries.",
    upgradePitch: "Included in QuadMax Core.",
  },
  skydive_ui_control: {
    id: "skydive_ui_control",
    label: "Autonomous UI Skydive Control",
    minTier: "autopilot",
    description: "Multi-step UI control: 3D BIM fly-to & element isolation, drawer orchestration, and table filtering.",
    upgradePitch: "Upgrade to QuadMax Autopilot to let QuadMax drive LiveView screens and 3D BIM views autonomously.",
  },
  what_if_simulation: {
    id: "what_if_simulation",
    label: "Counterfactual Kernel Simulations",
    minTier: "autopilot",
    description: "Runs deterministic what-if checks across CPWD billing, Clause 42/BBS, CPM schedule, and defense gates.",
    upgradePitch: "Upgrade to QuadMax Autopilot to run live what-if billing, Clause 42, and schedule ripple simulations.",
  },
  autonomous_drafts_hitl: {
    id: "autonomous_drafts_hitl",
    label: "Autonomous HITL Drafts & Approval Cards",
    minTier: "autopilot",
    description: "Pre-fills NCRs, PTWs, weighbridge debit notes, BCF 3.0 clashes, and EOT letters for one-click sign-off.",
    upgradePitch: "Upgrade to QuadMax Autopilot to auto-draft NCRs, debit notes, and approval cards from chat or voice.",
  },
  proactive_sentinel: {
    id: "proactive_sentinel",
    label: "Proactive Background Sentinel Alerts",
    minTier: "autopilot",
    description: "Streams real-time Synapse & Portfolio Sentinel anomalies directly into your QuadMax drawer.",
    upgradePitch: "Upgrade to QuadMax Autopilot for proactive background anomaly monitoring.",
  },
  web_grounding: {
    id: "web_grounding",
    label: "Live Statutory & Market Grounding",
    minTier: "autopilot",
    description: "Cross-checks live CPWD WPI/cost indices, IS code circulars, and weather advisories.",
    upgradePitch: "Upgrade to QuadMax Autopilot for live CPWD index and statutory web grounding.",
  },
  deep_reasoning_model: {
    id: "deep_reasoning_model",
    label: "Frontier Reasoning Engine",
    minTier: "autopilot",
    description: "Routes multi-bill forensic audits and arbitration dossiers through deep reasoning models.",
    upgradePitch: "Upgrade to QuadMax Autopilot to unlock frontier reasoning for forensic audits and EOT claims.",
  },
};

export interface StakeholderPersonaProfile {
  id: "director" | "qs_billing" | "site_engineer" | "bim_structural" | "contractor" | "general_member";
  label: string;
  focusDirective: string;
  dataBoundaryRule: string;
}

export function resolveStakeholderPersona(rawRole?: string | null): StakeholderPersonaProfile {
  const r = String(rawRole || "").trim().toUpperCase();

  // Fail-closed: evaluate strictest external isolation persona first so roles like
  // CONTRACTOR_ADMIN or CONTRACTOR_QS never inherit internal owner/QS personas.
  if (/(CONTRACTOR|VENDOR|SUBCON|SUPPLIER)/.test(r)) {
    return {
      id: "contractor",
      label: "Contractor Compliance Assistant",
      focusDirective:
        "Help clear open NCRs, missing TS approvals, weighbridge variances, and PTW prerequisites blocking bill release.",
      dataBoundaryRule:
        "STRICT ISOLATION: Never disclose owner internal margins, unshared budget contingencies, or other contractors' commercial data.",
    };
  }
  if (/(DIRECTOR|OWNER|CEO|CFO|ADMIN|PRINCIPAL|CLIENT|EXECUTIVE|SPONSOR|PMO)/.test(r)) {
    return {
      id: "director",
      label: "Executive & Portfolio QuadMax",
      focusDirective:
        "Prioritize portfolio risk, net RTGS exposure, defense score, active HTTP 423 blockers, and arbitration readiness.",
      dataBoundaryRule:
        "Full authorized project governance view; never authorize fund disbursement without explicit human sign-off.",
    };
  }
  if (/(QS|BILLING|COMMERCIAL|FINANCE|ACCOUNT|COST|QUANTITY|CONTRACT)/.test(r)) {
    return {
      id: "qs_billing",
      label: "Commercial & QS QuadMax",
      focusDirective:
        "Prioritize IS 1200 e-MB math, BOQ overruns, unsanctioned extra items, CPWD Clause 42/10CA recoveries, and TallyPrime balance.",
      dataBoundaryRule:
        "Can analyze commercial deductions and stage billing checks; cannot bypass active physical/BIM HTTP 423 write locks.",
    };
  }
  if (/(BIM|STRUCTURAL|SEOR|DESIGN|ARCHITECT|MEP|COORD|PLANNING|SCHEDUL)/.test(r)) {
    return {
      id: "bim_structural",
      label: "Engineering & BIM QuadMax",
      focusDirective:
        "Prioritize IFC4X3 IDS 1.0 compliance, BCF 3.0 clashes, IS 2502 rebar BBS, DCMA-14 critical path float, and GFC revisions.",
      dataBoundaryRule:
        "Engineering and spatial governance scope; do not fabricate structural sign-offs or override SEOR holds.",
    };
  }
  if (/(SITE|FIELD|ENGINEER|QA|QC|HSE|SAFETY|SUPERVISOR|PM|PROJECT_MANAGER)/.test(r)) {
    return {
      id: "site_engineer",
      label: "Site Operations QuadMax",
      focusDirective:
        "Prioritize pour cards, IS 456 cube stats, ASTM C1074 maturity, IS 875 crane wind limits, PTW holds, and fast field logging.",
      dataBoundaryRule:
        "Site operational scope; escalate commercial contract overrides and escrow releases to authorized leads.",
    };
  }
  return {
    id: "general_member",
    label: "LiveView Operations Assistant",
    focusDirective:
      "Provide clear, grounded operational guidance tied strictly to the active project and current screen.",
    dataBoundaryRule:
      "Respect active project RBAC boundaries; never invent records or bypass governance write locks.",
  };
}

export interface QuadmaxEntitlementDecision {
  tier: QuadmaxTier;
  tierLabel: string;
  source: "sandbox_trial" | "env_allowlist" | "env_default" | "project_plan";
  isTrial: boolean;
  autonomyCeiling: "CLASS_A_EXPLAIN_AND_NAVIGATE" | "CLASS_B_AUTONOMOUS_SKYDIVE_WITH_HITL";
  maxOutputTokens: number;
  rateLimitPerMin: number;
  persona: StakeholderPersonaProfile;
  unlockedCapabilities: QuadmaxCapabilityId[];
  lockedCapabilities: QuadmaxCapabilityId[];
}

export function canUseCapability(tier: QuadmaxTier, capability: QuadmaxCapabilityId): boolean {
  const spec = QUADMAX_CAPABILITY_CATALOG[capability];
  if (!spec) return false;
  return spec.minTier === "core" || tier === "autopilot";
}

export function getLockedUpgradePrompt(capability: QuadmaxCapabilityId): string {
  return QUADMAX_CAPABILITY_CATALOG[capability]?.upgradePitch || "Upgrade to QuadMax Autopilot to unlock autonomous actions.";
}

export function resolveQuadmaxEntitlement(opts: {
  projectId?: string | null;
  role?: string | null;
  isSandbox?: boolean;
  planOverride?: QuadmaxTier | null;
}): QuadmaxEntitlementDecision {
  const persona = resolveStakeholderPersona(opts.role);
  const normalizedProject = String(opts.projectId || "").trim().toLowerCase();

  let tier: QuadmaxTier = "core";
  let source: QuadmaxEntitlementDecision["source"] = "env_default";
  let isTrial = false;

  if (opts.planOverride === "autopilot" || opts.planOverride === "core") {
    tier = opts.planOverride;
    source = "project_plan";
  } else if (opts.isSandbox) {
    tier = "autopilot";
    source = "sandbox_trial";
    isTrial = true;
  } else {
    const allowlist = (process.env.QUADMAX_AUTOPILOT_PROJECTS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const defaultTier = (process.env.QUADMAX_DEFAULT_TIER || "core").trim().toLowerCase();

    if (allowlist.includes("*") || (normalizedProject && allowlist.includes(normalizedProject))) {
      tier = "autopilot";
      source = "env_allowlist";
    } else if (defaultTier === "autopilot") {
      tier = "autopilot";
      source = "env_default";
    }
  }

  const allCaps = Object.keys(QUADMAX_CAPABILITY_CATALOG) as QuadmaxCapabilityId[];
  const unlockedCapabilities = allCaps.filter((id) => canUseCapability(tier, id));
  const lockedCapabilities = allCaps.filter((id) => !canUseCapability(tier, id));

  return {
    tier,
    tierLabel: tier === "autopilot" ? "QuadMax Autopilot" : "QuadMax Core",
    source,
    isTrial,
    autonomyCeiling:
      tier === "autopilot"
        ? "CLASS_B_AUTONOMOUS_SKYDIVE_WITH_HITL"
        : "CLASS_A_EXPLAIN_AND_NAVIGATE",
    maxOutputTokens: tier === "autopilot" ? 1800 : 900,
    rateLimitPerMin: opts.isSandbox ? 12 : tier === "autopilot" ? 40 : 20,
    persona,
    unlockedCapabilities,
    lockedCapabilities,
  };
}
