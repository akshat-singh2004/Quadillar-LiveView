"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileSpreadsheet,
  GitBranch,
  HardHat,
  Layers,
  Lock,
  Moon,
  Play,
  Presentation,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Truck,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { ProjectLifecycleTimelapse } from "@/components/demo/ProjectLifecycleTimelapse";
import { PRODUCTION_PUBLIC_URL } from "@/lib/sandbox/mode";
import {
  SANDBOX_NCR_RECORDS,
  SANDBOX_PROJECT_META,
} from "@/lib/sandbox/referenceProject";

type StakeholderKey = "owners" | "contractors" | "architects" | "commercial";

const ECOSYSTEM_BADGES = [
  "Autodesk Revit / APS",
  "Navisworks & BCF 3.0",
  "Primavera P6 .XER",
  "ISO 19650 CDE",
  "IS 456 & IS 2502",
  "CPWD Clause 42 & 10CA",
  "BSA 2023 Sec. 63",
  "Tally Prime XML",
];

const PLATFORM_PILLARS = [
  {
    index: "01",
    eyebrow: "Spatial CDE & 4D Twin",
    title: "BIM geometry bound to live site reality.",
    desc: "Ingest Revit, IFC, and Navisworks models up to 2 GB via direct S3 pipelines. Track GFC revisions, BCF 3.0 clashes, 4D WBS sequences, and LiDAR or 3DCP progress against one spatial truth.",
    metrics: ["ISO 19650 Rev Locks", "LOD 400 WebGL Twin", "DCMA-14 P6 CPM"],
    href: "/site/digital-twin",
    cta: "Open 3D Twin Demo",
    icon: Box,
  },
  {
    index: "02",
    eyebrow: "Site Physics & Quality Gates",
    title: "Enforce engineering codes before concrete sets.",
    desc: "Deterministic interlocks halt unsafe actions in real time — 15 m/s IS 875 crane wind lockouts, IS 516 cube failures, IS 13311 UPV holds, and Hinglish WhatsApp or voice intake sealed straight to the ledger.",
    metrics: ["IS 875 Wind Lockout", "IS 516 & 13311 NDT", "Hinglish Voice Intake"],
    href: "/quality/ncr",
    cta: "Inspect Quality Liens",
    icon: ShieldAlert,
  },
  {
    index: "03",
    eyebrow: "Commercial & Statutory Ledger",
    title: "Zero billing drift. Court-admissible proof.",
    desc: "Every open NCR hold and Clause 42 cement or steel variance auto-deducts from the IS 1200 e-MB RA Bill. Export PDFs, OpenXML XLSX, balanced Tally XML, and SHA-256 BSA Sec. 63 dossiers in one click.",
    metrics: ["Clause 42 ±2% / ±3%", "CPWD 10CA & SCL EOT", "BSA Sec. 63 ZIP"],
    href: "/finance/measurement-book",
    cta: "Open e-MB & RA Bill",
    icon: FileSpreadsheet,
  },
];

const STAKEHOLDER_TABS: Record<
  StakeholderKey,
  {
    tab: string;
    roleTag: string;
    headline: string;
    summary: string;
    outcomes: string[];
    modules: { title: string; badge: string; href: string; desc: string }[];
  }
