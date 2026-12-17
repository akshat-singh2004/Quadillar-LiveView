import type { SwarmAgentId } from "@/lib/quadmax/swarm/registry";

export type QctHqElementId =
  | "GRID-C3-GIRDER"
  | "CORE-SW-B2"
  | "B1-JOINT-A1"
  | "L5-INNOVATION-DECK"
  | "WING-3DCP-RD"
  | "WB-HQ-2026-0608"
  | "TC-01";

export type QctHqDiscipline =
  | "STRUCTURAL"
  | "ARCHITECTURE"
  | "WING_3DCP"
  | "SITE_PLANT";

export type QctHqElementStatus =
  | "OPEN_HOLD"
  | "VARIANCE_ALERT"
  | "VERIFIED_CLOSED"
  | "MONITORED";

export interface QctHqAttestedElement {
  id: QctHqElementId;
  ifcGlobalId: string;
  ifcClass: string;
  discipline: QctHqDiscipline;
  name: string;
  shortLabel: string;
  elevation: string;
  status: QctHqElementStatus;
  governingAgentId: SwarmAgentId;
  governingAgentName: string;
  financialBadge: string;
  focusTarget: [number, number, number];
  cameraOffset: [number, number, number];
  deepLinkHref: string;
  deepLinkLabel: string;
  attestation: {
    l0Asset: string;
    l1Spec: string;
    l2Field: string;
    l3Commercial: string;
    l4Legal: string;
  };
  evidenceSha256: string;
  specialistPrompt: string;
}

export const QCT_HQ_CANONICAL_IFC = {
  projectId: "QCT-HQ-01",
  projectCode: "QCT-HQ-LKO",
  projectName: "Quadillar ConTech Headquarters",
  subtitle: "G+8 + 2B Flagship ConTech Campus, Digital Twin Operations Center & 3DCP R&D Wing",
  city: "Gomti Nagar Extension, Lucknow, Uttar Pradesh",
  fileName: "QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc",
  publicUrl: "/models/QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc",
  schema: "ISO-10303-21 IFC4",
  sha256: "f1ced42a94c52dff9a6d8b326d1dc0b18383086501f26f98375317f147235de4",
  bytes: 5799,
  contractValueCr: 128.4,
  grossRaBill06Inr: 34200000,
  openNcrLienInr: 245000,
  clause42RecoveryInr: 72800,
  currentStage: "Level 5 Innovation Deck & Cantilever Transfer Slab (+18.60m RL)",
} as const;

