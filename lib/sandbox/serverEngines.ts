import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  computeDeterministicCpmAndEvm,
  type RawScheduleTask,
} from "@/lib/v2/deterministicCpmEngine";
import {
  computeClause42Reconciliation,
  type Clause42ItemInput,
} from "@/lib/v2/clause42EotEngine";
import {
  computeCpwdEscalation,
  computeIs1200MbAndRaBill,
  type Clause10CaItemInput,
  type Clause10CcInput,
  type MbLineInput,
} from "@/lib/v2/cpwdBillingEngine";
import { computeIs2502Bbs, type RawBbsItem } from "@/lib/v2/is2502BbsEngine";
import {
  canonicalizeJson,
  type ActiveLienItem,
  type LedgerEntryMetadata,
  type LedgerEntryType,
  type ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";
import { SANDBOX_PROJECT_META } from "@/lib/sandbox/referenceProject";
import {
  buildHardwareProbePayload,
  evaluateHardwareBridge,
  HARDWARE_PROBE_CATALOG,
  isValidHardwareProbeType,
} from "@/lib/domain/iotTelemetryBridge";
import {
  evaluateDynamicRippleCascade,
  type DynamicRippleCascadeResult,
} from "@/lib/v2/dynamicRippleOrchestrator";
import { evaluateCommercialDefenseGate } from "@/lib/v2/dossierBundleEngine";
import { buildInterlockContextFromCascade } from "@/lib/v2/liveInterlockBridge";
import {
  evaluateFieldSignalFusion,
  type FieldFusionSignal,
  type SubcontractScheduleTask,
} from "@/lib/v2/signalFusionEngine";

const GENESIS_HASH = "0".repeat(64);

export function isServerSandboxMode(): boolean {
  return process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
}

function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function buildChainedEntry(params: {
  seq: number;
  entryType: LedgerEntryType;
  recordedAt: string;
  prevChainSha256: string;
  payload: LedgerEntryMetadata["payload"];
  interlockSummary?: LedgerEntryMetadata["interlockSummary"];
}): LedgerEntryMetadata {
  const payloadSha256 = sha256Hex(JSON.stringify(canonicalizeJson(params.payload)));
  const chainSha256 = sha256Hex(
    `${params.prevChainSha256}|${params.seq}|${params.entryType}|${payloadSha256}|${params.recordedAt}`
  );
  return {
    entryId: `hq-ledger-seq-${String(params.seq).padStart(3, "0")}`,
    projectId: SANDBOX_PROJECT_META.projectId,
    seq: params.seq,
    entryType: params.entryType,
    recordedAt: params.recordedAt,
    recordedByActorId: "sandbox-director",
    recordedByRole: "SEOR",
    prevChainSha256: params.prevChainSha256,
    payloadSha256,
    chainSha256,
    payload: params.payload,
    interlockSummary: params.interlockSummary,
  };
}

export function buildSandboxCpmScheduleResponse() {
  const tasks: RawScheduleTask[] = [
    {
      id: "hq-wbs-01",
      code: "HQ-01",
      name: "Site Enabling, Geotech & 2B Secant Pile Shoring",
      durationDays: 45,
      predecessors: [],
      budgetInr: 112000000,
      actualCostInr: 109500000,
      percentComplete: 100,
      plannedProgressPct: 100,
    },
    {
      id: "hq-wbs-02",
      code: "HQ-02",
      name: "4-Tower Basement B2–B1 Raft, West B1 Link Tunnel & Retaining Wall",
      durationDays: 60,
      predecessors: [{ predId: "hq-wbs-01", type: "FS", lagDays: 0 }],
      budgetInr: 168000000,
      actualCostInr: 165200000,
      percentComplete: 100,
      plannedProgressPct: 100,
    },
    {
      id: "hq-wbs-03",
      code: "HQ-03",
      name: "Podium Transfer Deck & 3DCP R&D Bay Substructure",
      durationDays: 50,
      predecessors: [{ predId: "hq-wbs-02", type: "FS", lagDays: 0 }],
      budgetInr: 145000000,
      actualCostInr: 142800000,
      percentComplete: 100,
      plannedProgressPct: 100,
    },
    {
      id: "hq-wbs-04",
      code: "HQ-04",
      name: "Superstructure Core Shear Walls & Slabs (L1–L4)",
      durationDays: 65,
      predecessors: [{ predId: "hq-wbs-03", type: "FS", lagDays: 0 }],
      budgetInr: 215000000,
      actualCostInr: 211400000,
      percentComplete: 100,
      plannedProgressPct: 100,
    },
    {
      id: "hq-wbs-05",
      code: "HQ-05",
      name: "Level 5 Innovation Deck & Cantilever Transfer Slab (+18.60m RL)",
      durationDays: 40,
      predecessors: [{ predId: "hq-wbs-04", type: "FS", lagDays: 0 }],
      budgetInr: 184000000,
      actualCostInr: 121500000,
      percentComplete: 68,
      plannedProgressPct: 64,
    },
    {
      id: "hq-wbs-06",
      code: "HQ-06",
      name: "Upper Floors (L6–L8) & 3DCP Modular Shell Wing",
      durationDays: 75,
      predecessors: [{ predId: "hq-wbs-05", type: "FS", lagDays: 0 }],
      budgetInr: 192000000,
      actualCostInr: 0,
      percentComplete: 0,
      plannedProgressPct: 0,
    },
    {
      id: "hq-wbs-07",
      code: "HQ-07",
      name: "Unitized Curtain Wall Facade & Acoustic Glazing",
      durationDays: 65,
      predecessors: [{ predId: "hq-wbs-05", type: "SS", lagDays: 20 }],
      budgetInr: 148000000,
      actualCostInr: 0,
      percentComplete: 0,
      plannedProgressPct: 0,
    },
    {
      id: "hq-wbs-08",
      code: "HQ-08",
      name: "Digital Twin Operations Center MEP & Handover",
      durationDays: 55,
      predecessors: [
        { predId: "hq-wbs-06", type: "FS", lagDays: 0 },
        { predId: "hq-wbs-07", type: "FS", lagDays: 0 },
      ],
      budgetInr: 120000000,
      actualCostInr: 0,
      percentComplete: 0,
      plannedProgressPct: 0,
    },
  ];

  const computed = computeDeterministicCpmAndEvm(tasks, "LIVE_PROJECT_GATES", 246);
  return {
    ok: true,
    project: {
      project_id: SANDBOX_PROJECT_META.projectId,
      project_name: SANDBOX_PROJECT_META.name,
      scale_tier: SANDBOX_PROJECT_META.scaleTier,
      contract_value_inr: SANDBOX_PROJECT_META.contractValueInr,
    },
    viewerRole: "SANDBOX_DIRECTOR",
    ...computed,
  };
}

export const SANDBOX_HQ_MB_LINES: MbLineInput[] = [
  {
    boqCode: "QCT-STR-501",
    description: "M50 High-Strength RCC — Tower N Level 5 Cantilever Transfer Girder (Grid C-3)",
    unit: "cum",
    nos: 2,
    lengthM: 28,
    breadthM: 1.5,
    depthM: 2.0,
    deductionQty: 0,
    previousBilledQty: 0,
    rateInr: 16500,
  },
  {
    boqCode: "QCT-STR-502",
    description: "M40 Core Shear Wall Concrete — Tower N Grid B-2 (+18.60m RL)",
    unit: "cum",
    nos: 4,
    lengthM: 14,
    breadthM: 0.45,
    depthM: 4.0,
    deductionQty: 4.8,
    previousBilledQty: 0,
    rateInr: 13200,
  },
  {
    boqCode: "QCT-3DP-503",
    description: "3DCP R&D Wing Modular Structural Concrete Shell",
    unit: "sqm",
    nos: 1,
    lengthM: 42,
    breadthM: 12,
    depthM: 1,
    deductionQty: 24,
    previousBilledQty: 0,
    rateInr: 5200,
  },
];

export function buildSandboxProjectLedgerSnapshot(): ProjectLedgerSnapshot {
  const clause42Payload = computeClause42Reconciliation([
    {
      material: "OPC 53 Bulk Cement (WB-HQ-2026-0607)",
      category: "CEMENT",
      unit: "MT",
      theoreticalQty: 28.5,
      actualIssuedQty: 28.45,
      issueRateInr: 7200,
      permissibleVarPct: 3,
      penalMultiplier: 2,
    },
    {
      material: "Fe550D CRS TMT Steel (WB-HQ-2026-0608)",
      category: "REBAR_STEEL",
      unit: "MT",
      theoreticalQty: 19.7,
      actualIssuedQty: 19.14,
      issueRateInr: 65000,
      permissibleVarPct: 2,
      penalMultiplier: 2,
    },
  ]);

  const seq1 = buildChainedEntry({
    seq: 1,
    entryType: "CLAUSE42_AUDIT",
    recordedAt: "2026-12-10T09:30:00.000Z",
    prevChainSha256: GENESIS_HASH,
    payload: clause42Payload,
  });

  const activeLiens: ActiveLienItem[] = [
    {
      source: "NCR_ESCROW_GATE",
      holdId: "NCR-HQ-2026-001",
      reason: "Tower N Level 5 Cantilever Girder Grid C-3 soffit honeycombing (380mm x 140mm)",
      amountInr: 145000,
    },
    {
      source: "NCR_ESCROW_GATE",
      holdId: "NCR-HQ-2026-002",
      reason: "Tower N Core Shear Wall Grid B-2 M40 28-day cube fail (37.56 MPa) & UPV 3.28 km/s hold",
      amountInr: 100000,
    },
    {
      source: "CLAUSE42_LEDGER",
      holdId: "WB-HQ-2026-0608",
      reason: "Fe550D CRS TMT Steel -560 kg (-2.84%) shortage exceeding CPWD Clause 42 ±2% tolerance",
      amountInr: 72800,
    },
  ];
  const totalActiveLienInr = activeLiens.reduce((sum, item) => sum + item.amountInr, 0);

  const raBill06Payload = computeIs1200MbAndRaBill({
    raBillNumber: "RA-BILL-06",
    mbEntries: [
      {
        boqCode: "QCT-STR-401",
        description: "Superstructure Core & Slab Package (Levels 1–4 Certified)",
        unit: "cum",
        nos: 1,
        lengthM: 2200,
        breadthM: 1,
        depthM: 1,
        deductionQty: 0,
        previousBilledQty: 0,
        rateInr: 12000,
      },
      {
        boqCode: "QCT-STL-402",
        description: "Fe550D TMT Reinforcement Supply, Cutting & Placing (L1–L4)",
        unit: "MT",
        nos: 1,
        lengthM: 120,
        breadthM: 1,
        depthM: 1,
        deductionQty: 0,
        previousBilledQty: 0,
        rateInr: 65000,
      },
    ],
    escalationAddedInr: 0,
    gstPct: 18,
    retentionPct: 5,
    tdsPct: 2,
    labourCessPct: 1,
    mobilizationRecoveryInr: 0,
    ncrHoldInr: totalActiveLienInr,
  });

  const seq2 = buildChainedEntry({
    seq: 2,
    entryType: "RA_BILL",
    recordedAt: "2026-12-14T15:45:00.000Z",
    prevChainSha256: seq1.chainSha256,
    payload: raBill06Payload,
    interlockSummary: {
      requestedNcrHoldInr: totalActiveLienInr,
      autoDetectedLienInr: totalActiveLienInr,
      enforcedLienInr: totalActiveLienInr,
      autoLienApplied: true,
      linkedHoldIds: activeLiens.map((l) => l.holdId),
      causalityGateLatencyMs: 2,
      cumulativeDriftPct: 0,
    },
  });

  return {
    projectId: SANDBOX_PROJECT_META.projectId,
    entryCount: 2,
    entries: [seq1, seq2],
    activeLiens,
    totalActiveLienInr,
    cumulativeBoqQty: {
      "QCT-STR-401": 2200,
      "QCT-STL-402": 120,
    },
    latestRaBillNumber: "RA-BILL-06",
    chainVerification: {
      valid: true,
      checkedCount: 2,
      headSha256: seq2.chainSha256,
      brokenAtSeq: null,
    },
    kpiSnapshot: {
      causalityInterlockActive: true,
      cumulativeBillingDriftPct: 0,
      chainCoveragePct: 100,
      statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"],
    },
  };
}

export function handleSandboxLedgerPost(data: Record<string, unknown>) {
  const snapshot = buildSandboxProjectLedgerSnapshot();
  const action = String(data.action || "").trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const headHash = snapshot.chainVerification.headSha256;
  const nextSeq = snapshot.entryCount + 1;

  if (action === "PERSIST_CLAUSE42") {
    const items = Array.isArray(data.items) ? (data.items as Clause42ItemInput[]) : [];
    const calc = computeClause42Reconciliation(items);
    const entry = buildChainedEntry({
      seq: nextSeq,
      entryType: "CLAUSE42_AUDIT",
      recordedAt: nowIso,
      prevChainSha256: headHash,
      payload: calc,
    });
    return NextResponse.json({
      ok: true,
      sandbox: true,
      entry,
      activeLienCreatedInr: calc.totals.totalCommercialRecoveryInr,
    });
  }

  if (action === "PERSIST_ESCALATION") {
    const items = Array.isArray(data.clause10CaItems)
      ? (data.clause10CaItems as Clause10CaItemInput[])
      : [];
    const cc =
      data.clause10Cc && typeof data.clause10Cc === "object"
        ? (data.clause10Cc as Clause10CcInput)
        : null;
    const calc = computeCpwdEscalation(items, cc);
    const entry = buildChainedEntry({
      seq: nextSeq,
      entryType: "ESCALATION_CERT",
      recordedAt: nowIso,
      prevChainSha256: headHash,
      payload: calc,
    });
    return NextResponse.json({ ok: true, sandbox: true, entry });
  }

  if (action === "PERSIST_BBS") {
    const items = Array.isArray(data.items) ? (data.items as RawBbsItem[]) : [];
    const calc = computeIs2502Bbs(items, {
      wastagePct: typeof data.wastagePct === "number" ? data.wastagePct : 3,
      ratePerMtInr: typeof data.ratePerMtInr === "number" ? data.ratePerMtInr : undefined,
    });
    const entry = buildChainedEntry({
      seq: nextSeq,
      entryType: "REBAR_BBS",
      recordedAt: nowIso,
      prevChainSha256: headHash,
      payload: calc,
    });
    return NextResponse.json({ ok: true, sandbox: true, entry });
  }

  if (action === "RESOLVE_HOLD") {
    const resolvedHoldEntryId = String(data.holdEntryId || "").trim();
    const reason = String(data.reason || "Remediation verified in sandbox.").trim();
    const target = snapshot.activeLiens.find((l) => l.holdId === resolvedHoldEntryId);
    const releasedAmountInr = target ? target.amountInr : 0;
    const entry = buildChainedEntry({
      seq: nextSeq,
      entryType: "HOLD_RESOLUTION",
      recordedAt: nowIso,
      prevChainSha256: headHash,
      payload: {
        resolvedHoldEntryId: resolvedHoldEntryId || "NCR-HQ-2026-001",
        reason,
        releasedAmountInr,
      },
    });
    return NextResponse.json({ ok: true, sandbox: true, entry, releasedAmountInr });
  }

  if (action === "PERSIST_RA_BILL") {
    const rawEntries = Array.isArray(data.mbEntries) ? (data.mbEntries as MbLineInput[]) : [];
    if (rawEntries.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Provide non-empty mbEntries[] array." },
        { status: 400 }
      );
    }
    const requestedHold = Number(data.ncrHoldInr) || 0;
    const enforcedLienInr = Math.max(requestedHold, snapshot.totalActiveLienInr);
    const calc = computeIs1200MbAndRaBill({
      raBillNumber: String(data.raBillNumber || "RA-BILL-07"),
      mbEntries: rawEntries,
      escalationAddedInr: Number(data.escalationAddedInr) || 0,
      gstPct: Number(data.gstPct) || 18,
      retentionPct: Number(data.retentionPct) || 5,
      tdsPct: Number(data.tdsPct) || 2,
      labourCessPct: Number(data.labourCessPct) || 1,
      mobilizationRecoveryInr: Number(data.mobilizationRecoveryInr) || 0,
      ncrHoldInr: enforcedLienInr,
    });
    const entry = buildChainedEntry({
      seq: nextSeq,
      entryType: "RA_BILL",
      recordedAt: nowIso,
      prevChainSha256: headHash,
      payload: calc,
      interlockSummary: {
        requestedNcrHoldInr: requestedHold,
        autoDetectedLienInr: snapshot.totalActiveLienInr,
        enforcedLienInr,
        autoLienApplied: enforcedLienInr > requestedHold,
        linkedHoldIds: snapshot.activeLiens.map((l) => l.holdId),
        causalityGateLatencyMs: 2,
        cumulativeDriftPct: 0,
      },
    });
    return NextResponse.json({ ok: true, sandbox: true, entry });
  }

  return NextResponse.json({ ok: false, error: "Unsupported ledger action." }, { status: 400 });
}

