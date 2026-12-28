import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";

export type StakeholderRoleId =
  | "OWNER"
  | "SITE_ENGINEER"
  | "SEOR_QA"
  | "QS_FINANCE"
  | "LENDER";

export type DeviceFrameMode = "AUTO" | "DESKTOP" | "PHONE" | "WATCH";

export interface StakeholderScopedView {
  scopeTag: string;
  headline: string;
  statusPill: string;
  tone: "ok" | "warn" | "hold" | "neutral";
  primaryActionLabel: string;
  primaryActionHref: string;
  metrics: Array<{ label: string; value: string; tone?: "ok" | "warn" | "hold" | "neutral" }>;
  phonePrompt: string;
  watchTitle: string;
  watchMetric: string;
  watchAction: string;
  aiSummary: string;
}

export interface CinemaChapterSpec {
  index: number;
  code: string;
  shortLabel: string;
  tStart: number;
  tEnd: number;
  tFocus: number;
  phaseTitle: string;
  cueKind: "PLAN" | "HALT_CLEARED" | "LIVE_HSE" | "ACTIVE_HALT" | "BILLING_LOCK" | "HANDOVER";
  cueBadge: string;
  microActivity: string;
  suggestedDevice: "DESKTOP" | "PHONE" | "WATCH";
  focusElementId: QctHqElementId | null;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  multimodalIngestion: {
    audioInput: string;
    videoInput: string;
    sensorData: string;
    aiSynthesis: string;
  };
  stakeholderViews: Record<StakeholderRoleId, StakeholderScopedView>;
}

export const STAKEHOLDER_ROLES: Array<{
  id: StakeholderRoleId;
  label: string;
  shortLabel: string;
  scopeSummary: string;
}> = [
  {
    id: "OWNER",
    label: "Owner / Director",
    shortLabel: "Owner",
    scopeSummary: "Safe-to-Pay status, schedule delta, executive holds only",
  },
  {
    id: "SITE_ENGINEER",
    label: "Site Engineer (Field)",
    shortLabel: "Site Eng",
    scopeSummary: "Active pour cards, PTW locks, voice/video site capture",
  },
  {
    id: "SEOR_QA",
    label: "SEOR / QA Lead",
    shortLabel: "SEOR / QA",
    scopeSummary: "IS 456 / IS 13311 NDT, cube tests, structural NCR holds",
  },
  {
    id: "QS_FINANCE",
    label: "QS / Finance",
    shortLabel: "QS / RA",
    scopeSummary: "IS 1200 e-MB, Clause 42 steel variance, RA Bill & Tally XML",
  },
  {
    id: "LENDER",
    label: "Bank / Lender",
    shortLabel: "Lender",
    scopeSummary: "Audit-ready BSA-63 dossier, milestone gate & escrow compliance",
  },
];

