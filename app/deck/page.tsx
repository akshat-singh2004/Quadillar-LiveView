"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileCheck2,
  GitBranch,
  HardHat,
  Layers,
  Lock,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Unlock,
  Wind,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { ProjectLifecycleTimelapse } from "@/components/demo/ProjectLifecycleTimelapse";
import { isSandboxMode, SANDBOX_PUBLIC_URL } from "@/lib/sandbox/mode";
import { PLATFORM_METRICS, PLATFORM_VERSION } from "@/lib/v2/platformManifest";

interface ReadinessRail {
  id: string;
  label: string;
  status: string;
  detail: string;
}

interface ReadinessInfo {
  apiVersion?: string;
  liveCount?: number;
  totalRails?: number;
  moneyActionsEnabled?: boolean;
  dpdpAiVendorPolicy?: string;
  rails?: ReadinessRail[];
}

const SLIDE_TITLES = [
  "01 • Vision",
  "02 • The ₹ Leak",
  "03 • 6-Role OS",
  "04 • G0–G7 Gates",
  "05 • Live Engines",
  "06 • Live Rail Atlas",
  "07 • Security",
  "08 • Pilot & Limits",
  "09 • 3D Simulation",
];

const ROLE_PLAYBOOKS = [
  {
    id: "sponsor",
    role: "Developer / Homeowner",
    question: "Is my money safe, is the site on schedule, and is anything broken?",
    oneTap: "Approve & Release Stage",
    workflowDetail:
      "Sees clear release status: Safe-to-Certify / Hold, schedule variance, and open faults. Certification freezes (HTTP 423) with exact code & rupee reasons if any physics lock, Signal Fusion conflict, or NCR lien is open; live bank disbursement stays gated (MONEY_ACTIONS=false) until formal escrow onboarding.",
    wire: "liveInterlockBridge + project-ledger writeGate → HTTP 423 Write Freeze / HTTP 409 Payout Gate",
  },
  {
    id: "engineer",
    role: "Site Engineer (Field)",
    question: "Let me talk or snap a photo in 10 seconds and get back to the slab.",
    oneTap: "Hold Mic or Send WhatsApp Note",
    workflowDetail:
      "Speaks in Hinglish: 'Challan 8841 aaya, 12 bag cement kam hai, Slab B2 pour start.' The parser automatically splits one message into Gate Inward variance, Pour Card entry, and SHA-256 photo evidence.",
    wire: "/api/v2/whatsapp-webhook + /api/v2/vernacular-intake → v2_gate_events + v2_media_assets",
  },
  {
    id: "seor",
    role: "Architect / SEOR / MEP",
    question: "Make sure nobody builds off an old drawing or strips formwork early.",
    oneTap: "Drop PDF/IFC → Freeze Revision",
    workflowDetail:
      "Freezes GFC Rev R2 with SHA-256 and generates printable site QR tags. Scanning an older sheet on site flashes RED: SUPERSEDED. Cube/NDT/Maturity failures automatically raise a hold card.",
    wire: "v2_drawing_revisions + /site/qr-anchors + IS 456 / IS 13311 / ASTM C1074 gates",
  },
  {
    id: "qs",
    role: "QS / Billing & Accountant",
    question: "Give me an error-free RA Bill and a Tally XML that imports on the first try.",
    oneTap: "Generate Certified RA Bill + Tally XML",
    workflowDetail:
      "Pulls verified IS 1200 e-MB measurements, applies Clause 10CA escalation, deducts Clause 42 material wastage & open NCR liens, computes GST/TDS/BOCW/Retention, and exports balanced Tally Prime XML.",
    wire: "/api/v2/cpwd-billing + /api/v2/clause42-eot → /api/v2/project-ledger/export",
  },
  {
    id: "contractor",
    role: "Contractor / Sub-Contractor",
    question: "Tell me exactly what to fix so my held money gets released.",
    oneTap: "Upload Remediation Photo",
    workflowDetail:
      "Opens a clean Fix-It list showing the exact ₹ amount held next to each defect. Uploading geotagged remediation proof (+ NABL lab ref for structural holds) routes to the SEOR for maker-checker verification so approved holds settle cleanly on the next RA Bill.",
    wire: "ncr_escrow_gates → REMEDIATION_PHOTO + NABL Proof → SEOR Maker-Checker → Next RA Bill Settlement",
  },
  {
    id: "lender",
    role: "Bank Valuer / RERA / Arbitrator",
    question: "Prove none of these dates, photos, or measurements were backdated.",
    oneTap: "Download BSA Sec. 63 Dossier (.zip)",
    workflowDetail:
      "Read-only oversight mode with zero edit buttons anywhere. Exports the full hash-chained ledger, certificates, and verification pack in one click—any file can be verified publicly at /verify.",
    wire: "/api/v2/project-ledger/dossier + /closeout/verify-dossier + DB WORM append-only triggers",
  },
];

