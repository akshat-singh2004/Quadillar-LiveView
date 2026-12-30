"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { SlidingPillTabs } from "@/components/ui/CraftControls";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  HardHat,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  X,
  Truck,
} from "lucide-react";

interface RevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

export function Reveal({ children, delayMs = 0, className = "" }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let done = false;
    const revealNow = () => {
      if (done) return;
      done = true;
      setVisible(true);
    };

    const checkViewport = () => {
      const rect = el.getBoundingClientRect();
      // Reveal once element enters, nears, or has already been scrolled past
      if (rect.top <= window.innerHeight + 80) {
        revealNow();
        return true;
      }
      return false;
    };

    if (typeof IntersectionObserver === "undefined" || checkViewport()) {
      revealNow();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting || e.boundingClientRect.top <= window.innerHeight + 80)) {
          revealNow();
          io.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "80px 0px 80px 0px" }
    );
    io.observe(el);

    const onScroll = () => {
      if (checkViewport()) {
        io.disconnect();
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`ql-reveal ${visible ? "ql-reveal-in" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
}

export function SpotlightCard({ children, className = "" }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  return (
    <div ref={ref} onMouseMove={onMove} className={`ql-spotlight ${className}`}>
      {children}
    </div>
  );
}

type ScenarioKey = "quality" | "material" | "safety" | "design";

interface GovernanceScenario {
  key: ScenarioKey;
  label: string;
  tag: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "amber" | "sky" | "rose" | "emerald";
  capture: { title: string; detail: string; source: string };
  verify: { title: string; detail: string; code: string };
  govern: { title: string; detail: string; outcome: string };
  seal: { title: string; detail: string; artifact: string };
  demoHref: string;
  demoLabel: string;
}

const SCENARIOS: GovernanceScenario[] = [
  {
    key: "quality",
    label: "Structural Quality",
    tag: "IS 456 / IS 13311",
    icon: Activity,
    tone: "amber",
    capture: {
      title: "Field Anomaly Logged",
      detail: "Sub-threshold cube crush & ultrasonic pulse check captured on site — even offline or via Hinglish voice.",
      source: "Field PWA / Voice Intake",
    },
    verify: {
      title: "Deterministic Code Audit",
      detail: "Engine evaluates mix tolerance, characteristic strength, and NDT correlation against structural baseline.",
      code: "IS 456 & IS 516 Ruleset",
    },
    govern: {
      title: "Escrow Lien & HTTP 423 Lock",
      detail: "Affected structural pour is flagged and RA Bill certification locks (HTTP 423) until SEOR + NABL proof clears.",
      outcome: "Locked Until SEOR + NABL",
    },
    seal: {
      title: "SHA-256 Chain Sealed",
      detail: "Timestamped test record, photo evidence, and hold order seal into the tamper-evident project ledger.",
      artifact: "BSA 2023 Sec. 63 Pack",
    },
    demoHref: "/quality/ncr",
    demoLabel: "Try Quality Gate in Sandbox",
  },
  {
    key: "material",
    label: "Material Gate",
    tag: "CPWD Clause 42",
    icon: Truck,
    tone: "sky",
    capture: {
      title: "Weighbridge & Challan Inward",
      detail: "Incoming reinforcement steel and bulk cement slips cross-checked automatically against BOM demand.",
      source: "Gate Inward + IoT Slip",
    },
    verify: {
      title: "Theoretical vs. Actual Audit",
      detail: "Deterministic reconciliation flags any variance breaching steel or cement contractual tolerances.",
      code: "CPWD Clause 42 Engine",
    },
    govern: {
      title: "Recovery Auto-Wired to Bill",
      detail: "Penal recovery and shortage holds carry directly into the next Running Account measurement book.",
      outcome: "Auto-Deducted on RA Bill",
    },
    seal: {
      title: "Ledger & ERP Synced",
      detail: "Certified deductions export cleanly to PDF, OpenXML spreadsheets, and balanced Tally Prime XML.",
      artifact: "Canonical Hash Entry",
    },
    demoHref: "/materials/reconciliation",
    demoLabel: "Try Material Audit in Sandbox",
  },
  {
    key: "safety",
    label: "Site Safety",
    tag: "IS 875 Physics",
    icon: HardHat,
    tone: "rose",
    capture: {
      title: "Live Environmental Telemetry",
      detail: "Anemometer wind thresholds, confined-space gas checks, and deshuttering maturity monitored continuously.",
      source: "Site Physics & PTW",
    },
    verify: {
      title: "Deterministic Physics Interlock",
      detail: "Safety factor computed deterministically before tower crane lifts (IS 875), stripping (ASTM C1074), or excavation (IS 6403).",
      code: "Triple-Physics Gate",
    },
    govern: {
      title: "Permit & Billing Suspended",
      detail: "Active Permit-to-Work and RA Bill writes lock via connected push (~1–3s online; queued offline up to 168h in dead zones).",
      outcome: "PTW + HTTP 423 Freeze",
    },
    seal: {
      title: "Compliance Proof Archived",
      detail: "Lockout trigger, supervisor acknowledgement, and clearance check stored with SHA-256 provenance.",
      artifact: "Tamper-Evident Safety Log",
    },
    demoHref: "/safety/ptw",
    demoLabel: "Try Safety Interlock in Sandbox",
  },
  {
    key: "design",
    label: "Design Revision",
    tag: "ISO 19650 CDE",
    icon: Layers,
    tone: "emerald",
    capture: {
      title: "Optional BIM & GFC Sheet Update",
      detail: "Uploaded IFC4 models and frozen GFC PDFs enter the Common Data Environment with SHA-256 revision lineage.",
      source: "IFC4 / GFC PDF (Optional APS)",
    },
    verify: {
      title: "Clash & Supersede Detection",
      detail: "Multi-discipline clash queue and QR-anchored drawing sheets flag outdated prints on the site floor.",
      code: "ISO 19650 + BCF 3.0",
    },
    govern: {
      title: "Superseded Prints Flagged",
      detail: "Crew scanning an outdated sheet QR receives a red supersession warning pointing to the latest frozen GFC.",
      outcome: "QR Supersession Guard",
    },
    seal: {
      title: "4D Twin & BBS Aligned",
      detail: "Rebar Bar Bending Schedules, 4D sequence, and measurement takeoffs stay locked to the approved revision.",
      artifact: "Single Spatial Truth",
    },
    demoHref: "/site/digital-twin",
    demoLabel: "Open 3D BIM Twin in Sandbox",
  },
];

export function InteractiveGovernanceShowcase() {
  const [activeKey, setActiveKey] = useState<ScenarioKey>("quality");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);

  useEffect(() => {
    if (!autoCycle) return;
    const id = setInterval(() => {
      setActiveKey((prev) => {
        const idx = SCENARIOS.findIndex((s) => s.key === prev);
        return SCENARIOS[(idx + 1) % SCENARIOS.length].key;
      });
    }, 5500);
    return () => clearInterval(id);
  }, [autoCycle]);

  const current = SCENARIOS.find((s) => s.key === activeKey) || SCENARIOS[0];

  const toneAccent =
    current.tone === "amber"
      ? "text-amber-300 border-amber-400/30 bg-amber-400/10"
      : current.tone === "sky"
      ? "text-sky-300 border-sky-400/30 bg-sky-400/10"
      : current.tone === "rose"
      ? "text-rose-300 border-rose-400/30 bg-rose-400/10"
      : "text-emerald-300 border-emerald-400/30 bg-emerald-400/10";

  const steps = [
    {
      num: "01",
      phase: "CAPTURE",
      icon: current.icon,
      title: current.capture.title,
      detail: current.capture.detail,
      pill: current.capture.source,
    },
    {
      num: "02",
      phase: "VERIFY",
      icon: Cpu,
      title: current.verify.title,
      detail: current.verify.detail,
      pill: current.verify.code,
    },
    {
      num: "03",
      phase: "GOVERN",
      icon: Lock,
      title: current.govern.title,
      detail: current.govern.detail,
      pill: current.govern.outcome,
    },
    {
      num: "04",
      phase: "SEAL",
      icon: ShieldCheck,
      title: current.seal.title,
      detail: current.seal.detail,
      pill: current.seal.artifact,
    },
  ];

  return (
    <div
      className="ql-mkt-dark-band rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-5 relative overflow-hidden"
      onMouseEnter={() => setAutoCycle(false)}
    >
      {/* Subtle architectural ambient glow */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/[0.04] blur-3xl"
        aria-hidden="true"
      />

      {/* Interactive Scenario Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-300">
            Interactive Governance Engine
          </span>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${toneAccent}`}>
          {current.tag}
        </span>
      </div>

      {/* Scenario Switcher Pills (2D Spring-Gliding Pill) */}
      <SlidingPillTabs<ScenarioKey>
        value={activeKey}
        onChange={(next) => {
          setAutoCycle(false);
          setActiveKey(next);
        }}
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-1.5 w-full"
        pillClassName="rounded-xl bg-white shadow-sm"
        tabClassName="rounded-xl px-2.5 py-2 text-left flex items-center gap-2 w-full"
        activeTextClassName="text-zinc-950 font-semibold"
        inactiveTextClassName="text-zinc-400 hover:text-white"
        items={SCENARIOS.map((s) => {
          const Icon = s.icon;
          return {
            value: s.key,
            label: (
              <>
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="text-[11px] truncate">{s.label}</span>
              </>
            ),
          };
        })}
      />

      {/* Animated 4-Stage Deterministic Pipeline */}
      <div key={current.key} className="ql-stage-swap space-y-2.5 relative">
        {steps.map((st, idx) => {
          const StepIcon = st.icon;
          return (
            <div
              key={st.num}
              style={{ animationDelay: `${idx * 55}ms` }}
              className="ql-step-in rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.055] px-4 py-3 transition-colors duration-200 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-white shrink-0">
                  <StepIcon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono text-zinc-500">{st.num}</span>
                    <span className="text-[10px] font-mono tracking-wider text-zinc-400">
                      {st.phase}
                    </span>
                    <span className="text-xs font-semibold text-white">{st.title}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed mt-1">{st.detail}</p>
                </div>
              </div>
              <span className="hidden sm:inline-flex shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-mono text-zinc-300 mt-0.5">
                {st.pill}
              </span>
            </div>
          );
        })}
      </div>

      {/* Interactive Footer Bar */}
      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>Deterministic rule execution • Imports existing Excel BOQs</span>
        </div>
        <Link
          href={current.demoHref}
          className="inline-flex items-center gap-1.5 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 px-3.5 py-1.5 text-[11px] font-semibold transition"
        >
          {current.demoLabel} <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

const DynamicTimelapse = dynamic(
  () =>
    import("@/components/demo/ProjectLifecycleTimelapse").then(
      (m) => m.ProjectLifecycleTimelapse
    ),
  {
    ssr: false,
    loading: () => (
      <div className="ql-mkt-card rounded-3xl border min-h-[420px] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <QuadillarLogo size={52} mode="loader" className="ql-mkt-ink" />
        <div className="ql-mkt-muted text-xs font-mono uppercase tracking-[0.2em]">
          Initializing WebGL Digital Twin…
        </div>
      </div>
    ),
  }
);

const POSTER_CHAPTERS = [
  { stage: 0, num: "01", title: "Baseline & BOQ Lock", detail: "Drawings & BOQ locked before excavation (Simulated 3D)" },
  { stage: 1, num: "02", title: "Hinglish Voice Hold", detail: "Offline-capable Hinglish note pauses a basement pour" },
  { stage: 2, num: "03", title: "Slab Curing & Rise", detail: "ASTM C1074 stripping lock + conceptual 3DCP visual" },
  { stage: 3, num: "04", title: "Wind Safety Lockout", detail: "IS 875 crane PTW lock via 1–3s connected push" },
];

export function LazyCinemaStage() {
  const [launched, setLaunched] = useState(false);
  const [startStage, setStartStage] = useState(0);

  const openAt = (stage: number) => {
    setStartStage(stage);
    setLaunched(true);
  };

  if (launched) {
    return (
      <div className="space-y-3 ql-cinema-beat-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="ql-mkt-muted inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Simulated 3D Reference Walkthrough (QCT-HQ-01)
          </span>
          <button
            type="button"
            onClick={() => setLaunched(false)}
            className="ql-mkt-btn-secondary ql-touch-target inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" /> Close 3D Stage
          </button>
        </div>
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2 text-[11px] ql-mkt-muted flex flex-wrap gap-x-4 gap-y-1">
          <span><strong className="text-emerald-400 font-mono">LIVE SOFTWARE:</strong> Hinglish intake, IS 875 / ASTM C1074 / IS 6403 locks, Clause 42 math, HTTP 423 billing freeze & BSA-63 ZIP.</span>
          <span><strong className="text-amber-400 font-mono">SIMULATED VISUALS:</strong> Patrol drone, 3DCP wing, smartwatch & live bank payout wire.</span>
        </div>
        <DynamicTimelapse theme="auto" autoPlay initialStage={startStage} />
      </div>
    );
  }

  return (
    <div className="ql-mkt-card rounded-3xl border relative overflow-hidden p-6 sm:p-10 lg:p-12 shadow-sm">
      <div className="ql-mkt-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="ql-cinema-poster-glow pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative flex flex-col items-center text-center max-w-2xl mx-auto space-y-6 py-4 sm:py-6">
        <button
          type="button"
          onClick={() => openAt(0)}
          aria-label="Launch interactive 3D walkthrough"
          className="ql-brand-tile group relative inline-flex h-24 w-24 items-center justify-center rounded-3xl border transition-all duration-300 hover:scale-105 cursor-pointer shadow-lg"
        >
          <QuadillarLogo size={60} mode="mark" />
          <span className="ql-mkt-btn-primary absolute -bottom-2 -right-2 inline-flex h-8 w-8 items-center justify-center rounded-full shadow-md transition-transform duration-300 group-hover:scale-110">
            <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
          </span>
        </button>

        <div className="space-y-2">
          <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
            On-Demand Simulated 3D Walkthrough • Reference Site QCT-HQ-01
          </div>
          <h3 className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight">
            Preview how software interlocks respond across a simulated build.
          </h3>
          <p className="ql-mkt-muted text-xs sm:text-sm leading-relaxed">
            Zero autoplay on arrival. Launch the scripted 3D simulation below to see how Hinglish
            voice notes, physics lockouts, and SEOR-gated billing holds work together (drone, 3DCP,
            and watch graphics are visual illustrations).
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAt(0)}
          className="ql-mkt-btn-primary ql-touch-target inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-sm"
        >
          <Play className="h-4 w-4 fill-current" /> Launch 3D Walkthrough
        </button>
      </div>

      <div className="relative mt-8 pt-6 ql-mkt-border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {POSTER_CHAPTERS.map((ch) => (
          <button
            key={ch.num}
            type="button"
            onClick={() => openAt(ch.stage)}
            className="ql-mkt-subcard ql-spotlight group text-left rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="ql-mkt-muted text-[10px] font-mono">CHAPTER {ch.num}</span>
              <Play className="ql-mkt-muted h-3 w-3 group-hover:translate-x-0.5 transition" />
            </div>
            <div className="ql-mkt-ink text-xs font-semibold">{ch.title}</div>
            <div className="ql-mkt-muted text-[11px] leading-relaxed">{ch.detail}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
