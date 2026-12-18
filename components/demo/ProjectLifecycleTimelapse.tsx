"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";

export interface LifecycleStageSpec {
  index: number;
  code: string;
  monthLabel: string;
  phaseTitle: string;
  shortLabel: string;
  cueKind: "PLAN" | "HALT_CLEARED" | "LIVE_HSE" | "ACTIVE_HALT" | "BILLING_LOCK" | "HANDOVER";
  cueBadge: string;
  physicalProgressPct: number;
  scheduleTag: string;
  headline: string;
  systemStory: string;
  focusElementId: QctHqElementId | null;
  activeModuleWindow: {
    routeLabel: string;
    windowTitle: string;
    primaryHref: string;
    primaryCta: string;
    secondaryHref: string;
    secondaryCta: string;
    attestationLevel: string;
    ledgerRows: Array<{ label: string; value: string; tone?: "ok" | "warn" | "hold" | "neutral" }>;
  };
  elevationLevelsLit: number; // 0 = grid only, 1 = B2-B1, 2 = G-L4, 3 = L5, 4 = L6, 5 = Full G+8
  showWing3dcp: boolean;
  showCrane: boolean;
  showWeighbridgeAlert: boolean;
  showActiveNcrPins: boolean;
  showClearedPins: boolean;
}

