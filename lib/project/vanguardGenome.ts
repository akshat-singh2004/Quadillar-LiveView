/**
 * QUADILLAR LIVEVIEW — CANONICAL PROJECT GENOME (SINGLE SOURCE OF TRUTH)
 * Project: Project Vanguard Commercial Hub (UP-LDA-VANGUARD-CAMPUS)
 * Location: Gomti Nagar Extension, Lucknow, Uttar Pradesh (26.8467° N, 80.9462° E)
 *
 * Every view (Command Center, 3D BIM Twin, 360° LiDAR Reality Tour, DPR,
 * Agent Governors, and BSA Section 63 Ledger) imports its baseline from here.
 */

export type DisciplineId =
  | "STRUCTURAL"
  | "HVAC"
  | "PLUMBING"
  | "ELECTRICAL"
  | "ARCHITECTURE"
  | "SITE_PLANT";

export interface ArchitecturalBitSpec {
  bitId: "BIT-1" | "BIT-2" | "BIT-3" | "BIT-4" | "BIT-5" | "BIT-6";
  code: string;
  name: string;
  shortTitle: string;
  elevationLabel: string;
  elevationM: number;
  worldPos: [number, number, number];
  dimensionsM: [number, number, number]; // [width X, height Y, depth Z]
  structuralSystem: string;
  mepSystem: string;
  architecturalSpec: string;
  completionPct: number;
  allocatedBudgetCr: number;
  status: "CERTIFIED" | "ACTIVE_EXECUTION" | "SNAG_FLAGGED";
  activeIssueId?: string;
}

export interface SpatialTelemetryPin {
  pinId: string;
  type: "SNAG" | "NCR" | "CRANE" | "SENSOR";
  bitId: ArchitecturalBitSpec["bitId"];
  title: string;
  discipline: DisciplineId;
  worldPos: [number, number, number];
  metricLabel: string;
  severity: "NOMINAL" | "MINOR" | "RESOLVED_CERTIFIED";
  description: string;
  routeLink: string;
}

export const VANGUARD_GENOME = {
  projectId: "scale-model-01",
  projectName: "Physical Scale Model — Live Bench",
  subtitle: "Clean Baseline • Awaiting Physical Scale-Model Capture, BIM & Financial Inputs",
  coordinates: { lat: 26.8467, lng: 80.9462, datumRlM: 0.0 },

  financials: {
    epcBaselineCr: 0.0,
    epcBaselineInr: 0,
    retentionPct: 0.0,
    statutoryRetentionCr: 0.0,
    certifiedToDateCr: 0.0,
    overallPhysicalProgressPct: 0.0,
    cpi: 0.0,
    spi: 0.0,
  },

  mepPlant: {
    totalCoolingTr: 0,
    chillerConfig: "No MEP plant configured",
    liftCoreConfig: "No vertical transport configured",
    riserSyncStatus: "Awaiting BIM / IFC upload",
  },

  craneTelemetry: {
    craneId: "NONE",
    model: "Unassigned",
    jibRadiusM: 0.0,
    hookHeightM: 0.0,
    basePos: [0, 0, 0] as [number, number, number],
    azimuthDeg: 0.0,
    trolleyRadiusM: 0.0,
    targetZone: "No active crane telemetry",
    latencyMs: 0,
  },

  bits: [] as ArchitecturalBitSpec[],

  spatialPins: [] as SpatialTelemetryPin[],

  governors: [
    {
      id: "ARGUS",
      role: "Site CV & Spatial Radar",
      status: "STANDBY",
      summary: "Awaiting physical scale-model captures and spatial telemetry.",
      metric: "0 Scans",
    },
    {
      id: "MIDAS",
      role: "Commercial & Billing",
      status: "STANDBY",
      summary: "No BOQ, RA bills, or escrow liens recorded yet.",
      metric: "₹0.00",
    },
    {
      id: "MINERVA",
      role: "3D BIM & Spatial LOD",
      status: "STANDBY",
      summary: "Upload a reference IFC/GLB or run MapAnything 3D reconstruction.",
      metric: "0 Zones",
    },
    {
      id: "HERMES",
      role: "Notarization Core",
      status: "STANDBY",
      summary: "BSA Section 63 ledger initialized clean — awaiting first verified event.",
      metric: "Block #0",
    },
  ],
};