const ARTIFACT_GATES = [
  {
    key: "G1",
    name: "G1 • 3D BIM (.ifc / .rvt / .glb)",
    unlocks: ["3D Digital Twin", "VR Walkthrough", "BIM Clash Matrix", "Rebar BBS", "Workspace"],
  },
  {
    key: "G2",
    name: "G2 • Frozen GFC Sheets (.pdf / .dwg)",
    unlocks: ["Controlled Redline Canvas", "Site QR Drawing Anchors", "Stage 1 Blueprint Freeze"],
  },
  {
    key: "G3",
    name: "G3 • Itemized BOQ (.csv / .xlsx)",
    unlocks: ["IS 1200 e-MB", "Clause 10CA Escalation", "Clause 42 Material Recon"],
  },
  {
    key: "G4",
    name: "G4 • Baseline Schedule (.xer / .xml)",
    unlocks: ["Critical Path Gantt (CPM)", "4D BIM Sequence (with G1)", "Hindrance & EOT Delay"],
  },
  {
    key: "G5",
    name: "G5 • Field Reality (DPR / Photos / LiDAR)",
    unlocks: ["NCR Quality Liens", "Pour Cards & Cubes", "PTW Safety", "Gate Inward", "Scan-vs-BIM (with G1)"],
  },
  {
    key: "G6",
    name: "G6 • Certified e-MB & RA Bills",
    unlocks: ["EVM S-Curve (PV/EV/AC)", "Tally Prime XML Export", "Server-Verified Escrow Release"],
  },
  {
    key: "G7",
    name: "G7 • Sensors & NABL Lab Reports",
    unlocks: ["Concrete Maturity Curves", "NDT UPV & SonReb Register", "BSA Sec. 63 Audit Vault"],
  },
];

const HINGLISH_SAMPLES = [
  {
    label: "RMC Shortage + Grade Alert",
    text: "Challan CH-4412 aaya hai, 6.0 cum M30 bola tha par batch slip pe 5.4 cum hai aur slump 145mm aa raha hai, Slab B2 pour hold karo.",
    parsed: {
      module: "Gate Inward + NCR Hold",
      shortage: "-0.60 m³ (-10.0% variance)",
      quality: "Slump 145 mm > IS 456 band → Auto-NCR raised",
      lien: "₹42,000 withheld on next RA Bill until SEOR disposition",
    },
  },
  {
    label: "Crane Wind Lockout",
    text: "Tower crane 01 anemometer 16.4 m/s cross ho gaya hai, Level 4 rebar hoisting chal rahi hai, turant lock karo.",
    parsed: {
      module: "PTW Safety + Hindrance Log",
      shortage: "Wind 16.4 m/s ≥ 15.0 m/s (IS 875 lockout)",
      quality: "PTW #04 suspended • Crane hoisting locked",
      lien: "Force majeure hindrance logged for EOT concurrency check",
    },
  },
  {
    label: "Steel Rebar Shortage",
    text: "UP32 truck 18.2 MT Fe550D steel laya tha par weighbridge net 17.65 MT nikla, challan 550 kg zyada billed hai.",
    parsed: {
      module: "Weighbridge + Clause 42",
      shortage: "-550 kg (-3.02% exceeds ±2% steel norm)",
      quality: "2× Penal recovery flagged under CPWD Clause 42",
      lien: "₹68,200 debit queued against supplier bill",
    },
  },
];

