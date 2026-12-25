import type { StakeholderRoleId } from "@/lib/demo/cinemaTimelineData";

export type SiteActionKind =
  | "TOGGLE_CRANE_LOCK"
  | "TOGGLE_DEFECT_CLEAR"
  | "DISPATCH_DRONE"
  | "FLAG_GATE";

export interface DeviceSiteAction {
  kind: SiteActionKind;
  idleLabel: string;
  activeLabel: string;
  bannerOn: string;
  bannerOff: string;
}

export interface SimpleChapterButton {
  index: number;
  tFocus: number;
  tEnd: number;
  title: string;
  subtitle: string;
}

export const SIMPLE_CHAPTER_BUTTONS: SimpleChapterButton[] = [
  { index: 0, tFocus: 0.02, tEnd: 0.115, title: "1. Plan & Dig", subtitle: "BOQ locked" },
  { index: 1, tFocus: 0.13, tEnd: 0.275, title: "2. Voice Leak", subtitle: "Hinglish hold" },
  { index: 2, tFocus: 0.29, tEnd: 0.345, title: "3. Curing & Rise", subtitle: "ASTM maturity" },
  { index: 3, tFocus: 0.36, tEnd: 0.495, title: "4. Wind Stop", subtitle: "IS 875 PTW lock" },
  { index: 4, tFocus: 0.51, tEnd: 0.61, title: "5. Floor 5 Hold", subtitle: "₹2.45L frozen" },
  { index: 5, tFocus: 0.625, tEnd: 0.755, title: "6. Steel & AI", subtitle: "Clause 42 + Q&A" },
  { index: 6, tFocus: 0.89, tEnd: 1.0, title: "7. Handover", subtitle: "BSA-63 archive" },
];

