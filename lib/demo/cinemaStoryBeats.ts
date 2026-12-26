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
  { index: 0, tFocus: 0.01, tEnd: 0.14, title: "1. Excavation", shortCode: "01", subtitle: "Pit & ramp exit" },
  { index: 1, tFocus: 0.145, tEnd: 0.29, title: "2. Tunnels", shortCode: "02", subtitle: "Cranes & voice" },
  { index: 2, tFocus: 0.295, tEnd: 0.43, title: "3. 4 Towers", shortCode: "03", subtitle: "Pour & curing" },
  { index: 3, tFocus: 0.435, tEnd: 0.57, title: "4. Dual Cranes", shortCode: "04", subtitle: "Wind stop" },
  { index: 4, tFocus: 0.575, tEnd: 0.72, title: "5. North Gate", shortCode: "05", subtitle: "Scale & RFID" },
  { index: 5, tFocus: 0.725, tEnd: 0.86, title: "6. X-Ray Hold", shortCode: "06", subtitle: "Freeze & SEOR" },
  { index: 6, tFocus: 0.865, tEnd: 1.0, title: "7. Campus", shortCode: "07", subtitle: "Park & audit" },
];

export const CINEMA_STORY_BEATS: StoryDialogueBeat[] = [
  {
    id: "stage-01-baseline",
    chapterIndex: 0,
    tStart: 0.0,
    tEnd: 0.14,
    stageBadge: "Stage 1 • Open Pit, Ramp Exit & Soil Lock",
    levelLabel: "Pit -7.2m",
    tone: "info",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Building a four-tower headquarters with underground tunnels and skybridges starts with hydraulic excavators scooping layered soil into dump trucks, then climbing an earthen ramp out through the North Gate once digging finishes. Before foundation pouring starts, Quadillar locks the drawings, the 128.4 crore rupee budget — called the BOQ, or shopping list of materials — and soil-bearing checks — IS 6403, the Indian ground-safety rule — so surprise extras cannot sneak in.",
    ttsLineEn:
      "Building a four-tower headquarters with underground tunnels and skybridges starts with hydraulic excavators scooping layered soil into dump trucks, then climbing an earthen ramp out through the North Gate once digging finishes. Before foundation pouring starts, Quadillar locks the drawings, the 128.4 crore rupee budget — called the BOQ, or shopping list of materials — and soil-bearing checks — IS 6403, the Indian ground-safety rule — so surprise extras cannot sneak in.",
    ttsLineHinglish:
      "Chaar towers, underground tunnels aur skybridges wale headquarters ki shuruaat hydraulic excavators aur dump trucks ki khudai se hoti hai, jo kaam poora hone par earthen ramp se chadh kar North Gate se bahar nikalte hain. Neev se pehle hi Quadillar naksha, 128.4 crore rupaye ka budget — yaani BOQ, maal ki pakki list — aur mitti ki taqat ka test — IS 6403 — lock kar deta hai, taaki bina permission extra bill na bane.",
    signalFlow: {
      caught: "Excavators + Ramp Exit + ₹128.4 Cr Budget",
      checked: "4-Tower Diamond Baseline & Soil Probes Sealed",
      updated: "Pit Cleared • Extra-Bill Guard Armed",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Campus Sealed",
      activeLabel: "Campus Sealed ✓",
      bannerOn: "4-tower plans & ₹128.4 Cr budget locked",
      bannerOff: "Baseline active",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Baseline OK",
      activeLabel: "Baseline OK ✓",
      bannerOn: "Campus baseline verified",
      bannerOff: "Baseline active",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Campus Baseline",
      statusChip: "SEALED",
      tone: "info",
      headline: "4-Tower Pit -7.2m & Soil Bearing Cleared",
      visualType: "SITE_CHECK",
      visualCaption: "Excavators clear pit & exit ramp while 4 probes verify ground strength.",
      visualMetric: "SOIL PASS",
      rows: [
        { k: "Budget Lock", v: "₹128.4 Cr", tone: "ok" },
        { k: "Soil Test", v: "340 kPa OK", tone: "ok" },
        { k: "Campus Plan", v: "4 Towers", tone: "neutral" },
      ],
    },
    watchScreen: {
      roleTitle: "Executive",
      title: "4-Tower Plan",
      bigMetric: "SEALED",
      subMetric: "₹128.4 Cr Locked",
      tone: "info",
      ringPct: 16,
    },
    desktopScreen: {
      roleTitle: "Project Director",
      windowTitle: "4-Tower Plan & Soil Lock",
      routeBadge: "/projects",
      statusChip: "LOCKED",
      tone: "info",
      headline: "4-Tower Plans, ₹128.4 Cr Budget & Soil Probes Sealed Before Pour",
      barLabel: "Campus Baseline",
      barPct: 16,
      barValueText: "Ready",
      rows: [
        { k: "Budget", v: "₹128.4 Cr", tone: "ok" },
        { k: "Soil Rule", v: "IS 6403 OK", tone: "ok" },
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
    stageBadge: "Stage 2 • Crane Assembly & Tunnel Voice Hold",
    levelLabel: "West Tunnel B1",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "As flatbed trucks deliver crane segments and a mobile truck crane assembles our tower cranes, four underground utility tunnels link all four towers below the site with zero mobile signal. Our white-helmet site engineer stands beside a shifted rubber water-seal — a gasket that stops groundwater leaks — and raises his smartphone to record an offline Hinglish note, pausing West tunnel concrete until re-welded and sound-tested.",
    ttsLineEn:
      "As flatbed trucks deliver crane segments and a mobile truck crane assembles our tower cranes, four underground utility tunnels link all four towers below the site with zero mobile signal. Our white-helmet site engineer stands beside a shifted rubber water-seal — a gasket that stops groundwater leaks — and raises his smartphone to record an offline Hinglish note, pausing West tunnel concrete until re-welded and sound-tested.",
    ttsLineHinglish:
      "Flatbed trucks crane ke hisse laate hain aur mobile crane tower cranes assemble karti hai, jabki neeche chaar underground tunnels sabhi towers ko jodti hain jahan mobile signal bilkul nahi hota. White helmet site engineer West tunnel mein khisakti hui rubber water-seal — yaani leak rokne wali patti — ke paas khade ho kar smartphone utha kar Hinglish note record karte hain aur offline app dhalaai rok deti hai.",
    signalFlow: {
      caught: "Site Engineer Phone Note in West Tunnel",
      checked: "Tunnel Leak Ticket Opened • Pour Paused",
      updated: "Re-Welded + Sound Test → Engineer OK",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Offline Voice Queue",
      activeLabel: "Tunnel Hold Logged ✓",
      bannerOn: "West tunnel pour paused before concrete",
      bannerOff: "Tunnel monitoring active",
    },
    watchAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Tunnel Held",
      activeLabel: "Tunnel Hold Active",
      bannerOn: "Underground seal hold synced",
      bannerOff: "Tunnel cleared",
    },
    phoneScreen: {
      roleTitle: "Site Engineer",
      appTitle: "Offline Voice Note",
      statusChip: "OFFLINE SAVE",
      tone: "warn",
      headline: "West Tunnel Water-Seal Shifted 18mm",
      visualType: "VOICE_WAVE",
      visualCaption: "Recorded on site beside West B1 seal; pauses concrete automatically.",
      visualMetric: "18mm SHIFT",
      rows: [
        { k: "Tunnel", v: "West B1 Link", tone: "warn" },
        { k: "Pour Card", v: "Paused", tone: "hold" },
        { k: "Fix Check", v: "Re-Weld + Test", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Safety",
      title: "B1 Tunnel",
      bigMetric: "HELD",
      subMetric: "Seal Check",
      tone: "warn",
      ringPct: 30,
    },
    desktopScreen: {
      roleTitle: "QA Lead",
      windowTitle: "Underground Tunnel Hold",
      routeBadge: "/quality/ncr",
      statusChip: "PAUSED",
      tone: "warn",
      headline: "Offline Voice Note Paused Tunnel Pour Before Concrete Buried the Leak",
      barLabel: "Tunnel Leak Guard",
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
    stageBadge: "Stage 3 • 4 Towers Rising, Curing & Drone POV",
    levelLabel: "4 Towers Active",
    tone: "info",
    primaryDevice: "PHONE",
    narratorLine:
      "Transit mixers feed the concrete boom pump after entering the gate while exterior hoists and thirty-six workers with rebar tools raise all four towers in parallel. Tiny temperature wires inside wet slabs — called maturity sensors, which track how hard concrete gets as it cools — and our simulated drone view feed live progress from every tower so molds stay locked until concrete is strong and safe.",
    ttsLineEn:
      "Transit mixers feed the concrete boom pump after entering the gate while exterior hoists and thirty-six workers with rebar tools raise all four towers in parallel. Tiny temperature wires inside wet slabs — called maturity sensors, which track how hard concrete gets as it cools — and our simulated drone view feed live progress from every tower so molds stay locked until concrete is strong and safe.",
    ttsLineHinglish:
      "Transit mixers gate se aakar boom pump ko chalate hain aur hoists ke saath 36 workers rebar tools lekar chaaro towers ek saath upar le jaate hain. Geele concrete mein lage maturity sensors — jo strength aur garmi naapte hain — aur simulated drone view har tower se live update bhejte hain taaki safe strength se pehle shuttering na khule.",
    signalFlow: {
      caught: "Mixers + 16 Slab Wires + Simulated Drone POV",
      checked: "Multi-Tower Strength & Heat Checked",
      updated: "Mold Removal Gated Across All 4 Towers",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "16 Strength Wires",
      activeLabel: "Strength Verified ✓",
      bannerOn: "4-tower concrete strength verified before mold strip",
      bannerOff: "Strength monitoring",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Curing OK",
      activeLabel: "Strength OK ✓",
      bannerOn: "Multi-tower curing verified",
      bannerOff: "Monitoring curing",
    },
    phoneScreen: {
      roleTitle: "Structural QA",
      appTitle: "4-Tower Curing",
      statusChip: "16 SENSORS",
      tone: "info",
      headline: "Mixers, Hoists & Strength Wires Synced",
      visualType: "SITE_CHECK",
      visualCaption: "Keeps molds locked across all 4 towers until concrete cures safely.",
      visualMetric: "38.4 MPa",
      rows: [
        { k: "Core Heat", v: "54.2°C Safe", tone: "ok" },
        { k: "Active Crew", v: "36 Workers", tone: "ok" },
        { k: "Hoists", v: "4 Climbing", tone: "neutral" },
      ],
    },
    watchScreen: {
      roleTitle: "Site QA",
      title: "4-Tower Cure",
      bigMetric: "38.4 MPa",
      subMetric: "54.2°C Safe",
      tone: "info",
      ringPct: 46,
    },
    desktopScreen: {
      roleTitle: "Engineer",
      windowTitle: "Multi-Tower Pour & Curing",
      routeBadge: "/quality/pour-cards",
      statusChip: "GATED",
      tone: "info",
      headline: "16 Strength Wires Stop Early Mold Removal Across All 4 Rising Towers",
      barLabel: "4-Tower Rise",
      barPct: 46,
      barValueText: "N • W • E • S",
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
    stageBadge: "Stage 4 • Dual-Crane Wind Stop",
    levelLabel: "TC-01 & TC-02",
    tone: "hold",
    primaryDevice: "WATCH",
    narratorLine:
      "Strong gusts sweep across both lattice tower cranes at 16.4 meters per second — past the safe lift limit under IS 875, India's wind-safety code. Quadillar locks both crane permits automatically, pauses heavy steel hoisting, and logs signed weather delay proof while the drone view confirms the suspended lifts so crews stay safe and delay claims stay honest.",
    ttsLineEn:
      "Strong gusts sweep across both lattice tower cranes at 16.4 meters per second — past the safe lift limit under IS 875, India's wind-safety code. Quadillar locks both crane permits automatically, pauses heavy steel hoisting, and logs signed weather delay proof while the drone view confirms the suspended lifts so crews stay safe and delay claims stay honest.",
    ttsLineHinglish:
      "Tez hawa dono lattice tower cranes par 16.4 meters per second paar karti hai, jo IS 875 safe wind limit se upar hai. Quadillar dono cranes ka permit lock karta hai, bhaari steel lifting rokta hai, aur signed weather delay proof likhta hai.",
    signalFlow: {
      caught: "Wind Gust 16.4 m/s Across TC-01 & TC-02",
      checked: "Dual-Crane Lift Lock + Billing Freeze",
      updated: "Both Cranes Paused • Delay Proof Saved",
    },
    phoneAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Dual Wind Lock",
      activeLabel: "2 Cranes Locked ✓",
      bannerOn: "TC-01 & TC-02 paused for high wind",
      bannerOff: "Wind safe",
    },
    watchAction: {
      kind: "TOGGLE_CRANE_LOCK",
      idleLabel: "Cranes Paused",
      activeLabel: "Wind Locked",
      bannerOn: "Wind lock → Dual cranes paused & billing frozen",
      bannerOff: "Wind safe",
    },
    phoneScreen: {
      roleTitle: "Safety Lead",
      appTitle: "Dual Crane PTW",
      statusChip: "PAUSED",
      tone: "hold",
      headline: "TC-01 & TC-02 Locked at 16.4 m/s",
      visualType: "SITE_CHECK",
      visualCaption: "Stops heavy rebar lifts on both cranes until gusts drop below 15 m/s.",
      visualMetric: "16.4 m/s",
      rows: [
        { k: "Cranes", v: "2 Suspended", tone: "hold" },
        { k: "Delay Log", v: "Signed", tone: "warn" },
        { k: "Billing", v: "Frozen", tone: "hold" },
      ],
    },
    watchScreen: {
      roleTitle: "Safety",
      title: "2-Crane Stop",
      bigMetric: "16.4 m/s",
      subMetric: "Both Locked",
      tone: "hold",
      ringPct: 60,
    },
    desktopScreen: {
      roleTitle: "Safety Desk",
      windowTitle: "Dual-Crane Wind Lock",
      routeBadge: "/safety/ptw",
      statusChip: "LOCKED",
      tone: "hold",
      headline: "High Wind Paused Both Tower Cranes and Sealed Weather Delay Proof",
      barLabel: "Safety Interlock",
      barPct: 60,
      barValueText: "2 Cranes Locked",
      rows: [
        { k: "Gust", v: "16.4 m/s", tone: "hold" },
        { k: "Cranes", v: "TC-01 & TC-02", tone: "hold" },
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
    stageBadge: "Stage 5 • North Gate Scale, Barrier & RFID",
    levelLabel: "North Gate",
    tone: "warn",
    primaryDevice: "PHONE",
    narratorLine:
      "Steel carrier WB-0608 rolls into the North Gate weighbridge scale and RFID helmet checkpoint weighing 560 kilograms light against our structural bar list. The gate barrier locks red as our site engineer stands beside the truck raising his phone to stream a Hindi alert under CPWD Clause 42 — a government rule that fines short steel deliveries — deducting 72,800 rupees from Bill 06.",
    ttsLineEn:
      "Steel carrier WB-0608 rolls into the North Gate weighbridge scale and RFID helmet checkpoint weighing 560 kilograms light against our structural bar list. The gate barrier locks red as our site engineer stands beside the truck raising his phone to stream a Hindi alert under CPWD Clause 42 — a government rule that fines short steel deliveries — deducting 72,800 rupees from Bill 06.",
    ttsLineHinglish:
      "Steel truck WB-0608 North Gate ke kaante aur RFID helmet gate par 560 kilo kam wazan ke saath aata hai. Gate barrier red lock hota hai aur site engineer truck ke paas khade ho kar phone se CPWD Clause 42 ke tahat Hindi alert bhejte hain, jisse Bill 06 se 72,800 rupaye kat jaate hain.",
    signalFlow: {
      caught: "WB-0608 Scale (-560 kg) + Engineer Phone Note",
      checked: "Gate Barrier Locked • Clause 42 Fired",
      updated: "₹72,800 Deduction Posted to Bill 06",
    },
    phoneAction: {
      kind: "FLAG_GATE",
      idleLabel: "Fine Posted",
      activeLabel: "₹72,800 Deducted ✓",
      bannerOn: "₹72,800 short-steel deduction posted from North Gate",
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
      appTitle: "Scale & RFID Gate",
      statusChip: "SHORT -2.84%",
      tone: "warn",
      headline: "Carrier WB-0608 Short 560 kg Steel",
      visualType: "GATE_SLIP",
      visualCaption: "Barrier locked red; engineer phone log & scale slip checked on gate.",
      visualMetric: "-560 kg",
      rows: [
        { k: "Carrier", v: "WB-0608", tone: "neutral" },
        { k: "Gap", v: "-2.84%", tone: "hold" },
        { k: "Deduction", v: "-₹72,800", tone: "warn" },
      ],
    },
    watchScreen: {
      roleTitle: "Finance",
      title: "Gate Scale",
      bigMetric: "-₹72.8K",
      subMetric: "WB-0608 Short",
      tone: "warn",
      ringPct: 74,
    },
    desktopScreen: {
      roleTitle: "Cost Lead",
      windowTitle: "North Gate Steel Audit",
      routeBadge: "/materials/reconciliation",
      statusChip: "DEDUCTED",
      tone: "warn",
      headline: "North Gate Scale Caught 560 kg Short Steel and Deducted ₹72,800",
      barLabel: "Gate Reconciliation",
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
    stageBadge: "Stage 6 • Skybridges, X-Ray Freeze & Drone POV",
    levelLabel: "Tower N Floor 5",
    tone: "hold",
    primaryDevice: "DESKTOP",
    narratorLine:
      "As elevated glass skybridges connect the four towers, our X-ray slice and drone gimbal view lock onto Floor 5 of the Flagship North Tower where the site engineer flags beam pockets in Girder C-3 and a weak lab test on Core Wall B-2. The server freezes payment — HTTP 423, a hard lock code — holding 2.45 lakh rupees so even the owner cannot pay early. SEOR maker-checker sign-off clears hold once the independent engineer and lab proof verify the repair.",
    ttsLineEn:
      "As elevated glass skybridges connect the four towers, our X-ray slice and drone gimbal view lock onto Floor 5 of the Flagship North Tower where the site engineer flags beam pockets in Girder C-3 and a weak lab test on Core Wall B-2. The server freezes payment — HTTP 423, a hard lock code — holding 2.45 lakh rupees so even the owner cannot pay early. SEOR maker-checker sign-off clears hold once the independent engineer and lab proof verify the repair.",
    ttsLineHinglish:
      "Jab glass skybridges chaaro towers ko jodti hain, hamara X-ray slice aur drone view Flagship North Tower ke Floor 5 mein Girder C-3 ke gaddhe aur Core Wall B-2 ka weak test pakadta hai jahan site engineer phone se hold lagate hain. Server payment freeze karta hai aur 2.45 lakh rupaye roke rakhta hai. SEOR maker-checker sign-off clears hold jab lab proof ke saath engineer repair verify kare.",
    signalFlow: {
      caught: "Engineer + Drone POV Flagged Girder C-3 & Core B-2",
      checked: "Server Payment Lock • Owner Cannot Bypass",
      updated: "Quadmax Brief → Engineer + Lab Sign-Off",
    },
    phoneAction: {
      kind: "TOGGLE_DEFECT_CLEAR",
      idleLabel: "Lab + Engineer OK",
      activeLabel: "Cleared ✓",
      bannerOn: "Lab & engineer proof cleared Flagship Floor 5 hold",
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
        "Bill 06 (₹3.42 Cr) is locked by ₹2.45L in Flagship North Floor 5 repair holds plus ₹72,800 in short steel from North Gate. Total ₹3,17,800 stays frozen until lab proof and second-engineer sign-off pass.",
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
      headline: "₹2.45L Held on Tower N — Lab Proof Needed",
      visualType: "DRONE_SCAN",
      visualCaption: "X-ray slice & Drone POV stay locked until lab core test passes.",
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
      headline: "Tower N Repair Holds + Steel Fine Freeze Bill 06 Until Verified",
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
    stageBadge: "Stage 7 • Clean Demob, Campus & Audit Pack",
    levelLabel: "Campus Complete",
    tone: "ok",
    primaryDevice: "DESKTOP",
    narratorLine:
      "Once lab proof clears Floor 5, the freeze lifts. Work crews, hoists, cranes, and hoarding pack away cleanly, revealing our completed four-tower campus, glass skybridges, and central park reflection pool. Finance approves Bill 06, exports clean books to Tally — India's standard accounting software — and seals every drawing, sensor check, and rupee into a court-ready BSA Section 63 digital audit folder.",
    ttsLineEn:
      "Once lab proof clears Floor 5, the freeze lifts. Work crews, hoists, cranes, and hoarding pack away cleanly, revealing our completed four-tower campus, glass skybridges, and central park reflection pool. Finance approves Bill 06, exports clean books to Tally — India's standard accounting software — and seals every drawing, sensor check, and rupee into a court-ready BSA Section 63 digital audit folder.",
    ttsLineHinglish:
      "Lab proof se Floor 5 clear hote hi freeze hat jaata hai. Workers, hoists, cranes aur hoarding hat kar hamara chaar-tower campus, glass skybridges aur central park taiyaar dikhta hai. Finance Bill 06 approve karta hai, Tally accounting software mein export hota hai, aur poori history BSA Sec. 63 ZIP closeout pack mein seal ho jaati hai.",
    signalFlow: {
      caught: "Site Cleared • 4 Towers + Skybridges + Park Ready",
      checked: "Bill 06 Certified • Tally Books Balanced",
      updated: "Court-Ready BSA-63 Audit Folder Sealed",
    },
    phoneAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Folder Sealed",
      activeLabel: "Sealed ✓",
      bannerOn: "4-tower campus audit folder sealed",
      bannerOff: "Archive ready",
    },
    watchAction: {
      kind: "DISPATCH_DRONE",
      idleLabel: "Bill Certified",
      activeLabel: "Certified ✓",
      bannerOn: "Campus Bill 06 certified",
      bannerOff: "Archive ready",
    },
    phoneScreen: {
      roleTitle: "Owner",
      appTitle: "Campus Vault",
      statusChip: "SEALED ✓",
      tone: "ok",
      headline: "4-Tower Campus Delivered & Audit Sealed",
      visualType: "SITE_CHECK",
      visualCaption: "All 4 towers, tunnels, skybridges, bills, and tests sealed together.",
      visualMetric: "0 HOLDS",
      rows: [
        { k: "Bill 06", v: "Approved ✓", tone: "ok" },
        { k: "Accounts", v: "Balanced ₹0", tone: "ok" },
        { k: "Archive", v: "6 Files", tone: "ok" },
      ],
    },
    watchScreen: {
      roleTitle: "Owner",
      title: "Campus Done",
      bigMetric: "CERTIFIED",
      subMetric: "Audit Sealed",
      tone: "ok",
      ringPct: 100,
    },
    desktopScreen: {
      roleTitle: "Audit Vault",
      windowTitle: "Campus Handover & Export",
      routeBadge: "/closeout/audit-vault",
      statusChip: "CLOSEOUT SEALED",
      tone: "ok",
      headline: "4-Tower Campus Handed Over, Accounts Balanced & Audit Folder Sealed",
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
    speakerTitle: "Site Engineer • West B1 Tunnel",
    samples: {
      en: "West tunnel leak gasket shifted 18 millimeters. Pause concrete pouring until re-welded and tested.",
      hi: "वेस्ट टनल की वाटर-सील 18 मिलीमीटर खिसक गई है। मरम्मत और टेस्ट होने तक ढलाई रोकें।",
      hinglish:
        "West tunnel ki rubber water-seal 18 millimeter shift ho gayi hai. Dhalaai roko aur repair test karo.",
    },
    afterImpactNarration:
      "Quadillar saved the offline note, paused West tunnel pouring, and required a sound test and engineer sign-off.",
    impactSummary: "West Tunnel Pour Paused • Re-Weld + Test Needed",
  },
  "stage-05-steel": {
    ingressNumber: 2,
    defaultLang: "hi",
    speakerTitle: "Site Engineer • North Gate",
    samples: {
      en: "Steel carrier WB-0608 is 560 kilograms light at North Gate. Deduct 72,800 rupees on Bill 06.",
      hi: "नॉर्थ गेट पर स्टील ट्रक WB-0608 में 560 किलो कम वज़न है। बिल 06 से 72,800 रुपये काटें।",
      hinglish:
        "North Gate par steel truck WB-0608 mein 560 kilo kam wazan hai. Bill 06 se 72,800 rupaye kaato.",
    },
    afterImpactNarration:
      "North Gate scale alert streamed to headquarters and 72,800 rupees were deducted on Bill 06.",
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
    "Chaar towers, underground tunnels aur skybridges wale headquarters ki shuruaat hydraulic excavators aur dump trucks se hoti hai, jo ramp se chadh kar North Gate se bahar nikalte hain. Neev se pehle Quadillar naksha, ₹128.4 Cr budget — yaani BOQ — aur soil test lock karta hai.",
  "stage-02-b1-voice":
    "Flatbed trucks crane ke hisse laate hain aur mobile crane tower cranes assemble karti hai. Neeche underground tunnels mein white-helmet site engineer shifted rubber water-seal ke paas smartphone se offline Hinglish note record karte hain aur dhalaai ruk jaati hai.",
  "stage-03-curing":
    "Transit mixers boom pump ko chalate hain aur hoists ke saath 36 workers rebar tools lekar chaaro towers upar le jaate hain. Maturity sensors aur simulated drone view har tower se live progress bhejte hain.",
  "stage-04-wind":
    "Tez hawa dono lattice tower cranes par 16.4 m/s paar karti hai! Safe wind limit par Quadillar dono cranes rokta hai aur signed weather delay proof likhta hai.",
  "stage-05-steel":
    "Steel truck WB-0608 North Gate ke kaante aur RFID helmet gate par 560 kilo kam wazan ke saath aata hai. Barrier red lock hota hai aur site engineer phone se alert bhej kar Bill 06 par ₹72,800 ki katoti lagate hain.",
  "stage-06-l5-hold":
    "Jab glass skybridges chaaro towers ko jodti hain, X-ray slice aur drone view Flagship North Floor 5 ke Girder C-3 aur Core B-2 par hold dikhate hain. Server payment freeze karta hai. SEOR maker-checker sign-off clears hold jab lab proof ke saath engineer repair verify kare.",
  "stage-07-closeout":
    "Lab proof se Floor 5 clear hote hi workers, hoists, cranes aur hoarding hat jaati hain aur chaar-tower campus, skybridges aur central park taiyaar dikhta hai. Finance Bill 06 approve karta hai, Tally mein export hota hai, aur BSA Sec. 63 ZIP closeout pack seal ho jaata hai.",
};

export const HINGLISH_EXTRA_LINES = {
  "b1-after":
    "Quadillar ne offline note save kiya, West tunnel dhalaai roki, aur sound test plus engineer sign-off zaroori kiya.",
  "gate-after":
    "North Gate scale alert HQ pahuncha aur Bill 06 par ₹72,800 ki katoti lag gayi.",
  "quadmax-q":
    "Quadmax, Bill 06 kyun frozen hai aur kitna paisa bacha hai?",
  "quadmax-a":
    "Bill 06 (₹3.42 Cr) server lock se frozen hai: Flagship North Floor 5 repair ke ₹2.45L aur North Gate steel fine ke ₹72,800. Kul ₹3,17,800 surakshit hain jab tak lab aur engineer clear na karein.",
};

export const TTS_EXTRA_LINES_EN = {
  "b1-after":
    "Quadillar saved the offline note, paused West tunnel pouring, and required a sound test and engineer sign-off.",
  "gate-after":
    "North Gate scale alert streamed to headquarters and 72,800 rupees were deducted on Bill 06.",
  "quadmax-q": "Why is Bill 06 frozen, and what stops us from paying?",
  "quadmax-a":
    "Bill 06 is locked by 2.45 lakh rupees in Flagship North Floor 5 repair holds plus 72,800 rupees in short steel from North Gate. Total 3,17,800 rupees stay protected until lab and engineer sign-off.",
};

export const TTS_EXTRA_LINES_HINGLISH = {
  "b1-after":
    "Quadillar ne offline note save kiya, West tunnel dhalaai roki, aur sound test plus engineer sign-off zaroori kiya.",
  "gate-after":
    "North Gate scale alert HQ pahuncha aur Bill 06 par 72,800 rupaye ki katoti lag gayi.",
  "quadmax-q": "Quadmax, Bill 06 kyun frozen hai aur kitna paisa bacha hai?",
  "quadmax-a":
    "Bill 06 server lock se frozen hai: Flagship North Floor 5 repair ke 2.45 lakh aur North Gate steel fine ke 72,800 rupaye. Kul 3,17,800 rupaye surakshit hain jab tak lab aur engineer clear na karein.",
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
