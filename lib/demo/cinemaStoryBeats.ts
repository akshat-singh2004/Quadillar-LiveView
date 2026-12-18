import type { StakeholderRoleId } from "@/lib/demo/cinemaTimelineData";

export type HighlightZone =
  | "EXCAVATION"
  | "B1_WATERSTOP"
  | "PLINTH_SUPERSTRUCTURE"
  | "CRANE_WIND"
  | "L5_HOLDS"
  | "WEIGHBRIDGE"
  | "REMEDIATION"
  | "HANDOVER";

export interface StoryDialogueBeat {
  id: string;
  tStart: number;
  tEnd: number;
  stageBadge: string;
  tone: "info" | "warn" | "hold" | "ok";
  highlightZone: HighlightZone;
  nowHappening: string;
  plainExplanation: string;
  signalFlow: {
    capture: string;
    aiAction: string;
    screenOutput: string;
  };
  primaryDevice: "DESKTOP" | "PHONE" | "WATCH";
  secondaryDevice: "PHONE" | "WATCH" | "DESKTOP";
  activeRoleLabel: string;
  secondaryRoleLabel: string;
  defaultRole: StakeholderRoleId;
  phoneScreen: {
    roleTitle: string;
    appTitle: string;
    statusChip: string;
    tone: "info" | "warn" | "hold" | "ok";
    headline: string;
    visualType: "VOICE_WAVE" | "DRONE_SCAN" | "CHECKLIST" | "GATE_SLIP" | "TWIN_READY";
    visualCaption: string;
    visualMetric: string;
    rows: Array<{ k: string; v: string; tone?: "ok" | "warn" | "hold" | "neutral" }>;
    cta: string;
    href: string;
  };
  watchScreen: {
    roleTitle: string;
    title: string;
    bigMetric: string;
    subMetric: string;
    tone: "info" | "warn" | "hold" | "ok";
    ringPct: number;
    actionLabel: string;
  };
  desktopScreen: {
    roleTitle: string;
    windowTitle: string;
    routeBadge: string;
    statusChip: string;
    tone: "info" | "warn" | "hold" | "ok";
    headline: string;
    barLabel: string;
    barPct: number;
    barValueText: string;
    rows: Array<{ k: string; v: string; tone?: "ok" | "warn" | "hold" | "neutral" }>;
    cta: string;
    href: string;
  };
}