export const CINEMA_CHAPTERS: CinemaChapterSpec[] = [
  {
    index: 0,
    code: "01",
    shortLabel: "01 Excavation",
    tStart: 0.0,
    tEnd: 0.09,
    tFocus: 0.055,
    phaseTitle: "Site Setup, Shoring Piles & Deep Excavation (-7.20m RL)",
    cueKind: "PLAN",
    cueBadge: "BASELINE LOCKED",
    microActivity: "Driving 36 secant shoring piles, stepping excavation pit & pouring PCC blinding",
    suggestedDevice: "DESKTOP",
    focusElementId: null,
    cameraPos: [30, 22, 30],
    cameraTarget: [0, -3.2, 0],
    multimodalIngestion: {
      audioInput: "Surveyor voice log: 'Grid A–D benchmark verified, shoring pile #18 depth 11.4m ok'",
      videoInput: "Perimeter pole cam + drone orthomosaic confirming excavation batter slope",
      sensorData: "IFC4 LOD400 SHA-256 baseline + IS 6403 soil SBC & piezometer readings",
      aiSynthesis: "Quadmax locks 9/9 G0–G7 readiness gates and binds excavation datum to the ₹128.4 Cr BOQ.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Baseline • Read/Approve",
        headline: "GFC Drawings, IFC4 Twin & ₹128.4 Cr BOQ Locked Before First Pour",
        statusPill: "9/9 GATES READY",
        tone: "ok",
        primaryActionLabel: "Open Project Console",
        primaryActionHref: "/console",
        metrics: [
          { label: "Contract Value", value: "₹128.4 Cr", tone: "neutral" },
          { label: "Billing Gate", value: "Armed (HTTP 423 Write-Freeze)", tone: "ok" },
          { label: "Schedule Baseline", value: "Day 28 • On Track", tone: "ok" },
        ],
        phonePrompt: "All 9 pre-construction gates verified. Excavation to -7.20m RL cleared.",
        watchTitle: "QCT-HQ-01 Baseline",
        watchMetric: "9/9 Gates Passed",
        watchAction: "Approve Start",
        aiSummary: "Quadmax verified IFC4, GFC Rev R3, and P6 .XER hashes with zero clash blockers.",
      },
      SITE_ENGINEER: {
        scopeTag: "Field Execution • Mobile / Offline PWA",
        headline: "Excavation Pit -7.20m RL & PCC Blinding Bed Checklist Active",
        statusPill: "EXCAVATION LIVE",
        tone: "neutral",
        primaryActionLabel: "Open Site DPR",
        primaryActionHref: "/site/dpr",
        metrics: [
          { label: "Shoring Piles", value: "36 / 36 Driven", tone: "ok" },
          { label: "Excavation Datum", value: "-7.20m RL (B2 Raft)", tone: "neutral" },
          { label: "Confined Space PTW", value: "Pre-armed for B2", tone: "ok" },
        ],
        phonePrompt: "Hold mic to log PCC thickness & geotagged pit photo (works offline 168h).",
        watchTitle: "B2 Pit Level",
        watchMetric: "-7.20m RL Reached",
        watchAction: "Log PCC Pour",
        aiSummary: "Voice note parsed into shift DPR and linked to Grid A–D excavation coordinates.",
      },
      SEOR_QA: {
        scopeTag: "Structural QA • Geotech & Clash Scope",
        headline: "IS 6403 Bearing Capacity & GFC STR-L05-R3 Clash Audit Passed",
        statusPill: "0 CLASHES",
        tone: "ok",
        primaryActionLabel: "Open BIM Clash Gate",
        primaryActionHref: "/engineering/clashes",
        metrics: [
          { label: "IFC4 Schema", value: "ISO-10303-21 Validated", tone: "ok" },
          { label: "Geotech SBC", value: "IS 6403 Checked", tone: "ok" },
          { label: "GFC Structural Set", value: "STR-L05-R3 Frozen", tone: "neutral" },
        ],
        phonePrompt: "Review raft reinforcement BBS approval before B2 rebar placement.",
        watchTitle: "QA Gate G2",
        watchMetric: "GFC R3 Verified",
        watchAction: "Inspect BBS",
        aiSummary: "Quadmax confirmed zero structural-MEP clashes on the federated IFC4 model.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial & BOQ • Rate Scope",
        headline: "IS 1200 Master BOQ & Excavation Takeoff Baseline Synced",
        statusPill: "0% DRIFT",
        tone: "ok",
        primaryActionLabel: "Open Measurement Book",
        primaryActionHref: "/finance/measurement-book",
        metrics: [
          { label: "Master BOQ", value: "IS 1200 Rev03 Locked", tone: "ok" },
          { label: "Excavation Volume", value: "Survey + BOQ Reconciled", tone: "neutral" },
          { label: "Tally Mapping", value: "Cost Centers Bound", tone: "ok" },
        ],
        phonePrompt: "Excavation quantity reconciled against BOQ baseline (3D drone visual simulated).",
        watchTitle: "BOQ Baseline",
        watchMetric: "₹128.4 Cr Locked",
        watchAction: "View e-MB",
        aiSummary: "Survey & IS 6403 checks cross-checked against BOQ item 1.02 before contractor billing.",
      },
      LENDER: {
        scopeTag: "Lender Oversight • Milestone Scope",
        headline: "Initial Disbursement Tranche Secured by SHA-256 Asset Baseline",
        statusPill: "COMPLIANT",
        tone: "ok",
        primaryActionLabel: "Open Audit Vault",
        primaryActionHref: "/closeout/audit-vault",
        metrics: [
          { label: "Baseline Hash", value: "SHA-256 f1ced42a…", tone: "ok" },
          { label: "Open Liens", value: "₹0", tone: "ok" },
          { label: "RERA / Statutory", value: "Active & Logged", tone: "ok" },
        ],
        phonePrompt: "Zero-drift baseline certificate ready for lender tranche verification.",
        watchTitle: "Tranche T0",
        watchMetric: "Audit Chain OK",
        watchAction: "Verify Hash",
        aiSummary: "Every baseline drawing, BOQ, and schedule file is sealed into the BSA-63 chain.",
      },
    },
  },
  {
    index: 1,
    code: "02",
    shortLabel: "02 Plinth & B1",
    tStart: 0.09,
    tEnd: 0.23,
    tFocus: 0.165,
    phaseTitle: "Raft Rebar, Sequential Plinth Beams & B1 Waterstop Halt",
    cueKind: "HALT_CLEARED",
    cueBadge: "HALT → CLEARED",
    microActivity: "Laying raft steel mat, dropping 22 plinth beams & clearing West B1 Link Tunnel (Grid A-1) waterstop NCR",
    suggestedDevice: "PHONE",
    focusElementId: "B1-JOINT-A1",
    cameraPos: [-19, 8, 19],
    cameraTarget: [-6.5, -3.2, 4.5],
    multimodalIngestion: {
      audioInput: "Hinglish WhatsApp voice: 'Basement B1 Grid A-1 waterstop 18mm shift ho gaya, pour hold karo'",
      videoInput: "10-sec smartphone clip + geotagged macro photo of West B1 Link Tunnel rubber waterstop lap at -5.00m RL",
      sensorData: "Offline PWA IndexedDB SHA-256 outbox + follow-up IS 13311 UPV 4.42 km/s",
      aiSynthesis: "Quadmax converted the Hinglish voice+video into NCR-HQ-2026-003, held pour sign-off, and cleared it upon IS 12200 weld proof.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Alert • Defect Prevented",
        headline: "Substructure Leak Risk Caught & Fixed Before Concrete Pour",
        statusPill: "NCR-003 CLEARED",
        tone: "ok",
        primaryActionLabel: "Inspect Grid A-1 in 3D",
        primaryActionHref: "/site/digital-twin?focus=B1-JOINT-A1",
        metrics: [
          { label: "Hold Caught", value: "NCR-HQ-2026-003 (B1 Grid A-1)", tone: "warn" },
          { label: "Resolution", value: "IS 12200 Re-Welded • UPV 4.42 km/s", tone: "ok" },
          { label: "Withholding Impact", value: "₹0 (Resolved On Time)", tone: "ok" },
        ],
        phonePrompt: "B1 waterproofing defect closed with geotagged proof. Zero schedule slip.",
        watchTitle: "NCR-003 Closed",
        watchMetric: "B1 A-1 • ₹0 Lien",
        watchAction: "View Proof",
        aiSummary: "Early catch prevented post-monsoon basement seepage remediation costs.",
      },
      SITE_ENGINEER: {
        scopeTag: "Field Capture • Smartphone Active",
        headline: "Hinglish Voice + Video Logged NCR-HQ-2026-003 From Basement B1",
        statusPill: "OFFLINE SYNCED",
        tone: "ok",
        primaryActionLabel: "Open NCR Register",
        primaryActionHref: "/quality/ncr",
        metrics: [
          { label: "Plinth Beams", value: "22 / 22 Placed Sequentially", tone: "ok" },
          { label: "Waterstop Fix", value: "18mm Shift Aligned & Welded", tone: "ok" },
          { label: "Outbox Sync", value: "SHA-256 2d7b4f9a… Synced", tone: "ok" },
        ],
        phonePrompt: "Voice + 10s video captured in B1 dead-zone auto-synced & cleared pour card.",
        watchTitle: "B1 Pour Card",
        watchMetric: "Grid A-1 Cleared",
        watchAction: "Start Pour",
        aiSummary: "Quadmax auto-extracted Grid A-1, -3.60m RL, and IS 12200 checklist from 1 voice note.",
      },
      SEOR_QA: {
        scopeTag: "Structural QA • NDT Verification",
        headline: "Grid A-1 Construction Joint Verified at 4.42 km/s UPV",
        statusPill: "NDT PASS",
        tone: "ok",
        primaryActionLabel: "Open NDT Ledger",
        primaryActionHref: "/site/ndt",
        metrics: [
          { label: "Defect Spec", value: "18mm PVC Waterstop Lap Shift", tone: "warn" },
          { label: "Remediation", value: "Hot-Air Welded per IS 12200", tone: "ok" },
          { label: "UPV Reading", value: "4.42 km/s (Good Quality)", tone: "ok" },
        ],
        phonePrompt: "Approve geotagged weld photo & UPV reading to unlock B1 wall pour.",
        watchTitle: "UPV Grid A-1",
        watchMetric: "4.42 km/s PASS",
        watchAction: "Sign Off",
        aiSummary: "All raft rebar laps and B1 waterstop joints cleared with zero open QA holds.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial • Substructure e-MB",
        headline: "B2 Raft & 22 Plinth Beams Certified Into Substructure e-MB",
        statusPill: "BILLABLE",
        tone: "ok",
        primaryActionLabel: "Open e-MB Ledger",
        primaryActionHref: "/finance/measurement-book",
        metrics: [
          { label: "Cleared Scope", value: "B2 Raft + B1 Walls + Plinths", tone: "ok" },
          { label: "NCR Hold", value: "₹0 (NCR-003 Closed)", tone: "ok" },
          { label: "Rebar BBS Match", value: "Within ±2% Tolerance", tone: "ok" },
        ],
        phonePrompt: "Substructure concrete & rebar measurements released to RA Bill ledger.",
        watchTitle: "B1 e-MB Ready",
        watchMetric: "0 Active Liens",
        watchAction: "Certify Qty",
        aiSummary: "B1 substructure quantities unlocked automatically once NCR-003 closed.",
      },
      LENDER: {
        scopeTag: "Lender Milestone • Substructure Complete",
        headline: "Plinth-Level Milestone Attested With Full Defect Closure Trail",
        statusPill: "ATTESTED",
        tone: "ok",
        primaryActionLabel: "Verify Audit Chain",
        primaryActionHref: "/closeout/audit-vault",
        metrics: [
          { label: "Milestone", value: "Substructure & Plinth Complete", tone: "ok" },
          { label: "Closure Proof", value: "SHA-256 2d7b4f9a…0863", tone: "ok" },
          { label: "Disbursement", value: "Safe-to-Release", tone: "ok" },
        ],
        phonePrompt: "Plinth milestone dossier ready with zero unresolved structural defects.",
        watchTitle: "Plinth Milestone",
        watchMetric: "Verified • Safe",
        watchAction: "Release Stage",
        aiSummary: "Lender sees verified plinth completion without wading through raw field noise.",
      },
    },
  },
  {
    index: 2,
    code: "03",
    shortLabel: "03 G–L4 & Crane",
    tStart: 0.23,
    tEnd: 0.49,
    tFocus: 0.37,
    phaseTitle: "Superstructure Rebar→Mould→Pour Cycle, 3DCP Wing & Crane Wind Lock",
    cueKind: "LIVE_HSE",
    cueBadge: "IS 875 WIND LOCK",
    microActivity: "Climbing rebar/formwork/pour cycle G–L4, printing 3DCP Wing & enforcing 15 m/s crane stop",
    suggestedDevice: "WATCH",
    focusElementId: "TC-01",
    cameraPos: [-28, 30, 30],
    cameraTarget: [-6, 16, 4],
    multimodalIngestion: {
      audioInput: "Crane operator radio alert + safety officer Hinglish PTW pause confirmation",
      videoInput: "Mast-head boom camera + 3DCP gantry layer-tracking camera (East Wing)",
      sensorData: "TC-01 & TC-02 Anemometer spike 16.4 m/s (>15.0 m/s IS 875 limit) + ASTM C1074 curing probes",
      aiSynthesis: "Quadmax immediately locks lifting PTWs, pauses TC-01 & TC-02 dual crane telemetry, and logs weather hindrance hours for Clause 2/5.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive HSE • Smartwatch Alert",
        headline: "Dual Tower Cranes TC-01 & TC-02 Auto-Locked at 16.4 m/s Wind (+2d Ahead Overall)",
        statusPill: "SAFETY LOCKED",
        tone: "warn",
        primaryActionLabel: "Open Wind Stability",
        primaryActionHref: "/site/wind-stability",
        metrics: [
          { label: "Live Wind Gust", value: "16.4 m/s (Limit 15.0 m/s)", tone: "warn" },
          { label: "3DCP R&D Wing", value: "16-Course Print Active", tone: "ok" },
          { label: "Overall Schedule", value: "+2 Days Ahead of P6", tone: "ok" },
        ],
        phonePrompt: "IS 875 safety interlock active on TC-01 & TC-02. Lifting resumes below 15 m/s.",
        watchTitle: "TC-01 Wind Stop",
        watchMetric: "16.4 m/s • Locked",
        watchAction: "Acknowledge",
        aiSummary: "Automatic IS 875 lockout prevents crane swing hazard and logs hindrance proof.",
      },
      SITE_ENGINEER: {
        scopeTag: "Field HSE • Connected PTW Lock (1–3s)",
        headline: "Lifting PTW Suspended Automatically — Formwork Stripping Cleared on L3",
        statusPill: "PTW LOCKED",
        tone: "warn",
        primaryActionLabel: "Open PTW Register",
        primaryActionHref: "/safety/ptw",
        metrics: [
          { label: "TC-01 Lifting PTW", value: "LOCKED (16.4 m/s Gust)", tone: "hold" },
          { label: "L3 Maturity Probe", value: "ASTM C1074 Passed → Strip OK", tone: "ok" },
          { label: "3DCP Gantry", value: "Layer 12 / 16 Printing", tone: "neutral" },
        ],
        phonePrompt: "Crane lift paused by wind probe. Crew diverted to L3 formwork stripping.",
        watchTitle: "Lifting PTW Halt",
        watchMetric: "Wind 16.4 m/s",
        watchAction: "Hold Crane",
        aiSummary: "Quadmax re-sequences crew to indoor L3 deshuttering while crane waits out wind.",
      },
      SEOR_QA: {
        scopeTag: "Structural Physics • Maturity & Print QA",
        headline: "ASTM C1074 Deshuttering Gate & 3DCP Print Layer Integrity Active",
        statusPill: "MATURITY PASS",
        tone: "ok",
        primaryActionLabel: "Open Concrete Maturity",
        primaryActionHref: "/engineering/concrete-maturity",
        metrics: [
          { label: "L3 Slab Maturity", value: "Deshuttering Strength Met", tone: "ok" },
          { label: "3DCP Layer Bond", value: "Gantry Telemetry Nominal", tone: "ok" },
          { label: "Mould Cycle", value: "Rebar → Clamp → Pour → Strip", tone: "neutral" },
        ],
        phonePrompt: "L3 slab passed ASTM C1074 threshold; formwork release authorized.",
        watchTitle: "L3 Deshutter",
        watchMetric: "Maturity OK",
        watchAction: "Release Mould",
        aiSummary: "ASTM C1074 curing-wire telemetry locks stripping PTW until maturity thresholds and SEOR sign-off pass.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial • Weather Hindrance Log",
        headline: "Crane Wind Downtime Auto-Logged for CPWD Clause 2/5 Hindrance Ledger",
        statusPill: "EOT LOGGED",
        tone: "neutral",
        primaryActionLabel: "Open Hindrance & EOT",
        primaryActionHref: "/commercial/hindrance-eot",
        metrics: [
          { label: "Wind Stoppage", value: "Hardware-Stamped (No Dispute)", tone: "ok" },
          { label: "Schedule Delta", value: "+2d Float Preserved", tone: "ok" },
          { label: "L1–L4 Takeoffs", value: "Synced to e-MB", tone: "ok" },
        ],
        phonePrompt: "Signed anemometer log anchors CPWD Clause 2/5 weather hindrance audits.",
        watchTitle: "Hindrance Log",
        watchMetric: "Signed Probe",
        watchAction: "Review EOT",
        aiSummary: "Sensor-backed downtime prevents inflated contractor prolongation claims later.",
      },
      LENDER: {
        scopeTag: "Lender Risk • Zero-Incident HSE",
        headline: "Site Safety Interlocks & Superstructure Progress Ahead of Baseline",
        statusPill: "+2D AHEAD",
        tone: "ok",
        primaryActionLabel: "Open EVM S-Curve",
        primaryActionHref: "/executive/evm-scurve",
        metrics: [
          { label: "Physical Progress", value: "52% Superstructure Active", tone: "ok" },
          { label: "HSE Compliance", value: "IS 875 & PTW Enforced", tone: "ok" },
          { label: "Schedule Index", value: "Ahead (+2 Days)", tone: "ok" },
        ],
        phonePrompt: "Superstructure advancing on schedule with automated safety governance.",
        watchTitle: "Superstructure",
        watchMetric: "52% • +2d Ahead",
        watchAction: "View S-Curve",
        aiSummary: "Hard safety interlocks protect lender collateral against site stop-work orders.",
      },
    },
  },
  {
    index: 3,
    code: "04",
    shortLabel: "04 L5 Holds",
    tStart: 0.49,
    tEnd: 0.62,
    tFocus: 0.56,
    phaseTitle: "Level 5 Cantilever Pour & Dual Structural Quality Holds",
    cueKind: "ACTIVE_HALT",
    cueBadge: "2 ACTIVE HOLDS",
    microActivity: "Post-pour inspection flags Grid C-3 Girder honeycombing & Core Wall B-2 strength fail",
    suggestedDevice: "PHONE",
    focusElementId: "CORE-SW-B2",
    cameraPos: [17, 23, 18],
    cameraTarget: [1.8, 17.5, 1.5],
    multimodalIngestion: {
      audioInput: "QA Lead audio: 'Core Wall B-2 28-day cube 37.56 MPa aaya, UPV 3.28 km/s — freeze RA-06'",
      videoInput: "Inspection drone 4K sweep of L5 Grid C-3 soffit honeycombing (380×140mm)",
      sensorData: "IS 516 cube lab JSON + IS 13311 UPV ultrasonic readings bound to IFC4 GlobalIds",
      aiSynthesis: "Quadmax links drone defect video + lab data into NCR-HQ-2026-001 & 002, locking ₹2,45,000 on RA-BILL-06.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Hold • Payout Protected",
        headline: "₹2,45,000 Automatically Held on RA-BILL-06 Until L5 Defects Are Fixed",
        statusPill: "PAYOUT HELD",
        tone: "hold",
        primaryActionLabel: "Inspect Core B-2 in 3D",
        primaryActionHref: "/site/digital-twin?focus=CORE-SW-B2",
        metrics: [
          { label: "NCR-HQ-2026-001", value: "Grid C-3 Girder • ₹1,45,000 Hold", tone: "hold" },
          { label: "NCR-HQ-2026-002", value: "Core Wall B-2 • ₹1,00,000 Hold", tone: "hold" },
          { label: "Total Escrow Lock", value: "₹2,45,000 Server-Gated", tone: "hold" },
        ],
        phonePrompt: "2 structural holds detected on Level 5. Payout button locked automatically.",
        watchTitle: "RA-06 Held",
        watchMetric: "₹2.45L NCR Lien",
        watchAction: "Hold Payout",
        aiSummary: "Owner sees exact rupee protection and hold owners without decoding raw NDT curves.",
      },
      SITE_ENGINEER: {
        scopeTag: "Field Remediation • Mobile Action Card",
        headline: "Execute SEOR Epoxy Grout on Grid C-3 & Core Extraction on Grid B-2",
        statusPill: "2 ACTIONS DUE",
        tone: "hold",
        primaryActionLabel: "Open NCR Register",
        primaryActionHref: "/quality/ncr",
        metrics: [
          { label: "Grid C-3 Girder", value: "380×140mm Honeycombing → Epoxy Grout", tone: "hold" },
          { label: "Core Wall B-2", value: "Schedule Core Test + Re-UPV", tone: "hold" },
          { label: "Pour Card Ref", value: "PC-HQ-2026-021 (62 m³ M50)", tone: "neutral" },
        ],
        phonePrompt: "Upload post-grout video & geotagged UPV photo to request QA re-inspection.",
        watchTitle: "L5 Action Due",
        watchMetric: "C-3 & B-2 Holds",
        watchAction: "Open Task",
        aiSummary: "Clear step-by-step remediation instructions sent straight to the site engineer's phone.",
      },
      SEOR_QA: {
        scopeTag: "Structural QA • Full NDT & Cube Evidence",
        headline: "Core Wall B-2 Below M40 Target (37.56 MPa Cube • 3.28 km/s UPV)",
        statusPill: "CRITICAL HOLD",
        tone: "hold",
        primaryActionLabel: "Open IS 13311 NDT",
        primaryActionHref: "/site/ndt",
        metrics: [
          { label: "B-2 Cube Mean", value: "37.56 MPa (< 40 MPa M40)", tone: "hold" },
          { label: "B-2 UPV / SonReb", value: "3.28 km/s (29.40 MPa)", tone: "hold" },
          { label: "C-3 Girder UPV", value: "4.56 km/s • Soffit Grout Reqd", tone: "warn" },
        ],
        phonePrompt: "Review drone soffit scan & NABL cube sheet; export BCF 3.0 pin to Revit.",
        watchTitle: "B-2 Critical",
        watchMetric: "37.56 MPa Fail",
        watchAction: "Order Core",
        aiSummary: "SEOR gets full IS 456 / IS 13311 metrics and one-click BCF 3.0 handoff.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial • Escrow Lien Interlock",
        headline: "RA-BILL-06 Certification Blocked by ₹2,45,000 Active Quality Liens",
        statusPill: "BILLING LOCKED",
        tone: "hold",
        primaryActionLabel: "Open RA Bills",
        primaryActionHref: "/finance/ra-bills",
        metrics: [
          { label: "RA-BILL-06 Gross", value: "₹3.42 Cr", tone: "neutral" },
          { label: "Active NCR Liens", value: "-₹2,45,000 Withheld", tone: "hold" },
          { label: "Bypass Allowed?", value: "No (Server-Gated HTTP 409)", tone: "hold" },
        ],
        phonePrompt: "Withholding lines auto-posted into RA-BILL-06 PDF and TallyPrime XML.",
        watchTitle: "RA-06 Blocked",
        watchMetric: "₹2.45L Withheld",
        watchAction: "Inspect Bill",
        aiSummary: "Prevents accidental release of contractor funds against defective RCC work.",
      },
      LENDER: {
        scopeTag: "Lender Governance • Collateral Shield",
        headline: "Automated Quality Interlock Blocked Premature Tranche Release",
        statusPill: "RISK CONTAINED",
        tone: "warn",
        primaryActionLabel: "Open War Room",
        primaryActionHref: "/executive/war-room",
        metrics: [
          { label: "Defective Zone", value: "Level 5 (+18.60m RL) Isolated", tone: "warn" },
          { label: "Escrow Shield", value: "₹2,45,000 Retained Automatically", tone: "ok" },
          { label: "Audit Trail", value: "SHA-256 Sealed in Ledger", tone: "ok" },
        ],
        phonePrompt: "Collateral risk flagged and financially Ring-Fenced before disbursement.",
        watchTitle: "Escrow Shield",
        watchMetric: "₹2.45L Held",
        watchAction: "View Status",
        aiSummary: "Demonstrates real-time financial discipline on lender-funded construction.",
      },
    },
  },
  {
    index: 4,
    code: "05",
    shortLabel: "05 Cl.42 Steel",
    tStart: 0.62,
    tEnd: 0.72,
    tFocus: 0.67,
    phaseTitle: "North Gate Weighbridge Steel Deficit & CPWD Clause 42 Lock",
    cueKind: "BILLING_LOCK",
    cueBadge: "CLAUSE 42 BREACH",
    microActivity: "Weighbridge WB-HQ-2026-0608 flags -560 kg (-2.84%) Fe550D TMT shortage vs IS 2502 BBS",
    suggestedDevice: "DESKTOP",
    focusElementId: "WB-HQ-2026-0608",
    cameraPos: [-26, 12, -24],
    cameraTarget: [-14, 1.2, -12],
    multimodalIngestion: {
      audioInput: "Gate supervisor Hindi voice: 'TMT truck WB-0608 weight slip me 560 kilo kam nikla'",
      videoInput: "North Gate ANPR camera + rebar bundle overhead verification snapshot",
      sensorData: "Digital weighbridge load-cell slip WB-HQ-2026-0608 vs IS 2502 theoretical BBS",
      aiSynthesis: "Quadmax compares actual inward steel against BBS tonnage, catches -2.84% (>±2% Clause 42), and posts ₹72,800 2× penal recovery.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Protection • Leakage Caught",
        headline: "Steel Pilferage / Shortage (-560 kg) Caught at North Gate Weighbridge",
        statusPill: "₹72,800 RECOVERED",
        tone: "hold",
        primaryActionLabel: "Open Clause 42 Audit",
        primaryActionHref: "/materials/reconciliation",
        metrics: [
          { label: "Steel Deficit", value: "-560 kg (-2.84% vs ±2% Limit)", tone: "hold" },
          { label: "Penal Recovery", value: "₹72,800 (2× Issue Rate)", tone: "hold" },
          { label: "Total RA-06 Hold", value: "₹3,17,800 Combined", tone: "hold" },
        ],
        phonePrompt: "Weighbridge variance automatically deducted from contractor RA-BILL-06.",
        watchTitle: "Steel Variance",
        watchMetric: "-2.84% • ₹72.8K",
        watchAction: "Apply Cl.42",
        aiSummary: "Stops silent material leakage before it disappears into monthly billing.",
      },
      SITE_ENGINEER: {
        scopeTag: "Gate Inward • Challan Audit",
        headline: "Hold Truck Unloading Sign-Off for WB-HQ-2026-0608 Discrepancy",
        statusPill: "VARIANCE FLAG",
        tone: "warn",
        primaryActionLabel: "Open Gate Inward",
        primaryActionHref: "/site/gate-inward",
        metrics: [
          { label: "Ticket ID", value: "WB-HQ-2026-0608", tone: "warn" },
          { label: "Material", value: "Fe550D CRS TMT Steel", tone: "neutral" },
          { label: "Recorded Deficit", value: "-560 kg (-2.84%)", tone: "hold" },
        ],
        phonePrompt: "Snap physical weighbridge receipt & bundle count photo to seal dispute log.",
        watchTitle: "Gate Alert",
        watchMetric: "WB-0608 -560kg",
        watchAction: "Flag Challan",
        aiSummary: "Gate inward slip automatically cross-checked against e-Way bill and BBS.",
      },
      SEOR_QA: {
        scopeTag: "Structural BBS • Steel Adequacy",
        headline: "Verify Fe550D Bar Diameter Placement Matches IS 2502 BBS on L5–L6",
        statusPill: "BBS CHECK",
        tone: "warn",
        primaryActionLabel: "Open Rebar BBS",
        primaryActionHref: "/engineering/bbs",
        metrics: [
          { label: "Standard", value: "IS 2502 / IS 13920", tone: "neutral" },
          { label: "Shortage Flag", value: "-2.84% Issued vs Theoretical", tone: "warn" },
          { label: "Structural Risk", value: "Verify No Under-Reinforcement", tone: "warn" },
        ],
        phonePrompt: "Confirm no bars were omitted in Level 5 transfer beam before closure.",
        watchTitle: "BBS Audit",
        watchMetric: "-2.84% Steel",
        watchAction: "Check L5 Bars",
        aiSummary: "Ensures steel shortage is commercial pilferage rather than missing structural steel.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial & Tax • Clause 42 Engine",
        headline: "CPWD Clause 42 2× Penal Recovery (₹72,800) Posted to RA-BILL-06",
        statusPill: "RECOVERY POSTED",
        tone: "hold",
        primaryActionLabel: "Open e-MB & Exports",
        primaryActionHref: "/finance/measurement-book",
        metrics: [
          { label: "Clause 42 Limit", value: "Steel ±2.0% (Breached @ -2.84%)", tone: "hold" },
          { label: "2× Penal Recovery", value: "₹72,800 Auto-Computed", tone: "hold" },
          { label: "Statutory Exports", value: "PDF • e-MB XLSX • Tally XML", tone: "ok" },
        ],
        phonePrompt: "Balanced TallyPrime XML and e-MB XLSX updated with Clause 42 recovery line.",
        watchTitle: "Cl.42 Recovery",
        watchMetric: "₹72,800 Posted",
        watchAction: "Export Tally",
        aiSummary: "Deterministic Clause 42 formula eliminates manual spreadsheet billing errors.",
      },
      LENDER: {
        scopeTag: "Lender Audit • Zero Cost Leakage",
        headline: "Material Variance Reconciled Prior to RA-BILL-06 Disbursement",
        statusPill: "AUDIT READY",
        tone: "ok",
        primaryActionLabel: "Open Commercial Gates",
        primaryActionHref: "/system/commercial-gates",
        metrics: [
          { label: "Gross Bill", value: "₹3.42 Cr", tone: "neutral" },
          { label: "Protected Deductions", value: "₹3,17,800 (NCR + Cl.42)", tone: "ok" },
          { label: "Invoice Integrity", value: "Zero Billing Drift", tone: "ok" },
        ],
        phonePrompt: "Lender funds never pay for undelivered steel or unverified quantities.",
        watchTitle: "Cost Control",
        watchMetric: "₹3.18L Protected",
        watchAction: "Audit Pack",
        aiSummary: "Automated gate-to-escrow reconciliation protects project cash flow.",
      },
    },
  },
  {
    index: 5,
    code: "06",
    shortLabel: "06 L6–L8 & Release",
    tStart: 0.72,
    tEnd: 0.88,
    tFocus: 0.80,
    phaseTitle: "Remediation Verified, RA-BILL-06 Released & L6–L8 Superstructure",
    cueKind: "HALT_CLEARED",
    cueBadge: "LIENS CLEARED",
    microActivity: "L5 holds turn green, RA-BILL-06 clears with Tally XML & L6–L8 concrete/glazing rise",
    suggestedDevice: "WATCH",
    focusElementId: "L5-INNOVATION-DECK",
    cameraPos: [30, 26, 28],
    cameraTarget: [2, 20, 0],
    multimodalIngestion: {
      audioInput: "SEOR verbal sign-off + Director one-tap release confirmation",
      videoInput: "Post-grout borescope & drone verification pass on L5 Girder & Core Wall",
      sensorData: "Confirmatory UPV pass + balanced TallyPrime XML & Clause 42 ledger settlement",
      aiSynthesis: "Quadmax clears both NCR holds, reconciles ₹72,800 recovery, and unlocks certified RA-BILL-06 release.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Sign-Off • One-Tap Wrist/Phone",
        headline: "All Level 5 Holds Cleared — RA-BILL-06 Safe-to-Pay Approved",
        statusPill: "SAFE TO PAY",
        tone: "ok",
        primaryActionLabel: "Open RA Bills",
        primaryActionHref: "/finance/ra-bills",
        metrics: [
          { label: "Open NCR Liens", value: "0 Open (₹0 Withheld)", tone: "ok" },
          { label: "Cl.42 Recovery", value: "₹72,800 Settled Cleanly", tone: "ok" },
          { label: "Superstructure", value: "L6–L8 Climbing on Time", tone: "ok" },
        ],
        phonePrompt: "All holds resolved with signed SEOR proof. Tap to release certified RA-BILL-06.",
        watchTitle: "RA-06 Safe",
        watchMetric: "0 Holds • Ready",
        watchAction: "Release Stage",
        aiSummary: "Once SEOR clears holds, QS certifies RA-BILL-06 and exports balanced TallyPrime XML.",
      },
      SITE_ENGINEER: {
        scopeTag: "Field Execution • Upper Floors Cleared",
        headline: "Level 6–8 Pour Cards & Curtain-Wall Glazing Installation Active",
        statusPill: "CLEARED TO POUR",
        tone: "ok",
        primaryActionLabel: "Open Pour Cards",
        primaryActionHref: "/quality/pour-cards",
        metrics: [
          { label: "L5 Remediation", value: "Verified & Closed", tone: "ok" },
          { label: "Active Pours", value: "L6–L8 Structural Frame", tone: "neutral" },
          { label: "Glazing Panels", value: "Snapping In G–L5", tone: "ok" },
        ],
        phonePrompt: "Level 6 pour card unlocked automatically after L5 NCR closure.",
        watchTitle: "L6–L8 Cleared",
        watchMetric: "Pour Cards Open",
        watchAction: "Log Progress",
        aiSummary: "Connected push (~1–3s) syncs SEOR sign-off to next-floor pour cards.",
      },
      SEOR_QA: {
        scopeTag: "Structural QA • Remediation Verified",
        headline: "Epoxy Grout & Core Adequacy Reports Signed & Hash-Chained",
        statusPill: "0 OPEN NCRS",
        tone: "ok",
        primaryActionLabel: "Open Quality Hub",
        primaryActionHref: "/quality/governance-hub",
        metrics: [
          { label: "NCR-HQ-2026-001", value: "Closed (Epoxy + UPV Pass)", tone: "ok" },
          { label: "NCR-HQ-2026-002", value: "Closed (Core Test Pass)", tone: "ok" },
          { label: "Upper Frame", value: "M40 Cubes Passing", tone: "ok" },
        ],
        phonePrompt: "Zero open structural NCRs; focus shifts to L7–L8 topping-out checks.",
        watchTitle: "QA All Green",
        watchMetric: "0 Open NCRs",
        watchAction: "Inspect L7",
        aiSummary: "Every closure report is permanently tied to its IFC GlobalId.",
      },
      QS_FINANCE: {
        scopeTag: "Commercial • Zero-Drift Accounting",
        headline: "RA-BILL-06 Certified Pack (PDF, e-MB XLSX, TallyPrime XML) Issued",
        statusPill: "CERTIFIED",
        tone: "ok",
        primaryActionLabel: "Open Measurement Book",
        primaryActionHref: "/finance/measurement-book",
        metrics: [
          { label: "Certified Gross", value: "₹3.42 Cr", tone: "ok" },
          { label: "Statutory Tax Cascade", value: "GST / TDS / BOCW Balanced", tone: "ok" },
          { label: "Tally Import", value: "QCT-HQ-01-TallyPrime.xml", tone: "ok" },
        ],
        phonePrompt: "Balanced TallyPrime XML, PDF, and XLSX generated from certified e-MB.",
        watchTitle: "RA-06 Issued",
        watchMetric: "Tally XML Ready",
        watchAction: "Download",
        aiSummary: "Zero reconciliation mismatch between site e-MB and accounts books.",
      },
      LENDER: {
        scopeTag: "Lender Disbursement • Cleared Gate",
        headline: "Tranche Certified With Verified Closure & Recovery Documentation",
        statusPill: "DISBURSED",
        tone: "ok",
        primaryActionLabel: "Open Escrow Gate",
        primaryActionHref: "/system/commercial-gates",
        metrics: [
          { label: "Defense Gate", value: "5/5 Vectors Green", tone: "ok" },
          { label: "Physical Progress", value: "82% Verified", tone: "ok" },
          { label: "Audit Trail", value: "100% Hash-Chained", tone: "ok" },
        ],
        phonePrompt: "Complete RA-BILL-06 verification packet available in BSA-63 vault.",
        watchTitle: "Tranche OK",
        watchMetric: "5/5 Gates Green",
        watchAction: "Confirm",
        aiSummary: "Hash-chained audit trail streamlines bank credit & monitoring audits.",
      },
    },
  },
  {
    index: 6,
    code: "07",
    shortLabel: "07 Handover",
    tStart: 0.88,
    tEnd: 1.0,
    tFocus: 0.96,
    phaseTitle: "G+8 Topping-Out, Crane Dismantle & BSA-63 Digital Twin Handover",
    cueKind: "HANDOVER",
    cueBadge: "HANDED OVER",
    microActivity: "Completing curtain wall, installing rooftop MEP, dismantling TC-01 & sealing BSA-63 ZIP",
    suggestedDevice: "DESKTOP",
    focusElementId: null,
    cameraPos: [36, 28, 38],
    cameraTarget: [2, 13, 0],
    multimodalIngestion: {
      audioInput: "Final commissioning walkthrough sign-off & handover checklist voice confirmation",
      videoInput: "Final 360° campus capture + exterior drone LiDAR Scan-vs-BIM reconciliation",
      sensorData: "Temporary site probes decommissioned; complete SHA-256 + RFC 3161 TSA chain verified",
      aiSynthesis: "Quadmax packages the entire 540-day record into one audit-ready BSA Section 63 ZIP + live Operations Digital Twin.",
    },
    stakeholderViews: {
      OWNER: {
        scopeTag: "Executive Handover • Asset Ready",
        headline: "Flagship G+8 + 2B + 3DCP HQ Handed Over With Live As-Built Twin",
        statusPill: "100% HANDED OVER",
        tone: "ok",
        primaryActionLabel: "Open As-Built Handover",
        primaryActionHref: "/handover/as-built",
        metrics: [
          { label: "Completed Campus", value: "G+8 + 2B + 3DCP R&D Wing", tone: "ok" },
          { label: "Handover Dossier", value: "BSA-63 Arbitration ZIP", tone: "ok" },
          { label: "Open Snags / Liens", value: "0 Open", tone: "ok" },
        ],
        phonePrompt: "Your building's full history—every slab, test, and bill—lives in one twin.",
        watchTitle: "QCT-HQ-01 Done",
        watchMetric: "100% Handed Over",
        watchAction: "Open Twin",
        aiSummary: "Owner receives both the physical headquarters and its living digital operations twin.",
      },
      SITE_ENGINEER: {
        scopeTag: "Site Closeout • Plant Demobilized",
        headline: "Tower Crane TC-01 Dismantled, Temporary Sensors Removed & Punch-List Closed",
        statusPill: "SITE CLEARED",
        tone: "ok",
        primaryActionLabel: "Open Punch List",
        primaryActionHref: "/handover/punch-list",
        metrics: [
          { label: "TC-01 & Hoarding", value: "Dismantled & Cleared", tone: "ok" },
          { label: "Temporary Sensors", value: "Archived & Removed", tone: "ok" },
          { label: "Punch-List Items", value: "100% Closed", tone: "ok" },
        ],
        phonePrompt: "Final snag list cleared with geotagged handover photos.",
        watchTitle: "Site Closeout",
        watchMetric: "0 Open Snags",
        watchAction: "Complete",
        aiSummary: "Clean demobilization checklist closes out field operations.",
      },
      SEOR_QA: {
        scopeTag: "Structural Closeout • As-Built Attestation",
        headline: "LiDAR Scan-vs-BIM As-Built Deviations Within Tolerance Across All Floors",
        statusPill: "AS-BUILT VERIFIED",
        tone: "ok",
        primaryActionLabel: "Open Scan-vs-BIM",
        primaryActionHref: "/quality/scan-vs-bim",
        metrics: [
          { label: "Structural History", value: "All Cube & NDT Reports Linked", tone: "ok" },
          { label: "As-Built Twin", value: "LOD400 IFC4 Updated", tone: "ok" },
          { label: "Warranty Vault", value: "Ready for Facility Ops", tone: "ok" },
        ],
        phonePrompt: "As-built structural certificate signed and archived in handover vault.",
        watchTitle: "As-Built OK",
        watchMetric: "LOD400 Verified",
        watchAction: "Download",
        aiSummary: "Every pour card and NDT test stays searchable by clicking any 3D column.",
      },
      QS_FINANCE: {
        scopeTag: "Final Account • Verifiable Closeout",
        headline: "Final Bill, Retention Schedule & TallyPrime Ledger Reconciled Cleanly",
        statusPill: "ACCOUNT CLOSED",
        tone: "ok",
        primaryActionLabel: "Open Measurement Book",
        primaryActionHref: "/finance/measurement-book",
        metrics: [
          { label: "Final Value", value: "₹128.4 Cr Reconciled", tone: "ok" },
          { label: "Unresolved Claims", value: "₹0 (Full Audit Proof)", tone: "ok" },
          { label: "Retention Tracker", value: "DLP Calendar Armed", tone: "neutral" },
        ],
        phonePrompt: "Final account closed with zero billing drift and complete tax trail.",
        watchTitle: "Final Bill",
        watchMetric: "₹0 Drift • Done",
        watchAction: "Export Pack",
        aiSummary: "Reduces post-completion billing reconciliation friction with deterministic IS 1200 math.",
      },
      LENDER: {
        scopeTag: "Lender Closeout • BSA Section 63 Vault",
        headline: "One-Click BSA Section 63 Dossier (.zip) Ready for Audit & Compliance",
        statusPill: "BSA-63 SEALED",
        tone: "ok",
        primaryActionLabel: "Open BSA-63 Vault",
        primaryActionHref: "/closeout/audit-vault",
        metrics: [
          { label: "Bundle", value: "QCT-HQ-01-BSA63-Arbitration-Dossier.zip", tone: "ok" },
          { label: "Integrity Check", value: "SHA-256 + RFC 3161 TSA", tone: "ok" },
          { label: "Completion Cert", value: "100% Attested L0–L4", tone: "ok" },
        ],
        phonePrompt: "Complete Day 0 to Month 18 BSA Sec. 63 evidence pack (.zip) ready for verification.",
        watchTitle: "BSA-63 Ready",
        watchMetric: "Chain Verified",
        watchAction: "Verify ZIP",
        aiSummary: "Bank & legal teams receive an audit-ready package covering every milestone.",
      },
    },
  },
];

