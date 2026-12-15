"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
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
  Presentation,
  RotateCcw,
  Scale,
  ShieldAlert,
  TrendingUp,
  Truck,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { isSandboxMode, resetSandboxLocalState } from "@/lib/sandbox/mode";
import {
  SANDBOX_NCR_RECORDS,
  SANDBOX_POUR_CARDS,
  SANDBOX_PROJECT_META,
  SANDBOX_WEIGHBRIDGE_ENTRIES,
} from "@/lib/sandbox/referenceProject";

type RoleFilter = "ALL" | "OWNER" | "FIELD" | "SEOR" | "QS" | "LENDER";

const SANDBOX_MODULES = [
  {
    group: "Field Quality & Safety (Correlated Reference Registers)",
    items: [
      {
        title: "NCR Quality Liens",
        href: "/quality/ncr",
        badge: "2 OPEN • ₹1.85L",
        roles: ["OWNER", "SEOR", "QS", "FIELD"] as RoleFilter[],
        icon: ShieldAlert,
        desc: "Live defect register with Grid B-4 honeycombing & Column C-7 M35 hold.",
      },
      {
        title: "Pour Cards & IS 516 Cubes",
        href: "/quality/pour-cards",
        badge: "2 POURS • M40 / M35",
        roles: ["FIELD", "SEOR"] as RoleFilter[],
        icon: FlaskConical,
        desc: "150mm cube crushing strength evaluator & ±15% IS 456 range audit.",
      },
      {
        title: "Permit to Work (PTW)",
        href: "/safety/ptw",
        badge: "2 ACTIVE • IS 875",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: HardHat,
        desc: "Test the 15.0 m/s crane wind lockout and confined-space O₂/LEL interlock.",
      },
      {
        title: "Gate Inward & Weighbridge",
        href: "/site/gate-inward",
        badge: "-540 KG SHORTAGE",
        roles: ["FIELD", "QS"] as RoleFilter[],
        icon: Truck,
        desc: "Fe550D TMT steel challan variance detector & SHA-256 weigh slip.",
      },
      {
        title: "NDT (IS 13311 UPV & SonReb)",
        href: "/site/ndt",
        badge: "COL C-7 HOLD",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Activity,
        desc: "Combined ultrasonic pulse velocity & rebound hammer strength screening.",
      },
      {
        title: "Field Voice / Hinglish Intake",
        href: "/voice",
        badge: "HINGLISH AI",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: ClipboardCheck,
        desc: "Dictate or type site updates in Hindi, Hinglish, or English.",
      },
    ],
  },
  {
    group: "Spatial BIM, 4D Schedule & Engineering",
    items: [
      {
        title: "3D BIM Digital Twin",
        href: "/site/digital-twin",
        badge: "G1 VERIFIED",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Box,
        desc: "Interactive WebGL spatial twin with Preview Production Gate toggle.",
      },
      {
        title: "BIM Clash Matrix (BCF 3.0)",
        href: "/engineering/clashes",
        badge: "G1 VERIFIED",
        roles: ["SEOR"] as RoleFilter[],
        icon: Layers,
        desc: "Discipline clash detection & buildingSMART BCF round-trip queue.",
      },
      {
        title: "4D Sequence Simulator",
        href: "/engineering/4d-simulator",
        badge: "G1 + G4",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Calendar,
        desc: "Time-linked construction playback binding BIM to baseline WBS.",
      },
      {
        title: "Critical Path Gantt (CPM)",
        href: "/schedule/gantt",
        badge: "G4 VERIFIED",
        roles: ["OWNER", "QS"] as RoleFilter[],
        icon: Calendar,
        desc: "Primavera P6 .XER critical path & float audit.",
      },
      {
        title: "Rebar BBS & Billet Nesting",
        href: "/engineering/bbs",
        badge: "IS 2502",
        roles: ["SEOR", "QS"] as RoleFilter[],
        icon: Scale,
        desc: "Cut lengths, bend deductions, 50d lap splicing & steel tonnage.",
      },
      {
        title: "GFC Redlines & Site QR Anchors",
        href: "/drawings/redlines",
        badge: "G2 VERIFIED",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Layers,
        desc: "Revision-locked 2D drawing pins & superseded sheet protection.",
      },
    ],
  },
  {
    group: "Commercial, CPWD Billing & Evidence Closeout",
    items: [
      {
        title: "IS 1200 e-MB Measurement Book",
        href: "/finance/measurement-book",
        badge: "G3 VERIFIED",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: FileSpreadsheet,
        desc: "Certified measurement book tied directly to itemized BOQ.",
      },
      {
        title: "Clause 42 Material Reconciliation",
        href: "/materials/reconciliation",
        badge: "CEMENT ±3% / STEEL ±2%",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: Scale,
        desc: "Theoretical vs actual consumption variance & 2× penal recovery.",
      },
      {
        title: "Clause 10CA Price Escalation",
        href: "/finance/price-escalation",
        badge: "CPWD 10CA",
        roles: ["QS"] as RoleFilter[],
        icon: TrendingUp,
        desc: "Deterministic WPI material index escalation calculator.",
      },
      {
        title: "EVM S-Curve Cashflow",
        href: "/executive/evm-scurve",
        badge: "ISO 21508",
        roles: ["OWNER", "LENDER", "QS"] as RoleFilter[],
        icon: TrendingUp,
        desc: "Planned Value (PV), Earned Value (EV) & Actual Cost (AC) tracking.",
      },
      {
        title: "Hindrance Register & EOT",
        href: "/commercial/hindrance-eot",
        badge: "SCL PROTOCOL",
        roles: ["QS", "OWNER", "LENDER"] as RoleFilter[],
        icon: Calendar,
        desc: "Day-by-day critical path concurrency & justified EOT evaluation.",
      },
      {
        title: "BSA Sec. 63 Audit Vault",
        href: "/closeout/audit-vault",
        badge: "SHA-256 CHAIN",
        roles: ["OWNER", "LENDER"] as RoleFilter[],
        icon: CheckCircle2,
        desc: "Bank & arbitration dossier archive and hash verification tools.",
      },
    ],
  },
];