export const CINEMA_STORY_BEATS: StoryDialogueBeat[] = [
  {
    id: "beat-01-plan",
    tStart: 0.0,
    tEnd: 0.055,
    stageBadge: "STEP 1 • PLANNING & SHORING",
    tone: "info",
    highlightZone: "EXCAVATION",
    nowHappening: "36 shoring piles drive into the ground while drawings, 3D BIM, and the ₹128.4 Cr budget lock in.",
    plainExplanation: "Before a single rupee is spent on concrete, Quadillar seals the approved drawings, clash checks, and schedule so nothing drifts later.",
    signalFlow: {
      capture: "Surveyor voice log + Drone pit scan",
      aiAction: "Quadmax verifies 9/9 readiness gates & SHA-256 baseline",
      screenOutput: "Owner Desktop unlocks Day 0 start",
    },
    primaryDevice: "DESKTOP",
    secondaryDevice: "PHONE",
    activeRoleLabel: "Owner • Control Screen",
    secondaryRoleLabel: "Site Eng • Phone",
    defaultRole: "OWNER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "Site Setup & Pit",
      statusChip: "OFFLINE READY",
      tone: "info",
      headline: "Grid A–D Shoring Piles In Progress",
      visualType: "CHECKLIST",
      visualCaption: "36 / 36 secant piles verified on site",
      visualMetric: "Depth 11.4m",
      rows: [
        { k: "Excavation Target", v: "-7.20m RL", tone: "neutral" },
        { k: "GFC Drawings", v: "STR-L05-R3 Synced", tone: "ok" },
      ],
      cta: "Open Site DPR",
      href: "/site/dpr",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "Project Baseline",
      bigMetric: "9 / 9",
      subMetric: "Gates Verified",
      tone: "ok",
      ringPct: 100,
      actionLabel: "Start Site",
    },
    desktopScreen: {
      roleTitle: "Owner & QS • Desktop",
      windowTitle: "Pre-Construction Readiness Gate",
      routeBadge: "/console",
      statusChip: "BASELINE LOCKED",
      tone: "ok",
      headline: "IFC4 Model, GFC Drawings & ₹128.4 Cr BOQ Sealed",
      barLabel: "Pre-Construction Gate Completion",
      barPct: 100,
      barValueText: "9 / 9 Passed",
      rows: [
        { k: "3D BIM Clashes", v: "0 Open Clashes", tone: "ok" },
        { k: "Master Budget", v: "₹128.4 Cr IS 1200 BOQ", tone: "neutral" },
        { k: "Payment Shield", v: "Armed (Server-Gated)", tone: "ok" },
      ],
      cta: "Open Console",
      href: "/console",
    },
  },
  {
    id: "beat-02-excavate",
    tStart: 0.055,
    tEnd: 0.115,
    stageBadge: "STEP 2 • FOUNDATION & REBAR MAT",
    tone: "info",
    highlightZone: "EXCAVATION",
    nowHappening: "Excavation hits -7.20m RL, PCC blinding sets, and 48 steel raft bars tie into place.",
    plainExplanation: "Perimeter cameras and settlement prisms monitor pit walls continuously while drone cut-volume confirms the exact earthwork quantity billed.",
    signalFlow: {
      capture: "4 Pit Prisms + Perimeter CCTV + Drone volume",
      aiAction: "Quadmax reconciles cut-volume against BOQ item 1.02",
      screenOutput: "Site Phone & QS Screen confirm zero overbilling",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "Site Eng • Phone",
    secondaryRoleLabel: "SEOR • Watch",
    defaultRole: "SITE_ENGINEER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "B2 Raft Pour Card",
      statusChip: "REBAR CHECK",
      tone: "info",
      headline: "Raft Steel Mat Laid Over PCC Blinding",
      visualType: "CHECKLIST",
      visualCaption: "IS 2502 Bar Bending Schedule matched",
      visualMetric: "-7.20m RL",
      rows: [
        { k: "Pit Prisms", v: "4 / 4 Stable (0mm shift)", tone: "ok" },
        { k: "Drone Cut-Vol", v: "100% BOQ Matched", tone: "ok" },
      ],
      cta: "Open Pour Cards",
      href: "/quality/pour-cards",
    },
    watchScreen: {
      roleTitle: "SEOR • Watch",
      title: "B2 Raft Check",
      bigMetric: "PASS",
      subMetric: "Rebar & SBC OK",
      tone: "ok",
      ringPct: 92,
      actionLabel: "Clear Pour",
    },
    desktopScreen: {
      roleTitle: "QS • Desktop",
      windowTitle: "Excavation & Raft Quantity Audit",
      routeBadge: "/finance/measurement-book",
      statusChip: "0% DRIFT",
      tone: "ok",
      headline: "Drone Excavation Volume Reconciled Automatically",
      barLabel: "Substructure Baseline Verified",
      barPct: 18,
      barValueText: "18% Complete",
      rows: [
        { k: "Earthwork Qty", v: "Drone-Verified", tone: "ok" },
        { k: "Raft Steel BBS", v: "Within ±2% Spec", tone: "ok" },
        { k: "Active Holds", v: "None (₹0)", tone: "ok" },
      ],
      cta: "Open e-MB",
      href: "/finance/measurement-book",
    },
  },
  {
    id: "beat-03-b1-halt",
    tStart: 0.115,
    tEnd: 0.195,
    stageBadge: "STEP 3 • BASEMENT HALT CAUGHT",
    tone: "warn",
    highlightZone: "B1_WATERSTOP",
    nowHappening: "An engineer in Basement B1 speaks a quick Hinglish voice + video clip—Quadillar catches an 18mm waterstop shift and halts the pour.",
    plainExplanation: "Even with zero mobile signal underground, the app logs NCR-HQ-2026-003 on Grid A-1 so a future basement leak is stopped before concrete buries it.",
    signalFlow: {
      capture: "Hinglish Voice Note + 10s Smartphone Clip (Offline)",
      aiAction: "Quadmax pins NCR-003 to B1 Grid A-1 & pauses pour card",
      screenOutput: "Site Phone & SEOR Watch show exact weld fix",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "Site Eng • Phone (Offline PWA)",
    secondaryRoleLabel: "SEOR • Watch",
    defaultRole: "SITE_ENGINEER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "Voice & Video Capture",
      statusChip: "OFFLINE SYNC",
      tone: "warn",
      headline: "“B1 Grid A-1 waterstop 18mm shift hai, pour hold karo”",
      visualType: "VOICE_WAVE",
      visualCaption: "10s Hinglish audio + geotagged macro clip",
      visualMetric: "NCR-003 OPEN",
      rows: [
        { k: "Pinned Element", v: "Basement B1 • Grid A-1", tone: "warn" },
        { k: "Required Fix", v: "Re-weld per IS 12200", tone: "hold" },
      ],
      cta: "Open NCR-003",
      href: "/quality/ncr",
    },
    watchScreen: {
      roleTitle: "SEOR • Watch",
      title: "B1 Hold Alert",
      bigMetric: "18 mm",
      subMetric: "Grid A-1 Shift",
      tone: "warn",
      ringPct: 45,
      actionLabel: "Hold Pour",
    },
    desktopScreen: {
      roleTitle: "SEOR • Desktop",
      windowTitle: "NCR-HQ-2026-003 — Substructure Joint",
      routeBadge: "/quality/ncr",
      statusChip: "POUR HELD",
      tone: "warn",
      headline: "PVC Waterstop Lap Displacement Caught Before Pour",
      barLabel: "Substructure Quality Gate",
      barPct: 60,
      barValueText: "Awaiting IS 12200 Weld",
      rows: [
        { k: "Location", v: "B1 Joint • Grid A-1 (-3.6m)", tone: "warn" },
        { k: "Capture Source", v: "Offline PWA Outbox", tone: "neutral" },
        { k: "Financial Risk", v: "Stopped Before Concrete", tone: "ok" },
      ],
      cta: "Open NCR",
      href: "/quality/ncr",
    },
  },
  {
    id: "beat-04-plinths",
    tStart: 0.195,
    tEnd: 0.275,
    stageBadge: "STEP 4 • HOLD CLEARED & 22 PLINTHS",
    tone: "ok",
    highlightZone: "PLINTH_SUPERSTRUCTURE",
    nowHappening: "Grid A-1 passes UPV at 4.42 km/s (green), 22 plinth beams lock in sequentially, and Tower Crane TC-01 erects.",
    plainExplanation: "The moment proof photo and UPV reading verify the weld, the hold turns green automatically—zero paperwork delay and ₹0 withheld.",
    signalFlow: {
      capture: "Geotagged weld photo + IS 13311 UPV 4.42 km/s",
      aiAction: "Quadmax closes NCR-003 & unlocks plinth e-MB",
      screenOutput: "Owner Watch & Site Phone turn green",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "SEOR • Phone",
    secondaryRoleLabel: "Owner • Watch",
    defaultRole: "SEOR_QA",
    phoneScreen: {
      roleTitle: "SEOR / QA • Phone",
      appTitle: "NDT Sign-Off",
      statusChip: "VERIFIED CLOSED",
      tone: "ok",
      headline: "Grid A-1 Weld & UPV Passed — Plinths Cleared",
      visualType: "CHECKLIST",
      visualCaption: "UPV 4.42 km/s • SHA-256 2d7b4f9a…",
      visualMetric: "₹0 LIEN",
      rows: [
        { k: "NCR-HQ-2026-003", v: "Verified Closed", tone: "ok" },
        { k: "Plinth Beams", v: "22 / 22 Placed", tone: "ok" },
      ],
      cta: "Inspect A-1 in 3D",
      href: "/site/digital-twin?focus=B1-JOINT-A1",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "Plinth Complete",
      bigMetric: "4.42",
      subMetric: "km/s • ₹0 Lien",
      tone: "ok",
      ringPct: 100,
      actionLabel: "Done ✓",
    },
    desktopScreen: {
      roleTitle: "Owner & Lender • Desktop",
      windowTitle: "Substructure Milestone Certified",
      routeBadge: "/site/ndt",
      statusChip: "MILESTONE OK",
      tone: "ok",
      headline: "Zero Open Holds — Superstructure Ready to Climb",
      barLabel: "Substructure Completion",
      barPct: 100,
      barValueText: "22 Plinths Set",
      rows: [
        { k: "UPV Verification", v: "4.42 km/s PASS", tone: "ok" },
        { k: "Tower Crane TC-01", v: "Erected & Calibrated", tone: "ok" },
        { k: "Schedule Delta", v: "On Track", tone: "ok" },
      ],
      cta: "Open NDT Ledger",
      href: "/site/ndt",
    },
  },
  {
    id: "beat-05-superstructure",
    tStart: 0.275,
    tEnd: 0.345,
    stageBadge: "STEP 5 • SUPERSTRUCTURE & 3DCP WING",
    tone: "info",
    highlightZone: "PLINTH_SUPERSTRUCTURE",
    nowHappening: "Floors G–L4 climb via live rebar → mould → pour → strip cycles while the East 3DCP gantry prints concrete walls layer by layer.",
    plainExplanation: "Embedded ASTM C1074 curing probes inside every fresh slab tell site engineers the exact hour formwork is safe to strip—keeping the project 2 days ahead.",
    signalFlow: {
      capture: "ASTM C1074 Slab Probes + 3DCP Gantry Camera",
      aiAction: "Quadmax tracks curing strength & schedules deshuttering",
      screenOutput: "Site Phone gets safe-to-strip green signal",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "Site Eng • Phone",
    secondaryRoleLabel: "SEOR • Watch",
    defaultRole: "SITE_ENGINEER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "Live Slab & 3DCP",
      statusChip: "+2 DAYS AHEAD",
      tone: "ok",
      headline: "L2 Slab Curing Target Met — Safe to Strip Moulds",
      visualType: "CHECKLIST",
      visualCaption: "ASTM C1074 embedded probes + 3DCP gantry active",
      visualMetric: "LAYER 10 / 16",
      rows: [
        { k: "Rebar → Mould", v: "L3 Columns Active", tone: "neutral" },
        { k: "3DCP R&D Wing", v: "Printing Nominal", tone: "ok" },
      ],
      cta: "Open Maturity",
      href: "/engineering/concrete-maturity",
    },
    watchScreen: {
      roleTitle: "SEOR • Watch",
      title: "L2 Deshutter",
      bigMetric: "SAFE",
      subMetric: "Maturity Passed",
      tone: "ok",
      ringPct: 88,
      actionLabel: "Strip OK",
    },
    desktopScreen: {
      roleTitle: "Owner • Desktop",
      windowTitle: "Superstructure & 3DCP Wing Progress",
      routeBadge: "/engineering/concrete-maturity",
      statusChip: "+2D AHEAD",
      tone: "ok",
      headline: "G–L4 Frame & East 3DCP Wing Running Ahead of Baseline",
      barLabel: "Superstructure Progress",
      barPct: 48,
      barValueText: "48% Complete",
      rows: [
        { k: "Curing Gate", v: "ASTM C1074 Verified", tone: "ok" },
        { k: "3DCP Gantry", v: "Layer-by-Layer Active", tone: "ok" },
        { k: "Schedule Index", v: "+2 Days Ahead", tone: "ok" },
      ],
      cta: "Open Maturity",
      href: "/engineering/concrete-maturity",
    },
  },
  {
    id: "beat-06-wind-lock",
    tStart: 0.345,
    tEnd: 0.425,
    stageBadge: "STEP 6 • IS 875 CRANE WIND LOCKOUT",
    tone: "hold",
    highlightZone: "CRANE_WIND",
    nowHappening: "Wind gusts hit 16.4 m/s! The mast anemometer instantly freezes Tower Crane TC-01 and pings the Owner's watch and Site Engineer's phone.",
    plainExplanation: "No human has to guess if wind is safe—lifting permits lock automatically above 15.0 m/s, crews shift indoors, and downtime is logged for contracts.",
    signalFlow: {
      capture: "TC-01 Mast Anemometer (16.4 m/s > 15.0 m/s limit)",
      aiAction: "Quadmax auto-locks lifting PTW & logs Clause 2/5 hindrance",
      screenOutput: "Owner Watch buzzes + Site Phone reroutes crew",
    },
    primaryDevice: "WATCH",
    secondaryDevice: "PHONE",
    activeRoleLabel: "Owner • Smartwatch Alert",
    secondaryRoleLabel: "Site Eng • Phone",
    defaultRole: "OWNER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "PTW Safety Interlock",
      statusChip: "CRANE LOCKED",
      tone: "hold",
      headline: "TC-01 Lifting Suspended — Gust 16.4 m/s",
      visualType: "CHECKLIST",
      visualCaption: "IS 875 limit 15.0 m/s breached • Crew shifted to L3",
      visualMetric: "16.4 m/s",
      rows: [
        { k: "Lifting PTW", v: "Auto-Suspended", tone: "hold" },
        { k: "Hindrance Log", v: "Signed Probe Stamped", tone: "ok" },
      ],
      cta: "Open Wind Gate",
      href: "/site/wind-stability",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "TC-01 WIND STOP",
      bigMetric: "16.4",
      subMetric: "m/s • PTW Locked",
      tone: "hold",
      ringPct: 95,
      actionLabel: "Acknowledge",
    },
    desktopScreen: {
      roleTitle: "HSE & Owner • Desktop",
      windowTitle: "IS 875 Wind Stability & PTW Interlock",
      routeBadge: "/site/wind-stability",
      statusChip: "SAFETY LOCK",
      tone: "hold",
      headline: "Tower Crane TC-01 Weathervaned Automatically",
      barLabel: "Wind Speed vs 15.0 m/s Safety Ceiling",
      barPct: 100,
      barValueText: "16.4 m/s (Breach)",
      rows: [
        { k: "Crane Status", v: "Hoist Frozen Safely", tone: "hold" },
        { k: "Clause 2/5 Log", v: "Auto-Stamped Evidence", tone: "ok" },
        { k: "Safety Incidents", v: "0 Incidents", tone: "ok" },
      ],
      cta: "Open Wind Gate",
      href: "/site/wind-stability",
    },
  },
  {
    id: "beat-07-l4-climb",
    tStart: 0.425,
    tEnd: 0.495,
    stageBadge: "STEP 7 • WIND CLEARS & LEVEL 5 POUR",
    tone: "info",
    highlightZone: "PLINTH_SUPERSTRUCTURE",
    nowHappening: "Wind drops below 15 m/s, TC-01 resumes hoisting, and crews pour the 62 m³ M50 Level 5 Cantilever Innovation Deck.",
    plainExplanation: "The 3DCP R&D Wing completes its roof slab while the main tower reaches +18.60m RL—ready for post-pour inspection.",
    signalFlow: {
      capture: "TC-01 Anemometer Clear + Pour Card PC-HQ-2026-021",
      aiAction: "Quadmax re-opens lifting PTW & schedules 28-day cube tests",
      screenOutput: "Site Phone tracks 62 m³ M50 pour live",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "Site Eng • Phone",
    secondaryRoleLabel: "Owner • Watch",
    defaultRole: "SITE_ENGINEER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "Level 5 Cantilever",
      statusChip: "POUR ACTIVE",
      tone: "info",
      headline: "PC-HQ-2026-021 • 62.0 m³ M50 Transfer Deck",
      visualType: "CHECKLIST",
      visualCaption: "+18.60m RL • Wind 9.2 m/s (Safe)",
      visualMetric: "62.0 m³ M50",
      rows: [
        { k: "TC-01 Crane", v: "Resumed (9.2 m/s)", tone: "ok" },
        { k: "3DCP Wing", v: "16/16 Courses + Roof", tone: "ok" },
      ],
      cta: "Open Pour Cards",
      href: "/quality/pour-cards",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "Level 5 Deck",
      bigMetric: "+18.6m",
      subMetric: "M50 Pour Active",
      tone: "info",
      ringPct: 64,
      actionLabel: "Track Live",
    },
    desktopScreen: {
      roleTitle: "Owner • Desktop",
      windowTitle: "Level 5 Cantilever Transfer Deck",
      routeBadge: "/quality/pour-cards",
      statusChip: "IN PROGRESS",
      tone: "info",
      headline: "Cantilever Deck & 3DCP Wing Roof Reached",
      barLabel: "Project Physical Completion",
      barPct: 64,
      barValueText: "64% Complete",
      rows: [
        { k: "Concrete Grade", v: "M50 Post-Tensioned", tone: "neutral" },
        { k: "3DCP Pavilion", v: "Structure Complete", tone: "ok" },
        { k: "Schedule", v: "+2 Days Ahead", tone: "ok" },
      ],
      cta: "Open Pour Cards",
      href: "/quality/pour-cards",
    },
  },
  {
    id: "beat-08-l5-holds",
    tStart: 0.495,
    tEnd: 0.615,
    stageBadge: "STEP 8 • DRONE & LAB CATCH DUAL HOLDS",
    tone: "hold",
    highlightZone: "L5_HOLDS",
    nowHappening: "The inspection drone spots soffit honeycombing on Girder C-3 while the lab flags Core Wall B-2 at 37.56 MPa—₹2,45,000 freezes on RA-BILL-06.",
    plainExplanation: "Both defects light up red on the 3D model, the SEOR gets exact NDT numbers on their phone, and the Owner's payment button locks automatically.",
    signalFlow: {
      capture: "Drone 4K Soffit Scan + IS 516 Cube (37.56 MPa) & UPV (3.28 km/s)",
      aiAction: "Quadmax pins NCR-001 & 002 to IFC4 & locks ₹2.45L escrow",
      screenOutput: "SEOR Phone gets NDT card + Owner Watch shows ₹2.45L held",
    },
    primaryDevice: "PHONE",
    secondaryDevice: "WATCH",
    activeRoleLabel: "SEOR / QA • Phone",
    secondaryRoleLabel: "Owner • Watch",
    defaultRole: "SEOR_QA",
    phoneScreen: {
      roleTitle: "SEOR / QA • Phone",
      appTitle: "Drone & NDT Hold",
      statusChip: "2 ACTIVE HOLDS",
      tone: "hold",
      headline: "Girder C-3 Honeycombing & Core Wall B-2 Low Strength",
      visualType: "DRONE_SCAN",
      visualCaption: "Drone scan: 380×140mm soffit void • B-2 UPV 3.28 km/s",
      visualMetric: "₹2,45,000 HELD",
      rows: [
        { k: "NCR-001 (C-3)", v: "₹1,45,000 • Epoxy Grout", tone: "hold" },
        { k: "NCR-002 (B-2)", v: "37.56 MPa • ₹1,00,000", tone: "hold" },
      ],
      cta: "Inspect Core B-2 in 3D",
      href: "/site/digital-twin?focus=CORE-SW-B2",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "RA-BILL-06 HELD",
      bigMetric: "₹2.45L",
      subMetric: "2 L5 Holds Active",
      tone: "hold",
      ringPct: 35,
      actionLabel: "Keep Held",
    },
    desktopScreen: {
      roleTitle: "Owner & SEOR • Desktop",
      windowTitle: "NCR Quality Liens Blocking RA-BILL-06",
      routeBadge: "/quality/ncr",
      statusChip: "PAYOUT LOCKED",
      tone: "hold",
      headline: "Server Escrow Gate Freezes ₹2,45,000 Until SEOR Proof",
      barLabel: "Core Wall B-2 Strength vs 40 MPa Target",
      barPct: 74,
      barValueText: "37.56 MPa (Fail)",
      rows: [
        { k: "NCR-HQ-2026-001", v: "Grid C-3 • ₹1,45,000 Hold", tone: "hold" },
        { k: "NCR-HQ-2026-002", v: "Core B-2 • ₹1,00,000 Hold", tone: "hold" },
        { k: "RA-BILL-06 Gate", v: "Server-Gated (HTTP 409)", tone: "hold" },
      ],
      cta: "Open NCR Liens",
      href: "/quality/ncr",
    },
  },
  {
    id: "beat-09-steel-audit",
    tStart: 0.615,
    tEnd: 0.725,
    stageBadge: "STEP 9 • WEIGHBRIDGE CATCHES STEEL SHORTAGE",
    tone: "warn",
    highlightZone: "WEIGHBRIDGE",
    nowHappening: "At North Gate, Weighbridge WB-HQ-2026-0608 detects 560 kg (-2.84%) missing TMT steel—breaching CPWD Clause 42 ±2% limits.",
    plainExplanation: "Quadillar automatically computes ₹72,800 in 2× penal recovery and posts it directly to RA-BILL-06 and TallyPrime XML so material leakage never slips into bills.",
    signalFlow: {
      capture: "North Gate ANPR Cam + 4 Load-Cells + Hindi Voice Slip",
      aiAction: "Quadmax compares inward steel vs IS 2502 BBS → ₹72,800 recovery",
      screenOutput: "QS Desktop posts deduction + Gate Phone flags challan",
    },
    primaryDevice: "DESKTOP",
    secondaryDevice: "PHONE",
    activeRoleLabel: "QS / Finance • Desktop",
    secondaryRoleLabel: "Gate Supervisor • Phone",
    defaultRole: "QS_FINANCE",
    phoneScreen: {
      roleTitle: "Gate Supervisor • Phone",
      appTitle: "Gate Inward Audit",
      statusChip: "VARIANCE FLAG",
      tone: "warn",
      headline: "Truck WB-HQ-2026-0608 Short by 560 kg TMT Steel",
      visualType: "GATE_SLIP",
      visualCaption: "ANPR snapshot + 4 load-cells sealed SHA-256",
      visualMetric: "-2.84% BREACH",
      rows: [
        { k: "Clause 42 Limit", v: "±2.0% Steel Tolerance", tone: "warn" },
        { k: "2× Penal Recovery", v: "₹72,800 Auto-Posted", tone: "hold" },
      ],
      cta: "Open Gate Inward",
      href: "/site/gate-inward",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "Steel Variance",
      bigMetric: "-560kg",
      subMetric: "₹72.8K Recovered",
      tone: "warn",
      ringPct: 68,
      actionLabel: "Deduct Cl.42",
    },
    desktopScreen: {
      roleTitle: "QS / Finance • Desktop",
      windowTitle: "CPWD Clause 42 Audit & RA-BILL-06",
      routeBadge: "/materials/reconciliation",
      statusChip: "₹72,800 RECOVERY",
      tone: "warn",
      headline: "Fe550D Steel Deficit Auto-Deducted Before Billing",
      barLabel: "Steel Variance (-2.84% vs ±2.0% Limit)",
      barPct: 92,
      barValueText: "-560 kg Breached",
      rows: [
        { k: "Gross RA-BILL-06", v: "₹3.42 Cr", tone: "neutral" },
        { k: "NCR + Cl.42 Shield", v: "₹3,17,800 Protected", tone: "hold" },
        { k: "Accounting Sync", v: "e-MB XLSX + Tally XML", tone: "ok" },
      ],
      cta: "Open Clause 42",
      href: "/materials/reconciliation",
    },
  },
  {
    id: "beat-10-release",
    tStart: 0.725,
    tEnd: 0.875,
    stageBadge: "STEP 10 • HOLDS CLEARED & ONE-TAP PAYOUT",
    tone: "ok",
    highlightZone: "REMEDIATION",
    nowHappening: "Epoxy grouting and core tests pass! Both Level 5 holds turn emerald, the Owner taps once on their watch to release RA-BILL-06, and Floors L6–L8 climb.",
    plainExplanation: "Because every fix and recovery is already verified, the Owner approves ₹3.42 Cr in 5 seconds with zero spreadsheet drift—and curtain-wall glass snaps in.",
    signalFlow: {
      capture: "SEOR Confirmatory UPV + Balanced TallyPrime XML",
      aiAction: "Quadmax lifts ₹2.45L lien, posts ₹72.8K recovery & unlocks L6–L8",
      screenOutput: "Owner Watch 1-Tap Release + QS Desktop issues certified pack",
    },
    primaryDevice: "WATCH",
    secondaryDevice: "DESKTOP",
    activeRoleLabel: "Owner • Smartwatch Release",
    secondaryRoleLabel: "QS • Certified Billing",
    defaultRole: "OWNER",
    phoneScreen: {
      roleTitle: "Site Engineer • Phone",
      appTitle: "L6–L8 Unlocked",
      statusChip: "0 OPEN HOLDS",
      tone: "ok",
      headline: "Level 5 Remediation Verified — Upper Floors Pouring",
      visualType: "CHECKLIST",
      visualCaption: "Curtain-wall glazing snapping in floor-by-floor",
      visualMetric: "84% BUILT",
      rows: [
        { k: "NCR-001 & 002", v: "Verified Closed", tone: "ok" },
        { k: "L6–L8 Frame", v: "Pouring on Schedule", tone: "ok" },
      ],
      cta: "Open RA Bills",
      href: "/finance/ra-bills",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "RA-BILL-06 SAFE",
      bigMetric: "0 HOLDS",
      subMetric: "₹72.8K Settled",
      tone: "ok",
      ringPct: 100,
      actionLabel: "Release Payout",
    },
    desktopScreen: {
      roleTitle: "QS & Lender • Desktop",
      windowTitle: "Certified RA-BILL-06 & TallyPrime Pack",
      routeBadge: "/finance/ra-bills",
      statusChip: "SAFE TO PAY",
      tone: "ok",
      headline: "Zero-Drift Certified Bill & Tax Cascade Released",
      barLabel: "Defense Gate Checks Passed",
      barPct: 100,
      barValueText: "5 / 5 Green",
      rows: [
        { k: "Open NCR Liens", v: "₹0 (Both Closed)", tone: "ok" },
        { k: "Cl.42 Recovery", v: "₹72,800 Reconciled", tone: "ok" },
        { k: "Exports Ready", v: "PDF • e-MB • Tally XML", tone: "ok" },
      ],
      cta: "Open RA Bills",
      href: "/finance/ra-bills",
    },
  },
  {
    id: "beat-11-handover",
    tStart: 0.875,
    tEnd: 1.01,
    stageBadge: "STEP 11 • HANDOVER & LIVING DIGITAL TWIN",
    tone: "ok",
    highlightZone: "HANDOVER",
    nowHappening: "Tower Crane TC-01 dismantles, temporary sensors are removed, the drone finishes its final As-Built LiDAR sweep, and the completed HQ hands over.",
    plainExplanation: "The Owner and Bank receive the finished G+8 + 2B + 3DCP campus along with a single BSA Section 63 audit ZIP and a living 3D twin of every slab, test, and rupee.",
    signalFlow: {
      capture: "Final Drone As-Built LiDAR + Temp Rig Decommissioned",
      aiAction: "Quadmax seals 540-day SHA-256 chain into BSA-63 ZIP (<500ms)",
      screenOutput: "Owner & Lender Desktop + Phone receive Live As-Built Twin",
    },
    primaryDevice: "DESKTOP",
    secondaryDevice: "PHONE",
    activeRoleLabel: "Owner & Lender • Handover Vault",
    secondaryRoleLabel: "Owner • Living Twin Phone",
    defaultRole: "OWNER",
    phoneScreen: {
      roleTitle: "Owner • Phone",
      appTitle: "Living As-Built Twin",
      statusChip: "100% HANDED OVER",
      tone: "ok",
      headline: "Click Any Wall or Slab to View Its Full 540-Day Proof",
      visualType: "TWIN_READY",
      visualCaption: "G+8 + 2B + 3DCP Wing • 0 Open Snags",
      visualMetric: "BSA-63 SEALED",
      rows: [
        { k: "Temp Site Rig", v: "Dismantled & Archived", tone: "ok" },
        { k: "Handover ZIP", v: "Ready in <500ms", tone: "ok" },
      ],
      cta: "Open Handover",
      href: "/handover/as-built",
    },
    watchScreen: {
      roleTitle: "Owner • Watch",
      title: "QCT-HQ-01 DONE",
      bigMetric: "100%",
      subMetric: "0 Snags • Sealed",
      tone: "ok",
      ringPct: 100,
      actionLabel: "Open Twin",
    },
    desktopScreen: {
      roleTitle: "Owner & Lender • Desktop",
      windowTitle: "BSA Section 63 Vault & As-Built Handover",
      routeBadge: "/closeout/audit-vault",
      statusChip: "100% ATTESTED",
      tone: "ok",
      headline: "Complete 540-Day Project Dossier & Operations Twin Ready",
      barLabel: "End-to-End Attestation Chain (L0 → L4)",
      barPct: 100,
      barValueText: "100% Verified",
      rows: [
        { k: "Final Account", v: "₹128.4 Cr • ₹0 Drift", tone: "ok" },
        { k: "Audit Package", v: "BSA63-Arbitration.zip", tone: "ok" },
        { k: "Open Punch-List", v: "0 Open Snags", tone: "ok" },
      ],
      cta: "Open BSA-63 Vault",
      href: "/closeout/audit-vault",
    },
  },
];

export function getActiveStoryBeat(tRaw: number): StoryDialogueBeat {
  const t = Math.max(0, Math.min(1, tRaw));
  return (
    CINEMA_STORY_BEATS.find((b) => t >= b.tStart && t < b.tEnd) ||
    CINEMA_STORY_BEATS[CINEMA_STORY_BEATS.length - 1]
  );
}
