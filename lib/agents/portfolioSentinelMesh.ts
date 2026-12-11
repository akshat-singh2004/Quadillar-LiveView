import { VANGUARD_GENOME } from "@/lib/project/vanguardGenome";

export type AgentTier = "MANAGEMENT" | "SUB_AGENT" | "MICRO_AGENT" | "CUSTOM";

export type ScopeDomainId =
  | "ALL_SCOPES"
  | "PRINCIPAL_ARCHITECT"
  | "SPATIAL_MILLIMETER_QA"
  | "STRUCTURAL_IS456"
  | "COMMERCIAL_ESCROW"
  | "SCHEDULE_SEQUENCE";

export interface HierarchicalAgentNode {
  id: string;
  tier: AgentTier;
  parentAgentId?: string;
  name: string;
  scope: ScopeDomainId;
  precisionSpec: string;
  mandate: string;
}

export interface SiteWrongdoingAlert {
  alertId: string;
  projectId: string;
  projectName: string;
  location: string;
  floorOrZone: string;
  scope: Exclude<ScopeDomainId, "ALL_SCOPES">;
  severity: "CRITICAL" | "HIGH" | "WATCH";
  deviationMetric: string;
  headline: string;
  detail: string;
  standardRef: string;
  financialImpactInr: number;
  deepLink: { label: string; href: string };
}

export interface PortfolioProjectNode {
  projectId: string;
  code: string;
  name: string;
  subtitle: string;
  location: string;
  architectLead: string;
  contractValueCr: number;
  retentionCr: number;
  certifiedCr: number;
  physicalPct: number;
  cpi: number;
  lidarRmsMm: number;
  status: "HOLD_ACTIVE" | "DEVIATION_FLAGGED" | "NOMINAL";
  activeAlerts: SiteWrongdoingAlert[];
}

export const SCOPE_DOMAINS: Array<{ id: ScopeDomainId; label: string }> = [
  { id: "ALL_SCOPES", label: "All Domains (360°)" },
  { id: "PRINCIPAL_ARCHITECT", label: "Principal Architect & GFC" },
  { id: "SPATIAL_MILLIMETER_QA", label: "Millimeter Spatial & LiDAR" },
  { id: "STRUCTURAL_IS456", label: "Structural & IS 456 QA" },
  { id: "COMMERCIAL_ESCROW", label: "Commercial & Escrow" },
  { id: "SCHEDULE_SEQUENCE", label: "CPM & Build Sequence" },
];