export function buildSandboxSignalFusionData() {
  const projectId = SANDBOX_PROJECT_META.projectId;
  const signals: FieldFusionSignal[] = [
    // Zone 1: Conflict — Batching PLC (38 cum) vs Foreman DPR (45 cum) on Structural Podium Slab
    {
      signalId: "SBX-PLC-01",
      zoneRef: "HQ-PODIUM-SLAB-04",
      signalType: "BATCHING_PLC",
      recordedAtIso: "2026-12-24T05:10:00.000Z",
      deviceId: "PLC-HQ-01",
      summary: "On-site Batching PLC logged 38.0 cum M50 pour",
      metrics: { volumeCum: 38.0, isStructural: true },
    },
    {
      signalId: "SBX-DPR-01",
      zoneRef: "HQ-PODIUM-SLAB-04",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T06:25:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Podium Slab 04 M50 45 cum pour completed",
      metrics: { claimedQtyCum: 45.0, isStructural: true },
    },
    // Zone 2: Conflict — Zero Hoist trips vs claimed Floor 9 Masonry completion (+4d block delivery slip)
    {
      signalId: "SBX-HOIST-02",
      zoneRef: "HQ-TWR-F09-MASONRY",
      signalType: "HOIST_TRIP",
      recordedAtIso: "2026-12-24T05:45:00.000Z",
      deviceId: "HOIST-NORTH-01",
      summary: "Material hoist logged 0 brick/block trips to Floor 9",
      metrics: { tripCount: 0, targetFloor: 9, materialType: "AAC_BLOCKS" },
    },
    {
      signalId: "SBX-DPR-02",
      zoneRef: "HQ-TWR-F09-MASONRY",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T07:00:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Floor 9 north masonry wall marked complete; block batch held 4 days",
      metrics: { claimedComplete: true, slipDaysReported: 4 },
    },
    // Zone 3: Corroborated (Payment Locked — Structural needs SEOR + NABL)
    {
      signalId: "SBX-PLC-03",
      zoneRef: "HQ-CORE-WALL-L07",
      signalType: "BATCHING_PLC",
      recordedAtIso: "2026-12-24T04:20:00.000Z",
      deviceId: "PLC-HQ-01",
      summary: "Batching PLC logged 42.0 cum M50 core wall pour",
      metrics: { volumeCum: 42.0, isStructural: true },
    },
    {
      signalId: "SBX-DPR-03",
      zoneRef: "HQ-CORE-WALL-L07",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T05:50:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Core Wall L07 42 cum pour finished cleanly",
      metrics: { claimedQtyCum: 42.0, isStructural: true },
    },
    // Zone 4: Activity Sensed Only (Hoist + Power Clamp — proves Activity != Completion)
    {
      signalId: "SBX-HOIST-04",
      zoneRef: "HQ-FITOUT-L03",
      signalType: "HOIST_TRIP",
      recordedAtIso: "2026-12-24T06:00:00.000Z",
      deviceId: "HOIST-NORTH-01",
      summary: "11 AAC block & mortar trips lifted to Level 3",
      metrics: { tripCount: 11, targetFloor: 3, payloadKg: 940, materialType: "AAC_BLOCKS" },
    },
    {
      signalId: "SBX-PWR-04",
      zoneRef: "HQ-FITOUT-L03",
      signalType: "POWER_CLAMP",
      recordedAtIso: "2026-12-24T06:20:00.000Z",
      deviceId: "CLAMP-MIXER-03",
      summary: "Mortar mixer drew 19.5A for 40 min on Level 3",
      metrics: { currentAmps: 19.5, activeMinutes: 40 },
    },
    // Zone 5: Engineer Certified (SEOR + NABL unlocked)
    {
      signalId: "SBX-PLC-05",
      zoneRef: "HQ-3DCP-BAY-01",
      signalType: "BATCHING_PLC",
      recordedAtIso: "2026-12-23T09:00:00.000Z",
      deviceId: "PLC-HQ-01",
      summary: "3DCP Bay M50 batch 30.0 cum verified",
      metrics: { volumeCum: 30.0, isStructural: true },
    },
    {
      signalId: "SBX-DPR-05",
      zoneRef: "HQ-3DCP-BAY-01",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-23T11:30:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "3DCP Bay 01 30 cum pour cured and verified",
      metrics: { claimedQtyCum: 30.0, isStructural: true },
    },
    {
      signalId: "SBX-CERT-05",
      zoneRef: "HQ-3DCP-BAY-01",
      signalType: "ENGINEER_CERTIFICATION",
      recordedAtIso: "2026-12-24T04:00:00.000Z",
      actorId: "sandbox-seor",
      actorRole: "SEOR",
      summary: "SEOR cleared 3DCP Bay 01 after 7-day NABL cube verification",
      metrics: { isStructural: true, nablCubeRef: "NABL-M50-HQ712" },
    },
  ];

  const scheduleTasks: SubcontractScheduleTask[] = [
    {
      id: "SBX-T1",
      code: "F9-MAS",
      name: "Floor 9 AAC Masonry",
      zoneRef: "HQ-TWR-F09-MASONRY",
      subcontractorName: "Awadh Masonry Works",
      trade: "Masonry",
      durationDays: 6,
      predecessors: [],
      budgetInr: 1450000,
      actualCostInr: 720000,
      percentComplete: 50,
    },
    {
      id: "SBX-T2",
      code: "F9-PLS",
      name: "Floor 9 Internal Plastering",
      zoneRef: "HQ-TWR-F09-PLASTER",
      subcontractorName: "Shreeji Finishes",
      trade: "Plaster",
      durationDays: 5,
      predecessors: [{ predId: "SBX-T1", type: "FS", lagDays: 0 }],
      budgetInr: 980000,
      actualCostInr: 0,
      percentComplete: 0,
    },
    {
      id: "SBX-T3",
      code: "F9-PNT",
      name: "Floor 9 Primer & Emulsion",
      zoneRef: "HQ-TWR-F09-PAINT",
      subcontractorName: "Prism Coats",
      trade: "Painting",
      durationDays: 4,
      predecessors: [{ predId: "SBX-T2", type: "FS", lagDays: 0 }],
      budgetInr: 740000,
      actualCostInr: 0,
      percentComplete: 0,
    },
    {
      id: "SBX-T4",
      code: "POD-MEP",
      name: "Podium Chiller & Fire Risers",
      zoneRef: "HQ-PODIUM-MEP",
      subcontractorName: "Sterling MEP Services",
      trade: "MEP",
      durationDays: 8,
      predecessors: [],
      budgetInr: 2600000,
      actualCostInr: 1200000,
      percentComplete: 45,
    },
    {
      id: "SBX-T5",
      code: "3DCP-FIN",
      name: "3DCP R&D Bay Gantry Commissioning",
      zoneRef: "HQ-3DCP-BAY-01",
      subcontractorName: "Quadillar Robotics Cell",
      trade: "3DCP",
      durationDays: 7,
      predecessors: [],
      budgetInr: 1900000,
      actualCostInr: 1100000,
      percentComplete: 60,
    },
  ];

  const fusion = evaluateFieldSignalFusion({
    projectId,
    signals,
    roleDirectory: {
      SITE_ENGINEER: "Rohan Deshpande",
      STORE_LOGISTICS_INCHARGE: "Manoj Tiwari",
      MEP_PLANT_ENGINEER: "Vikram Nair",
      HSE_OFFICER: "Ananya Verma",
    },
    scheduleTasks,
  });

  return {
    ok: true,
    sandbox: true,
    signalCount: signals.length,
    ...fusion,
  };
}