> = {
  owners: {
    tab: "Owners & Developers",
    roleTag: "Portfolio & Capital Protection",
    headline: "See true physical progress before releasing a single rupee.",
    summary:
      "Replace WhatsApp progress photos and contested spreadsheets with a deterministic Defense Score across every active site.",
    outcomes: [
      "Automatic RA Bill escrow holds whenever structural NCRs or cube failures remain open.",
      "Multi-project contagion alerts flagging shared contractors with cross-site liens or BOQ overruns.",
      "Executive War Room & ISO 21508 EVM S-Curves updated straight from verified site logs.",
    ],
    modules: [
      {
        title: "Executive Defense War Room",
        badge: "DEFENSE SCORE",
        href: "/executive/war-room",
        desc: "Live release gate, chain integrity status, and active escrow holds.",
      },
      {
        title: "EVM S-Curve Cashflow",
        badge: "ISO 21508",
        href: "/executive/evm-scurve",
        desc: "Planned Value, Earned Value, and Actual Cost variance tracking.",
      },
      {
        title: "BSA Sec. 63 Audit Vault",
        badge: "SHA-256",
        href: "/closeout/audit-vault",
        desc: "Hash-chained evidence bundle ready for legal or lender review.",
      },
    ],
  },
  contractors: {
    tab: "Contractors & Site Teams",
    roleTag: "Zero-Friction Field Operations",
    headline: "Built for dusty basements, low signal, and Hinglish voice notes.",
    summary:
      "Site engineers log pour cards, weighbridge slips, and safety permits in seconds — offline-first PWA sync handles the rest.",
    outcomes: [
      "Speak in Hindi, Hinglish, or English to route defects straight to NCR, Pour Card, or DPR registers.",
      "Instant weighbridge shortage detection (±2% TMT tolerance) with stamped SHA-256 gate slips.",
      "168-hour offline field survival with automatic Postgres deduplication when signal returns.",
    ],
    modules: [
      {
        title: "Permit to Work (PTW)",
        badge: "IS 875 LOCK",
        href: "/safety/ptw",
        desc: "Live 15.0 m/s tower-crane wind lockout and confined-space gas checks.",
      },
      {
        title: "Gate Inward & Weighbridge",
        badge: "-560 KG CAUGHT",
        href: "/site/gate-inward",
        desc: "Automated Fe550D steel challan variance and Clause 42 recovery slip.",
      },
      {
        title: "Vernacular Voice Intake",
        badge: "HI / EN",
        href: "/voice",
        desc: "Structured site voice capture routed into live engineering logs.",
      },
    ],
  },
  architects: {
    tab: "Architects & SEORs",
    roleTag: "Design Integrity & Structural Control",
    headline: "Keep site execution locked to the latest GFC revision.",
    summary:
      "Connect Revit, WiseBIM, and Navisworks models directly to structural sign-offs, rebar BBS, and non-destructive testing.",
    outcomes: [
      "QR-anchored GFC redlines prevent crews from building off superseded structural sheets.",
      "Deterministic IS 2502 / IS 13920 Bar Bending Schedules with 50d lap splicing and tonnage rollups.",
      "Round-trip buildingSMART BCF 3.0 clash exports back into Revit, Navisworks, or Solibri.",
    ],
    modules: [
      {
        title: "3D BIM Digital Twin",
        badge: "LOD 400",
        href: "/site/digital-twin",
        desc: "Interactive WebGL structural twin synced with live NCR pins.",
      },
      {
        title: "Rebar BBS & Billet Nesting",
        badge: "IS 2502",
        href: "/engineering/bbs",
        desc: "Exact cut lengths, bend deductions, and diameter-wise steel tonnage.",
      },
      {
        title: "BIM Clash Matrix (BCF 3.0)",
        badge: "BCF 3.0",
        href: "/engineering/clashes",
        desc: "Multi-discipline clash queue with direct BCF package export.",
      },
    ],
  },
  commercial: {
    tab: "QS, Lenders & Auditors",
    roleTag: "Contract Math & Audit Certainty",
    headline: "Every bill, escalation, and EOT backed by deterministic math.",
    summary:
      "Eliminate manual reconciliation errors across 30,000+ BOQ rows with statutory Indian construction formulas baked into the kernel.",
    outcomes: [
      "Automated Clause 42 theoretical vs. actual reconciliation with 2× penal recovery computation.",
      "CPWD Clause 10CA WPI escalation and SCL Protocol critical-path concurrency EOT engine.",
      "Balanced Tally Prime XML, OpenXML XLSX, and Section 63 evidence archives generated in <500ms.",
    ],
    modules: [
      {
        title: "IS 1200 e-MB & RA Bills",
        badge: "RA BILL #06",
        href: "/finance/measurement-book",
        desc: "Itemized billing with GST, TDS, BOCW, retention, and NCR escrow cascade.",
      },
      {
        title: "Clause 42 Reconciliation",
        badge: "±3% / ±2%",
        href: "/materials/reconciliation",
        desc: "Cement and steel variance audit with automated penal deductions.",
      },
      {
        title: "Hindrance Register & EOT",
        badge: "SCL PROTOCOL",
        href: "/commercial/hindrance-eot",
        desc: "Critical-path delay concurrency and CPWD Clause 5 EOT justification.",
      },
    ],
  },
};

const LIFECYCLE_STAGES = [
  {
    step: "01",
    title: "Pre-Construction & BIM Lock",
    detail: "Maket AI, Revit, WiseBIM, Dynamo, Navisworks clash resolution, and Enscape VR sign-off lock the BOQ baseline.",
  },
  {
    step: "02",
    title: "Execution & Reality Capture",
    detail: "Traditional builds tracked via LiDAR drones or 3D Concrete Printing (3DCP) telemetry paired with offline field apps.",
  },
  {
    step: "03",
    title: "Deterministic Site Gates",
    detail: "Physics, cube strength, NDT, weighbridge tolerances, and Clause 42 math automatically govern payment certification.",
  },
  {
    step: "04",
    title: "SHA-256 Handover Vault",
    detail: "Every drawing, inspection, deduction, and RA Bill seals into a tamper-evident BSA 2023 Sec. 63 archive.",
  },
];