export const QCT_HQ_LIFECYCLE_STAGES: LifecycleStageSpec[] = [
  {
    index: 0,
    code: "01",
    monthLabel: "Day 0 • Month 1",
    phaseTitle: "Pre-Construction Planning & Spatial Baseline",
    shortLabel: "01 Plan",
    cueKind: "PLAN",
    cueBadge: "BASELINE LOCKED",
    physicalProgressPct: 5,
    scheduleTag: "Baseline T0",
    headline: "Frozen GFC drawings, IFC4 LOD400 federation, clash checks, and IS 1200 BOQ sealed before excavation.",
    systemStory:
      "Quadillar begins with 2D spatial layout, Revit/IFC4 federation, automated clash review, and 1:1 VR sign-off. The canonical IFC4 file, GFC Rev R3 drawings, ₹128.4 Cr BOQ, and Primavera P6 .XER schedule are SHA-256 hashed to form the hash-anchored L0–L1 project baseline.",
    focusElementId: null,
    activeModuleWindow: {
      routeLabel: "/console • /engineering/clashes",
      windowTitle: "Project Readiness & BIM Federation Gate (9/9)",
      primaryHref: "/console",
      primaryCta: "Open Project Console",
      secondaryHref: "/engineering/clashes",
      secondaryCta: "View BIM Clash Gate",
      attestationLevel: "L0 Asset Hash + L1 Engineering Baseline",
      ledgerRows: [
        { label: "Canonical Model", value: "QCT_HQ_Federated_LOD400_Arch_Str_MEP.ifc", tone: "ok" },
        { label: "Frozen GFC Set", value: "STR-L05-R3.pdf & MEP-R2.pdf (6 Sheets)", tone: "ok" },
        { label: "Master BOQ & Schedule", value: "₹128.4 Cr IS 1200 BOQ • P6 .XER Rev02", tone: "neutral" },
        { label: "Escrow Disbursement Gate", value: "Armed — Zero Unverified Payments", tone: "ok" },
      ],
    },
    elevationLevelsLit: 0,
    showWing3dcp: false,
    showCrane: false,
    showWeighbridgeAlert: false,
    showActiveNcrPins: false,
    showClearedPins: false,
  },
  {
    index: 1,
    code: "02",
    monthLabel: "Month 3",
    phaseTitle: "Substructure B2–B1 & First Quality Halt Cleared",
    shortLabel: "02 Substructure",
    cueKind: "HALT_CLEARED",
    cueBadge: "HALT → CLEARED",
    physicalProgressPct: 22,
    scheduleTag: "On Track",
    headline: "NCR-HQ-2026-003 caught an 18mm PVC waterstop lap shift at Basement B1 Grid A-1 before pour closure.",
    systemStory:
      "Site inspection flagged the waterstop displacement prior to concreting. LiveView logged NCR-HQ-2026-003 directly on the B1 IFC GlobalId, halted pour sign-off until re-welded per IS 12200, and released the ₹0 lien once confirmatory UPV hit 4.42 km/s with geotagged proof.",
    focusElementId: "B1-JOINT-A1",
    activeModuleWindow: {
      routeLabel: "/quality/ncr • /site/ndt",
      windowTitle: "NCR-HQ-2026-003 — Verified Closed",
      primaryHref: "/site/digital-twin?focus=B1-JOINT-A1",
      primaryCta: "Inspect Grid A-1 in 3D",
      secondaryHref: "/quality/ncr",
      secondaryCta: "Open NCR Register",
      attestationLevel: "L2 Field Verification + L4 SHA-256 Sign-Off",
      ledgerRows: [
        { label: "Element & Datum", value: "Basement B1 Joint • Grid A-1 (-3.60m RL)", tone: "neutral" },
        { label: "Defect Caught", value: "18mm PVC Waterstop Shift (Re-welded IS 12200)", tone: "warn" },
        { label: "Confirmatory UPV", value: "4.42 km/s (PASS)", tone: "ok" },
        { label: "Withholding Lien", value: "₹0 (Released • SHA-256 2d7b4f9a…)", tone: "ok" },
      ],
    },
    elevationLevelsLit: 1,
    showWing3dcp: false,
    showCrane: false,
    showWeighbridgeAlert: false,
    showActiveNcrPins: false,
    showClearedPins: true,
  },
  {
    index: 2,
    code: "03",
    monthLabel: "Month 8",
    phaseTitle: "Superstructure G–L4, 3DCP R&D Wing & Crane HSE",
    shortLabel: "03 Superstructure",
    cueKind: "LIVE_HSE",
    cueBadge: "PHYSICS INTERLOCK",
    physicalProgressPct: 52,
    scheduleTag: "+2d Ahead",
    headline: "Ground through Level 4 and the 3DCP R&D Wing rise under live IS 875 wind lockouts and offline field sync.",
    systemStory:
      "Site engineers log Hinglish WhatsApp updates and offline PWA DPRs even from dead-zone basements with idempotent SHA-256 deduplication. Tower Crane TC-01 stays interlocked to the IS 875 15.0 m/s wind limit and Basement B2 confined-space O₂/LEL Permit-to-Work gates.",
    focusElementId: "TC-01",
    activeModuleWindow: {
      routeLabel: "/safety/ptw • /site/wind-stability",
      windowTitle: "Site Physics, PTW & 3DCP R&D Wing Telemetry",
      primaryHref: "/site/wind-stability",
      primaryCta: "Open Wind Stability",
      secondaryHref: "/safety/ptw",
      secondaryCta: "Open PTW Interlocks",
      attestationLevel: "L2 Live Hardware Probes & Offline Outbox",
      ledgerRows: [
        { label: "Tower Crane TC-01", value: "IS 875 Automatic Lockout @ 15.0 m/s", tone: "ok" },
        { label: "3DCP R&D Wing", value: "East Bay Print Gantry + 4× 360° Captures", tone: "neutral" },
        { label: "Field Capture Mode", value: "Offline PWA (72h–168h) + Signed WhatsApp", tone: "ok" },
        { label: "CPM Schedule Delta", value: "+2 Days Ahead of P6 Master Baseline", tone: "ok" },
      ],
    },
    elevationLevelsLit: 2,
    showWing3dcp: true,
    showCrane: true,
    showWeighbridgeAlert: false,
    showActiveNcrPins: false,
    showClearedPins: true,
  },
  {
    index: 3,
    code: "04",
    monthLabel: "Month 12 • Live State",
    phaseTitle: "Level 5 Cantilever Pour & Dual Quality Holds",
    shortLabel: "04 L5 Holds",
    cueKind: "ACTIVE_HALT",
    cueBadge: "2 ACTIVE HOLDS",
    physicalProgressPct: 68,
    scheduleTag: "Payout Held",
    headline: "Two structural holds on Level 5 (+18.60m RL) immediately freeze ₹2,45,000 in RA-BILL-06 escrow.",
    systemStory:
      "After deshuttering PC-HQ-2026-021 (62.0 m³ M50), NCR-HQ-2026-001 flagged localized soffit honeycombing on Grid C-3 Girder (₹1,45,000 lien). Simultaneously, NCR-HQ-2026-002 caught Core Shear Wall Grid B-2 failing 28-day M40 cube strength (37.56 MPa) and UPV (3.28 km/s), locking another ₹1,00,000.",
    focusElementId: "CORE-SW-B2",
    activeModuleWindow: {
      routeLabel: "/quality/ncr • /site/digital-twin",
      windowTitle: "Active NCR Quality Liens Blocking RA-BILL-06",
      primaryHref: "/site/digital-twin?focus=CORE-SW-B2",
      primaryCta: "Inspect Core B-2 in 3D",
      secondaryHref: "/quality/ncr",
      secondaryCta: "Open NCR Liens",
      attestationLevel: "L2 NDT/Cube Gate → L3 Escrow Lien Lock",
      ledgerRows: [
        { label: "NCR-HQ-2026-001", value: "Grid C-3 Girder Honeycombing • ₹1,45,000 Hold", tone: "hold" },
        { label: "NCR-HQ-2026-002", value: "Core Wall B-2 (37.56 MPa / 3.28 km/s) • ₹1,00,000", tone: "hold" },
        { label: "Total Quality Lien", value: "₹2,45,000 Enforced Escrow Hold", tone: "hold" },
        { label: "3D Spatial Binding", value: "Pinned to IFC4 GlobalIds & BCF 3.0", tone: "neutral" },
      ],
    },
    elevationLevelsLit: 3,
    showWing3dcp: true,
    showCrane: true,
    showWeighbridgeAlert: false,
    showActiveNcrPins: true,
    showClearedPins: true,
  },
  {
    index: 4,
    code: "05",
    monthLabel: "Month 12 • Live State",
    phaseTitle: "Weighbridge Steel Shortage & Clause 42 Lock",
    shortLabel: "05 Cl.42 Audit",
    cueKind: "BILLING_LOCK",
    cueBadge: "BILLING LOCKED",
    physicalProgressPct: 68,
    scheduleTag: "Audit Flagged",
    headline: "North Gate Weighbridge WB-HQ-2026-0608 detects -560 kg (-2.84%) Fe550D steel deficit against IS 2502 BBS.",
    systemStory:
      "Because -2.84% exceeds the CPWD Clause 42 ±2.0% steel tolerance, the deterministic reconciliation engine flags ₹72,800 in 2× penal recovery automatically. Combined with the ₹2,45,000 NCR liens, RA-BILL-06 (₹3.42 Cr gross) stays server-locked until cleared.",
    focusElementId: "WB-HQ-2026-0608",
    activeModuleWindow: {
      routeLabel: "/materials/reconciliation • /finance/measurement-book",
      windowTitle: "CPWD Clause 42 Reconciliation & RA-BILL-06 Gate",
      primaryHref: "/materials/reconciliation",
      primaryCta: "Open Clause 42 Audit",
      secondaryHref: "/finance/measurement-book",
      secondaryCta: "Open e-MB & Exports",
      attestationLevel: "L1 BBS Tonnage → L3 Billing Parity",
      ledgerRows: [
        { label: "Weighbridge Ticket", value: "WB-HQ-2026-0608 (Fe550D CRS TMT Steel)", tone: "warn" },
        { label: "Recorded Variance", value: "-560 kg (-2.84%) vs ±2.0% Clause 42 Limit", tone: "hold" },
        { label: "2× Penal Recovery", value: "₹72,800 Auto-Deducted on RA-BILL-06", tone: "hold" },
        { label: "Gross RA-BILL-06", value: "₹3.42 Cr (PDF • e-MB XLSX • TallyPrime XML)", tone: "neutral" },
      ],
    },
    elevationLevelsLit: 3,
    showWing3dcp: true,
    showCrane: true,
    showWeighbridgeAlert: true,
    showActiveNcrPins: true,
    showClearedPins: true,
  },
  {
    index: 5,
    code: "06",
    monthLabel: "Month 13 • Projected",
    phaseTitle: "Hold Remediation & Zero-Drift Payout Release",
    shortLabel: "06 Release",
    cueKind: "HALT_CLEARED",
    cueBadge: "LIENS CLEARED",
    physicalProgressPct: 79,
    scheduleTag: "Safe-to-Pay",
    headline: "SEOR remediation proof & Clause 42 adjustment unlock RA-BILL-06 with balanced TallyPrime XML.",
    systemStory:
      "Once non-shrink epoxy grout + confirmatory UPV on Grid C-3 and core adequacy on Grid B-2 pass QA/Admin sign-off, both holds flip green, ₹2,45,000 liens drop to ₹0, the ₹72,800 Clause 42 recovery posts cleanly, and the server payout gate authorizes disbursement.",
    focusElementId: "L5-INNOVATION-DECK",
    activeModuleWindow: {
      routeLabel: "/finance/ra-bills • /system/commercial-gates",
      windowTitle: "Certified RA-BILL-06 Release & Accounting Sync",
      primaryHref: "/finance/ra-bills",
      primaryCta: "Open RA Bills",
      secondaryHref: "/system/commercial-gates",
      secondaryCta: "View Escrow Gate",
      attestationLevel: "L3 Zero-Drift e-MB → Verified Release",
      ledgerRows: [
        { label: "Open NCR Liens", value: "0 Open (₹0 Withheld)", tone: "ok" },
        { label: "Clause 42 Settlement", value: "₹72,800 Recovery Posted to Ledger", tone: "ok" },
        { label: "Statutory Pack", value: "e-MB.xlsx + GST/TDS/BOCW + TallyPrime.xml", tone: "ok" },
        { label: "Next Structure Stage", value: "Level 6 Superstructure Cleared to Pour", tone: "neutral" },
      ],
    },
    elevationLevelsLit: 4,
    showWing3dcp: true,
    showCrane: true,
    showWeighbridgeAlert: false,
    showActiveNcrPins: false,
    showClearedPins: true,
  },
  {
    index: 6,
    code: "07",
    monthLabel: "Month 18 • Handover",
    phaseTitle: "G+8 Topping-Out, As-Built Twin & BSA-63 Handover",
    shortLabel: "07 Handover",
    cueKind: "HANDOVER",
    cueBadge: "HANDED OVER",
    physicalProgressPct: 100,
    scheduleTag: "100% Attested",
    headline: "Complete G+8 + 2B + 3DCP HQ handed over with LiDAR as-built verification and audit-ready BSA-63 ZIP.",
    systemStory:
      "Tower crane dismantled, curtain wall & interiors completed, LiDAR scan reconciled against LOD400 BIM, and every event from Day 0 planning to final RA Bill sealed into one SHA-256 hash-chained BSA Section 63 Dossier (.zip) for the owner, lender, and operations team.",
    focusElementId: null,
    activeModuleWindow: {
      routeLabel: "/closeout/audit-vault • /handover/as-built",
      windowTitle: "BSA Section 63 Arbitration Dossier & Digital Twin Handover",
      primaryHref: "/closeout/audit-vault",
      primaryCta: "Open BSA-63 Vault",
      secondaryHref: "/handover/as-built",
      secondaryCta: "Open As-Built Handover",
      attestationLevel: "L0–L4 Complete Cryptographic Chain",
      ledgerRows: [
        { label: "Completed Asset", value: "G+8 + 2B Campus + 3DCP R&D Wing (100%)", tone: "ok" },
        { label: "Hash Chain Integrity", value: "SHA-256 + RFC 3161 TSA Verified", tone: "ok" },
        { label: "Handover Bundle", value: "QCT-HQ-01-BSA63-Arbitration-Dossier.zip", tone: "ok" },
        { label: "Client Operations Twin", value: "Live As-Built Model & Maintenance Ledger", tone: "ok" },
      ],
    },
    elevationLevelsLit: 5,
    showWing3dcp: true,
    showCrane: false,
    showWeighbridgeAlert: false,
    showActiveNcrPins: false,
    showClearedPins: true,
  },
];