export const HIERARCHICAL_AGENT_MESH: HierarchicalAgentNode[] = [
  {
    id: "PRIME-COMMAND",
    tier: "MANAGEMENT",
    name: "PRIME-COMMAND (Portfolio Executive)",
    scope: "ALL_SCOPES",
    precisionSpec: "10-Site Cross-Correlation • 1.0 mm Floor",
    mandate: "Synthesizes anomalies, out-of-sequence builds, and financial liens across all 10 portfolio sites.",
  },
  {
    id: "MINERVA-ARCH",
    tier: "MANAGEMENT",
    name: "MINERVA-ARCH (Principal Architect)",
    scope: "PRINCIPAL_ARCHITECT",
    precisionSpec: "LOD-400 IFC / GFC Gridline Tolerance ±2.0 mm",
    mandate: "Guards architectural intent, facade/wall gridlines, spatial volumes, and Revit As-Built reconciliation.",
  },
  {
    id: "MIDAS-COMMERCIAL",
    tier: "MANAGEMENT",
    name: "MIDAS-COMMERCIAL (Escrow & QS)",
    scope: "COMMERCIAL_ESCROW",
    precisionSpec: "₹1 Precision • CPWD Cl. 42 & UP-LDA Escrow",
    mandate: "Couples physical BIM/QA deviations directly to RA bill payment freezes and retention ledgers.",
  },
  {
    id: "ARGUS-SPATIAL",
    tier: "SUB_AGENT",
    parentAgentId: "MINERVA-ARCH",
    name: "ARGUS-SPATIAL (4-Ray LiDAR/IR)",
    scope: "SPATIAL_MILLIMETER_QA",
    precisionSpec: "905nm LiDAR + LWIR + 24GHz mmWave (±1.8 mm RMS)",
    mandate: "Fuses 4-spectrum rays to detect millimeter structural drift, gypsum plenum cavities, and cardboard spoofs.",
  },
  {
    id: "VULCAN-STRUCT",
    tier: "SUB_AGENT",
    parentAgentId: "MINERVA-ARCH",
    name: "VULCAN-STRUCT (IS 456 / IS 800)",
    scope: "STRUCTURAL_IS456",
    precisionSpec: "0.01 MPa Core & Ultrasonic Pulse Velocity",
    mandate: "Enforces IS 456:2000 Cl. 17.4.3 cube/core thresholds, rebar cover, and concrete curing maturity.",
  },
  {
    id: "CHRONOS-CPM",
    tier: "SUB_AGENT",
    parentAgentId: "PRIME-COMMAND",
    name: "CHRONOS-CPM (Sequence Sentinel)",
    scope: "SCHEDULE_SEQUENCE",
    precisionSpec: "WBS Lookahead & Pour-Card Gate",
    mandate: "Flags walls, slabs, or MEP risers built ahead of sequence or out of approved GFC revision.",
  },
  {
    id: "μ-GRIDLINE-DELTA",
    tier: "MICRO_AGENT",
    parentAgentId: "ARGUS-SPATIAL",
    name: "μ-GRIDLINE-DELTA (mm Offset)",
    scope: "SPATIAL_MILLIMETER_QA",
    precisionSpec: "ΔX / ΔY / ΔZ Centerline Vector (1 mm)",
    mandate: "Computes exact millimeter offset between as-built wall/column faces and GFC CAD/BIM axes.",
  },
  {
    id: "μ-SEQUENCE-GUARD",
    tier: "MICRO_AGENT",
    parentAgentId: "CHRONOS-CPM",
    name: "μ-SEQUENCE-GUARD (Early Cast)",
    scope: "SCHEDULE_SEQUENCE",
    precisionSpec: "4D BIM Phase vs. Reality Capture",
    mandate: "Detects elements erected ahead of schedule without prerequisite MEP/structural sign-off.",
  },
  {
    id: "μ-LIEN-COUPLER",
    tier: "MICRO_AGENT",
    parentAgentId: "MIDAS-COMMERCIAL",
    name: "μ-LIEN-COUPLER (Kill Switch)",
    scope: "COMMERCIAL_ESCROW",
    precisionSpec: "Atomic Supabase Escrow Lock",
    mandate: "Automatically freezes contractor milestone payouts when a critical NCR or wall offset triggers.",
  },
];

export const PORTFOLIO_10_PROJECTS: PortfolioProjectNode[] = [
  {
    projectId: VANGUARD_GENOME.projectId,
    code: "SCALE-01",
    name: VANGUARD_GENOME.projectName,
    subtitle: VANGUARD_GENOME.subtitle,
    location: "Lucknow, Uttar Pradesh",
    architectLead: "Unassigned",
    contractValueCr: 0,
    retentionCr: 0,
    certifiedCr: 0,
    physicalPct: 0,
    cpi: 0,
    lidarRmsMm: 0,
    status: "NOMINAL",
    activeAlerts: [],
  },
];

export function resolvePortfolioProject(rawId?: string | null): PortfolioProjectNode {
  if (!rawId) return PORTFOLIO_10_PROJECTS[0];
  const normalized = rawId.trim().toUpperCase();
  if (normalized === "GOMTI-NAGAR-PH1-FITOUT") return PORTFOLIO_10_PROJECTS[0];
  return (
    PORTFOLIO_10_PROJECTS.find(
      (p) => p.projectId.toUpperCase() === normalized || p.code.toUpperCase() === normalized
    ) || PORTFOLIO_10_PROJECTS[0]
  );
}

export function getAllPortfolioAlerts(
  projectIdFilter?: string,
  scopeFilter?: ScopeDomainId
): SiteWrongdoingAlert[] {
  const all = PORTFOLIO_10_PROJECTS.flatMap((p) => p.activeAlerts);
  return all.filter((a) => {
    const matchProj =
      !projectIdFilter || projectIdFilter === "ALL_10" || a.projectId === projectIdFilter;
    const matchScope =
      !scopeFilter || scopeFilter === "ALL_SCOPES" || a.scope === scopeFilter;
    return matchProj && matchScope;
  });
}