async function sha256Hex(str: string): Promise<string> {
  const buf = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function InteractiveDeckPage() {
  const [slide, setSlide] = useState(0);
  const [readiness, setReadiness] = useState<ReadinessInfo | null>(null);
  const [activeRole, setActiveRole] = useState(ROLE_PLAYBOOKS[0].id);
  const [enabledGates, setEnabledGates] = useState<Record<string, boolean>>({
    G1: true,
    G2: true,
    G3: true,
    G4: false,
    G5: true,
    G6: false,
    G7: false,
  });

  // Live Interactive Lab State (Slide 5)
  const [hinglishIdx, setHinglishIdx] = useState(0);
  const [cementTheoreticalBags, setCementTheoreticalBags] = useState(1000);
  const [cementActualBags, setCementActualBags] = useState(1065);
  const [windMs, setWindMs] = useState(11.2);
  const [upvKms, setUpvKms] = useState(3.85);
  const [grossBillInr, setGrossBillInr] = useState(2500000);
  const [ncrLienInr, setNcrLienInr] = useState(110000);
  const [liveSealHash, setLiveSealHash] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v2/readiness", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ReadinessInfo | null) => {
        if (d) {
          if (isSandboxMode() && Array.isArray(d.rails)) {
            d.rails = d.rails.map((rail) =>
              rail.id === "supabase_core" && rail.status === "MISSING"
                ? {
                    ...rail,
                    status: "SANDBOX",
                    detail: "Production PostgreSQL & private Storage are intentionally isolated from public Sandbox.",
                  }
                : rail
            );
          }
          setReadiness(d);
        }
      })
      .catch(() => {});
  }, []);

  const nextSlide = useCallback(() => {
    setSlide((s) => Math.min(SLIDE_TITLES.length - 1, s + 1));
  }, []);

  const prevSlide = useCallback(() => {
    setSlide((s) => Math.max(0, s - 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        nextSlide();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevSlide();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextSlide, prevSlide]);

  // Clause 42 Cement Math (±3% permissible variation, 2x penal rate on excess)
  const clause42 = useMemo(() => {
    const allowedMax = cementTheoreticalBags * 1.03;
    const excessBags = Math.max(0, Math.round(cementActualBags - allowedMax));
    const variancePct =
      cementTheoreticalBags > 0
        ? Number((((cementActualBags - cementTheoreticalBags) / cementTheoreticalBags) * 100).toFixed(2))
        : 0;
    const bagRate = 410;
    const penalRecoveryInr = excessBags * bagRate * 2;
    return { variancePct, excessBags, penalRecoveryInr, breached: excessBags > 0 };
  }, [cementTheoreticalBags, cementActualBags]);

  // Billing Cascade Math (GST 18%, TDS 2%, BOCW 1%, Retention 5%, NCR Lien)
  const billing = useMemo(() => {
    const gst = Math.round(grossBillInr * 0.18);
    const tds = Math.round(grossBillInr * 0.02);
    const bocw = Math.round(grossBillInr * 0.01);
    const retention = Math.round(grossBillInr * 0.05);
    const netPayable = Math.max(0, grossBillInr + gst - tds - bocw - retention - ncrLienInr);
    return { gst, tds, bocw, retention, netPayable };
  }, [grossBillInr, ncrLienInr]);

  const selectedRoleObj = useMemo(
    () => ROLE_PLAYBOOKS.find((r) => r.id === activeRole) || ROLE_PLAYBOOKS[0],
    [activeRole]
  );

  const toggleGate = (key: string) => {
    setEnabledGates((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const unlockedCount = useMemo(
    () =>
      ARTIFACT_GATES.filter((g) => enabledGates[g.key]).reduce(
        (sum, g) => sum + g.unlocks.length,
        0
      ),
    [enabledGates]
  );

  const runLiveSeal = async () => {
    const h = await sha256Hex(
      JSON.stringify({
        engine: "quadillar-liveview-deck-lab",
        grossBillInr,
        ncrLienInr,
        netPayable: billing.netPayable,
        clause42ExcessBags: clause42.excessBags,
        windMs,
        upvKms,
        sealedAt: new Date().toISOString(),
      })
    );
    setLiveSealHash(h);
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Top Minimal Deck Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/96 lg:bg-[#09090B]/90 lg:backdrop-blur-xl ql-safe-x sm:px-6 min-h-[56px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-zinc-950 flex items-center justify-center group">
            <QuadillarLogo size={22} mode="mark" className="text-white" strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold tracking-tight truncate">
              Quadillar LiveView
            </div>
            <div className="ql-hide-micro tabular-nums text-[10px] font-mono text-zinc-400">
              v{readiness?.apiVersion || PLATFORM_VERSION} •{" "}
              {readiness ? `${readiness.liveCount}/${readiness.totalRails} Rails Live` : "Live Telemetry"}
            </div>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 overflow-x-auto">
          {SLIDE_TITLES.map((t, i) => (
            <button
              key={t}
              type="button"
              onClick={() => setSlide(i)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition cursor-pointer whitespace-nowrap ${
                slide === i
                  ? "bg-zinc-100 text-zinc-950 font-semibold"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <WorkspaceControls compact />
          <Link
            href="/manual"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white hover:border-zinc-600 transition"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Manual
          </Link>
          <Link
            href="/changelog"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white hover:border-zinc-600 transition"
          >
            <GitBranch className="h-3.5 w-3.5" />
            Roadmap
          </Link>
          <Link
            href="/login"
            className="ql-touch-target inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition"
          >
            Open OS
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Progress Hairline */}
      <div className="h-0.5 bg-zinc-900 w-full">
        <div
          className="h-full bg-gradient-to-r from-sky-400 via-zinc-100 to-emerald-400 transition-all duration-300"
          style={{ width: `${((slide + 1) / SLIDE_TITLES.length) * 100}%` }}
        />
      </div>

      {/* Main Slide Canvas */}
      <main className="flex-1 flex items-center justify-center ql-safe-x sm:px-8 py-6 sm:py-12">
        <div key={slide} className="ql-surface-enter ql-wall-container w-full max-w-6xl space-y-8">
          {/* SLIDE 0: COVER */}
          {slide === 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-[11px] font-mono text-zinc-300">
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  <span>Universal Construction Governance OS • Built for Indian Execution</span>
                </div>

                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.06] text-white">
                  Zero ghost data.
                  <br />
                  <span className="text-zinc-400">From site WhatsApp to certified RA Bill.</span>
                </h1>

                <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed">
                  Quadillar LiveView replaces scattered Excel sheets, verbal DPRs, superseded PDFs,
                  and disputed contractor bills with one artifact-gated operating system where every
                  measurement, drawing, quality hold, and rupee release is cryptographically linked.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSlide(4)}
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 hover:bg-white px-5 py-3 text-sm font-semibold text-zinc-950 transition cursor-pointer"
                  >
                    <Play className="h-4 w-4" />
                    Try Live Interactive Engines
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/70 hover:bg-zinc-800 px-5 py-3 text-sm font-medium text-zinc-100 transition cursor-pointer"
                  >
                    Walk Through Deck
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {[
                    {
                      k: "Active Rails",
                      v:
                        readiness?.liveCount !== undefined && readiness?.totalRails !== undefined
                          ? `${readiness.liveCount}/${readiness.totalRails} LIVE`
                          : "Live API Probe",
                    },
                    {
                      k: "CI Verification",
                      v: `${PLATFORM_METRICS.phaseChecksCount} Checks / ${PLATFORM_METRICS.ciGateCount} Gates`,
                    },
                    { k: "IoT & Edge Streams", v: `${PLATFORM_METRICS.iotStreamCount} Categories` },
                    { k: "Offline Field Queue", v: "168 hrs PWA" },
                  ].map((m) => (
                    <div key={m.k} className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-3">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">{m.k}</div>
                      <div className="text-base font-mono font-semibold text-zinc-100 mt-0.5">{m.v}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col items-center justify-center">
                <div className="relative rounded-3xl border border-zinc-800/90 bg-gradient-to-b from-zinc-900/90 to-zinc-950 p-10 sm:p-12 shadow-2xl flex flex-col items-center gap-6 w-full max-w-md">
                  <div className="absolute -inset-px rounded-3xl bg-gradient-to-tr from-sky-500/10 via-transparent to-emerald-500/10 pointer-events-none" />
                  <QuadillarLogo size={172} mode="draw" className="text-white relative" strokeWidth={2} />
                  <div className="text-center space-y-1 relative">
                    <div className="text-xs font-mono uppercase tracking-[0.25em] text-zinc-300">
                      Quadillar LiveView
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      Spatial CDE • Field Truth • CPWD Billing • BSA Sec. 63
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 1: THE PROBLEM */}
          {slide === 1 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-amber-400">
                  02 • Why Indian Sites Bleed Margin
                </div>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                  Construction fails in the handoff between field, drawings, and accounts.
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    stat: "Unreconciled",
                    title: "Material Challan vs. BOQ Gaps",
                    body: "RMC, TMT steel, and cement challans live on paper slips while theoretical BOQ norms sit in office spreadsheets — letting shortages surface after RA Bills are certified.",
                  },
                  {
                    stat: "Rev Mismatch",
                    title: "Superseded Drawing Rework",
                    body: "Site teams often work off WhatsApp-forwarded Rev R0 PDFs after the SEOR issued Rev R2 — causing avoidable chipping, rebar rework, and variation claims.",
                  },
                  {
                    stat: "3–14 Day Lag",
                    title: "RA Bill Reconciliation Drift",
                    body: "IS 1200 measurement sheets, Clause 10CA escalations, and quality holds are re-typed manually into Excel and re-keyed into Tally Prime weeks after the pour.",
                  },
                  {
                    stat: "Weak Lineage",
                    title: "Fragmented Dispute Evidence",
                    body: "When lenders, RERA, or arbitrators question a pour date, cube test, or hindrance log, teams struggle to show an unbroken hash-chained record.",
                  },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3"
                  >
                    <div className="text-2xl font-mono font-semibold text-amber-300">{card.stat}</div>
                    <div className="text-sm font-semibold text-zinc-100">{card.title}</div>
                    <p className="text-xs text-zinc-400 leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 2: 6-ROLE ZERO-THINKING OS */}
          {slide === 2 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-sky-400">
                  03 • Role-Based Execution Architecture
                </div>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                  Role-specific operational surfaces with automated engineering and commercial compliance.
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 space-y-2">
                  {ROLE_PLAYBOOKS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setActiveRole(r.id)}
                      className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer flex items-center justify-between gap-2 ${
                        activeRole === r.id
                          ? "border-zinc-200 bg-zinc-100 text-zinc-950 font-semibold"
                          : "border-zinc-800 bg-zinc-900/50 text-zinc-200 hover:border-zinc-600"
                      }`}
                    >
                      <span className="text-xs sm:text-sm">{r.role}</span>
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    </button>
                  ))}
                </div>

                <div className="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono uppercase text-zinc-400">
                      What {selectedRoleObj.role} Actually Wants
                    </div>
                    <div className="text-lg sm:text-xl font-medium text-white">
                      “{selectedRoleObj.question}”
                    </div>
                  </div>

                  <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-sky-300">
                        Primary Governed Action
                      </div>
                      <div className="text-sm font-semibold text-white mt-0.5">
                        {selectedRoleObj.oneTap}
                      </div>
                    </div>
                    <span className="rounded-lg bg-sky-400/20 border border-sky-400/40 px-3 py-1 text-[11px] font-mono text-sky-200">
                      1-TAP WORKFLOW
                    </span>
                  </div>

                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {selectedRoleObj.workflowDetail}
                  </p>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs font-mono text-emerald-300">
                    <span className="text-zinc-500">LIVE WIRE: </span>
                    {selectedRoleObj.wire}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 3: INTERACTIVE G0-G7 ARTIFACT GATE SIMULATOR */}
          {slide === 3 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                    04 • Molecular Pre-Upload vs. Post-Upload Law
                  </div>
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                    No upstream file, no hallucinated downstream charts.
                  </h2>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2 text-xs font-mono">
                  Modules Unlocked:{" "}
                  <span className="text-emerald-300 font-semibold">{unlockedCount}</span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl">
                Toggle any baseline artifact below to simulate how <code className="text-zinc-200">GET /api/v2/project-readiness</code> and{" "}
                <code className="text-zinc-200">{"<ProjectArtifactGate />"}</code> progressively mount real modules in Production without loading WebGL bundles or fake rows at State 0.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ARTIFACT_GATES.map((g) => {
                  const active = Boolean(enabledGates[g.key]);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => toggleGate(g.key)}
                      className={`text-left rounded-2xl border p-4 transition cursor-pointer space-y-3 ${
                        active
                          ? "border-emerald-500/40 bg-emerald-500/[0.06]"
                          : "border-zinc-800 bg-zinc-900/40 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-zinc-100">{g.name}</span>
                        {active ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                            <Unlock className="h-3 w-3" /> VERIFIED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[10px] font-mono text-zinc-400">
                            <Lock className="h-3 w-3" /> LOCKED
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {g.unlocks.map((u) => (
                          <span
                            key={u}
                            className={`rounded-md px-2 py-0.5 text-[11px] ${
                              active
                                ? "bg-zinc-950 text-zinc-200 border border-zinc-700"
                                : "bg-zinc-950/60 text-zinc-500 border border-zinc-800/80"
                            }`}
                          >
                            {u}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SLIDE 4: LIVE INTERACTIVE ENGINEERING & COMMERCIAL LAB */}
          {slide === 4 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <div className="text-xs font-mono uppercase tracking-wider text-sky-400">
                  05 • Deterministic Engineering & Commercial Engines
                </div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Real IS / CPWD math & SHA-256 sealing—zero screenshots.
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Hinglish Field Intake */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono text-sky-300">
                      <Mic className="h-3.5 w-3.5" /> Hinglish Voice / WhatsApp Intake
                    </div>
                    <div className="flex gap-1">
                      {HINGLISH_SAMPLES.map((s, idx) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => setHinglishIdx(idx)}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                            hinglishIdx === idx
                              ? "bg-zinc-100 text-zinc-950 font-semibold"
                              : "bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          #{idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200 italic">
                    “{HINGLISH_SAMPLES[hinglishIdx].text}”
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="rounded-lg bg-zinc-950/80 border border-zinc-800 p-2">
                      <span className="text-zinc-500 block">TARGET MODULE</span>
                      <span className="text-zinc-100">{HINGLISH_SAMPLES[hinglishIdx].parsed.module}</span>
                    </div>
                    <div className="rounded-lg bg-zinc-950/80 border border-zinc-800 p-2">
                      <span className="text-zinc-500 block">DETECTION</span>
                      <span className="text-amber-300">{HINGLISH_SAMPLES[hinglishIdx].parsed.shortage}</span>
                    </div>
                    <div className="rounded-lg bg-zinc-950/80 border border-zinc-800 p-2 sm:col-span-2">
                      <span className="text-zinc-500 block">AUTO-INTERLOCK</span>
                      <span className="text-emerald-300">{HINGLISH_SAMPLES[hinglishIdx].parsed.lien}</span>
                    </div>
                  </div>
                </div>

                {/* 2. CPWD Clause 42 Reconciliation */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-300">
                    <Layers className="h-3.5 w-3.5" /> CPWD Clause 42 Cement Variance (±3% Norm)
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">Theoretical Bags: {cementTheoreticalBags}</span>
                      <input
                        type="range"
                        min={500}
                        max={2000}
                        step={50}
                        value={cementTheoreticalBags}
                        onChange={(e) => setCementTheoreticalBags(Number(e.target.value))}
                        className="w-full accent-zinc-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">Actual Consumed: {cementActualBags}</span>
                      <input
                        type="range"
                        min={500}
                        max={2200}
                        step={5}
                        value={cementActualBags}
                        onChange={(e) => setCementActualBags(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </label>
                  </div>
                  <div
                    className={`rounded-xl border p-3 text-xs font-mono ${
                      clause42.breached
                        ? "border-red-500/40 bg-red-500/10 text-red-200"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                    }`}
                  >
                    <div>Variance: {clause42.variancePct}% • Excess Over +3%: {clause42.excessBags} bags</div>
                    <div className="mt-1 font-semibold">
                      {clause42.breached
                        ? `2× Penal Recovery Queued: ₹${clause42.penalRecoveryInr.toLocaleString("en-IN")}`
                        : "Within CPWD Clause 42 ±3% permissible envelope (₹0 recovery)"}
                    </div>
                  </div>
                </div>

                {/* 3. IS 875 Wind + IS 13311 UPV */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300">
                    <Wind className="h-3.5 w-3.5" /> Site Physics: IS 875 Wind & IS 13311 UPV
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">Crane Wind: {windMs.toFixed(1)} m/s</span>
                      <input
                        type="range"
                        min={2}
                        max={22}
                        step={0.5}
                        value={windMs}
                        onChange={(e) => setWindMs(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">Concrete UPV: {upvKms.toFixed(2)} km/s</span>
                      <input
                        type="range"
                        min={2.4}
                        max={4.8}
                        step={0.05}
                        value={upvKms}
                        onChange={(e) => setUpvKms(Number(e.target.value))}
                        className="w-full accent-emerald-400"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div
                      className={`rounded-lg border p-2.5 ${
                        windMs >= 15
                          ? "border-red-500/40 bg-red-500/10 text-red-200"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                      }`}
                    >
                      {windMs >= 15 ? "LOCKOUT: Crane PTW Suspended (≥15 m/s)" : "CLEAR: Hoisting Allowed (<15 m/s)"}
                    </div>
                    <div
                      className={`rounded-lg border p-2.5 ${
                        upvKms < 3.5
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                      }`}
                    >
                      {upvKms >= 4.5
                        ? "IS 13311: Excellent Concrete"
                        : upvKms >= 3.5
                        ? "IS 13311: Good Concrete"
                        : "HOLD: Core / SEOR Review (<3.5)"}
                    </div>
                  </div>
                </div>

                {/* 4. RA Bill + NCR Lien + Live SHA-256 */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-200">
                    <FileCheck2 className="h-3.5 w-3.5" /> IS 1200 RA Bill Cascade + Live SHA-256 Seal
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">
                        Certified e-MB: ₹{(grossBillInr / 100000).toFixed(1)}L
                      </span>
                      <input
                        type="range"
                        min={500000}
                        max={10000000}
                        step={100000}
                        value={grossBillInr}
                        onChange={(e) => setGrossBillInr(Number(e.target.value))}
                        className="w-full accent-zinc-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400 font-mono">
                        Open NCR Lien: ₹{(ncrLienInr / 100000).toFixed(2)}L
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={800000}
                        step={10000}
                        value={ncrLienInr}
                        onChange={(e) => setNcrLienInr(Number(e.target.value))}
                        className="w-full accent-red-400"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono">
                    <div>
                      <div className="text-zinc-400">
                        +GST ₹{billing.gst.toLocaleString("en-IN")} | -TDS/BOCW/Ret ₹
                        {(billing.tds + billing.bocw + billing.retention).toLocaleString("en-IN")}
                      </div>
                      <div className="text-sm font-semibold text-emerald-300 mt-0.5">
                        Net Release: ₹{billing.netPayable.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runLiveSeal()}
                      className="rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-950 cursor-pointer"
                    >
                      Seal SHA-256
                    </button>
                  </div>
                  {liveSealHash && (
                    <div className="text-[10px] font-mono text-emerald-300 truncate">
                      LIVE BROWSER DIGEST: {liveSealHash}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: COMPLETE 26-RAIL PLATFORM ATLAS */}
          {slide === 5 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono uppercase tracking-wider text-sky-400">
                    06 • Live System Telemetry (/api/v2/readiness)
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                    Every active engineering, spatial, commercial & audit rail in one codebase.
                  </h2>
                </div>
                <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono text-emerald-300">
                  {readiness ? `${readiness.liveCount} LIVE / ${readiness.totalRails} TOTAL RAILS` : "SYNCING LIVE RAILS…"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[58vh] overflow-y-auto pr-1">
                {(readiness?.rails || []).map((rail) => (
                  <div
                    key={rail.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-zinc-100 leading-snug">
                        {rail.label}
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono ${
                          rail.status === "LIVE"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                        }`}
                      >
                        {rail.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{rail.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 6: HARDENED SECURITY & RBAC */}
          {slide === 6 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                  07 • Verified Security & Governance Boundary
                </div>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                  {PLATFORM_METRICS.phaseChecksCount} automated adversarial, security & engineering checks pass across {PLATFORM_METRICS.ciGateCount} CI gates.
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    icon: ShieldCheck,
                    badge: "SEOR + MAKER-CHECKER",
                    title: "RBAC, Life-Safety Lock & Reversals",
                    points: [
                      "Primary Owner, Endorsed Admin & Custom Capability RBAC with mid-session revocation (HTTP 403).",
                      "LIFE_SAFETY_LOCK blocks Employer/Owner from overriding SEOR + NABL on structural holds.",
                      "Append-only compensating reversals with maker-checker co-sign and anti-coercion churn alerts.",
                    ],
                  },
                  {
                    icon: Lock,
                    badge: "LIVE O(1) RPC + HTTP 423",
                    title: "Ledger Integrity & Write-Time Freeze",
                    points: [
                      "Production O(1) row-locked Postgres ledger RPC (project_ledger_heads with RLS) verified live.",
                      "POST /api/v2/project-ledger freezes RA Bill writes (HTTP 423) on active Wind, Maturity, Geotech, or Fusion locks.",
                      "MONEY_ACTIONS=false keeps live bank transfers disabled until formal RazorpayX escrow onboarding.",
                    ],
                  },
                  {
                    icon: Cpu,
                    badge: "DPDP + ANTI-OVERCLAIM CI",
                    title: "Fail-Closed Routes & Honesty Gates",
                    points: [
                      "All 30 legacy v1 routes and 5 protected v2 endpoints fail closed (HTTP 401/403) on production.",
                      "DPDP Gemini-only production AI routing; offline Raspberry Pi Edge Gateway signs frames with HMAC-SHA256.",
                      "Automated CI guardrails block ghost fixtures, stale version drift, and banned overpromises.",
                    ],
                  },
                ].map((col) => {
                  const Icon = col.icon;
                  return (
                    <div
                      key={col.title}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-5 w-5 text-emerald-400" />
                        <span className="text-[10px] font-mono text-emerald-300">{col.badge}</span>
                      </div>
                      <h3 className="text-base font-semibold text-white">{col.title}</h3>
                      <ul className="space-y-2 text-xs text-zinc-400">
                        {col.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SLIDE 7: PILOT WEDGE & LAUNCH */}
          {slide === 7 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-sky-400">
                  08 • Realistic Pilot Rollout & Explicit Boundaries
                </div>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                  Start with software on one active floor — prove value before adding hardware.
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-2">
                  <div className="text-xs font-mono text-sky-300">STAGE 1 • WEEK 1 (SOFTWARE ONLY)</div>
                  <div className="text-base font-semibold text-white">
                    Excel RA Bill Audit + Hinglish Field Log → Tally XML
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Allow 1–2 days to map the site BOQ and onboard 1 Site Engineer + 1 QS. Run
                    existing Excel RA Bills through IS 1200 / Clause 42 checks and export balanced
                    Tally Prime XML with zero site hardware.
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-2">
                  <div className="text-xs font-mono text-emerald-300">STAGE 2 • WEEKS 2–4 (SINGLE-FLOOR PILOT)</div>
                  <div className="text-base font-semibold text-white">
                    Choke-Point Sensors + Signal Fusion + Edge Spool
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Add 1 hoist counter, 1 mixer power clamp, and weighbridge slips via the local
                    Raspberry Pi Edge Gateway (168h offline buffer) to route 1 targeted discrepancy
                    question per conflict without spamming crews.
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-2">
                  <div className="text-xs font-mono text-amber-300">STAGE 3 • MONTH 2+ (OPTIONAL SCALE-UP)</div>
                  <div className="text-base font-semibold text-white">
                    IFC4 / GFC BIM + Standby Enterprise Integrations
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Upload IFC4/GFC sheets and Primavera P6 .XER schedules as available. Activate
                    standby rails (AWS LiDAR sidecar, Sarvam Voice, eMudhra TSA, or RazorpayX live
                    escrow) only after Stage 1–2 ROI is proven.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                  Realistic Expectations — What We Do Not Promise Today
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-300">
                  <div>• <strong>No Day-1 drones, VR, or 3DCP required:</strong> those are optional/conceptual; core ROI runs on phones, Excel, and choke-point sensors.</div>
                  <div>• <strong>AI never certifies structural safety:</strong> sensors and AI flag variances; SEOR + NABL lab proof remain mandatory to unlock structural holds.</div>
                  <div>• <strong>Live bank transfers are pilot-gated:</strong> RazorpayX runs in deterministic sandbox (MONEY_ACTIONS=false) until formal escrow onboarding.</div>
                  <div>• <strong>Connected sync is 1–3s, event-driven (not sub-second):</strong> offline basements queue locally up to 168h; DigiCert RFC 3161 is active until eMudhra TSA cutover.</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={isSandboxMode() ? "/sandbox" : SANDBOX_PUBLIC_URL}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-3 text-sm font-semibold text-zinc-950 transition"
                >
                  <Play className="h-4 w-4" />
                  Launch Interactive Sandbox
                </a>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 hover:bg-white px-5 py-3 text-sm font-semibold text-zinc-950 transition"
                >
                  <HardHat className="h-4 w-4" />
                  Sign In to Production OS
                </Link>
                <Link
                  href="/manual"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-5 py-3 text-sm font-medium text-zinc-100 transition"
                >
                  <BookOpen className="h-4 w-4" />
                  Read the Operator Manual
                </Link>
                <Link
                  href="/changelog"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 hover:bg-zinc-900 px-5 py-3 text-sm font-medium text-zinc-300 transition"
                >
                  <GitBranch className="h-4 w-4" />
                  View Patch Notes & Open Wires
                </Link>
              </div>
            </div>
          )}

        {slide === 8 && (
          <div className="w-full space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400">
                Slide 09 • Simulated 3D Lifecycle Walkthrough (Reference Build QCT-HQ-01)
              </div>
              <Link
                href="/site/digital-twin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-xs font-mono hover:opacity-80 transition"
              >
                Open 3D BIM Inspector <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2 text-[11px] text-zinc-300 flex flex-wrap gap-x-4 gap-y-1">
              <span><strong className="text-emerald-400 font-mono">VERIFIED LIVE IN CODE:</strong> Hinglish intake, IS 875 / ASTM C1074 / IS 6403 locks, Clause 42 math, HTTP 423 RA Bill freeze & BSA-63 ZIP.</span>
              <span><strong className="text-amber-300 font-mono">SIMULATED 3D VISUALS:</strong> Patrol drone, conceptual 3DCP wing, smartwatch & live bank disbursement.</span>
            </div>
            <ProjectLifecycleTimelapse theme="auto" compact autoPlay />
          </div>
        )}
        </div>

        
      </main>

      {/* Bottom Slide Controls */}
      <footer className="sticky bottom-0 z-20 border-t border-white/[0.08] bg-[#09090B]/96 lg:bg-[#09090B]/90 lg:backdrop-blur-xl ql-safe-x ql-safe-bottom sm:px-6 min-h-[56px] py-2 flex items-center justify-between gap-3">
        <div className="tabular-nums text-[11px] font-mono text-zinc-400">
          Slide {slide + 1} / {SLIDE_TITLES.length}
          <span className="ql-hide-micro hidden sm:inline text-zinc-500"> • Use ← / → keys</span>
        </div>

        <div className="ql-hide-micro hidden sm:flex items-center gap-1.5">
          {SLIDE_TITLES.map((t, i) => (
            <button
              key={t}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={t}
              className="inline-flex h-6 min-w-6 items-center justify-center px-1 cursor-pointer"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  slide === i ? "w-6 bg-zinc-100" : "w-1.5 bg-zinc-700 hover:bg-zinc-500"
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={supportMailto("Quadillar Pitch Deck Inquiry")}
            className="hidden sm:inline-flex items-center rounded-xl border border-white/[0.08] bg-zinc-900/80 px-2.5 py-1.5 text-[11px] font-mono text-zinc-300 hover:text-white hover:bg-zinc-800 transition"
          >
            {SUPPORT_EMAIL}
          </a>
          <button
            type="button"
            onClick={prevSlide}
            disabled={slide === 0}
            className="ql-touch-target inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-mono text-zinc-200 hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            onClick={nextSlide}
            disabled={slide === SLIDE_TITLES.length - 1}
            className="ql-touch-target inline-flex items-center gap-1 rounded-xl bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-mono font-semibold text-zinc-950 disabled:opacity-35 cursor-pointer"
          >
            Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