interface ProjectLifecycleTimelapseProps {
  theme?: "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

function cueBadgeClass(kind: LifecycleStageSpec["cueKind"], isLight: boolean): string {
  switch (kind) {
    case "ACTIVE_HALT":
    case "BILLING_LOCK":
      return isLight
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-red-500/40 bg-red-500/15 text-red-300";
    case "HALT_CLEARED":
    case "HANDOVER":
      return isLight
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    case "LIVE_HSE":
      return isLight
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-amber-500/40 bg-amber-500/15 text-amber-300";
    default:
      return isLight
        ? "border-sky-200 bg-sky-50 text-sky-700"
        : "border-sky-500/40 bg-sky-500/15 text-sky-300";
  }
}

function rowToneClass(tone: "ok" | "warn" | "hold" | "neutral" | undefined, isLight: boolean): string {
  switch (tone) {
    case "hold":
      return isLight ? "text-red-700 font-medium" : "text-red-300 font-medium";
    case "warn":
      return isLight ? "text-amber-700 font-medium" : "text-amber-300 font-medium";
    case "ok":
      return isLight ? "text-emerald-700 font-medium" : "text-emerald-300 font-medium";
    default:
      return isLight ? "text-zinc-800" : "text-zinc-200";
  }
}

export function ProjectLifecycleTimelapse({
  theme = "dark",
  compact = false,
  initialStage = 3,
  onStageChange,
}: ProjectLifecycleTimelapseProps) {
  const isLight = theme === "light";
  const [stageIdx, setStageIdx] = useState<number>(initialStage);
  const [playing, setPlaying] = useState<boolean>(false);

  const stage = QCT_HQ_LIFECYCLE_STAGES[stageIdx] || QCT_HQ_LIFECYCLE_STAGES[0];

  const selectStage = (next: number, stopPlay = false) => {
    const clamped = Math.max(0, Math.min(QCT_HQ_LIFECYCLE_STAGES.length - 1, next));
    if (stopPlay) setPlaying(false);
    setStageIdx(clamped);
    const target = QCT_HQ_LIFECYCLE_STAGES[clamped];
    onStageChange?.(clamped, target.focusElementId);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setStageIdx((prev) => {
        const next = prev + 1;
        if (next >= QCT_HQ_LIFECYCLE_STAGES.length) {
          setPlaying(false);
          return prev;
        }
        onStageChange?.(next, QCT_HQ_LIFECYCLE_STAGES[next].focusElementId);
        return next;
      });
    }, 3400);
    return () => clearInterval(timer);
  }, [playing, onStageChange]);

  const handleTogglePlay = () => {
    if (!playing && stageIdx >= QCT_HQ_LIFECYCLE_STAGES.length - 1) {
      selectStage(0, false);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  const containerCls = isLight
    ? "rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-sm"
    : "rounded-2xl border border-zinc-800 bg-zinc-900/60 text-zinc-100";

  const subCardCls = isLight
    ? "rounded-xl border border-zinc-200 bg-slate-50/90"
    : "rounded-xl border border-zinc-800 bg-zinc-950/80";

  return (
    <section className={`${containerCls} ${compact ? "p-4 space-y-4" : "p-5 sm:p-6 space-y-5"}`}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            <span>End-to-End Project Time-Lapse • QCT-HQ-01</span>
          </div>
          <h2 className={`${compact ? "text-base" : "text-lg"} font-semibold tracking-tight`}>
            From Day 0 Spatial Planning to BSA-63 Handover
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => selectStage(stageIdx - 1, true)}
            disabled={stageIdx === 0}
            aria-label="Previous stage"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${
              isLight
                ? "border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-medium transition cursor-pointer ${
              isLight
                ? "bg-zinc-900 text-white hover:bg-zinc-800"
                : "bg-zinc-100 text-zinc-950 hover:bg-white"
            }`}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Pause" : stageIdx === QCT_HQ_LIFECYCLE_STAGES.length - 1 ? "Replay" : "Play Time-Lapse"}
          </button>
          <button
            type="button"
            onClick={() => selectStage(stageIdx + 1, true)}
            disabled={stageIdx === QCT_HQ_LIFECYCLE_STAGES.length - 1}
            aria-label="Next stage"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${
              isLight
                ? "border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrubbable Timeline Slider + Stage Cue Pills */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono text-zinc-500 shrink-0">Month 1</span>
          <input
            type="range"
            min={0}
            max={QCT_HQ_LIFECYCLE_STAGES.length - 1}
            step={1}
            value={stageIdx}
            onChange={(e) => selectStage(Number(e.target.value), true)}
            aria-label="Project lifecycle time-lapse slider"
            className={`flex-1 h-1.5 rounded-lg cursor-pointer ${
              isLight ? "accent-zinc-900" : "accent-zinc-100"
            }`}
          />
          <span className="text-[11px] font-mono text-zinc-500 shrink-0">Month 18</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {QCT_HQ_LIFECYCLE_STAGES.map((st) => {
            const active = st.index === stageIdx;
            const passed = st.index < stageIdx;
            return (
              <button
                key={st.code}
                type="button"
                onClick={() => selectStage(st.index, true)}
                className={`rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                  active
                    ? isLight
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-zinc-100 text-zinc-950"
                    : passed
                      ? isLight
                        ? "border-zinc-300 bg-zinc-100 text-zinc-700 hover:border-zinc-400"
                        : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                      : isLight
                        ? "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-500 hover:border-zinc-700"
                }`}
              >
                <div className="text-[10px] font-mono font-semibold truncate">{st.shortLabel}</div>
                <div className={`text-[9px] truncate ${active ? "opacity-80" : "opacity-65"}`}>
                  {st.cueBadge}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Left Elevation & Narrative | Right Synced LiveView Module Window */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1.15fr] gap-4">
        {/* Left: Stage Progress, Architectural Section Graphic & Story */}
        <div className={`${subCardCls} p-4 flex flex-col justify-between gap-4`}>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-zinc-500">
                STAGE {stage.code} / 07 • {stage.monthLabel}
              </span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${cueBadgeClass(stage.cueKind, isLight)}`}>
                {stage.cueBadge}
              </span>
            </div>

            <h3 className="text-base font-semibold tracking-tight">{stage.phaseTitle}</h3>
            <p className={`text-xs font-medium leading-relaxed ${isLight ? "text-zinc-800" : "text-zinc-200"}`}>
              {stage.headline}
            </p>
            <p className={`text-xs leading-relaxed ${isLight ? "text-zinc-600" : "text-zinc-400"}`}>
              {stage.systemStory}
            </p>
          </div>

          {/* Minimalist Interactive Architectural Section Diagram */}
          <div
            className={`rounded-lg border p-3 space-y-2 ${
              isLight ? "border-zinc-200 bg-white" : "border-zinc-800/80 bg-zinc-900/60"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span>QCT-HQ-01 ELEVATION STATE</span>
              <span>
                {stage.physicalProgressPct}% COMPLETE • {stage.scheduleTag}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 pt-1 min-h-[112px]">
              {/* Site West: Weighbridge + Crane */}
              <div className="flex flex-col items-end justify-end gap-1.5 h-full">
                {stage.showCrane && (
                  <div className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-400">
                    TC-01 • 15 m/s
                  </div>
                )}
                <div
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                    stage.showWeighbridgeAlert
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-400"
                      : isLight
                        ? "border-zinc-200 bg-zinc-50 text-zinc-500"
                        : "border-zinc-800 bg-zinc-950 text-zinc-500"
                  }`}
                >
                  {stage.showWeighbridgeAlert ? "WB-0608 (-2.84%)" : "North Gate WB"}
                </div>
              </div>

              {/* Center Tower Section (L8 down to B2) */}
              <div className="w-36 sm:w-44 space-y-1">
                {/* L6–L8 */}
                <div
                  className={`h-6 rounded border text-[9px] font-mono flex items-center justify-center transition-all ${
                    stage.elevationLevelsLit >= 5
                      ? isLight
                        ? "border-zinc-800 bg-zinc-800 text-white"
                        : "border-zinc-300 bg-zinc-200 text-zinc-950"
                      : stage.elevationLevelsLit >= 4
                        ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                        : "border-dashed border-zinc-600/50 text-zinc-500"
                  }`}
                >
                  L6–L8 Crown {stage.elevationLevelsLit >= 5 ? "✓" : ""}
                </div>

                {/* L5 Cantilever */}
                <div
                  className={`h-6 -mx-2 rounded border text-[9px] font-mono flex items-center justify-between px-2 transition-all ${
                    stage.showActiveNcrPins
                      ? "border-red-500/70 bg-red-500/20 text-red-400"
                      : stage.elevationLevelsLit >= 3
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                        : "border-dashed border-zinc-600/40 text-zinc-500"
                  }`}
                >
                  <span>L5 +18.6m</span>
                  <span>{stage.showActiveNcrPins ? "2 HOLDS" : stage.elevationLevelsLit >= 3 ? "CLEARED" : "PLAN"}</span>
                </div>

                {/* G–L4 */}
                <div
                  className={`h-8 rounded border text-[9px] font-mono flex items-center justify-center transition-all ${
                    stage.elevationLevelsLit >= 2
                      ? isLight
                        ? "border-zinc-400 bg-zinc-200 text-zinc-800"
                        : "border-zinc-600 bg-zinc-800 text-zinc-200"
                      : "border-dashed border-zinc-600/40 text-zinc-500"
                  }`}
                >
                  G–L4 Frame & Core
                </div>

                {/* B1–B2 Substructure */}
                <div
                  className={`h-5 rounded border text-[9px] font-mono flex items-center justify-between px-2 transition-all ${
                    stage.elevationLevelsLit >= 1
                      ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-400"
                      : "border-dashed border-zinc-600/40 text-zinc-500"
                  }`}
                >
                  <span>B1–B2 Raft</span>
                  <span>{stage.showClearedPins ? "A-1 ✓" : "T0"}</span>
                </div>
              </div>

              {/* Site East: 3DCP R&D Wing */}
              <div className="flex flex-col items-start justify-end h-full">
                <div
                  className={`text-[9px] font-mono px-2 py-2 rounded border transition-all ${
                    stage.showWing3dcp
                      ? isLight
                        ? "border-zinc-400 bg-zinc-100 text-zinc-800"
                        : "border-zinc-600 bg-zinc-800/80 text-zinc-200"
                      : "border-dashed border-zinc-600/40 text-zinc-500"
                  }`}
                >
                  3DCP R&D Wing
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Synced LiveView Module Window Flipper */}
        <div className={`${subCardCls} overflow-hidden flex flex-col justify-between`}>
          <div>
            {/* Window Title Bar */}
            <div
              className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/90"
              }`}
            >
              <div className="flex items-center gap-2">
                {stage.cueKind === "ACTIVE_HALT" || stage.cueKind === "BILLING_LOCK" ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-red-500" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                )}
                <span className="text-[11px] font-mono text-zinc-500">
                  {stage.activeModuleWindow.routeLabel}
                </span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                {stage.activeModuleWindow.attestationLevel}
              </span>
            </div>

            {/* Window Body */}
            <div className="p-4 space-y-3">
              <div className="text-sm font-semibold tracking-tight">
                {stage.activeModuleWindow.windowTitle}
              </div>

              <div className="space-y-2">
                {stage.activeModuleWindow.ledgerRows.map((row) => (
                  <div
                    key={row.label}
                    className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isLight
                        ? "border-zinc-200 bg-white"
                        : "border-zinc-800/80 bg-zinc-900/50"
                    }`}
                  >
                    <span className="text-zinc-500 text-[11px]">{row.label}</span>
                    <span className={`text-[11px] font-mono ${rowToneClass(row.tone, isLight)}`}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Direct Action Links into Live Windows */}
          <div
            className={`px-4 py-3 border-t flex flex-wrap items-center gap-2 ${
              isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/50"
            }`}
          >
            <Link
              href={stage.activeModuleWindow.primaryHref}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                isLight
                  ? "bg-zinc-900 text-white hover:bg-zinc-800"
                  : "bg-zinc-100 text-zinc-950 hover:bg-white"
              }`}
            >
              {stage.activeModuleWindow.primaryCta} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={stage.activeModuleWindow.secondaryHref}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
                isLight
                  ? "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                  : "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              {stage.activeModuleWindow.secondaryCta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
