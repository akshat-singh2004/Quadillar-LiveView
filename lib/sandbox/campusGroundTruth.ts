/**
 * Quadillar LiveView — Canonical QCT-HQ-01 4-Tower Campus Ground-Truth Registry
 * Single source of truth shared between the 7-stage 3D walkthrough and all sandbox
 * modules (/sandbox, /sandbox/workspace, /quality/ncr, /materials/reconciliation,
 * /safety/ptw, /site/*, /executive/war-room, /console, /closeout).
 */
export const QCT_HQ_CAMPUS_TRUTH = {
  projectId: "QCT-HQ-01",
  projectName: "Quadillar ConTech Headquarters",
  campusTopology: "4-Tower Diamond Campus (Towers N/W/E/S) + 2B Underground Tunnels & Skybridges",
  towers: ["Tower N", "Tower W", "Tower E", "Tower S"] as const,
  contractValueCr: 128.4,
  contractValueInr: 1284000000,
  stage1Geotech: {
    pitDepthM: 7.2,
    soilBearingKpa: 340,
    standard: "IS 6403",
  },
  stage2WestB1Tunnel: {
    ncrNo: "NCR-HQ-2026-003",
    zone: "West B1 Link Tunnel • Grid A-1 (-5.00m RL)",
    gasketShiftMm: 18,
    upvKmPerSec: 4.42,
    withholdingInr: 0,
  },
  stage3CuringAndFleet: {
    curingSensorCount: 16,
    curingStandard: "ASTM C1074",
    peakCoreTempC: 54.2,
    activeWorkers: 36,
    alimakHoists: 4,
    tradeCount: 6,
  },
  stage4DualCraneWind: {
    cranes: ["TC-01", "TC-02"] as const,
    gustMs: 16.4,
    limitMs: 15.0,
    standard: "IS 875",
    ptwNo: "PTW-HQ-2026-014",
  },
  stage5NorthGateSteel: {
    ticketNo: "WB-HQ-2026-0608",
    shortCode: "WB-0608",
    vehicleNo: "UP32KQ7742",
    challanKg: 19700,
    measuredNetKg: 19140,
    shortageKg: 560,
    variancePct: -2.84,
    clause42RecoveryInr: 72800,
  },
  stage6TowerNFloor5: {
    elevationRl: "+18.60m RL",
    grossRaBill06Inr: 34200000,
    girderC3: {
      ncrNo: "NCR-HQ-2026-001",
      pourCardNo: "PC-HQ-2026-021",
      element: "Tower N • Level 5 Cantilever Transfer Girder • Grid C-3 (M50)",
      honeycombDimensions: "380mm x 140mm",
      withholdingInr: 145000,
      upvKmPerSec: 4.56,
    },
    coreB2: {
      ncrNo: "NCR-HQ-2026-002",
      pourCardNo: "PC-HQ-2026-022",
      element: "Tower N • Core Shear Wall • Grid B-2 (+14.40m to +18.60m RL, M40)",
      cubeMeanMpa: 37.56,
      designMpa: 40,
      upvKmPerSec: 3.28,
      withholdingInr: 100000,
    },
    openNcrLienInr: 245000,
    totalBill06HoldInr: 317800, // 245,000 NCR holds + 72,800 Clause 42 steel recovery
    netFrozenInr: 33882200,     // 3,42,00,000 - 3,17,800
    netCertifiedInr: 34127200,  // 3,42,00,000 - 72,800 (after SEOR + NABL clears Floor 5 holds)
  },
  stage7Closeout: {
    bsa63PackFiles: 6,
    tallyNetVarianceInr: 0,
    openHoldsAtHandover: 0,
  },
} as const;