export default function QuadillarWebsitePage() {
  const [activeTab, setActiveTab] = useState<StakeholderKey>("owners");
  const [isLight, setIsLight] = useState<boolean>(false);

  useEffect(() => {
    const sync = () => setIsLight(document.documentElement.classList.contains("ql-theme-light"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = () => {
    const nextLight = !document.documentElement.classList.contains("ql-theme-light");
    document.documentElement.classList.toggle("ql-theme-light", nextLight);
    try {
      localStorage.setItem("ql_theme", nextLight ? "light" : "dark");
    } catch {}
    setIsLight(nextLight);
  };

  const openLien = SANDBOX_NCR_RECORDS.filter((r) => r.status === "OPEN").reduce(
    (s, r) => s + r.withholdingInr,
    0
  );
  const netBillingPreview = Math.max(
    0,
    Math.round(
      SANDBOX_PROJECT_META.certifiedGrossRaBillInr * (1 + 0.18 - 0.02 - 0.01 - 0.05) -
        openLien -
        SANDBOX_PROJECT_META.clause42RecoveryInr
    )
  );
  const activeRole = STAKEHOLDER_TABS[activeTab];

  return (
    <div className="ql-mkt-root min-h-[100dvh] antialiased">
      {/* Crisp Architectural Sticky Website Navbar */}
      <header className="ql-mkt-nav sticky top-0 z-50 border-b backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-[68px] flex items-center justify-between gap-4">
          <Link href="/sandbox" className="flex items-center gap-3 shrink-0 group">
            <span className="ql-mkt-logo-box inline-flex h-9 w-9 items-center justify-center rounded-xl border">
              <QuadillarLogo size={24} mode="mark" strokeWidth={2.0} />
            </span>
            <div className="leading-none">
              <div className="ql-mkt-ink text-[15px] font-semibold tracking-tight">Quadillar</div>
              <div className="ql-mkt-muted text-[10px] font-mono uppercase tracking-[0.16em] mt-0.5">
                LiveView OS
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-8 text-[13px] font-medium">
            <a href="#platform" className="ql-mkt-nav-link transition">
              Platform
            </a>
            <a href="#solutions" className="ql-mkt-nav-link transition">
              Solutions
            </a>
            <a href="#twin-stage" className="ql-mkt-nav-link transition">
              3D Twin
            </a>
            <a href="#workflow" className="ql-mkt-nav-link transition">
              Workflow
            </a>
            <Link href="/deck" className="ql-mkt-nav-link transition">
              Pitch Deck
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
              title={isLight ? "Switch to dark mode" : "Switch to light mode"}
              className="ql-mkt-icon-btn inline-flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer"
            >
              {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <a
              href={`${PRODUCTION_PUBLIC_URL}/login`}
              className="ql-mkt-btn-secondary hidden sm:inline-flex items-center gap-1 rounded-full border px-4 py-2 text-xs font-medium transition"
            >
              Sign In
            </a>
            <Link
              href="/sandbox/workspace"
              className="ql-mkt-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-xs font-semibold transition shadow-sm"
            >
              Live Demo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="ql-surface-enter">
        {/* 1. Split Editorial Hero with Framed Live Product Preview */}
        <section className="ql-mkt-hero ql-mkt-border-b relative overflow-hidden">
          <div className="ql-mkt-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
              {/* Left Copy Column */}
              <div className="lg:col-span-6 space-y-6">
                <div className="ql-mkt-pill inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-mono">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>DPIIT Recognized (DIPP261734) • AKTU FOAP NIC</span>
                </div>

                <h1 className="ql-mkt-ink text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.03em] leading-[1.05]">
                  The operating system for governed construction.
                </h1>

                <p className="ql-mkt-muted text-base sm:text-[17px] leading-relaxed max-w-xl">
                  Quadillar LiveView unifies 3D BIM twins, site physics, IS 456 quality gates,
                  Clause 42 material audits, and CPWD billing into one SHA-256 verifiable ledger —
                  eliminating billing drift from excavation to handover.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href="/sandbox/workspace"
                    className="ql-mkt-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition shadow-sm"
                  >
                    Launch Live Demo <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/deck"
                    className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition"
                  >
                    <Presentation className="h-4 w-4" /> Pitch Deck
                  </Link>
                  <a
                    href="#twin-stage"
                    className="ql-mkt-nav-link inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium transition"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> 3D Walkthrough
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-6 ql-mkt-border-t">
                  <div>
                    <div className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight tabular-nums">
                      ₹{SANDBOX_PROJECT_META.contractValueCr.toFixed(1)} Cr
                    </div>
                    <div className="ql-mkt-muted text-[11px] mt-0.5">Live reference build</div>
                  </div>
                  <div>
                    <div className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight tabular-nums">
                      18
                    </div>
                    <div className="ql-mkt-muted text-[11px] mt-0.5">Cross-wired engines</div>
                  </div>
                  <div>
                    <div className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight tabular-nums">
                      0%
                    </div>
                    <div className="ql-mkt-muted text-[11px] mt-0.5">Unverified billing drift</div>
                  </div>
                </div>
              </div>

              {/* Right Framed Product Showcase Card (Always crisp obsidian hardware frame) */}
              <div className="lg:col-span-6">
                <div className="ql-mkt-dark-band rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-5">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
                      <div className="truncate">
                        <div className="text-xs font-semibold text-white truncate">
                          {SANDBOX_PROJECT_META.name}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400">
                          {SANDBOX_PROJECT_META.projectId} • SHA-256 Chain Valid
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-300 shrink-0">
                      DEFENSE 92/100
                    </span>
                  </div>

                  {/* Live Causal Interlock Preview */}
                  <div className="space-y-2.5">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                      Live Site-to-Billing Interlock Cascade
                    </div>

                    <Link
                      href="/quality/pour-cards"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 shrink-0">
                          <Activity className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            IS 516 Cube Test & NDT Hold
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 truncate">
                            PC-HQ-2026-022 • 37.56 MPa • Wall B-2 UPV 3.28 km/s
                          </div>
                        </div>
                      </div>
                      <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-300 shrink-0">
                        HOLD
                      </span>
                    </Link>

                    <Link
                      href="/quality/ncr"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-400/15 text-rose-300 shrink-0">
                          <Lock className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            Automatic NCR Escrow Lien Locked
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 truncate">
                            2 Open Structural NCRs • Auto-withheld from RA Bill #06
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-rose-300 tabular-nums shrink-0">
                        -₹{openLien.toLocaleString("en-IN")}
                      </span>
                    </Link>

                    <Link
                      href="/site/gate-inward"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-400/15 text-sky-300 shrink-0">
                          <Truck className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            Clause 42 Weighbridge Steel Audit
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 truncate">
                            WB-HQ-2026-0608 • -560 kg Fe550D (-2.84% vs ±2.0% limit)
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-sky-300 shrink-0">
                        2× PENAL
                      </span>
                    </Link>
                  </div>

                  {/* Protected Net Payable Footer */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        RA Bill #06 Certified Net Payable
                      </div>
                      <div className="text-xl font-semibold font-mono text-emerald-300 tabular-nums mt-0.5">
                        ₹{(netBillingPreview / 10000000).toFixed(2)} Cr
                      </div>
                    </div>
                    <Link
                      href="/finance/measurement-book"
                      className="inline-flex items-center gap-1.5 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold transition"
                    >
                      Inspect Ledger <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Standards & AEC Ecosystem Bar */}
        <section className="ql-mkt-subtle ql-mkt-border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-7 space-y-3">
            <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.18em] text-center">
              Built for Indian & Global Engineering, BIM & Statutory Standards
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {ECOSYSTEM_BADGES.map((badge) => (
                <span
                  key={badge}
                  className="ql-mkt-chip rounded-full border px-3.5 py-1.5 text-xs font-medium"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Platform Architecture (3-Column Architectural Bento) */}
        <section id="platform" className="scroll-mt-20 ql-mkt-surface ql-mkt-border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-12">
            <div className="max-w-2xl space-y-3">
              <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.18em]">
                Unified Construction Architecture
              </div>
              <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                Three deterministic engines. Zero disconnected silos.
              </h2>
              <p className="ql-mkt-muted text-sm sm:text-base leading-relaxed">
                Most construction software stores PDFs and photos in folders. Quadillar LiveView
                computes engineering physics, contract tolerances, and financial liens in one
                linked graph.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {PLATFORM_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.index}
                    className="ql-mkt-card rounded-3xl border p-7 flex flex-col justify-between gap-7 transition"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="ql-mkt-icon-box inline-flex h-11 w-11 items-center justify-center rounded-2xl border">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="ql-mkt-muted text-xs font-mono">
                          {pillar.index} / {pillar.eyebrow}
                        </span>
                      </div>

                      <h3 className="ql-mkt-ink text-xl font-semibold tracking-tight leading-snug">
                        {pillar.title}
                      </h3>
                      <p className="ql-mkt-muted text-sm leading-relaxed">{pillar.desc}</p>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {pillar.metrics.map((m) => (
                          <span
                            key={m}
                            className="ql-mkt-chip rounded-md border px-2.5 py-1 text-[11px] font-mono"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>

                    <Link
                      href={pillar.href}
                      className="ql-mkt-ink inline-flex items-center gap-1.5 text-sm font-semibold hover:opacity-75 transition"
                    >
                      {pillar.cta} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Built for Every Stakeholder (Autodesk-Style Interactive Role Switcher) */}
        <section id="solutions" className="scroll-mt-20 ql-mkt-subtle ql-mkt-border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-xl space-y-2.5">
                <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.18em]">
                  Role-Specific Workspaces
                </div>
                <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                  One truth for every stakeholder on site.
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {(Object.keys(STAKEHOLDER_TABS) as StakeholderKey[]).map((key) => {
                  const selected = activeTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition cursor-pointer ${
                        selected ? "ql-mkt-btn-primary shadow-sm" : "ql-mkt-btn-secondary border"
                      }`}
                    >
                      {STAKEHOLDER_TABS[key].tab}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ql-mkt-card rounded-3xl border p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              <div className="lg:col-span-5 space-y-5">
                <div className="ql-mkt-pill inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-mono">
                  {activeRole.roleTag}
                </div>
                <h3 className="ql-mkt-ink text-2xl sm:text-[28px] font-semibold tracking-tight leading-snug">
                  {activeRole.headline}
                </h3>
                <p className="ql-mkt-muted text-sm leading-relaxed">{activeRole.summary}</p>
                <ul className="space-y-3 pt-1">
                  {activeRole.outcomes.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm ql-mkt-ink">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    href="/sandbox/workspace"
                    className="ql-mkt-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-semibold transition"
                  >
                    Explore All 18 Live Modules <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 gap-3.5">
                {activeRole.modules.map((mod) => (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    className="ql-mkt-subcard group rounded-2xl border p-5 flex items-center justify-between gap-4 transition"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="ql-mkt-ink text-sm font-semibold">{mod.title}</span>
                        <span className="ql-mkt-chip rounded-full border px-2 py-0.5 text-[10px] font-mono">
                          {mod.badge}
                        </span>
                      </div>
                      <p className="ql-mkt-muted text-xs leading-relaxed">{mod.desc}</p>
                    </div>
                    <ArrowRight className="ql-mkt-muted h-4 w-4 shrink-0 group-hover:translate-x-0.5 transition" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Deliberate Obsidian Showcase Band: On-Demand 3D Digital Twin Stage */}
        <section id="twin-stage" className="ql-mkt-dark-band scroll-mt-20 border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                  Interactive 3D Spatial Walkthrough
                </div>
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                  Watch a ₹128.4 Cr build unfold from excavation to handover.
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Paused on Chapter 1 with audio off. Press <strong className="text-white">Play</strong>{" "}
                  whenever you are ready to step through Hinglish voice holds, crane wind lockouts,
                  3D concrete printing, and Clause 42 steel audits in live WebGL.
                </p>
              </div>
              <Link
                href="/sandbox/workspace"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-medium text-white transition shrink-0"
              >
                Open Full Interactive Sandbox <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <ProjectLifecycleTimelapse theme="dark" autoPlay={false} initialStage={0} />
          </div>
        </section>

        {/* 6. End-to-End Lifecycle Workflow & DeepTech Verification */}
        <section id="workflow" className="scroll-mt-20 ql-mkt-surface ql-mkt-border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-14">
            <div className="max-w-2xl space-y-2.5">
              <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.18em]">
                Pre-Construction to Closeout
              </div>
              <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-tight">
                Engineered for real Indian infrastructure and luxury turnkey sites.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {LIFECYCLE_STAGES.map((stage) => (
                <div key={stage.step} className="ql-mkt-card rounded-2xl border p-6 space-y-3">
                  <div className="ql-mkt-muted text-xs font-mono">STAGE {stage.step}</div>
                  <h3 className="ql-mkt-ink text-base font-semibold tracking-tight">
                    {stage.title}
                  </h3>
                  <p className="ql-mkt-muted text-xs sm:text-sm leading-relaxed">{stage.detail}</p>
                </div>
              ))}
            </div>

            {/* Hardened Production & Company Credibility Strip */}
            <div className="ql-mkt-card rounded-3xl border p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-2.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-600">
                  <ShieldCheck className="h-4 w-4" />
                  <span>ZERO-GHOST PRODUCTION OS • VERIFIED AT 10× SCALE</span>
                </div>
                <h3 className="ql-mkt-ink text-2xl sm:text-3xl font-semibold tracking-tight">
                  Ready to explore the live sandbox or review our investor deck?
                </h3>
                <p className="ql-mkt-muted text-sm leading-relaxed">
                  Test all 18 modules with isolated local data — zero signup required — or jump
                  directly into the Quadillar ConTech pitch deck, documentation manual, or
                  production tenant portal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href="/sandbox/workspace"
                  className="ql-mkt-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition"
                >
                  Launch Live Demo <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/deck"
                  className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition"
                >
                  <Presentation className="h-4 w-4" /> Pitch Deck
                </Link>
                <a
                  href={`${PRODUCTION_PUBLIC_URL}/login`}
                  className="ql-mkt-btn-secondary inline-flex items-center gap-1.5 rounded-full border px-5 py-3 text-sm font-medium transition"
                >
                  Production <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Enterprise Multi-Column Footer (Always crisp dark obsidian) */}
      <footer className="ql-mkt-dark-band border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white">
                  <QuadillarLogo size={22} mode="mark" strokeWidth={2.0} />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">Quadillar ConTech Pvt. Ltd.</div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Quadillar LiveView Governance OS
                  </div>
                </div>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
                Deterministic construction governance connecting BIM, site physics, quality control,
                and statutory commercial billing into a SHA-256 verifiable operating system.
              </p>
              <div className="text-[11px] font-mono text-zinc-500 space-y-0.5">
                <div>DPIIT: DIPP261734 • Incubated at AKTU FOAP NIC, Lucknow</div>
                <div>CIN: U43299UP2026PTC247112</div>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Interactive Demo
              </div>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li>
                  <Link href="/sandbox/workspace" className="hover:text-white transition">
                    All 18 Sandbox Modules
                  </Link>
                </li>
                <li>
                  <Link href="/site/digital-twin" className="hover:text-white transition">
                    3D BIM Digital Twin
                  </Link>
                </li>
                <li>
                  <Link href="/executive/war-room" className="hover:text-white transition">
                    Executive Defense War Room
                  </Link>
                </li>
                <li>
                  <Link href="/finance/measurement-book" className="hover:text-white transition">
                    IS 1200 e-MB & RA Billing
                  </Link>
                </li>
                <li>
                  <Link href="/materials/reconciliation" className="hover:text-white transition">
                    Clause 42 Material Audit
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Resources
              </div>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li>
                  <Link href="/deck" className="inline-flex items-center gap-1.5 hover:text-white transition">
                    <Presentation className="h-3.5 w-3.5" /> Pitch Deck
                  </Link>
                </li>
                <li>
                  <Link href="/manual" className="inline-flex items-center gap-1.5 hover:text-white transition">
                    <BookOpen className="h-3.5 w-3.5" /> Product Manual
                  </Link>
                </li>
                <li>
                  <Link href="/changelog" className="inline-flex items-center gap-1.5 hover:text-white transition">
                    <GitBranch className="h-3.5 w-3.5" /> Engineering Roadmap
                  </Link>
                </li>
                <li>
                  <Link href="/closeout/audit-vault" className="inline-flex items-center gap-1.5 hover:text-white transition">
                    <ShieldCheck className="h-3.5 w-3.5" /> BSA Sec. 63 Audit Vault
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Access
              </div>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li>
                  <a
                    href={`${PRODUCTION_PUBLIC_URL}/login`}
                    className="inline-flex items-center gap-1 text-white font-medium hover:underline"
                  >
                    Production OS <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </li>
                <li>
                  <Link href="/sandbox/workspace" className="hover:text-white transition">
                    Launch Sandbox
                  </Link>
                </li>
                <li>
                  <a href="#twin-stage" className="hover:text-white transition">
                    3D Walkthrough
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-zinc-500">
            <div>© {new Date().getFullYear()} Quadillar ConTech Private Limited. All rights reserved.</div>
            <div className="font-mono">Deterministic Construction Governance • Lucknow, India</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
