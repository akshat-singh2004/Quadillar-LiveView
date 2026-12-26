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
  shortCode: string;
  subtitle: string;
}> = [
  { index: 0, tFocus: 0.01, tEnd: 0.14, title: "1. Baseline", shortCode: "01", subtitle: "Budget & soil" },
  { index: 1, tFocus: 0.145, tEnd: 0.29, title: "2. Voice Hold", shortCode: "02", subtitle: "Offline note" },
  { index: 2, tFocus: 0.295, tEnd: 0.43, title: "3. Curing", shortCode: "03", subtitle: "Strength wires" },
  { index: 3, tFocus: 0.435, tEnd: 0.57, title: "4. Wind Stop", shortCode: "04", subtitle: "Crane lock" },
  { index: 4, tFocus: 0.575, tEnd: 0.72, title: "5. Steel Gate", shortCode: "05", subtitle: "Weight check" },
  { index: 5, tFocus: 0.725, tEnd: 0.86, title: "6. L5 & SEOR", shortCode: "06", subtitle: "Payment freeze" },
  { index: 6, tFocus: 0.865, tEnd: 1.0, title: "7. Handover", shortCode: "07", subtitle: "Audit folder" },
];

export const CINEMA_STORY_BEATS: StoryDialogueBeat[] = [
  {
    id: "stage-01-baseline",
    chapterIndex: 0,
    tStart: 0.0,
    tEnd: 0.14,
    stageBadge: "Stage 1 • Plan & Soil Lock",
    levelLabel: "Pit -7.2m",
    tone: "info",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Before digging starts, Quadillar locks the approved building plans, the 128.4 crore rupee budget — called the BOQ, or shopping list of materials — and soil strength tests — IS 6403, the Indian ground-safety rule — into a tamper-proof record so surprise extras cannot sneak in.",
    ttsLineEn:
      "Before digging starts, Quadillar locks the approved building plans, the 128.4 crore rupee budget — called the BOQ, or shopping list of materials — and soil strength tests — IS 6403, the Indian ground-safety rule — into a tamper-proof record so surprise extras cannot sneak in.",
    ttsLineHinglish:
      "Khudai shuru hone se pehle hi Quadillar approved naksha, 128.4 crore rupaye ka budget — yaani BOQ, maal ki pakki list — aur mitti ki taqat ka test — IS 6403 — ek lock record mein daal deta hai, taaki bina permission extra bill na bane.",
    signalFlow: {
      caught: "Plans + ₹128.4 Cr Budget + Soil Check",
      checked: "Tamper-Proof Baseline Sealed",
      updated: "Digging Cleared • Extra-Bill Guard On",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Plan Sealed",
      activeLabel: "Plan Sealed ✓",
      bannerOn: "Building plans & ₹128.4 Cr budget locked",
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
      headline: "Pit -7.2m & Soil Bearing Cleared",
      visualType: "SITE_CHECK",
      visualCaption: "Ground can safely hold the tower weight before digging deeper.",
      visualMetric: "SOIL PASS",
      rows: [
        { k: "Budget Lock", v: "₹128.4 Cr", tone: "ok" },
        { k: "Soil Test", v: "340 kPa OK", tone: "ok" },
        { k: "Pit Depth", v: "-7.2m", tone: "neutral" },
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
      windowTitle: "Plan & Soil Lock",
      routeBadge: "/projects",
      statusChip: "LOCKED",
      tone: "info",
      headline: "Plans, ₹128.4 Cr Budget & Soil Tests Sealed on Day 1",
      barLabel: "Setup Lock",
      barPct: 16,
      barValueText: "Ready",
      rows: [
        { k: "Budget", v: "₹128.4 Cr", tone: "ok" },
        { k: "Soil Rule", v: "Safe", tone: "ok" },
        { k: "Bill Freeze", v: "Armed", tone: "ok" },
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
    stageBadge: "Stage 2 • Offline Voice Hold",
    levelLabel: "Basement B1",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "Deep underground with zero mobile signal, an engineer spots a shifted rubber water-seal — a gasket that stops basement leaks — and speaks a Hinglish note. The app saves it offline and pauses concrete pouring until the seal is fixed and re-tested.",
    ttsLineEn:
      "Deep underground with zero mobile signal, an engineer spots a shifted rubber water-seal — a gasket that stops basement leaks — and speaks a Hinglish note. The app saves it offline and pauses concrete pouring until the seal is fixed and re-tested.",
    ttsLineHinglish:
      "Basement mein bina signal ke engineer ko khisakti hui rubber water-seal — yaani leak rokne wali patti — dikhti hai aur woh Hinglish note bolte hain. App offline save karke dhalaai rok deti hai jab tak repair aur test na ho.",
    signalFlow: {
      caught: "Offline Hinglish Note (No Signal)",
      checked: "Leak Ticket Opened • Pour Paused",
      updated: "Re-Sealed + Sound Test → Engineer OK",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Offline Voice Queue",
      activeLabel: "B1 Hold Logged ✓",
      bannerOn: "Basement pour paused before concrete",
      bannerOff: "B1 monitoring active",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "B1 Pour Held",
      activeLabel: "B1 Hold Active",
      bannerOn: "B1 seal hold synced",
      bannerOff: "B1 cleared",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Field Voice Note",
      statusChip: "OFFLINE SAVE",
      tone: "warn",
      headline: "Basement Seal Shifted 18mm",
      visualType: "VOICE_WAVE",
      visualCaption: "Saved without internet; syncs and pauses concrete automatically.",
      visualMetric: "18mm SHIFT",
      rows: [
        { k: "Spot", v: "B1 Grid A-1", tone: "warn" },
        { k: "Pour Card", v: "Paused", tone: "hold" },
        { k: "Fix Check", v: "Re-Seal + Test", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Safety",
      title: "B1 Hold",
      bigMetric: "HELD",
      subMetric: "Seal Check",
      tone: "warn",
      ringPct: 30,
    },
    desktopScreen: {
      roleTitle: "QA Lead",
      windowTitle: "Voice Leak Hold",
      routeBadge: "/quality/ncr",
      statusChip: "PAUSED",
      tone: "warn",
      headline: "Voice Note Paused Basement Pour Before Concrete Hid the Leak",
      barLabel: "Leak Check",
      barPct: 30,
      barValueText: "Protected",
      rows: [
        { k: "Ticket", v: "NCR-HQ-003", tone: "warn" },
        { k: "Sound Test", v: "4.42 km/s", tone: "ok" },
        { k: "Extra Cost", v: "₹0", tone: "ok" },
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
    stageBadge: "Stage 3 • Concrete Curing",
    levelLabel: "Floors G–L4",
    tone: "info",
    primaryDevice: "PHONE",
    narratorLine:
      "As the building rises, tiny temperature wires inside wet concrete — called maturity sensors, which track how hard concrete gets as it cools — keep molds locked until the slab is strong and safe from heat cracks.",
    ttsLineEn:
      "As the building rises, tiny temperature wires inside wet concrete — called maturity sensors, which track how hard concrete gets as it cools — keep molds locked until the slab is strong and safe from heat cracks.",
    ttsLineHinglish:
      "Jaise hi tower upar jaata hai, geele concrete ke andar lage chhote taar — yaani maturity sensors, jo strength aur garmi naapte hain — shuttering tab tak locked rakhte hain jab tak slab pakki na ho.",
    signalFlow: {
      caught: "Glowing Slab Strength Wires",
      checked: "Strength & Heat Limit Checked",
      updated: "Mold Removal Gated by Strength",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Strength Wires Live",
      activeLabel: "Strength Verified ✓",
      bannerOn: "Concrete strength verified before mold removal",
      bannerOff: "Strength monitoring",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Curing OK",
      activeLabel: "Strength OK ✓",
      bannerOn: "Floor 3 mold cleared",
      bannerOff: "Monitoring curing",
    },
    phoneScreen: {
      roleTitle: "Structural QA",
      appTitle: "Strength Wires",
      statusChip: "LIVE SENSORS",
      tone: "info",
      headline: "Slab Strength Checked Before Mold Removal",
      visualType: "SITE_CHECK",
      visualCaption: "Keeps molds on until concrete cools safely without cracks.",
      visualMetric: "38.4 MPa",
      rows: [
        { k: "Core Heat", v: "54.2°C Safe", tone: "ok" },
        { k: "Floor 3", v: "Cleared ✓", tone: "ok" },
        { k: "Floor 4", v: "Curing", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Site QA",
      title: "Strength",
      bigMetric: "38.4 MPa",
      subMetric: "54.2°C Safe",
      tone: "info",
      ringPct: 46,
    },
    desktopScreen: {
      roleTitle: "Engineer",
      windowTitle: "Pour & Curing Gate",
      routeBadge: "/quality/pour-cards",
      statusChip: "GATED",
      tone: "info",
      headline: "Strength Sensors Stop Early Mold Removal Across Rising Floors",
      barLabel: "Tower Rise",
      barPct: 46,
      barValueText: "G–L4",
      rows: [
        { k: "Method", v: "ASTM C1074", tone: "ok" },
        { k: "Peak Heat", v: "54.2°C", tone: "ok" },
        { k: "Mold Lock", v: "Active", tone: "ok" },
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
    stageBadge: "Stage 4 • Wind Crane Stop",
    levelLabel: "Crane TC-01",
    tone: "hold",
    primaryDevice: "WATCH",
    narratorLine:
      "Strong gusts hit 16.4 meters per second — past the safe crane limit under IS 875, India's wind-safety code. Quadillar pauses lifting automatically and logs weather delay proof so the crew stays safe and claims stay honest.",
    ttsLineEn:
      "Strong gusts hit 16.4 meters per second — past the safe crane limit under IS 875, India's wind-safety code. Quadillar pauses lifting automatically and logs weather delay proof so the crew stays safe and claims stay honest.",
    ttsLineHinglish:
      "Tez hawa 16.4 meters per second paar karti hai, jo safe crane limit se upar hai. Quadillar crane ka kaam turant rokta hai aur weather delay ka pakka proof likhta hai.",
    signalFlow: {
      caught: "Wind Gust 16.4 m/s (>15 Limit)",
      checked: "Crane Lift Lock + Billing Freeze",
      updated: "Crane Paused • Delay Proof Saved",
    },
    phoneAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Wind Lock Active",
      activeLabel: "Crane Locked ✓",
      bannerOn: "Crane paused for high wind",
      bannerOff: "Wind safe",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Crane Paused",
      activeLabel: "Wind Locked",
      bannerOn: "Wind lock → Crane paused & billing frozen",
      bannerOff: "Wind safe",
    },
    phoneScreen: {
      roleTitle: "Safety Lead",
      appTitle: "Crane Permit",
      statusChip: "PAUSED",
      tone: "hold",
      headline: "Crane TC-01 Paused at 16.4 m/s",
      visualType: "SITE_CHECK",
      visualCaption: "Stops heavy lifts until gusts drop back into the safe zone.",
      visualMetric: "16.4 m/s",
      rows: [
        { k: "Permit", v: "Suspended", tone: "hold" },
        { k: "Delay Log", v: "Saved", tone: "warn" },
        { k: "Billing", v: "Frozen", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "Safety",
      title: "Wind Stop",
      bigMetric: "16.4 m/s",
      subMetric: "Crane Locked",
      tone: "hold",
      ringPct: 60,
    },
    desktopScreen: {
      roleTitle: "Safety Desk",
      windowTitle: "Crane Wind Lock",
      routeBadge: "/safety/ptw",
      statusChip: "LOCKED",
      tone: "hold",
      headline: "High Wind Paused Crane Lifting and Saved Weather Delay Proof",
      barLabel: "Safety Lock",
      barPct: 60,
      barValueText: "Wind Lock",
      rows: [
        { k: "Gust", v: "16.4 m/s", tone: "hold" },
        { k: "Crane", v: "Paused", tone: "hold" },
        { k: "Proof", v: "Signed", tone: "ok" },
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
    stageBadge: "Stage 5 • Gate Steel Check",
    levelLabel: "North Gate",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "At the North Gate scale, steel truck WB-0608 is 560 kilograms light. Under CPWD Clause 42 — a government rule that fines short steel deliveries — a Hindi voice note posts a 72,800 rupee deduction straight onto the bill.",
    ttsLineEn:
      "At the North Gate scale, steel truck WB-0608 is 560 kilograms light. Under CPWD Clause 42 — a government rule that fines short steel deliveries — a Hindi voice note posts a 72,800 rupee deduction straight onto the bill.",
    ttsLineHinglish:
      "North Gate ke kaante par steel truck mein 560 kilo kam wazan aata hai. Short steel fine rule ke tahat Hindi voice note se 72,800 rupaye ki katoti seedha bill par lag jaati hai.",
    signalFlow: {
      caught: "Scale Slip (-560 kg) + Hindi Note",
      checked: "Short-Delivery Fine Rule Fired",
      updated: "₹72,800 Deduction Posted to Bill",
    },
    phoneAction: {
      kind: "FLAG_GATE",
      idleLabel: "Fine Posted",
      activeLabel: "₹72,800 Deducted ✓",
      bannerOn: "₹72,800 short-steel deduction posted",
      bannerOff: "Gate clear",
    },
    watchAction: {
      kind: "FLAG_GATE",
      idleLabel: "₹72.8K Saved",
      activeLabel: "Fine Active",
      bannerOn: "Steel shortage logged",
      bannerOff: "Gate clear",
    },
    phoneScreen: {
      roleTitle: "Gate Lead",
      appTitle: "Scale & Steel",
      statusChip: "SHORT -2.84%",
      tone: "warn",
      headline: "Truck WB-0608 Short 560 kg Steel",
      visualType: "GATE_SLIP",
      visualCaption: "Scale weight checked against delivery slip and steel bar list.",
      visualMetric: "-560 kg",
      rows: [
        { k: "Truck", v: "WB-0608", tone: "neutral" },
        { k: "Gap", v: "-2.84%", tone: "hold" },
        { k: "Deduction", v: "-₹72,800", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Finance",
      title: "Steel Gap",
      bigMetric: "-₹72.8K",
      subMetric: "WB-0608 Short",
      tone: "warn",
      ringPct: 74,
    },
    desktopScreen: {
      roleTitle: "Cost Lead",
      windowTitle: "Gate Steel Audit",
      routeBadge: "/materials/reconciliation",
      statusChip: "DEDUCTED",
      tone: "warn",
      headline: "North Gate Scale Caught 560 kg Short Steel and Deducted ₹72,800",
      barLabel: "Material Check",
      barPct: 74,
      barValueText: "₹72.8K Saved",
      rows: [
        { k: "Scale", v: "19.14t", tone: "warn" },
        { k: "Rule", v: "Clause 42", tone: "hold" },
        { k: "Bill", v: "-₹72,800", tone: "ok" },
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
    stageBadge: "Stage 6 • X-Ray Freeze & AI",
    levelLabel: "Floor 5 Cutaway",
    tone: "hold",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Inside Floor 5, the X-ray view highlights honeycomb pockets in Girder C-3 and a weak lab test on Core Wall B-2. The server freezes payment — HTTP 423, a hard lock code — holding 2.45 lakh rupees so even the owner cannot pay early. SEOR maker-checker sign-off clears hold once the independent engineer and lab proof verify the repair.",
    ttsLineEn:
      "Inside Floor 5, the X-ray view highlights honeycomb pockets in Girder C-3 and a weak lab test on Core Wall B-2. The server freezes payment — HTTP 423, a hard lock code — holding 2.45 lakh rupees so even the owner cannot pay early. SEOR maker-checker sign-off clears hold once the independent engineer and lab proof verify the repair.",
    ttsLineHinglish:
      "Floor 5 ke X-ray view mein Girder C-3 ke gaddhe aur Core Wall B-2 ka weak test dikhta hai. Server payment freeze karta hai — yaani hard lock — aur 2.45 lakh rupaye roke rakhta hai. SEOR maker-checker sign-off clears hold jab lab proof ke saath engineer repair verify kare.",
    signalFlow: {
      caught: "Floor 5 Beam Gaps + Weak Lab Cube",
      checked: "Server Payment Lock • Owner Cannot Bypass",
      updated: "Quadmax Brief → Engineer + Lab Sign-Off",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Lab + Engineer OK",
      activeLabel: "Cleared ✓",
      bannerOn: "Lab & engineer proof cleared Floor 5 hold",
      bannerOff: "Hold active",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Payment Lock",
      activeLabel: "Cleared ✓",
      bannerOn: "Sign-off recorded",
      bannerOff: "Hold active",
    },
    quadmaxSpotlight: {
      ownerQuestion: "Why is Bill 06 frozen, and what stops us from paying?",
      quadmaxReply:
        "Bill 06 (₹3.42 Cr) is locked by ₹2.45L in Floor 5 repair holds plus ₹72,800 in short steel. Total ₹3,17,800 stays frozen until lab proof and second-engineer sign-off pass.",
      bullets: [
        { label: "Floor 5 Lock", value: "₹2.45L Held", tone: "hold" },
        { label: "Steel Fine", value: "-₹72,800", tone: "warn" },
        { label: "Unlock Need", value: "Lab + SEOR", tone: "ok" },
      ],
    },
    phoneScreen: {
      roleTitle: "Chief Eng",
      appTitle: "Safety Lock",
      statusChip: "LOCKED",
      tone: "hold",
      headline: "₹2.45L Held — Lab Proof Needed",
      visualType: "DRONE_SCAN",
      visualCaption: "X-ray view stays red until repair and lab test are verified.",
      visualMetric: "₹2.45L HELD",
      rows: [
        { k: "Girder C-3", v: "₹1.45L Hold", tone: "hold" },
        { k: "Core B-2", v: "37.56 MPa", tone: "hold" },
        { k: "Bypass", v: "Blocked", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner Brief",
      title: "Lock Code",
      bigMetric: "₹3.18L",
      subMetric: "Protected",
      tone: "hold",
      ringPct: 86,
    },
    desktopScreen: {
      roleTitle: "War Room",
      windowTitle: "Freeze & Quadmax AI",
      routeBadge: "/executive/war-room",
      statusChip: "FROZEN",
      tone: "hold",
      headline: "Floor 5 Repair Holds + Steel Fine Freeze Bill 06 Until Verified",
      barLabel: "Payment Guard",
      barPct: 86,
      barValueText: "₹3.18L Saved",
      rows: [
        { k: "Repairs", v: "₹2,45,000", tone: "hold" },
        { k: "Steel Fine", v: "₹72,800", tone: "warn" },
        { k: "Release", v: "Lab + SEOR", tone: "ok" },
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
    stageBadge: "Stage 7 • Approve & Audit Pack",
    levelLabel: "Handover Done",
    tone: "ok",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Once the lab test clears Floor 5, the freeze lifts. Finance approves Bill 06, exports to Tally — India's standard accounting software — and seals every check into a court-ready BSA Section 63 digital audit folder.",
    ttsLineEn:
      "Once the lab test clears Floor 5, the freeze lifts. Finance approves Bill 06, exports to Tally — India's standard accounting software — and seals every check into a court-ready BSA Section 63 digital audit folder.",
    ttsLineHinglish:
      "Lab test clear hote hi freeze hat jaata hai. Finance Bill 06 approve karta hai, Tally accounting software mein export hota hai, aur poori file court-ready BSA Sec. 63 ZIP closeout pack mein seal ho jaati hai.",
    signalFlow: {
      caught: "Lab Proof Approved → Freeze Lifted",
      checked: "Bill 06 Certified • Books Balanced",
      updated: "Audit Folder Sealed for Handover",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Folder Sealed",
      activeLabel: "Sealed ✓",
      bannerOn: "Audit folder sealed for handover",
      bannerOff: "Archive ready",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Bill Certified",
      activeLabel: "Certified ✓",
      bannerOn: "Bill 06 certified",
      bannerOff: "Archive ready",
    },
    phoneScreen: {
      roleTitle: "Owner",
      appTitle: "Audit Vault",
      statusChip: "SEALED ✓",
      tone: "ok",
      headline: "Bill 06 Approved & Audit Pack Ready",
      visualType: "SITE_CHECK",
      visualCaption: "Bill, test logs, and accounting export sealed together.",
      visualMetric: "0 HOLDS",
      rows: [
        { k: "Bill 06", v: "Approved ✓", tone: "ok" },
        { k: "Accounts", v: "Balanced ₹0", tone: "ok" },
        { k: "Archive", v: "6 Files", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner",
      title: "Handover",
      bigMetric: "CERTIFIED",
      subMetric: "Audit Sealed",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Audit Vault",
      windowTitle: "Handover & Export",
      routeBadge: "/closeout/audit-vault",
      statusChip: "CLOSEOUT SEALED",
      tone: "ok",
      headline: "Bill 06 Approved, Accounts Balanced & Audit Folder Sealed",
      barLabel: "Handover Complete",
      barPct: 100,
      barValueText: "Sealed",
      rows: [
        { k: "Budget", v: "₹128.4 Cr", tone: "ok" },
        { k: "Pack", v: "BSA-63 ZIP Ready", tone: "ok" },
        { k: "Open Holds", v: "0 Active", tone: "ok" },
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
      en: "Basement leak gasket shifted 18 millimeters. Pause concrete pouring until re-sealed and tested.",
      hi: "बेसमेंट की वाटर-सील 18 मिलीमीटर खिसक गई है। मरम्मत और टेस्ट होने तक ढलाई रोकें।",
      hinglish:
        "Basement ki rubber water-seal 18 millimeter shift ho gayi hai. Dhalaai roko aur repair test karo.",
    },
    afterImpactNarration:
      "Quadillar saved the offline note, paused basement pouring, and required a sound test and engineer sign-off.",
    impactSummary: "Basement Pour Paused • Re-Seal + Test Needed",
  },
  "stage-05-steel": {
    ingressNumber: 2,
    defaultLang: "hi",
    speakerTitle: "Gate Lead • North Gate",
    samples: {
      en: "Steel truck WB-0608 is 560 kilograms light. Deduct 72,800 rupees on Bill 06.",
      hi: "स्टील ट्रक WB-0608 में 560 किलो कम वज़न है। बिल 06 से 72,800 रुपये काटें।",
      hinglish:
        "Steel truck WB-0608 mein 560 kilo kam wazan hai. Bill 06 se 72,800 rupaye kaato.",
    },
    afterImpactNarration:
      "North Gate scale alert saved and 72,800 rupees deducted on Bill 06.",
    impactSummary: "Scale Flagged • -₹72,800 on Bill 06",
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
    "Khudai shuru hone se pehle hi Quadillar approved naksha, ₹128.4 Cr budget — yaani BOQ, maal ki pakki list — aur mitti ki taqat ka test lock karta hai, taaki bina permission extra bill na bane.",
  "stage-02-b1-voice":
    "Basement mein bina signal ke engineer ko shifted rubber water-seal — leak rokne wali patti — dikhti hai aur woh Hinglish note bolte hain. Offline app dhalaai rok deti hai.",
  "stage-03-curing":
    "Jaise hi tower upar jaata hai, geele concrete ke andar lage maturity sensors strength aur garmi naapte hain, taaki safe strength se pehle mold na khule.",
  "stage-04-wind":
    "Tez hawa 16.4 m/s paar karti hai! Safe crane limit par Quadillar lifting rokta hai aur weather delay ka proof likhta hai.",
  "stage-05-steel":
    "North Gate ke kaante par steel truck mein 560 kilo kam wazan aata hai. Short-steel fine rule se ₹72,800 ki katoti bill par lag jaati hai.",
  "stage-06-l5-hold":
    "Floor 5 ke X-ray view mein beam gaps aur weak test par server payment freeze karta hai. SEOR maker-checker sign-off clears hold jab lab proof ke saath engineer repair verify kare.",
  "stage-07-closeout":
    "Lab test clear hote hi freeze hat jaata hai. Finance Bill 06 approve karta hai, Tally mein export hota hai, aur BSA Sec. 63 ZIP closeout pack seal ho jaata hai.",
};

export const HINGLISH_EXTRA_LINES = {
  "b1-after":
    "Quadillar ne offline note save kiya, basement dhalaai roki, aur sound test plus engineer sign-off zaroori kiya.",
  "gate-after":
    "North Gate scale alert save hua aur Bill 06 par ₹72,800 ki katoti lag gayi.",
  "quadmax-q":
    "Quadmax, Bill 06 kyun frozen hai aur kitna paisa bacha hai?",
  "quadmax-a":
    "Bill 06 (₹3.42 Cr) server lock se frozen hai: Floor 5 repair ke ₹2.45L aur steel fine ke ₹72,800. Kul ₹3,17,800 surakshit hain jab tak lab aur engineer clear na karein.",
};

export const TTS_EXTRA_LINES_EN = {
  "b1-after":
    "Quadillar saved the offline note, paused basement pouring, and required a sound test and engineer sign-off.",
  "gate-after":
    "North Gate scale alert saved and 72,800 rupees deducted on Bill 06.",
  "quadmax-q": "Why is Bill 06 frozen, and what stops us from paying?",
  "quadmax-a":
    "Bill 06 is locked by 2.45 lakh rupees in Floor 5 repair holds plus 72,800 rupees in short steel. Total 3,17,800 rupees stay protected until lab and engineer sign-off.",
};

export const TTS_EXTRA_LINES_HINGLISH = {
  "b1-after":
    "Quadillar ne offline note save kiya, basement dhalaai roki, aur sound test plus engineer sign-off zaroori kiya.",
  "gate-after":
    "North Gate scale alert save hua aur Bill 06 par 72,800 rupaye ki katoti lag gayi.",
  "quadmax-q": "Quadmax, Bill 06 kyun frozen hai aur kitna paisa bacha hai?",
  "quadmax-a":
    "Bill 06 server lock se frozen hai: Floor 5 repair ke 2.45 lakh aur steel fine ke 72,800 rupaye. Kul 3,17,800 rupaye surakshit hain jab tak lab aur engineer clear na karein.",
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