const PROJECT_START_EPOCH = Date.UTC(2026, 0, 1); // 01 Jan 2026
export const TOTAL_PROJECT_DAYS = 540;

export function getTimelineStamp(tRaw: number) {
  const t = Math.max(0, Math.min(1, tRaw));
  const day = Math.round(t * TOTAL_PROJECT_DAYS);
  const month = Math.min(18, Math.max(1, Math.floor(day / 30) + 1));
  const d = new Date(PROJECT_START_EPOCH + day * 86400_000);
  const dateLabel = d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  // Elevation progression (-7.45m PCC -> +30.60m L8 Crown)
  let rlMeters = -7.45;
  if (t < 0.085) rlMeters = -7.2 * (t / 0.085);
  else if (t < 0.22) rlMeters = -7.2 + 7.2 * ((t - 0.085) / 0.135);
  else if (t < 0.50) rlMeters = 14.4 * ((t - 0.22) / 0.28);
  else if (t < 0.65) rlMeters = 14.4 + 4.2 * ((t - 0.50) / 0.15);
  else if (t < 0.88) rlMeters = 18.6 + 12.0 * ((t - 0.65) / 0.23);
  else rlMeters = 30.6;

  const rlLabel = `${rlMeters >= 0 ? "+" : ""}${rlMeters.toFixed(2)}m RL`;
  const physicalPct = Math.round(t * 100);

  const chapter =
    CINEMA_CHAPTERS.find((c) => t >= c.tStart && t < c.tEnd) ||
    CINEMA_CHAPTERS[CINEMA_CHAPTERS.length - 1];

  return {
    t,
    day,
    month,
    dateLabel,
    rlLabel,
    physicalPct,
    chapter,
  };
}


