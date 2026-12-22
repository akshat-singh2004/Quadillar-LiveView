"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FlaskConical,
  GitBranch,
  HardHat,
  Layers,
  Play,
  Presentation,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Truck,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import { ProjectLifecycleTimelapse } from "@/components/demo/ProjectLifecycleTimelapse";
import {
  isSandboxMode,
  PRODUCTION_PUBLIC_URL,
  resetSandboxLocalState,
} from "@/lib/sandbox/mode";
import {
  SANDBOX_NCR_RECORDS,
  SANDBOX_NDT_READINGS,
  SANDBOX_POUR_CARDS,
  SANDBOX_PROJECT_META,
  SANDBOX_PTW_RECORDS,
  SANDBOX_WEIGHBRIDGE_ENTRIES,
} from "@/lib/sandbox/referenceProject";

type RoleFilter = "ALL" | "OWNER" | "FIELD" | "SEOR" | "QS" | "LENDER";

const SANDBOX_MODULES = [
  {
    id: "field",
    eyebrow: "01 / Field & Quality Governance",
    group: "Site Execution, Physics & Quality Interlocks",
    items: [
      {
        title: "NCR Quality Liens",
        href: "/quality/ncr",
        badge: "2 OPEN • ₹2.45L",
        roles: ["OWNER", "SEOR", "QS", "FIELD"] as RoleFilter[],
        icon: ShieldAlert,
        desc: "Level 5 cantilever honeycombing and Core Shear Wall B-2 M40 hold wired straight into billing escrow.",
      },
      {
        title: "Pour Cards & IS 516 Cubes",
        href: "/quality/pour-cards",
        badge: "3 POURS • M50 / M40",
        roles: ["FIELD", "SEOR"] as RoleFilter[],
        icon: FlaskConical,
        desc: "150mm cube strength checks and ±15% IS 456 compliance across active structural pours.",
      },
      {
        title: "Permit to Work (PTW)",
        href: "/safety/ptw",
        badge: "IS 875 WIND LOCK",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: HardHat,
        desc: "15.0 m/s tower-crane wind lockout and Basement B2 confined-space O₂/LEL safety gates.",
      },
      {
        title: "Gate Inward & Weighbridge",
        href: "/site/gate-inward",
        badge: "-560 KG STEEL",
        roles: ["FIELD", "QS"] as RoleFilter[],
        icon: Truck,
        desc: "Fe550D CRS steel challan variance detector enforcing ±2% Clause 42 limits with SHA-256 slips.",
      },
      {
        title: "NDT (IS 13311 UPV & SonReb)",
        href: "/site/ndt",
        badge: "WALL B-2 HOLD",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Activity,
        desc: "Combined ultrasonic pulse velocity and rebound screening linked directly to NCR-HQ-2026-002.",
      },
      {
        title: "Vernacular Voice Intake",
        href: "/voice",
        badge: "HI / HINGLISH / EN",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: ClipboardCheck,
        desc: "Field voice and text capture routing site observations directly to NCR, Pour Card, and DPR registers.",
      },
    ],
  },
  {
    id: "spatial",
    eyebrow: "02 / Spatial CDE & Engineering",
    group: "3D BIM Twin, 4D Schedule & Structural Math",
    items: [
      {
        title: "3D BIM Digital Twin",
        href: "/site/digital-twin",
        badge: "G1 • LOD 400",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Box,
        desc: "Interactive WebGL spatial twin linking every structural element to live quality and billing status.",
      },
      {
        title: "BIM Clash Matrix (BCF 3.0)",
        href: "/engineering/clashes",
        badge: "BCF 3.0",
        roles: ["SEOR"] as RoleFilter[],
        icon: Layers,
        desc: "Multi-discipline clash coordination and buildingSMART BCF 3.0 round-trip queue.",
      },
      {
        title: "4D Sequence Simulator",
        href: "/engineering/4d-simulator",
        badge: "G1 + G4",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Calendar,
        desc: "Time-linked construction sequence binding HQ BIM geometry to the WBS schedule baseline.",
      },
      {
        title: "Critical Path Gantt (CPM)",
        href: "/schedule/gantt",
        badge: "DCMA-14",
        roles: ["OWNER", "QS"] as RoleFilter[],
        icon: Calendar,
        desc: "Deterministic topological CPM, float calculation, and Primavera P6 .XER schedule audits.",
      },
      {
        title: "Rebar BBS & Billet Nesting",
        href: "/engineering/bbs",
        badge: "IS 2502 / 13920",
        roles: ["SEOR", "QS"] as RoleFilter[],
        icon: Scale,
        desc: "Exact bar cut lengths, bend deductions, 50d lap splicing, and diameter-wise steel tonnage.",
      },
      {
        title: "GFC Redlines & QR Anchors",
        href: "/drawings/redlines",
        badge: "ISO 19650 • REV R3",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Layers,
        desc: "Revision-locked drawing overlay protecting site teams from building off superseded sheets.",
      },
    ],
  },
  {
    id: "commercial",
    eyebrow: "03 / Commercial & Statutory Audit",
    group: "CPWD Billing, Reconciliation & BSA Sec. 63 Proof",
    items: [
      {
        title: "IS 1200 e-MB & RA Bills",
        href: "/finance/measurement-book",
        badge: "RA BILL #06",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: FileSpreadsheet,
        desc: "Certified item-level measurement ledger with PDF, OpenXML XLSX, Tally XML, and BSA-63 export.",
      },
      {
        title: "Clause 42 Material Audit",
        href: "/materials/reconciliation",
        badge: "±3% / ±2% LIMIT",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: Scale,
        desc: "Theoretical vs. actual cement and steel reconciliation with automatic 2× penal recovery.",
      },
      {
        title: "Clause 10CA Escalation",
        href: "/finance/price-escalation",
        badge: "CPWD 10CA",
        roles: ["QS"] as RoleFilter[],
        icon: TrendingUp,
        desc: "Deterministic WPI material index escalation adjustment calculator.",
      },
      {
        title: "EVM S-Curve Cashflow",
        href: "/executive/evm-scurve",
        badge: "ISO 21508",
        roles: ["OWNER", "LENDER", "QS"] as RoleFilter[],
        icon: TrendingUp,
        desc: "Planned Value (PV), Earned Value (EV), and Actual Cost (AC) executive performance curve.",
      },
      {
        title: "Hindrance Register & EOT",
        href: "/commercial/hindrance-eot",
        badge: "SCL PROTOCOL",
        roles: ["QS", "OWNER", "LENDER"] as RoleFilter[],
        icon: Calendar,
        desc: "Critical-path concurrency analysis and CPWD Clause 5 extension-of-time justification.",
      },
      {
        title: "BSA Sec. 63 Audit Vault",
        href: "/closeout/audit-vault",
        badge: "SHA-256 CHAIN",
        roles: ["OWNER", "LENDER"] as RoleFilter[],
        icon: CheckCircle2,
        desc: "Tamper-evident hash-chained evidence archive ready for independent legal or lender verification.",
      },
    ],
  },
];