export interface QuadmaxSpotlightSpec {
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
  nowHappening: string;
  plainExplanation: string;
  narratorLine: string;
  signalFlow: {
    caught: string;
    checked: string;
    updated: string;
  };
  primaryDevice: "DESKTOP" | "PHONE" | "WATCH";
  activeRoleLabel: string;
  defaultRole: StakeholderRoleId;
  quadmaxSpotlight?: QuadmaxSpotlightSpec;
  phoneAction: DeviceSiteAction;
  watchAction: DeviceSiteAction;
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

export const CINEMA_STORY_BEATS: StoryDialogueBeat[] = [
  {
    id: "beat-01-plan",
    chapterIndex: 0,
    tStart: 0.0,
    tEnd: 0.06,
    stageBadge: "STEP 1 • PLAN & START DIGGING",
    levelLabel: "Ground Prep",
    tone: "info",
    nowHappening: "Before digging starts, drawings, 3D plans, and the ₹128.4 Cr budget are locked in.",
    plainExplanation: "Everyone works off one version-locked BOQ and drawing baseline from Day 1, flagging unapproved extra items before billing.",
    narratorLine: "Before digging starts, Quadillar locks approved drawings, optional 3D baselines, and the 128.4 crore rupee BOQ — so everyone works off one verified ledger.",
    signalFlow: {
      caught: "Surveyor logs datum (3D drone visual simulated)",
      checked: "Deterministic engine hashes drawings & BOQ baseline",
      updated: "Owner PC & Site Phone unlock excavation gate",
    },
    primaryDevice: "DESKTOP",
    activeRoleLabel: "Owner PC • Plan Locked",
    defaultRole: "OWNER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Site...",
      bannerOn: "Phone Command → Drone dispatched to scan excavation pit in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Scan Site",
      activeLabel: "Scanning...",
      bannerOn: "Watch Command → Owner requested live aerial drone check in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Site Setup",
      statusChip: "READY",
      tone: "info",
      headline: "36 boundary piles going in before pit dig",
      visualType: "CHECKLIST",
      visualCaption: "All approved drawings synced to site phone",
      visualMetric: "36 Piles",
      rows: [
        { k: "Pit Depth", v: "7.2m Deep", tone: "neutral" },
        { k: "Drawings", v: "Approved", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "Pre-Checks",
      bigMetric: "9 / 9",
      subMetric: "Ready to Dig",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Owner & Office PC",
      windowTitle: "Project Start Checklist",
      routeBadge: "/console",
      statusChip: "PLAN LOCKED",
      tone: "ok",
      headline: "3D Plan, Budget (₹128.4 Cr) & Payment Lock Active",
      barLabel: "Pre-Construction Checks",
      barPct: 100,
      barValueText: "9 / 9 Passed",
      rows: [
        { k: "Design Errors", v: "0 Clashes", tone: "ok" },
        { k: "Total Budget", v: "₹128.4 Cr", tone: "neutral" },
        { k: "Money Safety", v: "Auto-Protected", tone: "ok" },
      ],
      cta: "Open Console",
      href: "/console",
    },
  },
  {
    id: "beat-02-excavate",
    chapterIndex: 0,
    tStart: 0.06,
    tEnd: 0.115,
    stageBadge: "STEP 2 • FOUNDATION & STEEL MAT",
    levelLabel: "Basement B2",
    tone: "info",
    nowHappening: "The foundation pit reaches 7.2m deep and steel rods are tied before pouring the base slab.",
    plainExplanation: "IS 6403 geotech inputs and survey measurements cross-check pit depth against BOQ quantities (drone graphic simulated).",
    narratorLine: "Excavation hits 7.2 meters deep and steel rods tie in for the base slab. Geotech checks and survey quantities reconcile against the BOQ to flag overbilling early.",
    signalFlow: {
      caught: "Geotech SBC check + survey log (drone visual simulated)",
      checked: "IS 6403 & BOQ engine verify excavation volume",
      updated: "SEOR & Site Phone clear base slab pour",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Site Phone • Foundation Check",
    defaultRole: "SITE_ENGINEER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Pit...",
      bannerOn: "Phone Command → Drone measuring foundation steel mat in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Check Pit",
      activeLabel: "Scanning...",
      bannerOn: "Watch Command → Live aerial pit check launched in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Foundation Base",
      statusChip: "STEEL TIED",
      tone: "info",
      headline: "Steel mat laid cleanly over base layer",
      visualType: "CHECKLIST",
      visualCaption: "4 pit sensors show zero wall movement",
      visualMetric: "7.2m Deep",
      rows: [
        { k: "Pit Walls", v: "100% Stable", tone: "ok" },
        { k: "Soil Billed", v: "Exact Match", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Engineer Watch",
      title: "Base Slab",
      bigMetric: "SAFE",
      subMetric: "Steel Verified",
      tone: "ok",
      ringPct: 92,
    },
    desktopScreen: {
      roleTitle: "Billing Office PC",
      windowTitle: "Earthwork & Steel Verification",
      routeBadge: "/finance/measurement-book",
      statusChip: "0% OVERBILL",
      tone: "ok",
      headline: "Survey & IS 6403 Check Reconciled Against BOQ",
      barLabel: "Foundation Readiness",
      barPct: 18,
      barValueText: "18% Built",
      rows: [
        { k: "Earth Dug", v: "Drone Verified", tone: "ok" },
        { k: "Steel Count", v: "On Spec", tone: "ok" },
        { k: "Active Holds", v: "₹0", tone: "ok" },
      ],
      cta: "Open e-MB",
      href: "/finance/measurement-book",
    },
  },
  {
    id: "beat-03-b1-halt",
    chapterIndex: 1,
    tStart: 0.115,
    tEnd: 0.195,
    stageBadge: "STEP 3 • LIVE HINGLISH VOICE INGRESS #1",
    levelLabel: "Basement B1",
    tone: "warn",
    nowHappening: "Watch how an engineer underground logs a defect in Hinglish—queuing offline and flagging the pour hold on reconnect (1–3s when connected).",
    plainExplanation: "Even with zero mobile signal underground, one spoken Hinglish note stops a future basement leak before concrete covers it.",
    narratorLine: "Now watch our first live voice example. Underground in Basement B1, an engineer spots a shifted waterproof seal. Watch as we tap the phone mic and dictate it in Hinglish — pausing the pour on site immediately.",
    signalFlow: {
      caught: "Site Engineer dictates in Hinglish on Phone",
      checked: "Quadmax AI parses Grid A-1 & locks pour",
      updated: "3D Basement B1 flashes amber & Office PC locks",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Site Phone • Hinglish Voice Demo",
    defaultRole: "SITE_ENGINEER",
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Approve Fix in 3D",
      activeLabel: "Fixed in 3D ✓ (Undo)",
      bannerOn: "Phone Command → Basement B1 seal verified & turned green in 3D!",
      bannerOff: "Phone Command → Basement B1 returned to hold state",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Clear Hold",
      activeLabel: "Cleared ✓",
      bannerOn: "Watch Command → Basement B1 hold cleared in 3D!",
      bannerOff: "Watch Command → Basement B1 hold restored",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Voice Report",
      statusChip: "OFFLINE OK",
      tone: "warn",
      headline: "“Basement seal shifted 18mm—hold the pour!”",
      visualType: "VOICE_WAVE",
      visualCaption: "10s voice note + photo saved offline",
      visualMetric: "POUR PAUSED",
      rows: [
        { k: "Exact Spot", v: "Basement B1", tone: "warn" },
        { k: "Fix Needed", v: "Re-weld Seal", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "QA Watch",
      title: "Leak Alert",
      bigMetric: "18 mm",
      subMetric: "Seal Shifted",
      tone: "warn",
      ringPct: 45,
    },
    desktopScreen: {
      roleTitle: "Quality Office PC",
      windowTitle: "Basement Waterproofing Hold",
      routeBadge: "/quality/ncr",
      statusChip: "POUR HELD",
      tone: "warn",
      headline: "Shifted Waterproof Seal Caught Before Concrete Pour",
      barLabel: "Basement Quality Check",
      barPct: 60,
      barValueText: "Waiting for Re-Weld",
      rows: [
        { k: "Issue", v: "18mm Seal Shift", tone: "warn" },
        { k: "Captured By", v: "Hinglish Voice", tone: "neutral" },
        { k: "Future Leak", v: "Prevented", tone: "ok" },
      ],
      cta: "Open Quality",
      href: "/quality/ncr",
    },
  },
  {
    id: "beat-04-plinths",
    chapterIndex: 1,
    tStart: 0.195,
    tEnd: 0.275,
    stageBadge: "STEP 4 • FIXED & GROUND BEAMS LOCKED",
    levelLabel: "Ground Plinth",
    tone: "ok",
    nowHappening: "The basement seal passes inspection, 22 ground beams drop into place sequentially, and the Tower Crane rises.",
    plainExplanation: "Once the repair photo and NABL/NDT proof are signed off by the SEOR, the hold clears cleanly in 1–3s when connected.",
    narratorLine: "Once the SEOR signs off the repair and ultrasound proof, the hold clears cleanly. Twenty-two ground beams drop into place, and the tower crane rises.",
    signalFlow: {
      caught: "Repair photo + IS 13311 UPV proof uploaded (4.42)",
      checked: "SEOR maker-checker sign-off clears hold",
      updated: "Ledger & Site Phone sync green (1–3s push)",
    },
    primaryDevice: "WATCH",
    activeRoleLabel: "Owner Watch • All Green",
    defaultRole: "OWNER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Beams...",
      bannerOn: "Phone Command → Drone inspecting 22 ground beams in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Test Crane Stop",
      activeLabel: "Crane Stopped ✓",
      bannerOn: "Watch Command → Tower Crane TC-01 frozen on site in 3D!",
      bannerOff: "Watch Command → Tower Crane TC-01 resumed hoisting",
    },
    phoneScreen: {
      roleTitle: "Quality Lead",
      appTitle: "Repair Verified",
      statusChip: "FIXED ✓",
      tone: "ok",
      headline: "Seal fixed & tested — 22 ground beams cleared",
      visualType: "CHECKLIST",
      visualCaption: "Ultrasound strength passed • Zero delay",
      visualMetric: "₹0 HELD",
      rows: [
        { k: "Basement Seal", v: "Passed Test", tone: "ok" },
        { k: "Ground Beams", v: "22 / 22 Set", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "Ground Done",
      bigMetric: "22 / 22",
      subMetric: "Beams Set • Safe",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Owner & Bank PC",
      windowTitle: "Ground Level Milestone Verified",
      routeBadge: "/site/ndt",
      statusChip: "CLEARED",
      tone: "ok",
      headline: "Zero Open Issues — Main Tower & Crane Ready",
      barLabel: "Substructure Progress",
      barPct: 100,
      barValueText: "100% Verified",
      rows: [
        { k: "Seal Quality", v: "Passed", tone: "ok" },
        { k: "Tower Crane", v: "Active on Site", tone: "ok" },
        { k: "Schedule", v: "On Time", tone: "ok" },
      ],
      cta: "Open NDT Tests",
      href: "/site/ndt",
    },
  },
  {
    id: "beat-05-superstructure",
    chapterIndex: 2,
    tStart: 0.275,
    tEnd: 0.345,
    stageBadge: "STEP 5 • FLOORS CLIMBING & ASTM CURING",
    levelLabel: "Floors 1–3 (3DCP Visual)",
    tone: "info",
    nowHappening: "Each floor cycles rebar, formwork, pour, and maturity-gated stripping (side 3DCP wing shown as a conceptual R&D visual).",
    plainExplanation: "ASTM C1074 curing-wire telemetry screens slab strength and locks stripping PTWs until maturity thresholds and SEOR review pass.",
    narratorLine: "Now watch the tower climb floor by floor — steel rebar, formwork, and concrete pours gated by curing maturity sensors — alongside a conceptual 3D-printed side wing.",
    signalFlow: {
      caught: "Curing wire logs slab temperature-time history",
      checked: "ASTM C1074 engine + SEOR verify stripping readiness",
      updated: "Site Phone unlocks stripping PTW after sign-off",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Site Phone • Live Floor Cycle",
    defaultRole: "SITE_ENGINEER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Floor...",
      bannerOn: "Phone Command → Drone scanning active floor & 3D printer in 3D",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Stop Crane",
      activeLabel: "Crane Stopped ✓",
      bannerOn: "Watch Command → Tower Crane frozen immediately on 3D site!",
      bannerOff: "Watch Command → Tower Crane resumed normal lifts",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Live Floors",
      statusChip: "+2D AHEAD",
      tone: "ok",
      headline: "Floor 2 concrete cured — safe to strip moulds",
      visualType: "CHECKLIST",
      visualCaption: "Embedded sensors verified strength • 3D printer running",
      visualMetric: "CURING OK",
      rows: [
        { k: "Active Cycle", v: "Steel & Pour", tone: "neutral" },
        { k: "3D Wing", v: "Printing Live", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "Tower Progress",
      bigMetric: "+2 Days",
      subMetric: "Ahead of Plan",
      tone: "ok",
      ringPct: 86,
    },
    desktopScreen: {
      roleTitle: "Owner PC",
      windowTitle: "Live Floor & 3D-Print Tracking",
      routeBadge: "/engineering/concrete-maturity",
      statusChip: "+2D AHEAD",
      tone: "ok",
      headline: "Main Tower & Side 3D-Printed Wing Climbing Smoothly",
      barLabel: "Tower Frame Built",
      barPct: 48,
      barValueText: "48% Built",
      rows: [
        { k: "Curing Sensors", v: "All Green", tone: "ok" },
        { k: "3D Printer", v: "Running Smoothly", tone: "ok" },
        { k: "Schedule", v: "2 Days Early", tone: "ok" },
      ],
      cta: "Open Curing",
      href: "/engineering/concrete-maturity",
    },
  },
  {
    id: "beat-06-wind-lock",
    chapterIndex: 3,
    tStart: 0.345,
    tEnd: 0.43,
    stageBadge: "STEP 6 • HIGH WIND CRANE STOP",
    levelLabel: "Safety Alert",
    tone: "hold",
    nowHappening: "Wind gusts hit 16.4 m/s! The top wind sensor freezes Tower Crane TC-01 and buzzes the Owner's Watch.",
    plainExplanation: "IS 875 rules suspend the crane Permit-to-Work above 15 m/s and freeze billing writes (HTTP 423) to support safe stop-work enforcement.",
    narratorLine: "Suddenly, wind gusts spike to 16.4 meters per second! The IS 875 engine locks the crane permit and logs a weather hindrance automatically (watch graphic simulated).",
    signalFlow: {
      caught: "Anemometer / Crane LMI reports 16.4 m/s gust",
      checked: "Deterministic IS 875 engine locks crane PTW",
      updated: "Site Mobile & War Room show crane lockout (1–3s)",
    },
    primaryDevice: "WATCH",
    activeRoleLabel: "Owner Watch • Live Crane Control",
    defaultRole: "OWNER",
    phoneAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Lock / Resume Crane",
      activeLabel: "Crane Toggled ✓",
      bannerOn: "Phone Command → Crane TC-01 emergency lock active in 3D!",
      bannerOff: "Phone Command → Crane TC-01 released to resume lifting",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Lock Crane 3D",
      activeLabel: "Resume Crane",
      bannerOn: "Watch Command → Crane TC-01 locked & safety ring fired in 3D!",
      bannerOff: "Watch Command → Crane TC-01 unlocked & hoisting again in 3D!",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Safety Stop",
      statusChip: "CRANE LOCKED",
      tone: "hold",
      headline: "High wind (16.4 m/s) — crane stopped safely",
      visualType: "CHECKLIST",
      visualCaption: "Limit is 15.0 m/s • Crew moved to indoor work",
      visualMetric: "16.4 m/s",
      rows: [
        { k: "Crane Permit", v: "Auto-Locked", tone: "hold" },
        { k: "Weather Proof", v: "Auto-Saved", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "WIND STOP",
      bigMetric: "16.4",
      subMetric: "m/s • Crane Halted",
      tone: "hold",
      ringPct: 96,
    },
    desktopScreen: {
      roleTitle: "Safety & Owner PC",
      windowTitle: "Automatic Wind Safety Stop",
      routeBadge: "/site/wind-stability",
      statusChip: "SAFETY LOCK",
      tone: "hold",
      headline: "Tower Crane Locked Automatically During High Wind",
      barLabel: "Wind Speed vs 15.0 m/s Safe Limit",
      barPct: 100,
      barValueText: "16.4 m/s (Too High)",
      rows: [
        { k: "Crane Status", v: "Safely Paused", tone: "hold" },
        { k: "Delay Proof", v: "Sensor-Stamped", tone: "ok" },
        { k: "Accidents", v: "Zero", tone: "ok" },
      ],
      cta: "Open Wind Gate",
      href: "/site/wind-stability",
    },
  },
  {
    id: "beat-07-l4-climb",
    chapterIndex: 3,
    tStart: 0.43,
    tEnd: 0.495,
    stageBadge: "STEP 7 • WIND CLEARS & FLOOR 5 POURED",
    levelLabel: "Floor 5 Deck",
    tone: "info",
    nowHappening: "Wind drops back to safe levels, the crane resumes hoisting, and the wide Floor 5 overhang deck is poured.",
    plainExplanation: "The side 3D-printed wing completes its roof while the main tower crosses the halfway mark.",
    narratorLine: "Wind drops back to safe levels, the crane resumes hoisting, the 3D-printed room gets its roof, and crews pour the wide Floor 5 overhang deck.",
    signalFlow: {
      caught: "Wind drops to 9.2 m/s (safe) & Floor 5 poured",
      checked: "Quadmax AI re-opens crane & schedules lab tests",
      updated: "Site Phone tracks 62 m³ concrete pour live",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Site Phone • Floor 5 Pour",
    defaultRole: "SITE_ENGINEER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning L5...",
      bannerOn: "Phone Command → Drone scanning fresh Floor 5 overhang in 3D!",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Stop Crane",
      activeLabel: "Crane Stopped ✓",
      bannerOn: "Watch Command → Tower Crane TC-01 stopped on site in 3D!",
      bannerOff: "Watch Command → Tower Crane TC-01 resumed hoisting",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Floor 5 Pour",
      statusChip: "POURING",
      tone: "info",
      headline: "Floor 5 wide deck poured • Wind safe at 9.2 m/s",
      visualType: "CHECKLIST",
      visualCaption: "62 cubic meters concrete • Side wing roof complete",
      visualMetric: "62 m³ M50",
      rows: [
        { k: "Crane Status", v: "Running Safe", tone: "ok" },
        { k: "Side 3D Wing", v: "Roof Done", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "Floor 5",
      bigMetric: "64%",
      subMetric: "Wind Clear • Safe",
      tone: "info",
      ringPct: 64,
    },
    desktopScreen: {
      roleTitle: "Owner PC",
      windowTitle: "Floor 5 Overhang Deck Progress",
      routeBadge: "/quality/pour-cards",
      statusChip: "ON TRACK",
      tone: "info",
      headline: "Floor 5 Poured & Side 3D-Printed Building Complete",
      barLabel: "Overall Building Progress",
      barPct: 64,
      barValueText: "64% Built",
      rows: [
        { k: "Concrete", v: "High-Strength M50", tone: "neutral" },
        { k: "3D Wing", v: "Structure Done", tone: "ok" },
        { k: "Schedule", v: "2 Days Ahead", tone: "ok" },
      ],
      cta: "Open Pour Cards",
      href: "/quality/pour-cards",
    },
  },
  {
    id: "beat-08-l5-holds",
    chapterIndex: 4,
    tStart: 0.495,
    tEnd: 0.61,
    stageBadge: "STEP 8 • DEFECTS CAUGHT & ₹2.45L FROZEN",
    levelLabel: "Floor 5 Hold",
    tone: "hold",
    nowHappening: "Field QA photos and NABL cube/UPV tests flag honeycombing on Floor 5—₹2,45,000 is withheld on the RA Bill (HTTP 423).",
    plainExplanation: "Both structural holds stay locked against payment certification until the SEOR verifies repair evidence and NABL test proof.",
    narratorLine: "Here is where Quadillar protects billing accuracy. Site QA and concrete lab tests flag two Floor 5 defects — locking two lakh forty five thousand rupees until SEOR sign-off.",
    signalFlow: {
      caught: "Site QA photo + NABL cube/UPV test flag 2 defects",
      checked: "NCR escrow engine holds ₹2,45,000 (HTTP 423)",
      updated: "SEOR verification required to clear hold",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "QA Phone • Live 3D Fix Approval",
    defaultRole: "SEOR_QA",
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Approve Fix in 3D",
      activeLabel: "Fixed Green ✓ (Undo)",
      bannerOn: "Phone Command → Repairs approved! Floor 5 turned GREEN & Payout unlocked!",
      bannerOff: "Phone Command → Floor 5 returned to RED hold & Payout locked",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Release Hold",
      activeLabel: "Released ✓",
      bannerOn: "SEOR Command → NABL proof verified & ₹2.45L hold cleared for next RA Bill!",
      bannerOff: "Watch Command → ₹2.45L hold re-locked on Floor 5",
    },
    phoneScreen: {
      roleTitle: "Quality Engineer",
      appTitle: "Drone & Lab Alert",
      statusChip: "2 DEFECTS",
      tone: "hold",
      headline: "Beam air-pockets & weak core wall caught on Floor 5",
      visualType: "DRONE_SCAN",
      visualCaption: "Drone photo + lab test (37.56 vs 40 target)",
      visualMetric: "₹2.45L HELD",
      rows: [
        { k: "Outer Beam", v: "₹1.45L Frozen", tone: "hold" },
        { k: "Core Wall", v: "₹1.00L Frozen", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "PAY FROZEN",
      bigMetric: "₹2.45L",
      subMetric: "2 Defects Held",
      tone: "hold",
      ringPct: 35,
    },
    desktopScreen: {
      roleTitle: "Owner & Finance PC",
      windowTitle: "Automatic Payment Protection",
      routeBadge: "/quality/ncr",
      statusChip: "PAYOUT LOCKED",
      tone: "hold",
      headline: "₹2,45,000 Held Back Automatically Until Repairs Pass",
      barLabel: "Core Wall Strength vs Target",
      barPct: 74,
      barValueText: "Below Spec (Held)",
      rows: [
        { k: "Beam Hold", v: "₹1,45,000 Locked", tone: "hold" },
        { k: "Wall Hold", v: "₹1,00,000 Locked", tone: "hold" },
        { k: "Can Bypass?", v: "No (Auto-Locked)", tone: "hold" },
      ],
      cta: "Open Holds",
      href: "/quality/ncr",
    },
  },
  {
    id: "beat-09-steel-audit",
    chapterIndex: 5,
    tStart: 0.61,
    tEnd: 0.695,
    stageBadge: "STEP 9 • LIVE HINDI VOICE INGRESS #2",
    levelLabel: "North Gate",
    tone: "warn",
    nowHappening: "At North Gate, a steel truck arrives 560 kg short. Watch the supervisor report it in Hindi—firing the 3D alarm and cutting ₹72,800.",
    plainExplanation: "Gate cameras, weight sensors, and vernacular voice intake catch steel shortages on arrival before they vanish into monthly bills.",
    narratorLine: "Now watch our second live voice example at the North Gate. A steel truck arrives 560 kilograms underweight. Watch as the supervisor taps the mic and reports it in Hindi — triggering the 3D gate alarm and deducting 72,800 rupees automatically.",
    signalFlow: {
      caught: "Gate Supervisor reports -560 kg shortage in Hindi",
      checked: "Deterministic Clause 42 engine calculates ₹72,800 recovery",
      updated: "3D Gate alarm fires & Billing PC deducts live",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Gate Phone • Hindi Voice Demo",
    defaultRole: "QS_FINANCE",
    phoneAction: {
      kind: "FLAG_GATE",
      idleLabel: "Lock Gate Truck in 3D",
      activeLabel: "Truck Locked ✓",
      bannerOn: "Phone Command → North Gate weighbridge flagged & truck held in 3D!",
      bannerOff: "Phone Command → North Gate alert cleared",
    },
    watchAction: {
      kind: "FLAG_GATE",
      idleLabel: "Hold Truck",
      activeLabel: "Held ✓",
      bannerOn: "Watch Command → Owner flagged missing steel truck at North Gate!",
      bannerOff: "Watch Command → North Gate flag cleared",
    },
    phoneScreen: {
      roleTitle: "Gate Supervisor",
      appTitle: "Truck Weight Check",
      statusChip: "SHORTAGE",
      tone: "warn",
      headline: "Steel delivery truck arrived 560 kg underweight",
      visualType: "GATE_SLIP",
      visualCaption: "Plate camera + 4 scale sensors locked proof",
      visualMetric: "-560 kg",
      rows: [
        { k: "Allowed Gap", v: "Max 2.0%", tone: "warn" },
        { k: "Auto Penalty", v: "₹72,800 Cut", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "STEEL SHORT",
      bigMetric: "-560kg",
      subMetric: "₹72.8K Saved",
      tone: "warn",
      ringPct: 68,
    },
    desktopScreen: {
      roleTitle: "Accounts & Billing PC",
      windowTitle: "Material Audit & Bill Deduction",
      routeBadge: "/materials/reconciliation",
      statusChip: "₹72.8K SAVED",
      tone: "warn",
      headline: "Missing Steel Auto-Deducted Before Paying Contractor",
      barLabel: "Steel Shortage (-2.84% vs 2% Limit)",
      barPct: 92,
      barValueText: "560 kg Short",
      rows: [
        { k: "Monthly Bill", v: "₹3.42 Cr", tone: "neutral" },
        { k: "Total Saved", v: "₹3,17,800 Held", tone: "hold" },
        { k: "Accounting", v: "Tally Auto-Synced", tone: "ok" },
      ],
      cta: "Open Audit",
      href: "/materials/reconciliation",
    },
  },
  {
    id: "beat-09b-quadmax",
    chapterIndex: 5,
    tStart: 0.695,
    tEnd: 0.765,
    stageBadge: "STEP 10 • LIVE QUADMAX AI BRIEFING",
    levelLabel: "Quadmax AI",
    tone: "info",
    nowHappening: "At any moment, the Owner pulls up Quadmax AI by voice to check exact deviations, frozen money, and project status.",
    plainExplanation: "No searching through 40 spreadsheets—Quadmax answers directly from verified site sensors, lab results, and the 3D model.",
    narratorLine: "And whenever you want answers without digging through spreadsheets, just pull up Quadmax AI by voice.",
    signalFlow: {
      caught: "Owner asks Quadmax about RA-BILL-06 & steel gap",
      checked: "Quadmax reads live 3D Twin, NDT & Gate ledger",
      updated: "Exact ₹3,17,800 protection briefed in seconds",
    },
    primaryDevice: "DESKTOP",
    activeRoleLabel: "Quadmax AI • Live Project Q&A",
    defaultRole: "OWNER",
    quadmaxSpotlight: {
      ownerQuestion: "Quadmax, what is blocking R A Bill 06 right now, and what is the steel deviation at the North Gate?",
      quadmaxReply:
        "Project QCT HQ 01 is 68 percent complete and 2 days ahead of schedule. R A Bill 06 for 3.42 crore rupees is protected by two Floor 5 quality holds worth 2.45 lakh rupees, plus a 560 kilogram steel shortage at North Gate deducting 72,800 rupees under Clause 42. Total money protected today is 3 lakh, 17 thousand, 800 rupees.",
      bullets: [
        { label: "Floor 5 Holds", value: "₹2,45,000 Locked (C-3 & B-2)", tone: "hold" },
        { label: "Steel Deviation", value: "-560 kg (-2.84% • ₹72,800 Cut)", tone: "warn" },
        { label: "Schedule Status", value: "68% Built • +2 Days Ahead", tone: "ok" },
      ],
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Site...",
      bannerOn: "Quadmax Command → Drone verifying highlighted deviations in 3D!",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Approve Fix",
      activeLabel: "Approved ✓",
      bannerOn: "Watch Command → Owner cleared verified holds after Quadmax brief!",
      bannerOff: "Watch Command → Holds restored",
    },
    phoneScreen: {
      roleTitle: "Owner Phone",
      appTitle: "Quadmax Voice",
      statusChip: "AI LIVE",
      tone: "info",
      headline: "“What is blocking RA Bill 06 & the steel deviation?”",
      visualType: "VOICE_WAVE",
      visualCaption: "Quadmax grounded in live 3D Twin + ledger",
      visualMetric: "₹3.18L SAFE",
      rows: [
        { k: "L5 Holds", v: "₹2.45L Held", tone: "hold" },
        { k: "Steel Cut", v: "₹72.8K Cl.42", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "QUADMAX AI",
      bigMetric: "₹3.18L",
      subMetric: "Protected Today",
      tone: "info",
      ringPct: 82,
    },
    desktopScreen: {
      roleTitle: "Quadmax AI Assistant",
      windowTitle: "Quadmax Live Project Briefing (Ctrl+J)",
      routeBadge: "/site/digital-twin",
      statusChip: "QUADMAX LIVE",
      tone: "info",
      headline: "Grounded Status: ₹3,17,800 Protected Across 2 Holds & Steel Cut",
      barLabel: "Verified Project Completion",
      barPct: 68,
      barValueText: "68% (+2d Ahead)",
      rows: [
        { k: "Floor 5 Holds", v: "₹2,45,000 Locked", tone: "hold" },
        { k: "North Gate Steel", v: "-560 kg (₹72.8K)", tone: "warn" },
        { k: "Total Shielded", v: "₹3,17,800", tone: "ok" },
      ],
      cta: "Inspect 3D",
      href: "/site/digital-twin",
    },
  },
  {
    id: "beat-10-release",
    chapterIndex: 6,
    tStart: 0.765,
    tEnd: 0.885,
    stageBadge: "STEP 11 • REPAIRS PASSED & CERTIFIED RA BILL",
    levelLabel: "Floors 6–8 & Facade",
    tone: "ok",
    nowHappening: "SEOR signs off NABL repair proof, holds clear, and RA Bill 06 certifies with balanced Tally Prime XML & PDF exports.",
    plainExplanation: "With defects resolved and Clause 42 deductions applied, the QS certifies the ₹3.42 Cr bill with deterministic statutory math (live bank wires stay pilot-gated).",
    narratorLine: "Once the SEOR clears repairs and steel deductions settle, R A Bill 06 certifies cleanly with Tally XML export — and the top floors and glass facade rise smoothly.",
    signalFlow: {
      caught: "SEOR signs off NABL proof & Clause 42 deduction posts",
      checked: "Defense Gate clears HTTP 423 & exports Tally XML",
      updated: "Certified RA Bill ready for accounts disbursement",
    },
    primaryDevice: "WATCH",
    activeRoleLabel: "Owner Watch • 1-Tap Pay",
    defaultRole: "OWNER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Send Drone Scan in 3D",
      activeLabel: "Drone Scanning Glass...",
      bannerOn: "Phone Command → Drone inspecting new glass facade in 3D!",
      bannerOff: "Drone returned to normal patrol",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Stop Crane",
      activeLabel: "Crane Stopped ✓",
      bannerOn: "Watch Command → Tower Crane paused safely in 3D!",
      bannerOff: "Watch Command → Tower Crane resumed top-floor lifts",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Top Floors Open",
      statusChip: "ALL CLEAR",
      tone: "ok",
      headline: "Floor 5 approved — Floors 6 to 8 & glass rising",
      visualType: "CHECKLIST",
      visualCaption: "Zero open defects • Glass facade snapping in",
      visualMetric: "84% BUILT",
      rows: [
        { k: "Open Holds", v: "0 Open", tone: "ok" },
        { k: "Top Floors", v: "Pouring Live", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "SAFE TO PAY",
      bigMetric: "0 HOLDS",
      subMetric: "₹72.8K Adjusted",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Finance & Bank PC",
      windowTitle: "Verified Bill & Tally Export",
      routeBadge: "/finance/ra-bills",
      statusChip: "SAFE TO PAY",
      tone: "ok",
      headline: "Every Check Green — Verified Bill Released Cleanly",
      barLabel: "Safety, Quality & Bill Checks",
      barPct: 100,
      barValueText: "5 / 5 Green",
      rows: [
        { k: "Quality Holds", v: "₹0 (All Fixed)", tone: "ok" },
        { k: "Steel Penalty", v: "₹72,800 Applied", tone: "ok" },
        { k: "Downloads", v: "PDF • Excel • Tally", tone: "ok" },
      ],
      cta: "Open Bills",
      href: "/finance/ra-bills",
    },
  },
  {
    id: "beat-11-handover",
    chapterIndex: 6,
    tStart: 0.885,
    tEnd: 1.01,
    stageBadge: "STEP 12 • COMPLETED BUILDING & HANDOVER",
    levelLabel: "100% Complete",
    tone: "ok",
    nowHappening: "Closeout seals the full SHA-256 ledger chain, certified RA Bills, and BSA Section 63 evidence pack (.zip) for handover.",
    plainExplanation: "The Owner and Lender receive a verifiable closeout archive (PDF, XLSX, Tally XML, SHA-256 chain) plus any uploaded as-built drawings or BIM models.",
    narratorLine: "Finally, closeout seals the full SHA-256 ledger chain, certified R A Bills, and Section 63 evidence pack for handover to the owner and lender.",
    signalFlow: {
      caught: "Final closeout records & optional as-built files sealed",
      checked: "BSA-63 engine bundles PDF, XLSX, Tally XML & hash chain",
      updated: "Owner & Lender verify archive at /closeout/verify-dossier",
    },
    primaryDevice: "DESKTOP",
    activeRoleLabel: "Owner PC • Handover Complete",
    defaultRole: "OWNER",
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Run Final Scan in 3D",
      activeLabel: "Final Scan Active...",
      bannerOn: "Phone Command → Final 3D handover LiDAR scan launched!",
      bannerOff: "Drone docked on landing pad",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Final Flyby",
      activeLabel: "Flying...",
      bannerOn: "Watch Command → Final aerial inspection flyby launched in 3D!",
      bannerOff: "Drone docked on landing pad",
    },
    phoneScreen: {
      roleTitle: "Owner Phone",
      appTitle: "My Living Building",
      statusChip: "HANDED OVER",
      tone: "ok",
      headline: "Tap any wall to see its exact build & test proof",
      visualType: "TWIN_READY",
      visualCaption: "8-floor HQ + 3D Wing • Zero open snags",
      visualMetric: "100% DONE",
      rows: [
        { k: "Site Gear", v: "Removed", tone: "ok" },
        { k: "Proof Folder", v: "1-Click ZIP", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Watch",
      title: "HQ COMPLETE",
      bigMetric: "100%",
      subMetric: "0 Snags • Ready",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Owner & Bank PC",
      windowTitle: "Final Handover & Legal Proof Vault",
      routeBadge: "/closeout/audit-vault",
      statusChip: "100% COMPLETE",
      tone: "ok",
      headline: "Complete 18-Month Audit Folder & Living 3D Twin Delivered",
      barLabel: "End-to-End Verification",
      barPct: 100,
      barValueText: "100% Complete",
      rows: [
        { k: "Final Bill", v: "₹128.4 Cr Exact", tone: "ok" },
        { k: "Audit ZIP", v: "Ready (<500ms)", tone: "ok" },
        { k: "Open Snags", v: "Zero", tone: "ok" },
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
  "beat-03-b1-halt": {
    ingressNumber: 1,
    defaultLang: "hinglish",
    speakerTitle: "Site Engineer • Basement B1",
    samples: {
      en: "Basement B 1 Grid A 1 waterproof seal shifted by 18 millimeters. Hold the concrete pour immediately and schedule re-welding.",
      hi: "बेसमेंट बी 1 ग्रिड ए 1 की वाटरप्रूफ सील 18 मिलीमीटर खिसक गई है। कंक्रीट डालना तुरंत रोकें और री-वेल्डिंग करें।",
      hinglish: "Basement B 1 Grid A 1 ka waterproof seal 18 millimeter shift ho gaya hai. Concrete pour turant hold karo aur re-weld schedule karo.",
    },
    afterImpactNarration:
      "Done! Quadillar understood the Hinglish voice note in seconds, locked Basement B1 in 3D, and stopped a future leak before concrete buried it.",
    impactSummary: "Basement B1 locked in 3D • Pour Card paused • Future leak stopped",
  },
  "beat-09-steel-audit": {
    ingressNumber: 2,
    defaultLang: "hi",
    speakerTitle: "Gate Supervisor • North Gate",
    samples: {
      en: "North Gate truck W B 0 6 0 8 is 560 kilograms short on steel rods. Hold gate entry and deduct 72,800 rupees penalty on R A Bill 0 6.",
      hi: "नॉर्थ गेट ट्रक डब्ल्यू बी 0 6 0 8 में 560 किलो सरिया कम निकला है। एंट्री रोकें और बिल से 72,800 रुपये की कटौती लगाएं।",
      hinglish: "North Gate truck W B 0 6 0 8 me 560 kilo sariya kam nikla hai. Entry hold karo aur R A Bill 0 6 se 72,800 rupaye penalty kato.",
    },
    afterImpactNarration:
      "Just like that, the North Gate alarm fired in 3D and 72,800 rupees were cut straight from the bill — zero material leakage.",
    impactSummary: "North Gate ANPR triggered in 3D • ₹72,800 deducted on Billing PC",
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
  "beat-01-plan":
    "Khudai shuru hone se pehle hi, Quadillar aapka 3D plan, approved drawings, aur ₹128.4 Cr ka budget lock kar deta hai — taaki baad mein koi extra bill na aa sake.",
  "beat-02-excavate":
    "Excavation 7.2 meters deep pahunch chuki hai aur foundation steel tie ho raha hai. Edge sensors aur drone exact mitti measure karte hain, early overbilling detection ke saath.",
  "beat-03-b1-halt":
    "Ab dekhiye hamara pehla live voice example. Basement B1 mein site engineer ko ek shifted waterproof seal dikhti hai. Dekhiye, phone mic tap karke woh Hinglish mein bolte hain — aur site par pour turant ruk jaata hai.",
  "beat-04-plinths":
    "Repair ultrasound test pass hote hi hold apne aap green ho jaata hai. 22 ground beams ek-ek karke set hoti hain, aur Tower Crane upar aati hai.",
  "beat-05-superstructure":
    "Ab main tower floor by floor upar ja raha hai — steel rebar, moulds, aur concrete pour ke saath. Aur right side mein dekhiye, hamara 3D printer nozzle ek poora hollow concrete room wall by wall print kar raha hai, darwaaze aur khidkiyon ke saath.",
  "beat-06-wind-lock":
    "Achanak tez hawa 16.4 m/s par pahunch gayi! Crane ka top sensor lifting turant lock kar deta hai aur Owner ki Watch par alert bhejta hai. Dekhiye, Watch tap karte hi 3D site par crane control ho jaati hai.",
  "beat-07-l4-climb":
    "Hawa safe hote hi crane phir se chaalu ho jaati hai, 3D-printed room ki chhat lag jaati hai, aur Floor 5 ka wide overhang deck pour hota hai.",
  "beat-08-l5-holds":
    "Yahan Quadillar aapka paisa bachata hai. Drone Floor 5 beam mein hollow concrete pakadta hai aur lab test weak core wall flag karta hai — turant ₹2.45L freeze ho jaate hain. Ab dekhiye, Quality Engineer phone par Approve Fix tap karte hain, Floor 5 green hota hai, aur Office PC par payment unlock ho jaati hai.",
  "beat-09-steel-audit":
    "Ab dekhiye doosra live voice example, North Gate par. Ek steel truck 560 kg kam wazan ke saath aaya hai. Dekhiye, supervisor mic tap karke Hindi mein report karte hain — 3D gate alarm bajta hai aur ₹72,800 apne aap kat jaate hain.",
  "beat-09b-quadmax":
    "Aur jab bhi aapko bina spreadsheets khole project ka exact status chahiye, bas aawaaz se Quadmax AI ko bulaiye.",
  "beat-10-release":
    "Repairs pass hote hi aur penalty adjust hote hi, Owner apni Watch se ek tap mein RA-BILL-06 release karte hain — aur upar ke floors aur glass facade taiyaar ho jaate hain.",
  "beat-11-handover":
    "Aakhir mein crane aur temporary sensors hat jaate hain, drone final As-Built scan poora karta hai, aur taiyaar headquarters aapko 18 mahine ke complete proof vault aur living 3D twin ke saath handover hota hai.",
};

export const HINGLISH_EXTRA_LINES = {
  "b1-after":
    "Dekha aapne? Quadillar ne Hinglish voice note seconds mein samajh liya, 3D mein Basement B1 lock kar diya, aur future leakage pehle hi rok di.",
  "gate-after":
    "Bilkul instant — 3D North Gate alarm chala aur Billing PC par ₹72,800 ki penalty apne aap lag gayi, zero material leakage.",
  "quadmax-q":
    "Quadmax, abhi RA-BILL-06 kyun ruka hua hai, aur North Gate par steel ka kitna deviation hai?",
  "quadmax-a":
    "Project QCT-HQ-01 abhi 68% complete hai aur schedule se 2 din aage hai. ₹3.42 Cr ke RA-BILL-06 par Floor 5 ke do quality holds mein ₹2.45L ruke hain, aur North Gate par 560 kg kam steel ki wajah se Clause 42 ke tahat ₹72,800 ki katouti lagi hai. Aaj kul ₹3,17,800 surakshit hain.",
};

export function getNarratorAudioUrl(beatId: string, lang: "en" | "hinglish"): string {
  return `/audio/cinema/${lang}/${beatId}.mp3`;
}

export function getNarratorDisplayLine(beat: StoryDialogueBeat, lang: "en" | "hinglish"): string {
  return lang === "hinglish" && HINGLISH_NARRATOR_LINES[beat.id] ? HINGLISH_NARRATOR_LINES[beat.id] : beat.narratorLine;
}

export function getIngressAudioUrl(beatId: string, lang: "en" | "hi" | "hinglish"): string {
  const prefix = beatId === "beat-09-steel-audit" ? "gate" : "b1";
  return `/audio/cinema/ingress/${prefix}-${lang}.mp3`;
}