export type HardwareLifecycleStatus =
  | "STANDBY"
  | "ACTIVE"
  | "ALERT"
  | "CLEARED"
  | "REMOVED";

export interface HardwareNodeLifecycle {
  id: string;
  label: string;
  detail: string;
  status: HardwareLifecycleStatus;
}

export function getHardwareLifecycleStates(tRaw: number): HardwareNodeLifecycle[] {
  const t = Math.max(0, Math.min(1, tRaw));

  const cctvStatus: HardwareLifecycleStatus =
    t < 0.015 ? "STANDBY" : t < 0.92 ? "ACTIVE" : "REMOVED";

  const prismStatus: HardwareLifecycleStatus =
    t < 0.02 ? "STANDBY" : t < 0.30 ? "ACTIVE" : "REMOVED";

  const maturityStatus: HardwareLifecycleStatus =
    t < 0.12 ? "STANDBY" : t >= 0.87 ? "REMOVED" : "ACTIVE";

  let ndtStatus: HardwareLifecycleStatus = "STANDBY";
  let ndtDetail = "Awaiting B1/L5 pour";
  if (t >= 0.155 && t < 0.195) {
    ndtStatus = "ALERT";
    ndtDetail = "B1 A-1 waterstop hold";
  } else if (t >= 0.49 && t < 0.735) {
    ndtStatus = "ALERT";
    ndtDetail = "C-3 & B-2 UPV hold";
  } else if ((t >= 0.195 && t < 0.23) || (t >= 0.735 && t < 0.76)) {
    ndtStatus = "CLEARED";
    ndtDetail = "UPV pass verified";
  } else if (t >= 0.76) {
    ndtStatus = "REMOVED";
    ndtDetail = "Archived to vault";
  } else if (t >= 0.14) {
    ndtStatus = "ACTIVE";
    ndtDetail = "Monitoring cures";
  }

  let wbStatus: HardwareLifecycleStatus = "STANDBY";
  let wbDetail = "Gate idle";
  if (t >= 0.61 && t < 0.735) {
    wbStatus = "ALERT";
    wbDetail = "WB-0608 (-2.84%)";
  } else if (t >= 0.735 && t < 0.92) {
    wbStatus = "CLEARED";
    wbDetail = "Cl.42 reconciled";
  } else if (t >= 0.92) {
    wbStatus = "REMOVED";
    wbDetail = "Gate decommissioned";
  } else if (t >= 0.06) {
    wbStatus = "ACTIVE";
    wbDetail = "ANPR + 4 load-cells";
  }

  let windStatus: HardwareLifecycleStatus = "STANDBY";
  let windDetail = "Mounts w/ TC-01";
  if (t >= 0.345 && t <= 0.415) {
    windStatus = "ALERT";
    windDetail = "16.4 m/s lockout";
  } else if (t >= 0.91) {
    windStatus = "REMOVED";
    windDetail = "Crane dismantled";
  } else if (t >= 0.20) {
    windStatus = "ACTIVE";
    windDetail = "IS 875 (<15 m/s)";
  }

  let droneStatus: HardwareLifecycleStatus = "STANDBY";
  let droneDetail = "On East dock pad";
  if (t >= 0.96) {
    droneStatus = "REMOVED";
    droneDetail = "Docked post-handover";
  } else if (t >= 0.88) {
    droneStatus = "ACTIVE";
    droneDetail = "As-Built LiDAR sweep";
  } else if (t >= 0.49 && t < 0.62) {
    droneStatus = "ALERT";
    droneDetail = "Scanning C-3 soffit";
  } else if (t >= 0.03) {
    droneStatus = "ACTIVE";
    droneDetail = "Orbiting active RL";
  }

  return [
    {
      id: "cctv",
      label: "CCTV & AI Cams",
      detail: cctvStatus === "REMOVED" ? "Dismantled M17" : cctvStatus === "ACTIVE" ? "4 poles + 2 edge" : "Pre-mobilization",
      status: cctvStatus,
    },
    {
      id: "prisms",
      label: "Pit Prisms",
      detail: prismStatus === "REMOVED" ? "Cleared post-plinth" : prismStatus === "ACTIVE" ? "4 rim monitors" : "Pre-excavation",
      status: prismStatus,
    },
    {
      id: "maturity",
      label: "ASTM C1074",
      detail: maturityStatus === "REMOVED" ? "Muted post-cure" : maturityStatus === "ACTIVE" ? "Slab curing probes" : "Awaiting pours",
      status: maturityStatus,
    },
    {
      id: "ndt",
      label: "NDT / UPV",
      detail: ndtDetail,
      status: ndtStatus,
    },
    {
      id: "wb",
      label: "ANPR / Load-Cell",
      detail: wbDetail,
      status: wbStatus,
    },
    {
      id: "wind",
      label: "TC-01 Wind",
      detail: windDetail,
      status: windStatus,
    },
    {
      id: "drone",
      label: "3D Drone (Simulated)",
      detail: droneDetail,
      status: droneStatus,
    },
  ];
}