export default function SandboxHubPage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const liveSandbox = isSandboxMode();

  const openLien = SANDBOX_NCR_RECORDS.filter((r) => r.status === "OPEN").reduce(
    (s, r) => s + r.withholdingInr,
    0
  );

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-xl px-4 sm:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl border border-zinc-800 bg-zinc-950 flex items-center justify-center">
              <QuadillarLogo size={32} mode="draw" className="text-white" strokeWidth={2.3} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                  {SANDBOX_PROJECT_META.name}
                </h1>
                <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                  {liveSandbox ? "SANDBOX ACTIVE" : "SANDBOX PREVIEW"}
                </span>
              </div>
              <p className="text-xs font-mono text-zinc-400">
                {SANDBOX_PROJECT_META.projectId} • {SANDBOX_PROJECT_META.city} •{" "}
                {SANDBOX_PROJECT_META.currentStage}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/deck"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 transition"
            >
              <Presentation className="h-3.5 w-3.5" /> Pitch Deck
            </Link>
            <Link
              href="/manual"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 transition"
            >
              <BookOpen className="h-3.5 w-3.5" /> Manual
            </Link>
            <Link
              href="/changelog"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 transition"
            >
              <GitBranch className="h-3.5 w-3.5" /> Roadmap
            </Link>
            {liveSandbox && (
              <button
                type="button"
                onClick={() => {
                  resetSandboxLocalState();
                  window.location.reload();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer transition"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Data
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="ql-surface-enter max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Correlated Reference KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Contract Value</div>
            <div className="text-xl font-mono font-semibold mt-1">
              ₹{SANDBOX_PROJECT_META.contractValueCr} Cr
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Artifact Gates</div>
            <div className="text-xl font-mono font-semibold text-emerald-300 mt-1">9 / 9 VERIFIED</div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Open NCR Holds</div>
            <div className="text-xl font-mono font-semibold text-amber-300 mt-1">
              ₹{openLien.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Pour Cards / Cubes</div>
            <div className="text-xl font-mono font-semibold mt-1">
              {SANDBOX_POUR_CARDS.length} Logged (1 Hold)
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 col-span-2 lg:col-span-1">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Gate Inward Slips</div>
            <div className="text-xl font-mono font-semibold text-red-300 mt-1">
              {SANDBOX_WEIGHBRIDGE_ENTRIES.length} (1 Shortage)
            </div>
          </div>
        </div>

        {/* Role Lens Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-400">
            Filter modules by stakeholder lens — click any screen to inspect live interactive data:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", "All Modules"],
                ["OWNER", "Developer / Owner"],
                ["FIELD", "Site Engineer"],
                ["SEOR", "Architect / SEOR"],
                ["QS", "QS / Billing"],
                ["LENDER", "Lender / Auditor"],
              ] as [RoleFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-mono transition cursor-pointer ${
                  roleFilter === key
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Module Groups */}
        <div className="space-y-8">
          {SANDBOX_MODULES.map((section) => {
            const visible =
              roleFilter === "ALL"
                ? section.items
                : section.items.filter((it) => it.roles.includes(roleFilter));
            if (visible.length === 0) return null;
            return (
              <section key={section.group} className="space-y-3">
                <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                  {section.group}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {visible.map((m) => {
                    const Icon = m.icon;
                    return (
                      <Link
                        key={m.href}
                        href={m.href}
                        className="group rounded-2xl border border-zinc-800 bg-zinc-900/50 hover:border-zinc-600 hover:bg-zinc-900 p-4 flex flex-col justify-between gap-3 transition"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-200">
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-mono text-sky-300">
                              {m.badge}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-white">{m.title}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{m.desc}</p>
                        </div>
                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-300 group-hover:text-white">
                          Open Interactive View <ArrowRight className="h-3.5 w-3.5" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
