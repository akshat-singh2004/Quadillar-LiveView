"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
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
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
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
      title: "Escrow Lien Enforced",
      detail: "Affected structural pour is tagged in the 3D BIM twin and payment certification locks until remediated.",
      outcome: "Zero Unverified Payouts",
    },
    seal: {
      title: "SHA-256 Chain Sealed",
      detail: "Timestamped test record, photo evidence, and hold order bind immutably into the project audit vault.",
      artifact: "BSA 2023 Sec. 63 Ready",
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
      detail: "Penal recovery and shortage holds propagate straight into the running account measurement book.",
      outcome: "Zero Leakage at Gate",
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
      title: "Real-Time Physics Interlock",
      detail: "Safety factor computed deterministically before tower crane lifts, formwork stripping, or deep-pit entry.",
      code: "IS 875 Wind & Maturity Gate",
    },
    govern: {
      title: "Permit Automatically Suspended",
      detail: "Active Permit-to-Work locks instantaneously across site mobile and executive control surfaces.",
      outcome: "Preventive Stop-Work",
    },
    seal: {
      title: "Compliance Proof Archived",
      detail: "Lockout trigger, supervisor acknowledgement, and clearance check stored with cryptographic provenance.",
      artifact: "Zero-Tamper Safety Log",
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
      title: "BIM & GFC Sheet Update",
      detail: "Updated Revit / IFC model and structural redlines enter the Common Data Environment with revision lineage.",
      source: "Revit / WiseBIM / Navisworks",
    },
    verify: {
      title: "Clash & Supersede Detection",
      detail: "Multi-discipline clash matrix and QR-anchored drawing sheets detect outdated prints on the site floor.",
      code: "ISO 19650 + BCF 3.0",
    },
    govern: {
      title: "Superseded Drawings Blocked",
      detail: "Crew scanning an outdated sheet QR receives an immediate supersession warning pointing to latest GFC.",
      outcome: "Zero Rework from Old Plans",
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

      {/* Scenario Switcher Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {SCENARIOS.map((s) => {
          const Icon = s.icon;
          const active = s.key === activeKey;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setAutoCycle(false);
                setActiveKey(s.key);
              }}
              className={`rounded-xl px-2.5 py-2 text-left transition-all duration-300 cursor-pointer border flex items-center gap-2 ${
                active
                  ? "bg-white text-zinc-950 border-white shadow-sm"
                  : "bg-white/[0.03] text-zinc-400 border-white/10 hover:bg-white/[0.07] hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="text-[11px] font-medium truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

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
          <span>Deterministic rule execution • Zero manual spreadsheets</span>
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
      <div className="rounded-3xl border border-white/10 bg-[#0d0e11] min-h-[420px] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <QuadillarLogo size={48} mode="loader" className="text-white" />
        <div className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-400">
          Initializing WebGL Digital Twin…
        </div>
      </div>
    ),
  }
);

const POSTER_CHAPTERS = [
  { stage: 0, num: "01", title: "BIM Baseline Lock", detail: "Design & drawings locked before excavation" },
  { stage: 1, num: "02", title: "Vernacular Voice Hold", detail: "Hinglish site note halts a basement pour" },
  { stage: 2, num: "03", title: "3D Concrete Printing", detail: "Superstructure & automated 3DCP execution" },
  { stage: 3, num: "04", title: "Wind Safety Lockout", detail: "IS 875 crane stop-work enforced in real time" },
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
      <div className="space-y-3 ql-stage-swap">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Live WebGL Session Active
          </span>
          <button
            type="button"
            onClick={() => setLaunched(false)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1 text-[11px] font-medium text-zinc-300 hover:text-white transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" /> Close 3D Stage
          </button>
        </div>
        <DynamicTimelapse theme="dark" autoPlay initialStage={startStage} />
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-white/10 bg-[#0d0e11] relative overflow-hidden p-6 sm:p-10 lg:p-12">
      {/* Subtle architectural blueprint grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse 75% 75% at 50% 45%, #000 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 75% at 50% 45%, #000 30%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative flex flex-col items-center text-center max-w-2xl mx-auto space-y-6 py-4 sm:py-6">
        <button
          type="button"
          onClick={() => openAt(0)}
          aria-label="Launch interactive 3D walkthrough"
          className="group relative inline-flex h-24 w-24 items-center justify-center rounded-3xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/30 transition-all duration-300 hover:scale-105 cursor-pointer shadow-2xl"
        >
          <QuadillarLogo size={54} mode="mark" className="text-white opacity-90 group-hover:opacity-100" />
          <span className="absolute -bottom-2 -right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-950 shadow-lg transition-transform duration-300 group-hover:scale-110">
            <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
          </span>
        </button>

        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400">
            On-Demand Interactive WebGL Twin
          </div>
          <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
            Step inside a live governed build.
          </h3>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Zero autoplay on arrival. Launch the 3D scene below — or pick any milestone directly to
            inspect how field actions, voice notes, and code interlocks animate together.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAt(0)}
          className="inline-flex items-center gap-2 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 px-6 py-3 text-sm font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-lg"
        >
          <Play className="h-4 w-4 fill-current" /> Launch 3D Walkthrough
        </button>
      </div>

      <div className="relative mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {POSTER_CHAPTERS.map((ch) => (
          <button
            key={ch.num}
            type="button"
            onClick={() => openAt(ch.stage)}
            className="group text-left rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/25 p-4 transition-all duration-200 cursor-pointer space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-zinc-500">CHAPTER {ch.num}</span>
              <Play className="h-3 w-3 text-zinc-500 group-hover:text-white transition" />
            </div>
            <div className="text-xs font-semibold text-white">{ch.title}</div>
            <div className="text-[11px] text-zinc-400 leading-relaxed">{ch.detail}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