export const QCT_HQ_ATTESTED_ELEMENTS: QctHqAttestedElement[] = [
  {
    id: "GRID-C3-GIRDER",
    ifcGlobalId: "2QctHq01L5GirderC3M50A",
    ifcClass: "IfcBeam",
    discipline: "STRUCTURAL",
    name: "Level 5 Cantilever Transfer Girder • Grid C-3",
    shortLabel: "NCR-001 • Grid C-3 Girder",
    elevation: "+18.60m RL (Level 5)",
    status: "OPEN_HOLD",
    governingAgentId: "qa_bim_sentinel",
    governingAgentName: "QA-BIM Sentinel",
    financialBadge: "₹1,45,000 Hold",
    focusTarget: [6.8, 18.6, 4.2],
    cameraOffset: [16, 8, 16],
    deepLinkHref: "/quality/ncr",
    deepLinkLabel: "Open NCR Register",
    attestation: {
      l0Asset: "QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc (SHA-256: f1ced42a94c5…)",
      l1Spec: "M50 Post-Tensioned Transfer Girder | Pour Card PC-HQ-2026-021 | 62.0 m³ | Mix QCT-HQ-M50-OPC53-SF08",
      l2Field: "NCR-HQ-2026-001 (MAJOR, OPEN): 380mm × 140mm soffit honeycombing pocket | IS 13311 UPV 4.56 km/s | Non-shrink structural epoxy grout directed by SEOR",
      l3Commercial: "₹1,45,000 non-bypassable withholding lien blocking RA-BILL-06 (₹3.42 Cr gross) payout release",
      l4Legal: "Evidence SHA-256 a84e2c19…8302 sealed in QCT-HQ-01-BSA63-Arbitration-Dossier.zip",
    },
    evidenceSha256: "a84e2c19f07b3d6514a9e8c2d5f0713b6e2a9c4d8f1b305e7a2c6d9f4b1e8302",
    specialistPrompt:
      "Summarize the active NCR-HQ-2026-001 hold on Level 5 Cantilever Transfer Girder Grid C-3 and exact steps required to clear its ₹1,45,000 lien on RA-BILL-06.",
  },
  {
    id: "CORE-SW-B2",
    ifcGlobalId: "2QctHq02CoreWallB2M40B",
    ifcClass: "IfcWallStandardCase",
    discipline: "STRUCTURAL",
    name: "Core Shear Wall • Grid B-2",
    shortLabel: "NCR-002 • Core Wall B-2",
    elevation: "+14.40m to +18.60m RL (L4–L5)",
    status: "OPEN_HOLD",
    governingAgentId: "qa_bim_sentinel",
    governingAgentName: "QA-BIM Sentinel",
    financialBadge: "₹1,00,000 Hold",
    focusTarget: [-1.2, 16.5, -0.8],
    cameraOffset: [16, 7, 15],
    deepLinkHref: "/site/ndt",
    deepLinkLabel: "Open IS 13311 NDT Ledger",
    attestation: {
      l0Asset: "QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc (SHA-256: f1ced42a94c5…)",
      l1Spec: "M40 Central Lift/Stair Shear Core | Pour Card PC-HQ-2026-022 | IS 456 & IS 13311 Gate",
      l2Field: "NCR-HQ-2026-002 (CRITICAL, OPEN): 28-day IS 516 cube mean 37.56 MPa (<M40 target) & UPV 3.28 km/s (Medium / 29.40 MPa SonReb) — core extraction mandatory",
      l3Commercial: "₹1,00,000 withholding lien (total ₹2,45,000 NCR liens) blocking RA-BILL-06 certification",
      l4Legal: "Evidence SHA-256 f31c9a6e…2864 chained in BSA Section 63 audit vault",
    },
    evidenceSha256: "f31c9a6e2d8b4075e1c4a7f9b2d6083e5a9c1f4d7b0268e3a5c9f1d4b7a02864",
    specialistPrompt:
      "Analyze NCR-HQ-2026-002 on Core Shear Wall Grid B-2 (37.56 MPa cube & 3.28 km/s UPV) and specify the IS 456 / IS 13311 core extraction gate to release the ₹1,00,000 lien.",
  },
  {
    id: "WB-HQ-2026-0608",
    ifcGlobalId: "2QctHq06NorthWeighBrgF",
    ifcClass: "IfcBuildingElementProxy",
    discipline: "SITE_PLANT",
    name: "North Gate Weighbridge & Steel Laydown",
    shortLabel: "WB-0608 • -2.84% Steel",
    elevation: "+0.00m RL (North Gate)",
    status: "VARIANCE_ALERT",
    governingAgentId: "materials_clause42",
    governingAgentName: "Materials & Clause 42 Auditor",
    financialBadge: "₹72,800 Recovery",
    focusTarget: [-14.0, 1.2, -11.5],
    cameraOffset: [14, 10, 14],
    deepLinkHref: "/materials/reconciliation",
    deepLinkLabel: "Open Clause 42 Audit",
    attestation: {
      l0Asset: "Site Telemetry Anchor + Weighbridge Slip WB-HQ-2026-0608",
      l1Spec: "Fe550D CRS TMT Steel reconciled against IS 2502 / IS 13920 Rebar BBS theoretical tonnage",
      l2Field: "Shortage of -560 kg (-2.84%) recorded on inward ticket WB-HQ-2026-0608 — breaches CPWD Clause 42 ±2.0% steel tolerance",
      l3Commercial: "₹72,800 CPWD Clause 42 2× penal recovery flagged in RA-BILL-06 & QCT-HQ-01-RA-BILL-06-TallyPrime.xml",
      l4Legal: "Weighbridge slip & reconciliation computation sealed in BSA-63 arbitration package",
    },
    evidenceSha256: "c51a8f2e9d40b7316e2a5c8f1d4b9073a2e6c8f1b4d7093e5a2c6f8d1b4e7092",
    specialistPrompt:
      "Explain the WB-HQ-2026-0608 Fe550D steel shortage (-560 kg / -2.84%) and how the ₹72,800 CPWD Clause 42 penal recovery applies to RA-BILL-06.",
  },
  {
    id: "B1-JOINT-A1",
    ifcGlobalId: "2QctHq03B1JointA1Wst0C",
    ifcClass: "IfcWallStandardCase",
    discipline: "STRUCTURAL",
    name: "Basement B1 Construction Joint & PVC Waterstop • Grid A-1",
    shortLabel: "NCR-003 • B1 Cleared",
    elevation: "-3.60m RL (Basement B1)",
    status: "VERIFIED_CLOSED",
    governingAgentId: "field_intake_bsa63",
    governingAgentName: "Field Intake & BSA-63 Vault",
    financialBadge: "₹0 (Released)",
    focusTarget: [-7.5, -3.6, 5.5],
    cameraOffset: [15, 7, 15],
    deepLinkHref: "/closeout/audit-vault",
    deepLinkLabel: "Inspect BSA-63 Vault",
    attestation: {
      l0Asset: "QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc (Substructure B1–B2)",
      l1Spec: "Basement B1 Perimeter Wall & PVC Waterstop Lap | IS 12200 Welding Specification",
      l2Field: "NCR-HQ-2026-003 (VERIFIED_CLOSED): 18mm lap alignment corrected, welded per IS 12200, UPV verified at 4.42 km/s",
      l3Commercial: "₹0 active withholding — B1 substructure measurements certified in QCT-HQ-01-RA-BILL-06-eMB.xlsx",
      l4Legal: "Geotagged sign-off SHA-256 2d7b4f9a…0863 immutably sealed in BSA-63 hash chain",
    },
    evidenceSha256: "2d7b4f9a1c6e8035d2a7f4c9b1e6083a5d2f7c9e1b4a6083d5f2c7e9a1b40863",
    specialistPrompt:
      "Confirm the BSA Section 63 closure provenance of NCR-HQ-2026-003 on Basement B1 Grid A-1 and verify zero remaining withholding.",
  },
  {
    id: "L5-INNOVATION-DECK",
    ifcGlobalId: "2QctHq04L5DeckSlab186D",
    ifcClass: "IfcSlab",
    discipline: "ARCHITECTURE",
    name: "Level 5 Innovation Deck & Cantilever Transfer Slab",
    shortLabel: "L5 Innovation Deck",
    elevation: "+18.60m RL (Active Stage)",
    status: "MONITORED",
    governingAgentId: "commercial_escrow",
    governingAgentName: "Commercial & Escrow Controller",
    financialBadge: "RA-06 ₹3.42 Cr",
    focusTarget: [2.5, 18.6, 0],
    cameraOffset: [22, 10, 22],
    deepLinkHref: "/finance/measurement-book",
    deepLinkLabel: "Open e-MB & RA-BILL-06",
    attestation: {
      l0Asset: "QCT_HQ_L05_Cantilever_AsBuilt.e57 LiDAR + QCT-HQ-STR-L05-R3.pdf GFC",
      l1Spec: "Active Critical Construction Stage (+18.60m RL) | Post-Tensioned Cantilever Deck | IS 1200 e-MB Tracked",
      l2Field: "B2 through L4 structural frames cleared; L5 pour cards & LiDAR as-built scan linked to BIM",
      l3Commercial: "RA-BILL-06 Certified Gross ₹3.42 Cr | Net payable gated by ₹2,45,000 NCR liens & ₹72,800 Clause 42 recovery",
      l4Legal: "Full e-MB XLSX, PDF, and balanced TallyPrime XML bundled in BSA-63 Arbitration Dossier",
    },
    evidenceSha256: "f1ced42a94c52dff9a6d8b326d1dc0b18383086501f26f98375317f147235de4",
    specialistPrompt:
      "Give an executive summary of RA-BILL-06 (₹3.42 Cr gross) on Level 5 Innovation Deck and list all active deductions blocking disbursement.",
  },
  {
    id: "WING-3DCP-RD",
    ifcGlobalId: "2QctHq05Wing3dcpRdLabE",
    ifcClass: "IfcBuildingElementProxy",
    discipline: "WING_3DCP",
    name: "3DCP R&D Wing & Print Gantry Hall",
    shortLabel: "3DCP R&D Wing",
    elevation: "+0.00m to +8.40m RL (East Bay)",
    status: "MONITORED",
    governingAgentId: "schedule_eot",
    governingAgentName: "Schedule & EOT Strategist",
    financialBadge: "+2d Schedule",
    focusTarget: [16.5, 4.2, -1.5],
    cameraOffset: [16, 10, 18],
    deepLinkHref: "/schedule/gantt",
    deepLinkLabel: "Open CPM Schedule",
    attestation: {
      l0Asset: "QCT_HQ_3DCP_Lab_and_Core_360.jpg + QCT_HQ_P6_Master_Schedule_R02.xer",
      l1Spec: "3D Concrete Printing Research Pavilion | Gantry Rail Envelope & Slic3r Layer Telemetry Bay",
      l2Field: "9/9 Readiness Gates complete (360° captures, GFC Rev R3, BOQ Rev03, P6 schedule synced)",
      l3Commercial: "Included in ₹128.4 Cr Flagship Campus BOQ baseline (zero unbilled drift)",
      l4Legal: "Baseline P6 schedule & 360° reality captures hash-stamped in ledger",
    },
    evidenceSha256: "f1ced42a94c52dff9a6d8b326d1dc0b18383086501f26f98375317f147235de4",
    specialistPrompt:
      "Review QCT-HQ-01 schedule status (+2d delta on Level 5 & 3DCP R&D Wing) and highlight whether open NCR holds threaten critical path float.",
  },
  {
    id: "TC-01",
    ifcGlobalId: "2QctHq07TowerCrane001G",
    ifcClass: "IfcBuildingElementProxy",
    discipline: "SITE_PLANT",
    name: "Perimeter Tower Crane TC-01",
    shortLabel: "TC-01 • IS 875 Wind",
    elevation: "+38.00m Mast (West Envelope)",
    status: "MONITORED",
    governingAgentId: "site_physics_safety",
    governingAgentName: "Site Physics & Safety Sentinel",
    financialBadge: "15 m/s Lockout",
    focusTarget: [-14.5, 22.0, 9.5],
    cameraOffset: [20, 12, 22],
    deepLinkHref: "/site/wind-stability",
    deepLinkLabel: "Open Wind Stability",
    attestation: {
      l0Asset: "Site Plant Asset Registry + Live Anemometer Probe",
      l1Spec: "IS 875 Part 3 Tower-Crane Stability Envelope | 15.0 m/s Automatic Lockout Threshold",
      l2Field: "Real-time wind telemetry interlocked with Permit-to-Work (PTW) lifting clearance",
      l3Commercial: "Wind-stoppage hours auto-logged for CPWD Clause 2/5 weather hindrance audits",
      l4Legal: "Signed hardware probe events chained in append-only governor_events ledger",
    },
    evidenceSha256: "f1ced42a94c52dff9a6d8b326d1dc0b18383086501f26f98375317f147235de4",
    specialistPrompt:
      "Confirm the IS 875 wind lockout criteria for Tower Crane TC-01 and what happens to active lifting PTWs if wind exceeds 15 m/s.",
  },
];