export function buildSandboxSignalFusionResponse() {
  return NextResponse.json(buildSandboxSignalFusionData(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export function simulateSandboxHardwareProbe(probeTypeRaw: string) {
  if (!isValidHardwareProbeType(probeTypeRaw)) {
    return {
      ok: false as const,
      httpStatus: 400,
      error: "Unsupported hardware probeType.",
    };
  }
  const projectId = SANDBOX_PROJECT_META.projectId;
  const payload = buildHardwareProbePayload(probeTypeRaw, projectId, true);
  const category = String(payload.category || "");
  const deviceId = String(payload.deviceId || "EDGE-SANDBOX");
  const dataObj = (payload.data && typeof payload.data === "object" ? payload.data : {}) as Record<string, unknown>;
  const evaluation = evaluateHardwareBridge(category, projectId, deviceId, dataObj);
  const meta = HARDWARE_PROBE_CATALOG.find((p) => p.probeType === probeTypeRaw);
  const httpStatus = evaluation?.interlockTripped ? 422 : 200;
  const digest = sha256Hex(
    JSON.stringify(canonicalizeJson({ projectId, probeType: probeTypeRaw, category, deviceId, dataObj, httpStatus }))
  );
  return {
    ok: true as const,
    sandbox: true,
    action: "SIMULATE_PROBE" as const,
    probeType: probeTypeRaw,
    label: meta?.label || probeTypeRaw,
    category,
    deviceId,
    httpStatus,
    interlockTripped: Boolean(evaluation?.interlockTripped),
    sensorFaultQuarantined: Boolean(evaluation?.sensorFaultQuarantined),
    routingTarget: evaluation?.routingTarget || "Telemetry Ingress",
    summary: evaluation?.summary || "Telemetry tick evaluated.",
    metrics: evaluation?.metrics || {},
    coldPathEscalated: Boolean(evaluation?.interlockTripped && !evaluation?.sensorFaultQuarantined),
    probeDigestSha256: digest,
  };
}

export function handleSandboxSignalFusionPost(data: Record<string, unknown>) {
  const action = String(data.action || "EVALUATE").trim().toUpperCase();
  if (action === "SIMULATE_PROBE") {
    const sim = simulateSandboxHardwareProbe(String(data.probeType || "").trim());
    return NextResponse.json(sim, {
      status: sim.ok ? 200 : sim.httpStatus,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (action === "RESOLVE_QUESTION") {
    const questionId = String(data.questionId || "").trim();
    const zoneRef = String(data.zoneRef || "").trim().toUpperCase();
    const resolutionAnswer = String(data.answer || "").trim();
    const evidenceRef = String(data.evidenceRef || "").trim();
    if (!questionId || !zoneRef || !resolutionAnswer) {
      return NextResponse.json(
        { ok: false, error: "Provide questionId, zoneRef, and resolution answer." },
        { status: 400 }
      );
    }
    const nowIso = new Date().toISOString();
    const entry = buildChainedEntry({
      seq: 99,
      entryType: "FIELD_OFFLINE_CAPTURE",
      recordedAt: nowIso,
      prevChainSha256: GENESIS_HASH,
      payload: {
        engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1",
        clientEventId: `SBX-FUSION-RES-${questionId}-${Date.now()}`,
        captureType: "DPR_SHIFT",
        capturedAtIso: nowIso,
        syncedAtIso: nowIso,
        offlineAgeHours: 0,
        zoneRef,
        summary: `Sandbox discrepancy ${questionId} resolved: ${resolutionAnswer}`,
        metrics: {
          questionId,
          evidenceRef: evidenceRef || "SANDBOX_ENGINEER_ATTESTATION",
          engineerCertified: true,
          ...(data.nablCubeRef ? { nablCubeRef: String(data.nablCubeRef) } : {}),
        },
        gpsLat: null,
        gpsLng: null,
        withholdingLienInr: 0,
        deviceId: "SANDBOX-WEB-SEOR",
        clientPayloadSha256: GENESIS_HASH,
      },
    });
    return NextResponse.json(
      { ok: true, sandbox: true, action: "RESOLVE_QUESTION", entry },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const signals = Array.isArray(data.signals) ? (data.signals as FieldFusionSignal[]) : [];
  if (signals.length === 0) return buildSandboxSignalFusionResponse();

  const fusion = evaluateFieldSignalFusion({
    projectId: SANDBOX_PROJECT_META.projectId,
    signals,
    roleDirectory:
      data.roleDirectory && typeof data.roleDirectory === "object"
        ? (data.roleDirectory as Record<string, string>)
        : undefined,
    scheduleTasks: Array.isArray(data.scheduleTasks)
      ? (data.scheduleTasks as SubcontractScheduleTask[])
      : undefined,
    explicitZoneSlips: Array.isArray(data.explicitZoneSlips)
      ? (data.explicitZoneSlips as Array<{ zoneRef: string; slipDays: number }>)
      : undefined,
  });

  return NextResponse.json(
    { ok: true, sandbox: true, signalCount: signals.length, ...fusion },
    { headers: { "Cache-Control": "no-store" } }
  );
}



export type SandboxRippleScenario =
  | "MULTI_CAUSE_CYCLONE"
  | "DAY2_SHORT_POUR_THEFT"
  | "SEOR_CERT_REVERSAL"
  | "GEOTECH_BEARING_HOLD"
  | "POST_REMEDIATION_CLEAR";

export function normalizeSandboxRippleScenario(raw?: string | null): SandboxRippleScenario {
  const s = String(raw || "").trim().toUpperCase();
  if (s === "DAY2_SHORT_POUR_THEFT") return "DAY2_SHORT_POUR_THEFT";
  if (s === "SEOR_CERT_REVERSAL") return "SEOR_CERT_REVERSAL";
  if (s === "GEOTECH_BEARING_HOLD") return "GEOTECH_BEARING_HOLD";
  if (s === "POST_REMEDIATION_CLEAR") return "POST_REMEDIATION_CLEAR";
  return "MULTI_CAUSE_CYCLONE";
}

export function buildSandboxRippleCascadeData(
  scenario: SandboxRippleScenario = "MULTI_CAUSE_CYCLONE"
): DynamicRippleCascadeResult {
  const projectId = SANDBOX_PROJECT_META.projectId;
  const sharedContractor = {
    actorId: "sbx-epc-contractor",
    displayName: "Awadh Infra EPC Pvt. Ltd.",
    role: "CONTRACTOR",
    contactEmail: "epc@awadh-sandbox.invalid",
  };

  const fusionRoleDirectory: Record<string, string> = {
    SITE_ENGINEER: "Rohan Deshpande",
    STORE_LOGISTICS_INCHARGE: "Manoj Tiwari",
    MEP_PLANT_ENGINEER: "Vikram Nair",
    HSE_OFFICER: "Ananya Verma",
  };

  const subcontractTasks: SubcontractScheduleTask[] = [
    {
      id: "SBX-T1",
      code: "F9-MAS",
      name: "Floor 9 AAC Masonry",
      zoneRef: "HQ-TWR-F09-MASONRY",
      subcontractorName: "Awadh Masonry Works",
      trade: "Masonry",
      durationDays: 6,
      predecessors: [],
      budgetInr: 1450000,
      actualCostInr: 720000,
      percentComplete: 50,
    },
    {
      id: "SBX-T2",
      code: "F9-PLS",
      name: "Floor 9 Internal Plastering",
      zoneRef: "HQ-TWR-F09-PLASTER",
      subcontractorName: "Shreeji Finishes",
      trade: "Plaster",
      durationDays: 5,
      predecessors: [{ predId: "SBX-T1", type: "FS", lagDays: 0 }],
      budgetInr: 980000,
      actualCostInr: 0,
      percentComplete: 0,
    },
    {
      id: "SBX-T3",
      code: "F9-PNT",
      name: "Floor 9 Primer & Emulsion",
      zoneRef: "HQ-TWR-F09-PAINT",
      subcontractorName: "Prism Coats",
      trade: "Painting",
      durationDays: 4,
      predecessors: [{ predId: "SBX-T2", type: "FS", lagDays: 0 }],
      budgetInr: 740000,
      actualCostInr: 0,
      percentComplete: 0,
    },
    {
      id: "SBX-T4",
      code: "POD-MEP",
      name: "Podium Chiller Risers",
      zoneRef: "HQ-PODIUM-MEP",
      subcontractorName: "Voltas MEP",
      trade: "MEP",
      durationDays: 8,
      predecessors: [],
      budgetInr: 2500000,
      actualCostInr: 1000000,
      percentComplete: 40,
    },
  ];

  const sisterPeerSnapshot = buildSandboxProjectLedgerSnapshot();
  sisterPeerSnapshot.projectId = "qct-sister-package-02";

  if (scenario === "DAY2_SHORT_POUR_THEFT") {
    return evaluateDynamicRippleCascade({
      projectId,
      projectName: SANDBOX_PROJECT_META.name,
      scaleTier: SANDBOX_PROJECT_META.scaleTier,
      contractValueInr: SANDBOX_PROJECT_META.contractValueInr,
      originalDurationDays: 365,
      actualOrForecastDurationDays: 365,
      shiftDay: 143,
      maturityInputs: [
        {
          elementRef: "HQ-PODIUM-SLAB-04",
          targetGradeMpa: 50,
          intervals: [{ tempC: 26, durationHours: 30 }],
        },
      ],
      fusionSignals: [
        {
          signalId: "SBX-D1-PLC",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "BATCHING_PLC",
          recordedAtIso: "2026-12-23T06:00:00.000Z",
          summary: "Day-1 Shift PLC 100.0 cum M50 pour",
          metrics: { volumeCum: 100, isStructural: true },
        },
        {
          signalId: "SBX-D1-DPR",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "FOREMAN_VOICE_DPR",
          recordedAtIso: "2026-12-23T08:00:00.000Z",
          summary: "Day-1 Shift DPR 100.0 cum verified",
          metrics: { claimedQtyCum: 100, isStructural: true },
        },
        {
          signalId: "SBX-D2-PLC",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "BATCHING_PLC",
          recordedAtIso: "2026-12-24T06:00:00.000Z",
          summary: "Day-2 Shift PLC 10.0 cum M50 pour",
          metrics: { volumeCum: 10, isStructural: true },
        },
        {
          signalId: "SBX-D2-DPR",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "FOREMAN_VOICE_DPR",
          recordedAtIso: "2026-12-24T08:00:00.000Z",
          summary: "Day-2 Shift DPR claims 15.0 cum (50% shift gap)",
          metrics: { claimedQtyCum: 15, isStructural: true },
        },
      ],
      fusionRoleDirectory,
    });
  }

  if (scenario === "SEOR_CERT_REVERSAL") {
    return evaluateDynamicRippleCascade({
      projectId,
      projectName: SANDBOX_PROJECT_META.name,
      scaleTier: SANDBOX_PROJECT_META.scaleTier,
      contractValueInr: SANDBOX_PROJECT_META.contractValueInr,
      originalDurationDays: 365,
      actualOrForecastDurationDays: 369,
      shiftDay: 144,
      fusionSignals: [
        {
          signalId: "SBX-REV-PLC",
          zoneRef: "HQ-TWR-F09-MASONRY",
          signalType: "BATCHING_PLC",
          recordedAtIso: "2026-12-24T05:00:00.000Z",
          summary: "Batching PLC 30.0 cum",
          metrics: { volumeCum: 30, isStructural: true },
        },
        {
          signalId: "SBX-REV-DPR",
          zoneRef: "HQ-TWR-F09-MASONRY",
          signalType: "FOREMAN_VOICE_DPR",
          recordedAtIso: "2026-12-24T05:30:00.000Z",
          summary: "Foreman DPR 46.0 cum + 4d hold",
          metrics: { claimedQtyCum: 46, slipDaysReported: 4, isStructural: true },
        },
        {
          signalId: "SBX-REV-CERT",
          zoneRef: "HQ-TWR-F09-MASONRY",
          signalType: "ENGINEER_CERTIFICATION",
          recordedAtIso: "2026-12-24T08:30:00.000Z",
          actorRole: "SEOR",
          summary: "Mistaken SEOR cert later reversed via Maker-Checker",
          metrics: { isStructural: true, nablCubeRef: "NABL-ERR-09", slipCleared: true },
        },
      ],
      fusionReversalEvents: [
        {
          eventId: "SBX-COMP-REV-01",
          targetSignalId: "SBX-REV-CERT",
          action: "REVERSAL",
          recordedAtIso: "2026-12-24T10:15:00.000Z",
          reasonCode: "WRONG_ZONE_CERT",
        },
      ],
      fusionRoleDirectory,
      subcontractTasks,
    });
  }

  if (scenario === "GEOTECH_BEARING_HOLD") {
    return evaluateDynamicRippleCascade({
      projectId,
      projectName: SANDBOX_PROJECT_META.name,
      scaleTier: SANDBOX_PROJECT_META.scaleTier,
      contractValueInr: SANDBOX_PROJECT_META.contractValueInr,
      originalDurationDays: 365,
      actualOrForecastDurationDays: 368,
      shiftDay: 146,
      geotechInputs: [
        {
          footingRef: "HQ-RAFT-F1",
          footingShape: "SQUARE",
          widthM: 2.0,
          depthM: 1.5,
          cohesionKpa: 12,
          frictionAngleDeg: 22,
          unitWeightKnM3: 18,
          waterTableDepthM: 1.1,
          factorOfSafety: 2.5,
          appliedColumnLoadKn: 1650,
        },
        {
          footingRef: "HQ-FOOTING-F2",
          footingShape: "SQUARE",
          widthM: 2.8,
          depthM: 1.8,
          cohesionKpa: 20,
          frictionAngleDeg: 28,
          unitWeightKnM3: 18.5,
          waterTableDepthM: 7.5,
          factorOfSafety: 2.5,
          appliedColumnLoadKn: 800,
        },
      ],
      fusionRoleDirectory,
    });
  }

  if (scenario === "POST_REMEDIATION_CLEAR") {
    return evaluateDynamicRippleCascade({
      projectId,
      projectName: SANDBOX_PROJECT_META.name,
      scaleTier: SANDBOX_PROJECT_META.scaleTier,
      contractValueInr: SANDBOX_PROJECT_META.contractValueInr,
      originalDurationDays: 365,
      actualOrForecastDurationDays: 365,
      shiftDay: 150,
      windInput: {
        siteLabel: "QCT-HQ-01 Dual Tower Cranes TC-01 & TC-02",
        basicWindSpeedMs: 47,
        siteGustSpeedMs: 7.2,
      },
      maturityInputs: [
        {
          elementRef: "HQ-PODIUM-SLAB-04",
          targetGradeMpa: 50,
          intervals: [{ tempC: 32, durationHours: 168 }],
        },
      ],
      geotechInputs: [
        {
          footingRef: "HQ-RAFT-F1",
          footingShape: "SQUARE",
          widthM: 3.2,
          depthM: 2.0,
          cohesionKpa: 22,
          frictionAngleDeg: 30,
          unitWeightKnM3: 19,
          waterTableDepthM: 8.5,
          factorOfSafety: 2.5,
          appliedColumnLoadKn: 950,
        },
      ],
      fusionSignals: [
        {
          signalId: "SBX-CLR-PLC",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "BATCHING_PLC",
          recordedAtIso: "2026-12-24T05:00:00.000Z",
          summary: "Batching PLC 40.0 cum verified",
          metrics: { volumeCum: 40, isStructural: true },
        },
        {
          signalId: "SBX-CLR-DPR",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "FOREMAN_VOICE_DPR",
          recordedAtIso: "2026-12-24T06:00:00.000Z",
          summary: "Foreman DPR 40.0 cum matched",
          metrics: { claimedQtyCum: 40, isStructural: true },
        },
        {
          signalId: "SBX-CLR-CERT",
          zoneRef: "HQ-PODIUM-SLAB-04",
          signalType: "ENGINEER_CERTIFICATION",
          recordedAtIso: "2026-12-24T09:00:00.000Z",
          actorRole: "SEOR",
          summary: "SEOR certified after 7d NABL core pass",
          metrics: { isStructural: true, nablCubeRef: "NABL-M50-PASS-88" },
        },
      ],
      fusionRoleDirectory,
    });
  }

  // Default: MULTI_CAUSE_CYCLONE (4 hops, 2 crane lockout causes, ASTM C1074 maturity stripping lock, dedup=1)
  const fusionSignals: FieldFusionSignal[] = [
    {
      signalId: "SBX-PLC-01",
      zoneRef: "HQ-PODIUM-SLAB-04",
      signalType: "BATCHING_PLC",
      recordedAtIso: "2026-12-24T05:10:00.000Z",
      deviceId: "PLC-HQ-01",
      summary: "On-site Batching PLC logged 38.0 cum M50 pour",
      metrics: { volumeCum: 38.0, isStructural: true },
    },
    {
      signalId: "SBX-DPR-01",
      zoneRef: "HQ-PODIUM-SLAB-04",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T06:25:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Podium Slab 04 M50 45 cum pour completed",
      metrics: { claimedQtyCum: 45.0, isStructural: true },
    },
    {
      signalId: "SBX-HOIST-02",
      zoneRef: "HQ-TWR-F09-MASONRY",
      signalType: "HOIST_TRIP",
      recordedAtIso: "2026-12-24T05:45:00.000Z",
      deviceId: "HOIST-NORTH-01",
      summary: "Material hoist logged 0 brick/block trips to Floor 9",
      metrics: { tripCount: 0, targetFloor: 9, materialType: "AAC_BLOCKS" },
    },
    {
      signalId: "SBX-DPR-02",
      zoneRef: "HQ-TWR-F09-MASONRY",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T07:00:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Floor 9 north masonry wall marked complete; block batch held 4 days",
      metrics: { claimedComplete: true, slipDaysReported: 4 },
    },
    {
      signalId: "SBX-WIND-ANEM-01",
      zoneRef: "HQ-TOWER-CRANE-01",
      signalType: "ANEMOMETER_WIND",
      recordedAtIso: "2026-12-24T06:40:00.000Z",
      deviceId: "ANEM-ROOF-01",
      summary: "Roof anemometer logged 17.6 m/s gust (>=15 m/s IS 875 lockout)",
      metrics: { windSpeedMs: 17.6 },
    },
    {
      signalId: "SBX-WIND-DPR-01",
      zoneRef: "HQ-TOWER-CRANE-01",
      signalType: "FOREMAN_VOICE_DPR",
      recordedAtIso: "2026-12-24T06:45:00.000Z",
      actorRole: "SUPERVISOR",
      summary: "Tower crane lifting rebar cage to Floor 9",
      metrics: { workerCount: 5 },
    },
  ];

  return evaluateDynamicRippleCascade({
    projectId,
    projectName: SANDBOX_PROJECT_META.name,
    scaleTier: SANDBOX_PROJECT_META.scaleTier,
    contractValueInr: SANDBOX_PROJECT_META.contractValueInr,
    originalDurationDays: 365,
    actualOrForecastDurationDays: 374,
    shiftDay: 142,
    windInput: {
      siteLabel: "QCT-HQ-01 Dual Tower Cranes TC-01 & TC-02",
      basicWindSpeedMs: 47,
      siteGustSpeedMs: 17.6,
    },
    maturityInputs: [
      {
        elementRef: "HQ-PODIUM-SLAB-04",
        targetGradeMpa: 50,
        intervals: [{ tempC: 27, durationHours: 36 }],
      },
    ],
    existingLiens: [
      {
        source: "NCR_ESCROW_GATE",
        holdId: "SBX-NCR-402",
        reason: "Podium Slab 04 honeycomb & cover deficiency hold",
        amountInr: 450000,
      },
    ],
    fieldMessages: [
      {
        id: "SBX-NCR-402",
        defaultZone: "HQ-PODIUM-SLAB-04",
        text: "CRITICAL NCR honeycomb defect at HQ-PODIUM-SLAB-04 hold 4.5 lakh",
      },
      {
        id: "SBX-NCR-402",
        defaultZone: "HQ-PODIUM-SLAB-04",
        text: "CRITICAL NCR honeycomb defect at HQ-PODIUM-SLAB-04 hold 4.5 lakh",
      },
    ],
    fusionSignals,
    fusionRoleDirectory,
    subcontractTasks,
    members: [sharedContractor],
    portfolioPeers: [
      {
        projectId: "qct-sister-package-02",
        projectName: "QCT Sister Package 02 (Sandbox Peer)",
        scaleTier: "COMMERCIAL_MIDRISE",
        contractValueInr: 310000000,
        snapshot: {
          ...sisterPeerSnapshot,
          activeLiens: [],
          totalActiveLienInr: 0,
        },
        members: [sharedContractor],
      },
    ],
  });
}

export function buildSandboxRippleCascadeResponse(scenarioRaw?: string | null) {
  const scenario = normalizeSandboxRippleScenario(scenarioRaw);
  const cascade = buildSandboxRippleCascadeData(scenario);
  return NextResponse.json(
    { ok: true, sandbox: true, scenario, viewerRole: "OWNER_CLIENT", cascade },
    { headers: { "Cache-Control": "no-store" } }
  );
}


export function buildSandboxDefenseGateData() {
  const snapshot = buildSandboxProjectLedgerSnapshot();
  const cascade = buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE");
  const interlocks = buildInterlockContextFromCascade(cascade);
  const defense = evaluateCommercialDefenseGate(snapshot, interlocks);
  const crossSiteRipples = cascade.artifacts.portfolio?.crossProjectRipples || [];

  return {
    ok: true,
    sandbox: true,
    viewerRole: "OWNER_CLIENT",
    dbQueryLatencyMs: 2,
    defense,
    activeLiens: snapshot.activeLiens,
    cumulativeBoqQty: snapshot.cumulativeBoqQty,
    recentEntries: snapshot.entries.slice(-12).reverse(),
    reversedEntryIds: snapshot.reversedEntryIds || [],
    pendingCreditAdjustmentsInr: snapshot.pendingCreditAdjustmentsInr || 0,
    reversalChurnAlert: Boolean(snapshot.reversalChurnAlert),
    crossSiteRipples,
    causalEdges: cascade.edges,
    interventions: {
      craneAndHeightPtwLocked: cascade.autoInterventions.craneAndHeightPtwLocked,
      craneLockoutCauses: cascade.autoInterventions.craneLockoutCauses,
      strippingPtwLocked: cascade.autoInterventions.strippingPtwLocked,
      strippingLockoutCauses: cascade.autoInterventions.strippingLockoutCauses,
      maturityHoldCount: cascade.autoInterventions.maturityHoldCount,
      excavationPtwLocked: cascade.autoInterventions.excavationPtwLocked,
      excavationLockoutCauses: cascade.autoInterventions.excavationLockoutCauses,
      geotechHoldCount: cascade.autoInterventions.geotechHoldCount,
      deduplicatedFieldEvents: cascade.autoInterventions.deduplicatedFieldEvents,
      unresolvedFusionConflicts: cascade.autoInterventions.unresolvedFusionConflicts,
      reverseRippleEdgesCount: cascade.autoInterventions.reverseRippleEdgesCount,
      effectiveReleaseDecision: cascade.autoInterventions.effectiveReleaseDecision,
      rtgsReleaseBlocked: cascade.autoInterventions.rtgsReleaseBlocked,
      commercialBlockingInterlocksCount: cascade.autoInterventions.commercialBlockingInterlocks.length,
      hopsExecuted: cascade.hopsExecuted,
      cascadeSha256: cascade.cascadeSha256,
    },
    portfolioContext: {
      projectCount: cascade.artifacts.portfolio?.totals.projectCount || 2,
      totalActiveLiensInr: snapshot.totalActiveLienInr,
      totalCertifiedSpendInr: defense.cumulativeCertifiedWorkInr,
    },
  };
}

export function buildSandboxDefenseGateResponse() {
  return NextResponse.json(buildSandboxDefenseGateData(), {
    headers: { "Cache-Control": "no-store" },
  });
}