const CAUSAL_CHAIN = [
  {
    step: "01",
    label: "Cube Break Failure",
    detail: "PC-HQ-2026-022 • 37.56 MPa",
    href: "/quality/pour-cards",
  },
  {
    step: "02",
    label: "IS 13311 NDT Hold",
    detail: "Wall B-2 • 3.28 km/s UPV",
    href: "/site/ndt",
  },
  {
    step: "03",
    label: "Escrow Lien Locked",
    detail: "NCR-HQ-2026-002 • ₹1.00L",
    href: "/quality/ncr",
  },
  {
    step: "04",
    label: "Weighbridge Shortage",
    detail: "WB-0608 • -560 kg TMT",
    href: "/site/gate-inward",
  },
  {
    step: "05",
    label: "RA Bill Auto-Deducted",
    detail: "Net Payable Protected",
    href: "/finance/measurement-book",
  },
];

export default function SandboxWebsitePage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const liveSandbox = isSandboxMode();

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

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100 antialiased selection:bg-white selection:text-black">
      {/* Minimal Sticky Website Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090B]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/sandbox" className="flex items-center gap-3 group shrink-0">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-zinc-950 text-white">
              <QuadillarLogo size={24} mode="mark" strokeWidth={2.0} />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-white">Quadillar LiveView</div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                {liveSandbox ? "Interactive Demo" : "Reference OS"}
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-medium text-zinc-400">
            <a href="#walkthrough" className="hover:text-white transition">
              3D Walkthrough
            </a>
            <a href="#interlock" className="hover:text-white transition">
              How It Works
            </a>
            <a href="#modules" className="hover:text-white transition">
              Live Modules
            </a>
            <Link href="/deck" className="hover:text-white transition">
              Pitch Deck
            </Link>
            <Link href="/manual" className="hover:text-white transition">
              Manual
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <WorkspaceControls />
            {liveSandbox && (
              <button
                type="button"
                onClick={() => {
                  resetSandboxLocalState();
                  window.location.reload();
                }}
                title="Reset local sandbox state"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/80 hover:bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            )}
            <a
              href={`${PRODUCTION_PUBLIC_URL}/login`}
              className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition"
            >
              Production <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="ql-surface-enter">
        {/* Editorial Product Hero */}
        <section className="border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
            <div className="max-w-3xl space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/70 px-3 py-1 text-[11px] font-mono text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>
                  {SANDBOX_PROJECT_META.name} • ₹{SANDBOX_PROJECT_META.contractValueCr.toFixed(2)} Cr •{" "}
                  {SANDBOX_PROJECT_META.city}
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight text-white leading-[1.06]">
                Deterministic governance for physical construction.
              </h1>

              <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-2xl">
                Quadillar LiveView binds BIM geometry, site physics, IS 456 quality tests, Clause 42
                material reconciliation, and CPWD billing into a single SHA-256 verifiable ledger.
                Explore the live reference build below — every hold, weighbridge shortage, and payment
                deduction is cross-wired.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#walkthrough"
                  className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-950 transition"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Interactive 3D Walkthrough
                </a>
                <a
                  href="#modules"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-zinc-900/70 hover:bg-zinc-800 px-5 py-2.5 text-xs sm:text-sm font-medium text-zinc-100 transition"
                >
                  Explore 18 Live Modules <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <QuadmaxQuickLauncher />
              </div>
            </div>

            {/* Minimalist 4-Metric Hairline Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-white/[0.08] bg-white/[0.08]">
              <div className="bg-[#09090B] p-5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Reference Contract
                </div>
                <div className="text-2xl font-semibold tracking-tight tabular-nums text-white mt-1.5">
                  ₹{SANDBOX_PROJECT_META.contractValueCr.toFixed(2)} Cr
                </div>
                <div className="text-xs text-zinc-500 mt-1">G+8 + 2B ConTech Campus</div>
              </div>

              <div className="bg-[#09090B] p-5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Verified Pipeline
                </div>
                <div className="text-2xl font-semibold tracking-tight tabular-nums text-white mt-1.5">
                  9 / 9 Gates
                </div>
                <div className="text-xs text-zinc-500 mt-1">G1 BIM through G7 Lab & IoT</div>
              </div>

              <div className="bg-[#09090B] p-5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Active NCR Escrow Holds
                </div>
                <div className="text-2xl font-semibold tracking-tight tabular-nums text-amber-300 mt-1.5">
                  ₹{openLien.toLocaleString("en-IN")}
                </div>
                <div className="text-xs text-zinc-500 mt-1">
                  {SANDBOX_POUR_CARDS.length} pours • {SANDBOX_PTW_RECORDS.length} PTWs •{" "}
                  {SANDBOX_NDT_READINGS.length} NDT tests
                </div>
              </div>

              <div className="bg-[#09090B] p-5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  RA Bill #06 Net Payable
                </div>
                <div className="text-2xl font-semibold tracking-tight tabular-nums text-emerald-300 mt-1.5">
                  ₹{(netBillingPreview / 10000000).toFixed(2)} Cr
                </div>
                <div className="text-xs text-zinc-500 mt-1">
                  {SANDBOX_WEIGHBRIDGE_ENTRIES.length} weigh slips (1 Clause 42 deduction)
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: On-Demand 3D Lifecycle Walkthrough (Silent & Paused Until User Presses Play) */}
        <section id="walkthrough" className="scroll-mt-20 border-b border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-16 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-500">
                  Interactive 3D Digital Twin
                </div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                  Site-to-Ledger Lifecycle Walkthrough
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
                  Starts paused on Chapter 1 with audio off. Press{" "}
                  <strong className="text-zinc-200">Play</strong> to watch excavation, Hinglish voice
                  holds, wind lockouts, steel shortage audits, and handover play out live in 3D — or
                  jump straight to any milestone.
                </p>
              </div>
              <Link
                href="/executive/war-room"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white transition shrink-0"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Open Executive Defense War Room <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <ProjectLifecycleTimelapse theme="auto" autoPlay={false} initialStage={0} />
          </div>
        </section>

        {/* Section 2: Cross-Module Causal Interlock */}
        <section id="interlock" className="scroll-mt-20 border-b border-white/[0.08] bg-zinc-950/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-16 space-y-8">
            <div className="max-w-2xl space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-500">
                Zero-Trust Commercial Ripple
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                One site failure automatically locks the bill.
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Every register in this sandbox shares one deterministic chain. Click any step in the
                live {SANDBOX_PROJECT_META.projectId} sequence to inspect the underlying record.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {CAUSAL_CHAIN.map((node) => (
                <Link
                  key={node.step}
                  href={node.href}
                  className="group rounded-2xl border border-white/[0.08] bg-[#09090B] hover:border-white/25 p-4 flex flex-col justify-between gap-3 transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-zinc-500">STEP {node.step}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-600 group-hover:text-white transition" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">{node.label}</div>
                    <div className="text-[11px] font-mono text-zinc-400 mt-1">{node.detail}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Live Platform Modules (Role Filter Directly Above the Cards It Controls) */}
        <section id="modules" className="scroll-mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-16 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-zinc-500">
                  Interactive Sandbox Modules
                </div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                  Test every engine directly in your browser.
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Filter workspaces by project role — or press{" "}
                  <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                    Shift+F
                  </kbd>{" "}
                  inside any screen for fullscreen mode.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["ALL", "All Roles"],
                    ["OWNER", "Owner / Director"],
                    ["FIELD", "Site Engineer"],
                    ["SEOR", "Architect / SEOR"],
                    ["QS", "QS / Commercial"],
                    ["LENDER", "Lender / Auditor"],
                  ] as [RoleFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRoleFilter(key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      roleFilter === key
                        ? "bg-white text-zinc-950 font-semibold"
                        : "border border-white/10 bg-zinc-900/60 text-zinc-400 hover:text-white hover:border-white/25"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-12">
              {SANDBOX_MODULES.map((section) => {
                const visible =
                  roleFilter === "ALL"
                    ? section.items
                    : section.items.filter((it) => it.roles.includes(roleFilter));
                if (visible.length === 0) return null;
                return (
                  <div key={section.id} className="space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-3">
                      <h3 className="text-base font-semibold tracking-tight text-white">
                        {section.group}
                      </h3>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                        {section.eyebrow}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {visible.map((m) => {
                        const Icon = m.icon;
                        return (
                          <Link
                            key={m.href}
                            href={m.href}
                            className="group rounded-2xl border border-white/[0.08] bg-zinc-950/70 hover:border-white/25 hover:bg-zinc-900/70 p-5 flex flex-col justify-between gap-4 transition"
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200 group-hover:text-white transition">
                                  <Icon className="h-4 w-4" />
                                </div>
                                <span className="rounded-full border border-white/10 bg-zinc-900/90 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                                  {m.badge}
                                </span>
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-white">{m.title}</div>
                                <p className="text-xs text-zinc-400 leading-relaxed mt-1">{m.desc}</p>
                              </div>
                            </div>
                            <div className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 group-hover:text-white transition">
                              Open workspace <ArrowRight className="h-3.5 w-3.5" />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Minimalist Website Footer */}
      <footer className="border-t border-white/[0.08] bg-zinc-950/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-950 text-white">
              <QuadillarLogo size={20} mode="mark" strokeWidth={2.0} />
            </span>
            <div>
              <div className="text-xs font-semibold text-white">Quadillar ConTech Pvt. Ltd.</div>
              <div className="text-[11px] text-zinc-500">
                Quadillar LiveView Governance OS • Isolated Local Sandbox
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-400">
            <Link href="/deck" className="inline-flex items-center gap-1 hover:text-white transition">
              <Presentation className="h-3.5 w-3.5" /> Pitch Deck
            </Link>
            <Link href="/manual" className="inline-flex items-center gap-1 hover:text-white transition">
              <BookOpen className="h-3.5 w-3.5" /> Manual
            </Link>
            <Link href="/changelog" className="inline-flex items-center gap-1 hover:text-white transition">
              <GitBranch className="h-3.5 w-3.5" /> Roadmap
            </Link>
            <a
              href={`${PRODUCTION_PUBLIC_URL}/login`}
              className="inline-flex items-center gap-1 text-white font-medium hover:underline"
            >
              Sign in to Production <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
