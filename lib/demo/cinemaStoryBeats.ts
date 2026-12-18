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
  { index: 0, tFocus: 0.04, tEnd: 0.115, title: "1. Plan & Dig", subtitle: "Budget locked" },
  { index: 1, tFocus: 0.155, tEnd: 0.275, title: "2. Leak Stopped", subtitle: "Caught early" },
  { index: 2, tFocus: 0.305, tEnd: 0.345, title: "3. Floors Rising", subtitle: "On schedule" },
  { index: 3, tFocus: 0.385, tEnd: 0.495, title: "4. Wind Stop", subtitle: "Crane locked" },
  { index: 4, tFocus: 0.555, tEnd: 0.615, title: "5. Defect Caught", subtitle: "₹2.45L held" },
  { index: 5, tFocus: 0.67, tEnd: 0.725, title: "6. Steel Shortage", subtitle: "₹72.8K saved" },
  { index: 6, tFocus: 0.94, tEnd: 1.0, title: "7. Handover", subtitle: "100% ready" },
];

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
  signalFlow: {
    caught: string;
    checked: string;
    updated: string;
  };
  primaryDevice: "DESKTOP" | "PHONE" | "WATCH";
  activeRoleLabel: string;
  defaultRole: StakeholderRoleId;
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
    plainExplanation: "Everyone works off the exact same approved plan from Day 1, so surprise extra bills cannot sneak in later.",
    signalFlow: {
      caught: "Drone scans plot & surveyor confirms depth",
      checked: "Quadmax AI checks drawings & locks budget",
      updated: "Owner PC & Site Phone clear excavation",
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
    plainExplanation: "Cameras and edge sensors watch the pit walls while the drone measures exact soil dug out so billing matches reality.",
    signalFlow: {
      caught: "Edge sensors + drone measure pit depth",
      checked: "Quadmax AI matches dug volume to budget",
      updated: "Site Phone gets go-ahead to pour base",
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
      headline: "Drone Measurement Matches Contractor Bill Exactly",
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
    stageBadge: "STEP 3 • BASEMENT LEAK RISK STOPPED",
    levelLabel: "Basement B1",
    tone: "warn",
    nowHappening: "An engineer speaks a quick voice note underground—Quadillar spots a shifted waterproof seal and pauses the pour.",
    plainExplanation: "Even without phone signal in the basement, the app logs the exact spot so a costly future leak is fixed before concrete covers it.",
    signalFlow: {
      caught: "Engineer sends voice note + 10s video offline",
      checked: "Quadmax AI pins leak risk & pauses pour",
      updated: "Try clicking 'Approve Fix' on the Phone!",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "Site Phone • Try Clicking Fix!",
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
        { k: "Captured By", v: "Offline Voice + Clip", tone: "neutral" },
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
    nowHappening: "The basement seal passes inspection, 22 ground beams drop into place one by one, and the Tower Crane goes up.",
    plainExplanation: "Once the repair photo and strength check pass, the hold clears automatically—no paperwork delays and zero money stuck.",
    signalFlow: {
      caught: "Repair photo + ultrasound check pass (4.42)",
      checked: "Quadmax AI closes hold & unlocks beams",
      updated: "Owner Watch & Site Phone turn green",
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
    stageBadge: "STEP 5 • FLOORS CLIMBING & 3D PRINTING",
    levelLabel: "Floors 1 to 4",
    tone: "info",
    nowHappening: "Each floor repeats steel rods → moulds → concrete pour → strip moulds, while the side building 3D-prints wall by wall.",
    plainExplanation: "Tiny temperature sensors inside fresh concrete tell the crew the exact hour moulds are safe to remove—keeping work 2 days ahead.",
    signalFlow: {
      caught: "Concrete sensors measure curing strength live",
      checked: "Quadmax AI confirms floor is strong enough",
      updated: "Site Phone shows green to remove moulds",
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
        { k: "Active Cycle", v: "Steel → Pour", tone: "neutral" },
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
    nowHappening: "Wind hits 16.4 m/s! The crane's top wind sensor automatically locks lifting and buzzes the Owner's Watch & Site Phone.",
    plainExplanation: "No one has to guess if it's safe—heavy crane lifts stop automatically in high wind, crews move indoors, and weather delay is recorded.",
    signalFlow: {
      caught: "Crane wind sensor detects 16.4 m/s gust",
      checked: "Quadmax AI locks crane permit automatically",
      updated: "Try tapping the Watch to unlock/lock crane!",
    },
    primaryDevice: "WATCH",
    activeRoleLabel: "Owner Watch • Try Clicking!",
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
    plainExplanation: "The side 3D-printed building gets its roof while the main tower crosses the halfway mark cleanly.",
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
    tEnd: 0.615,
    stageBadge: "STEP 8 • DEFECTS CAUGHT & MONEY FROZEN",
    levelLabel: "Floor 5 Hold",
    tone: "hold",
    nowHappening: "The drone spots hollow concrete on the Floor 5 beam and lab tests flag a weak core wall—₹2,45,000 freezes automatically.",
    plainExplanation: "Both weak spots glow red on the 3D building, the Owner's payment button locks automatically, and nothing gets paid until repairs pass.",
    signalFlow: {
      caught: "Drone 4K camera + concrete lab spot 2 defects",
      checked: "Quadmax AI pins defects & freezes ₹2,45,000",
      updated: "Try clicking 'Approve Fix in 3D' on the Phone!",
    },
    primaryDevice: "PHONE",
    activeRoleLabel: "QA Phone • Try Clicking Fix!",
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
      bannerOn: "Watch Command → Owner approved verified repair & unlocked ₹2.45L!",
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
    tStart: 0.615,
    tEnd: 0.725,
    stageBadge: "STEP 9 • MISSING STEEL CAUGHT AT GATE",
    levelLabel: "North Gate",
    tone: "warn",
    nowHappening: "At the entry gate, the digital weighbridge catches 560 kg of missing steel rods—₹72,800 is deducted automatically.",
    plainExplanation: "Gate cameras and weight sensors catch material shortage on arrival and subtract it straight from the contractor's bill.",
    signalFlow: {
      caught: "Gate camera + weight scale catch 560 kg missing",
      checked: "Quadmax AI calculates ₹72,800 deduction",
      updated: "Billing PC & Tally accounts update instantly",
    },
    primaryDevice: "DESKTOP",
    activeRoleLabel: "Billing PC • ₹72,800 Saved",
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
    id: "beat-10-release",
    chapterIndex: 6,
    tStart: 0.725,
    tEnd: 0.875,
    stageBadge: "STEP 10 • REPAIRS PASSED & ONE-TAP PAY",
    levelLabel: "Floors 6 to 8",
    tone: "ok",
    nowHappening: "Repairs pass lab checks, the building turns green, the Owner taps once on their watch to pay, and glass walls go up.",
    plainExplanation: "With every defect fixed and the steel deduction posted, paying a ₹3.42 Cr bill takes 5 seconds with zero math mistakes.",
    signalFlow: {
      caught: "Repair test passes & deduction posted cleanly",
      checked: "Quadmax AI unlocks bill & tax export",
      updated: "Owner approves on Watch • Top floors climb",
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
    tStart: 0.875,
    tEnd: 1.01,
    stageBadge: "STEP 11 • COMPLETED BUILDING & HANDOVER",
    levelLabel: "100% Complete",
    tone: "ok",
    nowHappening: "The crane and temporary sensors come down, the drone finishes its final scan, and the finished HQ is handed over.",
    plainExplanation: "The Owner and Bank get the finished building plus a permanent 3D history of every beam, test, and rupee spent over 18 months.",
    signalFlow: {
      caught: "Final drone scan done & site cleared",
      checked: "Quadmax AI packs 18-month proof folder",
      updated: "Owner gets finished HQ + Living 3D Twin",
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

export function getActiveStoryBeat(tRaw: number): StoryDialogueBeat {
  const t = Math.max(0, Math.min(1, tRaw));
  return (
    CINEMA_STORY_BEATS.find((b) => t >= b.tStart && t < b.tEnd) ||
    CINEMA_STORY_BEATS[CINEMA_STORY_BEATS.length - 1]
  );
}


export interface VoiceIngressConfig {
  ingressNumber: 1 | 2;
  speakerTitle: string;
  samples: {
    en: string;
    hi: string;
    hinglish: string;
  };
  narratorPrompt: string;
  impactSummary: string;
}

export const VOICE_INGRESS_BY_BEAT: Record<string, VoiceIngressConfig> = {
  "beat-03-b1-halt": {
    ingressNumber: 1,
    speakerTitle: "Site Engineer • Basement B1",
    samples: {
      en: "Basement B1 Grid A-1 waterproof seal shifted by 18 millimeters. Hold the concrete pour immediately and schedule re-welding.",
      hi: "बेसमेंट B1 ग्रिड A-1 की वाटरप्रूफ सील 18 मिलीमीटर खिसक गई है। कंक्रीट डालना तुरंत रोकें और री-वेल्डिंग करें।",
      hinglish: "Basement B1 Grid A-1 ka waterproof seal 18mm shift ho gaya hai, concrete pour turant hold karo aur re-weld schedule karo.",
    },
    narratorPrompt:
      "Audio Ingress 1 of 2. Watch how an engineer underground logs a defect just by speaking in English, Hindi, or Hinglish. Pick a language on the phone and tap Record Voice Note, or use your real mic, to pause the basement pour in 3D.",
    impactSummary: "Basement B1 locked in 3D • Pour Card paused • Future leak stopped",
  },
  "beat-09-steel-audit": {
    ingressNumber: 2,
    speakerTitle: "Gate Supervisor • North Gate",
    samples: {
      en: "North Gate truck WB-0608 is 560 kilograms short on steel rods. Hold gate entry and deduct 72,800 rupees penalty on RA Bill 06.",
      hi: "नॉर्थ गेट ट्रक WB-0608 में 560 किलो सरिया कम निकला है। एंट्री रोकें और बिल से 72,800 रुपये की कटौती लगाएं।",
      hinglish: "North Gate truck WB-0608 me 560 kg TMT steel kam nikla hai, entry hold karo aur RA Bill 06 se 72,800 rupaye penalty kato.",
    },
    narratorPrompt:
      "Audio Ingress 2 of 2. A steel truck just arrived 560 kilograms underweight at the North Gate. Pick English, Hindi, or Hinglish on the phone and tap Record Voice Note to fire the 3D gate alarm and deduct 72,800 rupees automatically.",
    impactSummary: "North Gate ANPR triggered in 3D • ₹72,800 deducted on Billing PC",
  },
};

export function getNarratorScriptForBeat(beat: StoryDialogueBeat): string {
  return `${beat.nowHappening} ${beat.plainExplanation}`;
}