export interface CompanionWindowSpec {
  id: string;
  moduleTitle: string;
  routeLabel: string;
  href: string;
  badge: string;
  tone: "ok" | "warn" | "hold" | "neutral";
  coreRequirement: string;
  stakeholdersHelped: string[];
  liveFigure: string;
  interlockReason: string;
}

export interface EscalationFlowStep {
  code: string;
  label: string;
  detail: string;
  tone: "source" | "alert" | "lock" | "action" | "clear";
}

export interface ChapterBroadcastSpec {
  spotlightModule: string;
  coreRequirement: string;
  stakeholdersHelped: string[];
  companions: CompanionWindowSpec[];
  retiredModules: string[];
  escalationFlow: EscalationFlowStep[];
}

export const CHAPTER_BROADCAST_SPECS: ChapterBroadcastSpec[] = [
  {
    spotlightModule: "Project Readiness & BIM Federation Gate",
    coreRequirement: "Lock frozen GFC drawings, federated IFC4 geometry, BOQ rates, and P6 schedule before excavation starts so downstream billing never drifts.",
    stakeholdersHelped: ["Owner", "SEOR / QA", "QS / Finance", "Lender"],
    companions: [
      {
        id: "ch1-clashes",
        moduleTitle: "BIM Clash & IDS Gate",
        routeLabel: "/engineering/clashes",
        href: "/engineering/clashes",
        badge: "0 CLASHES",
        tone: "ok",
        coreRequirement: "Resolve structural-vs-MEP spatial conflicts in 3D before rebar is cut on site.",
        stakeholdersHelped: ["SEOR / QA", "Site Eng"],
        liveFigure: "IFC4 LOD400 • 9/9 Gates",
        interlockReason: "Prevents rework & variation claims during RCC execution.",
      },
      {
        id: "ch1-boq",
        moduleTitle: "IS 1200 Master BOQ",
        routeLabel: "/finance/measurement-book",
        href: "/finance/measurement-book",
        badge: "₹128.4 Cr",
        tone: "neutral",
        coreRequirement: "Bind every physical quantity and rate directly to measurable structural elements.",
        stakeholdersHelped: ["QS / Finance", "Owner", "Lender"],
        liveFigure: "Rev03 Locked • 0% Drift",
        interlockReason: "Establishes the cost ceiling for all future RA Bills.",
      },
    ],
    retiredModules: ["NCR Liens", "Clause 42 Steel", "Handover Punch-List"],
    escalationFlow: [
      { code: "01", label: "Drone + Survey", detail: "Grid A-D & -7.2m pit scan", tone: "source" },
      { code: "02", label: "IFC4 & GFC R3", detail: "SHA-256 baseline sealed", tone: "action" },
      { code: "03", label: "IS 6403 & Clash", detail: "0 clashes • SBC verified", tone: "action" },
      { code: "04", label: "BOQ & P6 Lock", detail: "₹128.4 Cr baseline set", tone: "lock" },
      { code: "05", label: "Excavation Cleared", detail: "9/9 gates ready to pour", tone: "clear" },
    ],
  },
  {
    spotlightModule: "Substructure NCR & Offline Field Capture",
    coreRequirement: "Catch waterproofing and foundation errors before concrete buries them permanently—even from zero-signal basements.",
    stakeholdersHelped: ["Site Eng", "SEOR / QA", "Owner"],
    companions: [
      {
        id: "ch2-ndt",
        moduleTitle: "IS 13311 NDT Ledger",
        routeLabel: "/site/ndt",
        href: "/site/ndt",
        badge: "UPV 4.42 km/s",
        tone: "ok",
        coreRequirement: "Verify concrete density and joint integrity quantitatively before closing holds.",
        stakeholdersHelped: ["SEOR / QA", "Lender"],
        liveFigure: "Grid A-1 PASS • ₹0 Lien",
        interlockReason: "Confirms B1 waterstop pour density before plinth clearance.",
      },
      {
        id: "ch2-vault",
        moduleTitle: "Offline PWA Outbox",
        routeLabel: "/site/dpr",
        href: "/site/dpr",
        badge: "168h OFFLINE",
        tone: "neutral",
        coreRequirement: "Deduplicate geotagged voice/video logs automatically once site phones reconnect.",
        stakeholdersHelped: ["Site Eng", "Owner"],
        liveFigure: "SHA-256 2d7b4f9a…",
        interlockReason: "Zero lost basement records in cellular dead zones.",
      },
    ],
    retiredModules: ["Tower Crane Wind", "Curtain-Wall Glazing", "BSA-63 Closeout"],
    escalationFlow: [
      { code: "01", label: "Hinglish Voice+Clip", detail: "B1 A-1 18mm shift logged", tone: "source" },
      { code: "02", label: "NCR-003 Pinned", detail: "Pour card auto-held", tone: "alert" },
      { code: "03", label: "IS 12200 Weld", detail: "Lap aligned & geotagged", tone: "action" },
      { code: "04", label: "UPV 4.42 km/s", detail: "SEOR verified closure", tone: "action" },
      { code: "05", label: "Plinth Unlocked", detail: "₹0 lien • 22 plinths set", tone: "clear" },
    ],
  },
  {
    spotlightModule: "Site Physics, IS 875 Wind & PTW Interlock",
    coreRequirement: "Enforce deterministic safety and concrete curing thresholds automatically so crews never lift in high wind or strip green concrete.",
    stakeholdersHelped: ["Site Eng", "Owner", "SEOR / QA", "Lender"],
    companions: [
      {
        id: "ch3-ptw",
        moduleTitle: "Permit to Work (PTW)",
        routeLabel: "/safety/ptw",
        href: "/safety/ptw",
        badge: "LIFT LOCKED",
        tone: "warn",
        coreRequirement: "Suspend high-risk lifting and confined-space permits when IS 875 or gas thresholds breach (1–3s connected push).",
        stakeholdersHelped: ["Site Eng", "Owner"],
        liveFigure: "TC-01 @ 16.4 m/s Gust",
        interlockReason: "Hard-linked to mast anemometer telemetry.",
      },
      {
        id: "ch3-eot",
        moduleTitle: "Hindrance & Clause 2/5",
        routeLabel: "/commercial/hindrance-eot",
        href: "/commercial/hindrance-eot",
        badge: "SIGNED LOG",
        tone: "neutral",
        coreRequirement: "Record hardware-verified weather downtime to eliminate inflated delay claims.",
        stakeholdersHelped: ["QS / Finance", "Owner", "Lender"],
        liveFigure: "+2d Schedule Float",
        interlockReason: "Converts live wind stoppages into auditable EOT evidence.",
      },
    ],
    retiredModules: ["Pit Settlement Prisms", "Clause 42 Steel", "Handover Snags"],
    escalationFlow: [
      { code: "01", label: "TC-01 Anemometer", detail: "Gust hits 16.4 m/s", tone: "source" },
      { code: "02", label: "IS 875 Breach", detail: "Exceeds 15.0 m/s limit", tone: "alert" },
      { code: "03", label: "PTW Auto-Lock", detail: "Crane jib paused safely", tone: "lock" },
      { code: "04", label: "Watch/Phone Alert", detail: "Crew shifts to L3 strip", tone: "action" },
      { code: "05", label: "Clause 2/5 Logged", detail: "Zero incident • +2d ahead", tone: "clear" },
    ],
  },
  {
    spotlightModule: "NCR Quality Liens & 3D Defect Pinning",
    coreRequirement: "Tie every structural defect directly to its IFC4 GlobalId and withhold exact rupees on the active RA Bill until SEOR remediation passes.",
    stakeholdersHelped: ["SEOR / QA", "Owner", "QS / Finance", "Site Eng"],
    companions: [
      {
        id: "ch4-ndt",
        moduleTitle: "IS 13311 NDT & Cube Lab",
        routeLabel: "/site/ndt",
        href: "/site/ndt",
        badge: "37.56 MPa FAIL",
        tone: "hold",
        coreRequirement: "Flag sub-target 28-day cubes and low UPV velocity before concrete is accepted.",
        stakeholdersHelped: ["SEOR / QA", "Site Eng"],
        liveFigure: "B-2 UPV 3.28 km/s",
        interlockReason: "Triggers NCR-HQ-2026-002 automatically on Core Wall B-2.",
      },
      {
        id: "ch4-escrow",
        moduleTitle: "RA-BILL-06 Escrow Gate",
        routeLabel: "/finance/ra-bills",
        href: "/finance/ra-bills",
        badge: "₹2,45,000 HELD",
        tone: "hold",
        coreRequirement: "Block contractor payout release on the server while structural NCRs remain open.",
        stakeholdersHelped: ["Owner", "QS / Finance", "Lender"],
        liveFigure: "HTTP 409 Server-Gated",
        interlockReason: "Freezes ₹1.45L (C-3) + ₹1.00L (B-2) on ₹3.42 Cr gross bill.",
      },
    ],
    retiredModules: ["Excavation Pit", "3DCP Gantry", "Handover Twin"],
    escalationFlow: [
      { code: "01", label: "Drone + Cube Lab", detail: "C-3 scan & B-2 37.56 MPa", tone: "source" },
      { code: "02", label: "IS 456 / 13311 Fail", detail: "UPV 3.28 km/s on B-2", tone: "alert" },
      { code: "03", label: "IFC4 NCR Pins", detail: "NCR-001 & NCR-002 opened", tone: "lock" },
      { code: "04", label: "₹2.45L Frozen", detail: "RA-BILL-06 server-gated", tone: "lock" },
      { code: "05", label: "SEOR Remediation", detail: "Epoxy grout & core gate", tone: "action" },
    ],
  },
  {
    spotlightModule: "CPWD Clause 42 Material Reconciliation",
    coreRequirement: "Catch steel and cement shortages at the gate by matching digital weighbridge tickets against theoretical IS 2502 Rebar BBS tonnage.",
    stakeholdersHelped: ["QS / Finance", "Owner", "Site Eng", "Lender"],
    companions: [
      {
        id: "ch5-gate",
        moduleTitle: "North Gate Weighbridge",
        routeLabel: "/site/gate-inward",
        href: "/site/gate-inward",
        badge: "-560 KG TMT",
        tone: "hold",
        coreRequirement: "Capture ANPR snapshots and tamper-evident digital weight slips on every inward truck.",
        stakeholdersHelped: ["Site Eng", "QS / Finance"],
        liveFigure: "WB-HQ-2026-0608 (-2.84%)",
        interlockReason: "Primary load-cell evidence proving ±2% steel breach.",
      },
      {
        id: "ch5-tally",
        moduleTitle: "e-MB & TallyPrime XML",
        routeLabel: "/finance/measurement-book",
        href: "/finance/measurement-book",
        badge: "₹72,800 Cl.42",
        tone: "warn",
        coreRequirement: "Compute 2x penal recovery and post balanced tax/deduction lines directly to accounting.",
        stakeholdersHelped: ["QS / Finance", "Owner", "Lender"],
        liveFigure: "₹3.18L Total Protected",
        interlockReason: "Eliminates manual billing leakage on RA-BILL-06.",
      },
    ],
    retiredModules: ["B1 Waterstop", "TC-01 Wind Stop", "As-Built Handover"],
    escalationFlow: [
      { code: "01", label: "ANPR + Load-Cell", detail: "WB-0608 weighed at gate", tone: "source" },
      { code: "02", label: "BBS Comparison", detail: "-560 kg (-2.84%) deficit", tone: "alert" },
      { code: "03", label: "Clause 42 Breach", detail: "Exceeds ±2.0% steel cap", tone: "lock" },
      { code: "04", label: "2x Penal Recovery", detail: "₹72,800 auto-computed", tone: "action" },
      { code: "05", label: "RA-06 & Tally XML", detail: "Deducted before payout", tone: "clear" },
    ],
  },
  {
    spotlightModule: "Certified RA-BILL-06 Release & L6–L8 Pour",
    coreRequirement: "Clear billing freezes once SEOR verifies remediation & NABL proof—updating the next RA Bill cleanly.",
    stakeholdersHelped: ["Owner", "QS / Finance", "Site Eng", "Lender"],
    companions: [
      {
        id: "ch6-qa",
        moduleTitle: "Quality Governance Hub",
        routeLabel: "/quality/governance-hub",
        href: "/quality/governance-hub",
        badge: "0 OPEN NCRS",
        tone: "ok",
        coreRequirement: "Archive confirmatory UPV, epoxy grout, and core adequacy proof against each IFC element.",
        stakeholdersHelped: ["SEOR / QA", "Owner"],
        liveFigure: "C-3 & B-2 Verified Green",
        interlockReason: "Clears the ₹2,45,000 hold upon SEOR + NABL sign-off for next RA Bill settlement.",
      },
      {
        id: "ch6-gate",
        moduleTitle: "Commercial Escrow Gate",
        routeLabel: "/system/commercial-gates",
        href: "/system/commercial-gates",
        badge: "5/5 GREEN",
        tone: "ok",
        coreRequirement: "Confirm all quality, material, and statutory gates pass before one-tap executive release.",
        stakeholdersHelped: ["Owner", "Lender", "QS / Finance"],
        liveFigure: "₹3.42 Cr Certified Pack",
        interlockReason: "Authorizes balanced PDF, e-MB XLSX & TallyPrime XML.",
      },
    ],
    retiredModules: ["Excavation Pit", "3DCP Gantry", "B1 Substructure"],
    escalationFlow: [
      { code: "01", label: "Remediation Proof", detail: "Grout + core tests pass", tone: "source" },
      { code: "02", label: "SEOR Sign-Off", detail: "NCR-001 & 002 closed", tone: "action" },
      { code: "03", label: "Cl.42 Settled", detail: "₹72,800 posted cleanly", tone: "action" },
      { code: "04", label: "RA-06 Certified", detail: "Tally XML & PDF issued", tone: "clear" },
      { code: "05", label: "L6–L8 Unlocked", detail: "Tally XML & pours live", tone: "clear" },
    ],
  },
  {
    spotlightModule: "BSA Section 63 Audit Vault & Twin Handover",
    coreRequirement: "Deliver both the finished physical building and an audit-ready digital twin containing every test, drawing, and rupee spent over 540 days.",
    stakeholdersHelped: ["Owner", "Lender", "SEOR / QA", "QS / Finance"],
    companions: [
      {
        id: "ch7-lidar",
        moduleTitle: "LiDAR Scan-vs-BIM",
        routeLabel: "/quality/scan-vs-bim",
        href: "/quality/scan-vs-bim",
        badge: "AS-BUILT OK",
        tone: "ok",
        coreRequirement: "Verify completed geometry against LOD400 IFC4 tolerances before final acceptance.",
        stakeholdersHelped: ["SEOR / QA", "Owner"],
        liveFigure: "Final Drone Pass Complete",
        interlockReason: "Certifies physical campus matches digital twin.",
      },
      {
        id: "ch7-handover",
        moduleTitle: "As-Built Operations Twin",
        routeLabel: "/handover/as-built",
        href: "/handover/as-built",
        badge: "100% SEALED",
        tone: "ok",
        coreRequirement: "Transition construction records into a clickable facility-management twin for the owner.",
        stakeholdersHelped: ["Owner", "Lender", "Site Eng"],
        liveFigure: "BSA-63 ZIP • 0 Snags",
        interlockReason: "Every slab & warranty remains searchable post-handover.",
      },
    ],
    retiredModules: ["Temporary CCTV Poles", "TC-01 Crane & Anemometer", "Formwork Cycles"],
    escalationFlow: [
      { code: "01", label: "Final Drone Sweep", detail: "Exterior LiDAR as-built", tone: "source" },
      { code: "02", label: "Rig Decommissioned", detail: "Crane & temp probes out", tone: "action" },
      { code: "03", label: "0 Snags & 0 Drift", detail: "₹128.4 Cr account closed", tone: "action" },
      { code: "04", label: "SHA-256 + TSA Seal", detail: "Full 540-day chain hashed", tone: "lock" },
      { code: "05", label: "Twin Handed Over", detail: "BSA-63 ZIP ready (<500ms)", tone: "clear" },
    ],
  },
];

export function getChapterBroadcastSpec(chapterIndex: number): ChapterBroadcastSpec {
  return CHAPTER_BROADCAST_SPECS[chapterIndex] || CHAPTER_BROADCAST_SPECS[0];
}
