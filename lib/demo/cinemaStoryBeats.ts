export type CinemaPrimaryDevice = "DESKTOP" | "PHONE" | "WATCH";

export interface DeviceSiteAction {
  kind: "TOGGLE_CRANE_LOCK" | "TOGGLE_DEFECT_CLEAR" | "FLAG_GATE" | "DISPATCH_DRONE";
  idleLabel: string;
  activeLabel: string;
  bannerOn: string;
  bannerOff: string;
}

export interface QuadmaxSpotlight {
  ownerQuestion: string;
  quadmaxReply: string;
  bullets: Array<{ label: string; value: string; tone: "ok" | "warn" | "hold" }>;
}

export interface StoryDialogueBeat {
  id: string;
  chapterIndex: number;
  tStart: number;
  tEnd: number;
  stageBadge: string;
  levelLabel: string;
  tone: "info" | "warn" | "hold" | "ok";
  primaryDevice: CinemaPrimaryDevice;
  narratorLine: string;
  ttsLineEn: string;
  ttsLineHinglish: string;
  signalFlow: {
    caught: string;
    checked: string;
    updated: string;
  };
  phoneAction: DeviceSiteAction;
  watchAction: DeviceSiteAction;
  quadmaxSpotlight?: QuadmaxSpotlight;
  phoneScreen: {
    roleTitle: string;
    appTitle: string;
    statusChip: string;
    tone: "info" | "warn" | "hold" | "ok";
    headline: string;
    visualType: "SITE_CHECK" | "VOICE_WAVE" | "DRONE_SCAN" | "GATE_SLIP";
    visualCaption: string;
    visualMetric: string;
    rows: Array<{ k: string; v: string; tone?: "ok" | "warn" | "hold" | "neutral" }>;
  };
  watchScreen: {
    roleTitle: string;
    title: string;
    bigMetric: string;
    subMetric: string;
    tone: "info" | "warn" | "hold" | "ok";
    ringPct: number;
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

export const SIMPLE_CHAPTER_BUTTONS: Array<{
  index: number;
  tFocus: number;
  tEnd: number;
  title: string;
  subtitle: string;
}> = [
  { index: 0, tFocus: 0.01, tEnd: 0.14, title: "1. Baseline", subtitle: "BOQ & IS 6403" },
  { index: 1, tFocus: 0.145, tEnd: 0.29, title: "2. Voice Hold", subtitle: "Offline Hinglish" },
  { index: 2, tFocus: 0.295, tEnd: 0.43, title: "3. Curing Lock", subtitle: "ASTM C1074" },
  { index: 3, tFocus: 0.435, tEnd: 0.57, title: "4. Wind Stop", subtitle: "IS 875 Crane PTW" },
  { index: 4, tFocus: 0.575, tEnd: 0.72, title: "5. Steel Audit", subtitle: "Clause 42 Gate" },
  { index: 5, tFocus: 0.725, tEnd: 0.86, title: "6. L5 & SEOR", subtitle: "HTTP 423 + AI" },
  { index: 6, tFocus: 0.865, tEnd: 1.0, title: "7. Handover", subtitle: "Tally & BSA-63" },
];

export const CINEMA_STORY_BEATS: StoryDialogueBeat[] = [
  {
    id: "stage-01-baseline",
    chapterIndex: 0,
    tStart: 0.0,
    tEnd: 0.14,
    stageBadge: "Stage 1 • Baseline & Geotech",
    levelLabel: "Excavation -7.2m RL",
    tone: "info",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Before excavation begins, Quadillar locks approved GFC drawings, the ₹128.4 Cr IS 1200 BOQ, and IS 6403 soil bearing checks into a SHA-256 baseline — stopping unapproved extras on Day 1.",
    ttsLineEn:
      "Before excavation begins, Quadillar locks approved drawings, the 128.4 crore rupee B O Q, and I S 6403 soil bearing checks into a cryptographic baseline, stopping unapproved extras on Day One.",
    ttsLineHinglish:
      "Khudai shuru hone se pehle hi, Quadillar approved drawings, 128.4 crore rupaye ka B O Q, aur I S 6403 soil bearing check cryptographic baseline mein lock kar deta hai, taaki pehle din se hi extra bill ruk sakein.",
    signalFlow: {
      caught: "GFC Drawings + IS 1200 BOQ + IS 6403 SBC",
      checked: "SHA-256 Baseline Sealed (Day-1 Zero Hardware)",
      updated: "Excavation Cleared • Extra-Item Guard Armed",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Baseline Sealed",
      activeLabel: "Baseline Sealed ✓",
      bannerOn: "GFC drawings & ₹128.4 Cr BOQ sealed into SHA-256 baseline",
      bannerOff: "Baseline active",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Baseline OK",
      activeLabel: "Baseline OK ✓",
      bannerOn: "Baseline verified",
      bannerOff: "Baseline active",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Baseline Check",
      statusChip: "SEALED",
      tone: "info",
      headline: "Excavation -7.20m RL & Shoring Cleared",
      visualType: "SITE_CHECK",
      visualCaption: "IS 6403 footing SBC verified against approved GFC STR-R3.",
      visualMetric: "IS 6403 PASS",
      rows: [
        { k: "BOQ Baseline", v: "₹128.4 Cr Locked", tone: "ok" },
        { k: "Geotech SBC", v: "340 kPa Safe", tone: "ok" },
        { k: "Pit Depth", v: "-7.20m RL", tone: "neutral" },
      ],
    },
    watchScreen: {
      roleTitle: "Executive",
      title: "Baseline",
      bigMetric: "SEALED",
      subMetric: "₹128.4 Cr Locked",
      tone: "info",
      ringPct: 16,
    },
    desktopScreen: {
      roleTitle: "Project Director",
      windowTitle: "Baseline & Geotech Gate",
      routeBadge: "/projects",
      statusChip: "BASELINE LOCKED",
      tone: "info",
      headline: "GFC Drawings, ₹128.4 Cr BOQ & IS 6403 Soil Checks Sealed",
      barLabel: "Pre-Construction Governance",
      barPct: 16,
      barValueText: "Baseline Ready",
      rows: [
        { k: "Contract BOQ", v: "₹128.4 Cr", tone: "ok" },
        { k: "Geotech Lock", v: "IS 6403 Safe", tone: "ok" },
        { k: "Billing Guard", v: "HTTP 423 Armed", tone: "ok" },
      ],
      cta: "Open Hub",
      href: "/projects",
    },
  },
  {
    id: "stage-02-b1-voice",
    chapterIndex: 1,
    tStart: 0.14,
    tEnd: 0.29,
    stageBadge: "Stage 2 • Offline Hinglish Voice",
    levelLabel: "Basement B1 (-3.6m RL)",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "Deep in Basement B1 with zero signal, a site engineer spots a shifted waterstop seal and records a quick Hinglish voice note. Watch the offline PWA queue it and pause the pour before concrete buries the defect.",
    ttsLineEn:
      "Deep in Basement B 1 with no signal, a site engineer spots a shifted waterstop seal and records a quick Hinglish voice note. The offline app queues it and pauses the pour before concrete buries the defect.",
    ttsLineHinglish:
      "Basement B 1 mein bina network ke, site engineer ko shifted waterproof seal dikhti hai aur woh Hinglish voice note record karte hain. Offline app isey queue karke concrete pour rok deti hai.",
    signalFlow: {
      caught: "Hinglish Voice Note (168h Offline PWA)",
      checked: "NCR-003 Created • B1 Pour Card Held",
      updated: "Re-Weld + UPV 4.42 km/s → SEOR Sign-Off",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Offline Voice Queue",
      activeLabel: "B1 Hold Logged ✓",
      bannerOn: "Basement B1 Pour Card held before concrete",
      bannerOff: "B1 monitoring active",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "B1 Pour Held",
      activeLabel: "B1 Hold Active",
      bannerOn: "B1 waterstop hold synced",
      bannerOff: "B1 cleared",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Field Voice Capture",
      statusChip: "OFFLINE QUEUE",
      tone: "warn",
      headline: "Basement B1 Grid A-1 Waterstop 18mm Shift",
      visualType: "VOICE_WAVE",
      visualCaption: "Offline-first PWA queues Hinglish voice + geotagged photo up to 168h.",
      visualMetric: "18mm SHIFT",
      rows: [
        { k: "Location", v: "B1 • Grid A-1", tone: "warn" },
        { k: "Pour Card", v: "Auto-Paused", tone: "hold" },
        { k: "Proof Gate", v: "UPV + SEOR", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "HSE / QA",
      title: "B1 Hold",
      bigMetric: "HELD",
      subMetric: "Grid A-1 Seal",
      tone: "warn",
      ringPct: 30,
    },
    desktopScreen: {
      roleTitle: "QA / QC Lead",
      windowTitle: "Vernacular Field Intake",
      routeBadge: "/quality/ncr",
      statusChip: "POUR PAUSED",
      tone: "warn",
      headline: "Hinglish Voice Note Held B1 Pour — Cleared After IS 12200 Weld & UPV",
      barLabel: "Substructure Verification",
      barPct: 30,
      barValueText: "B1 Protected",
      rows: [
        { k: "NCR Logged", v: "NCR-HQ-003", tone: "warn" },
        { k: "Confirmatory", v: "UPV 4.42 km/s", tone: "ok" },
        { k: "Financial Lien", v: "₹0 (Caught Early)", tone: "ok" },
      ],
      cta: "Open NCRs",
      href: "/quality/ncr",
    },
  },
  {
    id: "stage-03-curing",
    chapterIndex: 2,
    tStart: 0.29,
    tEnd: 0.43,
    stageBadge: "Stage 3 • ASTM C1074 Curing",
    levelLabel: "Floors G–L4 Rising",
    tone: "info",
    primaryDevice: "PHONE",
    narratorLine:
      "As the tower climbs floor by floor, embedded curing wires stream ASTM C1074 concrete maturity and core temperature. Formwork stripping stays locked until structural strength hits target and thermal cracking risk is clear.",
    ttsLineEn:
      "As the tower climbs floor by floor, embedded curing wires stream A S T M C 10 74 concrete maturity and core temperature. Formwork stripping stays locked until structural strength hits target and thermal risk is clear.",
    ttsLineHinglish:
      "Jaise hi tower floor by floor upar badhta hai, embedded curing wires A S T M C 10 74 strength aur core temperature bhejti hain. Jab tak safe strength na mile, shuttering stripping locked rehti hai.",
    signalFlow: {
      caught: "Embedded Curing-Wire Telemetry (Hot/Cold Path)",
      checked: "ASTM C1074 Maturity & <70°C Thermal Guard",
      updated: "Stripping PTW Gated Until Safe Strength",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "ASTM C1074 Live",
      activeLabel: "Maturity Verified ✓",
      bannerOn: "ASTM C1074 maturity curve verified for stripping",
      bannerOff: "Maturity monitoring",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Curing OK",
      activeLabel: "Maturity OK ✓",
      bannerOn: "L3 slab stripping cleared",
      bannerOff: "Monitoring curing",
    },
    phoneScreen: {
      roleTitle: "Structural QA",
      appTitle: "ASTM C1074 Curing",
      statusChip: "TELEMETRY LIVE",
      tone: "info",
      headline: "Embedded Curing Wires Gate Shuttering Release",
      visualType: "SITE_CHECK",
      visualCaption: "Thermal peak <70°C & maturity curve verified before deshuttering.",
      visualMetric: "38.4 MPa",
      rows: [
        { k: "Core Temp", v: "54.2°C (<70°C)", tone: "ok" },
        { k: "L3 Stripping", v: "Cleared ✓", tone: "ok" },
        { k: "L4 Pour", v: "Curing Active", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Site QA",
      title: "Maturity",
      bigMetric: "38.4 MPa",
      subMetric: "Temp 54.2°C OK",
      tone: "info",
      ringPct: 46,
    },
    desktopScreen: {
      roleTitle: "Structural Engineer",
      windowTitle: "Pour Cards & Maturity Gate",
      routeBadge: "/quality/pour-cards",
      statusChip: "MATURITY GATED",
      tone: "info",
      headline: "ASTM C1074 Curing-Wire Interlock Prevents Premature Formwork Stripping",
      barLabel: "Superstructure Progress",
      barPct: 46,
      barValueText: "Floors G–L4",
      rows: [
        { k: "Standard", v: "ASTM C1074", tone: "ok" },
        { k: "Peak Temp", v: "54.2°C Safe", tone: "ok" },
        { k: "Stripping PTW", v: "Physics-Gated", tone: "ok" },
      ],
      cta: "Open Pours",
      href: "/quality/pour-cards",
    },
  },
  {
    id: "stage-04-wind",
    chapterIndex: 3,
    tStart: 0.43,
    tEnd: 0.57,
    stageBadge: "Stage 4 • IS 875 Wind Lock",
    levelLabel: "Tower Crane TC-01 (+32m)",
    tone: "hold",
    primaryDevice: "WATCH",
    narratorLine:
      "Wind gusts spike to 16.4 meters per second — breaching the IS 875 crane limit. Quadillar automatically suspends the lifting Permit-to-Work, logs CPWD Clause 2/5 weather hindrance, and alerts site safety on connected devices.",
    ttsLineEn:
      "Wind gusts spike to 16.4 meters per second, breaching the I S 875 crane limit. Quadillar automatically suspends the lifting permit to work, logs weather hindrance, and alerts site safety immediately.",
    ttsLineHinglish:
      "Tez hawa 16.4 meters per second cross karti hai, jo I S 875 limit se upar hai. Quadillar crane lifting permit turant suspend karta hai, hindrance log karta hai, aur safety alert bhejta hai.",
    signalFlow: {
      caught: "Roof Anemometer Spike (16.4 m/s > 15 m/s)",
      checked: "IS 875 Crane Lockout + HTTP 423 Write-Freeze",
      updated: "Lifting PTW Suspended • Clause 2/5 Logged",
    },
    phoneAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "IS 875 Lock Active",
      activeLabel: "Crane Locked ✓",
      bannerOn: "IS 875 wind interlock active — TC-01 PTW suspended",
      bannerOff: "Wind safe",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Crane PTW Locked",
      activeLabel: "IS 875 Locked",
      bannerOn: "IS 875 Interlock → TC-01 PTW locked & HTTP 423 active",
      bannerOff: "Wind safe",
    },
    phoneScreen: {
      roleTitle: "HSE Officer",
      appTitle: "Permit to Work",
      statusChip: "PTW LOCKED",
      tone: "hold",
      headline: "Tower Crane TC-01 Suspended at 16.4 m/s",
      visualType: "SITE_CHECK",
      visualCaption: "IS 875 safety interlock freezes crane lifts until gust drops below 15 m/s.",
      visualMetric: "16.4 m/s",
      rows: [
        { k: "Permit", v: "PTW-014 Suspended", tone: "hold" },
        { k: "Hindrance", v: "Clause 2/5 Logged", tone: "warn" },
        { k: "Write Gate", v: "HTTP 423 Frozen", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "HSE Alert",
      title: "IS 875 Wind",
      bigMetric: "16.4 m/s",
      subMetric: "TC-01 Locked",
      tone: "hold",
      ringPct: 60,
    },
    desktopScreen: {
      roleTitle: "Safety & HSE Console",
      windowTitle: "IS 875 Crane Wind Interlock",
      routeBadge: "/safety/ptw",
      statusChip: "CRANE LOCKED",
      tone: "hold",
      headline: "IS 875 Gust 16.4 m/s Suspended TC-01 Lifting PTW & Logged Hindrance",
      barLabel: "Active Safety Interlocks",
      barPct: 60,
      barValueText: "IS 875 Lock",
      rows: [
        { k: "Gust Speed", v: "16.4 m/s (>15)", tone: "hold" },
        { k: "PTW Status", v: "Auto-Suspended", tone: "hold" },
        { k: "EOT Proof", v: "Signed Weather Log", tone: "ok" },
      ],
      cta: "Open PTW",
      href: "/safety/ptw",
    },
  },
  {
    id: "stage-05-steel",
    chapterIndex: 4,
    tStart: 0.57,
    tEnd: 0.72,
    stageBadge: "Stage 5 • North Gate Steel Audit",
    levelLabel: "North Gate Weighbridge",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "At the North Gate weighbridge, incoming steel truck WB-0608 weighs 560 kilograms short — a 2.84% gap above the CPWD Clause 42 limit. The gate supervisor logs it in Hindi, posting a ₹72,800 recovery straight onto RA-BILL-06.",
    ttsLineEn:
      "At the North Gate weighbridge, incoming steel truck W B 0 6 0 8 weighs 560 kilograms short, exceeding the C P W D Clause 42 tolerance. The supervisor logs it in Hindi, posting a 72,800 rupee recovery straight onto R A Bill 0 6.",
    ttsLineHinglish:
      "North Gate weighbridge par steel truck W B 0 6 0 8 mein 560 kilo kam wazan nikla, jo Clause 42 limit se zyada hai. Supervisor Hindi mein report karte hain aur R A Bill 0 6 par 72,800 rupaye ki recovery lag jaati hai.",
    signalFlow: {
      caught: "Weighbridge Slip (-560 kg) + Hindi Voice Log",
      checked: "CPWD Clause 42 (-2.84% > ±2% Limit)",
      updated: "₹72,800 2× Recovery Posted to RA-BILL-06",
    },
    phoneAction: {
      kind: "FLAG_GATE",
      idleLabel: "Clause 42 Posted",
      activeLabel: "₹72,800 Deducted ✓",
      bannerOn: "Clause 42 recovery ₹72,800 posted to RA-BILL-06",
      bannerOff: "Gate clear",
    },
    watchAction: {
      kind: "FLAG_GATE",
      idleLabel: "₹72.8K Saved",
      activeLabel: "Clause 42 Active",
      bannerOn: "Steel shortage logged",
      bannerOff: "Gate clear",
    },
    phoneScreen: {
      roleTitle: "Gate Supervisor",
      appTitle: "Weighbridge & Clause 42",
      statusChip: "SHORTAGE -2.84%",
      tone: "warn",
      headline: "Truck WB-0608 Short 560 kg Fe550D Steel",
      visualType: "GATE_SLIP",
      visualCaption: "Weighbridge net weight reconciled against challan & IS 2502 BBS.",
      visualMetric: "-560 kg",
      rows: [
        { k: "Truck", v: "UP32KQ7742", tone: "neutral" },
        { k: "Variance", v: "-2.84% (>±2%)", tone: "hold" },
        { k: "Clause 42", v: "-₹72,800 Posted", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Commercial QS",
      title: "Clause 42",
      bigMetric: "-₹72.8K",
      subMetric: "WB-0608 Short",
      tone: "warn",
      ringPct: 74,
    },
    desktopScreen: {
      roleTitle: "Quantity Surveyor",
      windowTitle: "CPWD Clause 42 Material Audit",
      routeBadge: "/materials/reconciliation",
      statusChip: "RECOVERY POSTED",
      tone: "warn",
      headline: "North Gate -560 kg Shortage Auto-Posted ₹72,800 Clause 42 Recovery",
      barLabel: "Material Reconciliation",
      barPct: 74,
      barValueText: "₹72.8K Protected",
      rows: [
        { k: "Challan vs Net", v: "19.70t vs 19.14t", tone: "warn" },
        { k: "Rule Fired", v: "CPWD Clause 42", tone: "hold" },
        { k: "Bill Impact", v: "-₹72,800 Auto", tone: "ok" },
      ],
      cta: "Open Gate",
      href: "/materials/reconciliation",
    },
  },
  {
    id: "stage-06-l5-hold",
    chapterIndex: 5,
    tStart: 0.72,
    tEnd: 0.86,
    stageBadge: "Stage 6 • L5 Hold & SEOR Lock",
    levelLabel: "Level 5 Cantilever (+18.6m RL)",
    tone: "hold",
    primaryDevice: "DESKTOP",
    narratorLine:
      "On Level 5, QA photos flag girder honeycombing and NABL cube tests show 37.56 MPa on Core Wall B-2. The server freezes RA-BILL-06 writes with HTTP 423, holding ₹2.45L — even the owner cannot override. Only SEOR maker-checker sign-off clears hold once NABL proof passes.",
    ttsLineEn:
      "On Level 5, quality photos flag girder honeycombing and N A B L cube tests show 37.56 megapascals on Core Wall B 2. The server freezes R A Bill 0 6 with H T T P 4 2 3, holding two point four five lakh rupees. Even the owner cannot override. Only structural engineer maker checker sign off with lab proof clears the hold.",
    ttsLineHinglish:
      "Level 5 par girder honeycombing aur Core Wall B 2 ke weak cube test par server H T T P 4 2 3 se R A Bill 0 6 freeze kar deta hai, aur do point chaar paanch lakh rupaye hold rehte hain. Owner bhi override nahi kar sakte, sirf structural engineer ke N A B L proof sign-off se hold clear hota hai.",
    signalFlow: {
      caught: "Girder C-3 Honeycombing + Core B-2 (37.56 MPa)",
      checked: "HTTP 423 Write-Freeze • LIFE_SAFETY_LOCK Active",
      updated: "Quadmax Grounded Brief → SEOR + NABL Sign-Off",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "SEOR + NABL Sign-Off",
      activeLabel: "SEOR Cleared ✓",
      bannerOn: "SEOR + NABL Sign-Off → Floor 5 hold cleared & RA-06 unlocked",
      bannerOff: "Hold active",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "HTTP 423 Hold",
      activeLabel: "SEOR Cleared ✓",
      bannerOn: "SEOR sign-off recorded",
      bannerOff: "Hold active",
    },
    quadmaxSpotlight: {
      ownerQuestion: "Why is RA-BILL-06 frozen, and what is blocking certification?",
      quadmaxReply:
        "RA-BILL-06 (₹3.42 Cr gross) is server-frozen (HTTP 423) by ₹2.45L in Level 5 structural holds (Girder C-3 & Core B-2) plus ₹72,800 Clause 42 steel recovery. ₹3,17,800 is protected until SEOR + NABL proof clears.",
      bullets: [
        { label: "L5 NCR Liens", value: "₹2.45L Held", tone: "hold" },
        { label: "Steel Clause 42", value: "-₹72,800", tone: "warn" },
        { label: "Unlock Rule", value: "SEOR + NABL", tone: "ok" },
      ],
    },
    phoneScreen: {
      roleTitle: "SEOR Structural",
      appTitle: "LIFE_SAFETY_LOCK",
      statusChip: "HTTP 423 LOCKED",
      tone: "hold",
      headline: "₹2.45L Frozen — SEOR + NABL Proof Required",
      visualType: "DRONE_SCAN",
      visualCaption: "Girder C-3 epoxy grout & Core B-2 test locked behind SEOR maker-checker.",
      visualMetric: "₹2.45L HELD",
      rows: [
        { k: "Girder C-3", v: "₹1.45L Hold", tone: "hold" },
        { k: "Core B-2", v: "37.56 MPa Fail", tone: "hold" },
        { k: "Override", v: "SEOR Only", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Brief",
      title: "HTTP 423",
      bigMetric: "₹3.18L",
      subMetric: "Protected Today",
      tone: "hold",
      ringPct: 86,
    },
    desktopScreen: {
      roleTitle: "Executive War Room",
      windowTitle: "Defense Gate & Quadmax AI",
      routeBadge: "/executive/war-room",
      statusChip: "HTTP 423 FROZEN",
      tone: "hold",
      headline: "₹2.45L Quality Liens + ₹72.8K Steel Recovery Freeze RA-BILL-06",
      barLabel: "Commercial Defense Gate",
      barPct: 86,
      barValueText: "₹3.18L Protected",
      rows: [
        { k: "NCR Liens", v: "₹2,45,000", tone: "hold" },
        { k: "Clause 42", v: "₹72,800", tone: "warn" },
        { k: "Clearance", v: "SEOR + NABL", tone: "ok" },
      ],
      cta: "War Room",
      href: "/executive/war-room",
    },
  },
  {
    id: "stage-07-closeout",
    chapterIndex: 6,
    tStart: 0.86,
    tEnd: 1.0,
    stageBadge: "Stage 7 • Certify & BSA-63 Pack",
    levelLabel: "G+8 Handover Complete",
    tone: "ok",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Once SEOR verifies the Level 5 repairs with NABL proof, the HTTP 423 freeze lifts. The QS certifies RA-BILL-06, exports balanced Tally Prime XML, and seals the entire project ledger into a court-ready BSA Section 63 evidence pack.",
    ttsLineEn:
      "Once the structural engineer verifies Level 5 repairs with lab proof, the H T T P 4 2 3 freeze lifts. The quantity surveyor certifies R A Bill 0 6, exports balanced Tally Prime X M L, and seals the entire ledger into a court ready B S A Section 63 evidence pack.",
    ttsLineHinglish:
      "Structural engineer ke N A B L repair verification ke baad H T T P 4 2 3 freeze hat jaata hai. Q S R A Bill 0 6 certify karte hain, balanced Tally Prime X M L export hota hai, aur poora ledger court-ready B S A Section 63 pack mein seal ho jaata hai.",
    signalFlow: {
      caught: "SEOR + NABL Proof Verified → HTTP 423 Lifted",
      checked: "RA-BILL-06 Certified • Balanced Tally Prime XML",
      updated: "SHA-256 Ledger + BSA Sec. 63 ZIP Handed Over",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Closeout Sealed",
      activeLabel: "BSA-63 Sealed ✓",
      bannerOn: "BSA Section 63 evidence pack sealed",
      bannerOff: "Archive ready",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "RA-06 Certified",
      activeLabel: "Certified ✓",
      bannerOn: "RA-BILL-06 certified",
      bannerOff: "Archive ready",
    },
    phoneScreen: {
      roleTitle: "Project Owner",
      appTitle: "Audit Vault",
      statusChip: "SEALED ✓",
      tone: "ok",
      headline: "RA-BILL-06 Certified & BSA-63 ZIP Ready",
      visualType: "SITE_CHECK",
      visualCaption: "Full SHA-256 chain, PDF bill, IS 1200 e-MB & balanced Tally XML.",
      visualMetric: "0 HOLDS",
      rows: [
        { k: "RA-BILL-06", v: "Certified ✓", tone: "ok" },
        { k: "Tally XML", v: "Balanced ₹0", tone: "ok" },
        { k: "BSA-63 ZIP", v: "6 Files Sealed", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner",
      title: "Handover",
      bigMetric: "CERTIFIED",
      subMetric: "BSA-63 Sealed",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Owner & Lender Audit Vault",
      windowTitle: "Statutory Closeout & Tally Export",
      routeBadge: "/closeout/audit-vault",
      statusChip: "CLOSEOUT SEALED",
      tone: "ok",
      headline: "RA-BILL-06 Certified, Tally Prime XML Balanced & BSA Sec. 63 Pack Sealed",
      barLabel: "End-to-End Verification",
      barPct: 100,
      barValueText: "Archive Sealed",
      rows: [
        { k: "Final BOQ", v: "₹128.4 Cr Baseline", tone: "ok" },
        { k: "Audit ZIP", v: "BSA-63 ZIP Ready", tone: "ok" },
        { k: "Open Holds", v: "0 Active Liens", tone: "ok" },
      ],
      cta: "Open Vault",
      href: "/closeout/audit-vault",
    },
  },
];

export interface VoiceIngressConfig {
  ingressNumber: 1 | 2;
  defaultLang: "hinglish" | "hi" | "en";
  speakerTitle: string;
  samples: {
    en: string;
    hi: string;
    hinglish: string;
  };
  afterImpactNarration: string;
  impactSummary: string;
}

export const VOICE_INGRESS_BY_BEAT: Record<string, VoiceIngressConfig> = {
  "stage-02-b1-voice": {
    ingressNumber: 1,
    defaultLang: "hinglish",
    speakerTitle: "Site Engineer • Basement B1",
    samples: {
      en: "Basement B 1 Grid A 1 waterproof seal shifted by 18 millimeters. Hold the concrete pour immediately and schedule re-welding.",
      hi: "बेसमेंट बी 1 ग्रिड ए 1 की वाटरप्रूफ सील 18 मिलीमीटर खिसक गई है। कंक्रीट डालना तुरंत रोकें और री-वेल्डिंग करें।",
      hinglish:
        "Basement B 1 Grid A 1 ka waterproof seal 18 millimeter shift ho gaya hai. Concrete pour turant hold karo aur re-weld schedule karo.",
    },
    afterImpactNarration:
      "Quadillar parsed the offline Hinglish note, paused the Basement B1 pour card, and required UPV plus SEOR sign-off before concrete.",
    impactSummary: "Basement B1 Pour Paused • Re-Weld + UPV 4.42 km/s Required",
  },
  "stage-05-steel": {
    ingressNumber: 2,
    defaultLang: "hi",
    speakerTitle: "Gate Supervisor • North Gate",
    samples: {
      en: "North Gate truck W B 0 6 0 8 is 560 kilograms short on steel rods. Hold gate entry and deduct 72,800 rupees recovery on R A Bill 0 6.",
      hi: "नॉर्थ गेट ट्रक डब्ल्यू बी 0 6 0 8 में 560 किलो सरिया कम निकला है। एंट्री रोकें और बिल से 72,800 रुपये की कटौती लगाएँ।",
      hinglish:
        "North Gate truck W B 0 6 0 8 me 560 kilo sariya kam nikla hai. Entry hold karo aur R A Bill 0 6 se 72,800 rupaye recovery lagao.",
    },
    afterImpactNarration:
      "North Gate weighbridge alert logged and 72,800 rupees CPWD Clause 42 recovery posted cleanly to R A Bill 06.",
    impactSummary: "Weighbridge Flagged • ₹72,800 Clause 42 Posted on RA-06",
  },
};

export function getActiveStoryBeat(tRaw: number): StoryDialogueBeat {
  const t = Math.max(0, Math.min(1, tRaw));
  return (
    CINEMA_STORY_BEATS.find((b) => t >= b.tStart && t < b.tEnd) ||
    CINEMA_STORY_BEATS[CINEMA_STORY_BEATS.length - 1]
  );
}

export function getNarratorScriptForBeat(beat: StoryDialogueBeat): string {
  return beat.narratorLine;
}

export const HINGLISH_NARRATOR_LINES: Record<string, string> = {
  "stage-01-baseline":
    "Khudai shuru hone se pehle hi, Quadillar approved drawings, ₹128.4 Cr BOQ, aur IS 6403 soil bearing checks cryptographic baseline mein lock karta hai — taaki unapproved extras Day 1 se ruk sakein.",
  "stage-02-b1-voice":
    "Basement B1 mein bina signal ke, site engineer shifted waterstop seal dekhte hain aur Hinglish voice note record karte hain. Offline PWA isey queue karke concrete pour rok deta hai.",
  "stage-03-curing":
    "Jaise hi tower floor by floor upar jaata hai, embedded curing wires ASTM C1074 strength aur core temperature stream karti hain — safe strength se pehle shuttering stripping locked rehti hai.",
  "stage-04-wind":
    "Tez hawa 16.4 m/s cross karti hai! IS 875 engine crane lifting Permit-to-Work suspend karta hai, CPWD Clause 2/5 hindrance log karta hai, aur safety alert bhejta hai.",
  "stage-05-steel":
    "North Gate weighbridge par steel truck WB-0608 mein 560 kg kam wazan nikla (-2.84%). Supervisor Hindi mein report karte hain aur ₹72,800 Clause 42 recovery RA-BILL-06 par post hoti hai.",
  "stage-06-l5-hold":
    "Level 5 par Girder C-3 honeycombing aur Core B-2 weak cube test (37.56 MPa) par server HTTP 423 se ₹2.45L freeze karta hai. Owner bhi override nahi kar sakte — sirf SEOR maker-checker sign-off with NABL proof hold clear karta hai.",
  "stage-07-closeout":
    "SEOR ke NABL repair sign-off ke baad HTTP 423 freeze hat jaata hai. QS RA-BILL-06 certify karta hai, balanced Tally Prime XML export hota hai, aur court-ready BSA Sec. 63 ZIP closeout pack seal ho jaata hai.",
};

export const HINGLISH_EXTRA_LINES = {
  "b1-after":
    "Quadillar ne offline Hinglish note parse kiya, Basement B1 pour hold kiya, aur concrete se pehle UPV plus SEOR sign-off mandatory kiya.",
  "gate-after":
    "North Gate weighbridge alert log hua aur Billing PC par ₹72,800 Clause 42 recovery RA-BILL-06 par post ho gayi.",
  "quadmax-q":
    "Quadmax, abhi RA-BILL-06 kyun freeze hai aur kitna amount protected hai?",
  "quadmax-a":
    "RA-BILL-06 (₹3.42 Cr gross) HTTP 423 se server-frozen hai: Level 5 par ₹2.45L ke do structural holds aur North Gate par ₹72,800 Clause 42 recovery. Kul ₹3,17,800 protected hain jab tak SEOR aur NABL proof clear na karein.",
};

export const TTS_EXTRA_LINES_EN = {
  "b1-after":
    "Quadillar parsed the offline Hinglish note, paused the Basement B 1 pour card, and required ultrasonic testing plus structural engineer sign off before concrete.",
  "gate-after":
    "North Gate weighbridge alert logged and 72,800 rupees Clause 42 recovery posted cleanly to R A Bill 0 6.",
  "quadmax-q": "Why is R A Bill 0 6 frozen, and what is blocking certification?",
  "quadmax-a":
    "R A Bill 0 6 is server frozen under H T T P 4 2 3 by two point four five lakh rupees in Level 5 structural holds, plus 72,800 rupees in Clause 42 steel recovery. Three lakh seventeen thousand eight hundred rupees stay protected until the structural engineer clears lab proof.",
};

export const TTS_EXTRA_LINES_HINGLISH = {
  "b1-after":
    "Quadillar ne offline Hinglish note parse kiya, Basement B 1 pour hold kiya, aur concrete se pehle U P V aur structural engineer sign-off mandatory kiya.",
  "gate-after":
    "North Gate weighbridge alert log hua aur Billing P C par 72,800 rupaye Clause 42 recovery R A Bill 0 6 par post ho gayi.",
  "quadmax-q": "Quadmax, abhi R A Bill 0 6 kyun freeze hai aur kitna amount protected hai?",
  "quadmax-a":
    "R A Bill 0 6, H T T P 4 2 3 se server-frozen hai. Level 5 par do point chaar paanch lakh rupaye ke do structural holds hain aur North Gate par 72,800 rupaye Clause 42 recovery. Kul teen lakh satrah hazaar aath sau rupaye protected hain jab tak structural engineer N A B L proof clear na karein.",
};

export function getNarratorAudioUrl(beatId: string, lang: "en" | "hinglish"): string {
  return `/audio/cinema/${lang}/${beatId}.mp3`;
}

export function getNarratorDisplayLine(beat: StoryDialogueBeat, lang: "en" | "hinglish"): string {
  return lang === "hinglish" && HINGLISH_NARRATOR_LINES[beat.id]
    ? HINGLISH_NARRATOR_LINES[beat.id]
    : beat.narratorLine;
}

export function getIngressAudioUrl(beatId: string, lang: "en" | "hi" | "hinglish"): string {
  const prefix = beatId === "stage-05-steel" ? "gate" : "b1";
  return `/audio/cinema/ingress/${prefix}-${lang}.mp3`;
}
