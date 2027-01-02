"use client";

import React, { useState } from "react";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";

const SandboxCampusCinemaStage = dynamic(
  () => import("@/components/demo/ProjectLifecycleTimelapse").then((m) => m.ProjectLifecycleTimelapse),
  { ssr: false }
);
import {
  Activity,
  ArrowLeft,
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
  Link2,
  Presentation,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Truck,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import { isSandboxMode, resetSandboxLocalState } from "@/lib/sandbox/mode";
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
    group: "01 / Field Quality, Safety & Reality Capture",
    items: [
      {
        title: "NCR Quality Liens",
        href: "/quality/ncr",
        badge: "2 OPEN • ₹2.45L",
        roles: ["OWNER", "SEOR", "QS", "FIELD"] as RoleFilter[],
        icon: ShieldAlert,
        desc: "Tower N Level 5 Girder C-3 (380x140mm, ₹1.45L) & Core Wall B-2 (37.56 MPa, ₹1.00L) holds.",
      },
      {
        title: "Pour Cards & IS 516 Cubes",
        href: "/quality/pour-cards",
        badge: "3 POURS • M50 / M40 / M35",
        roles: ["FIELD", "SEOR"] as RoleFilter[],
        icon: FlaskConical,
        desc: "150mm cube strength evaluation & ±15% IS 456 range compliance across HQ pours.",
      },
      {
        title: "Permit to Work (PTW)",
        href: "/safety/ptw",
        badge: "3 ACTIVE • IS 875",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: HardHat,
        desc: "Dual Tower Cranes TC-01 & TC-02 IS 875 15.0 m/s wind lockout (16.4 m/s gust) & West B1 Link Tunnel PTW.",
      },
      {
        title: "Gate Inward & Weighbridge",
        href: "/site/gate-inward",
        badge: "-560 KG TMT SHORTAGE",
        roles: ["FIELD", "QS"] as RoleFilter[],
        icon: Truck,
        desc: "Fe550D CRS steel challan variance detector (exceeding ±2% Clause 42 norm) & SHA-256 slip.",
      },
      {
        title: "NDT (IS 13311 UPV & SonReb)",
        href: "/site/ndt",
        badge: "WALL B-2 HOLD",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Activity,
        desc: "Combined UPV & rebound hammer strength screening linked directly to NCR-HQ-2026-002.",
      },
      {
        title: "Field Voice / Vernacular Intake",
        href: "/voice",
        badge: "HI / HINGLISH / EN",
        roles: ["FIELD", "OWNER"] as RoleFilter[],
        icon: ClipboardCheck,
        desc: "Structured field voice and text intake routing updates to NCR, Pour Card, and DPR logs.",
      },
    ],
  },
  {
    group: "02 / Spatial CDE, 4D Schedule & Structural Engineering",
    items: [
      {
        title: "3D BIM Digital Twin",
        href: "/site/digital-twin",
        badge: "G1 • LOD 400",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Box,
        desc: "Interactive WebGL spatial twin linking every element to live quality and billing status.",
      },
      {
        title: "BIM Clash Matrix (BCF 3.0)",
        href: "/engineering/clashes",
        badge: "G1 VERIFIED",
        roles: ["SEOR"] as RoleFilter[],
        icon: Layers,
        desc: "Multi-discipline clash coordination & buildingSMART BCF 3.0 round-trip queue.",
      },
      {
        title: "4D Sequence Simulator",
        href: "/engineering/4d-simulator",
        badge: "G1 + G4",
        roles: ["OWNER", "SEOR"] as RoleFilter[],
        icon: Calendar,
        desc: "Time-linked construction sequence binding HQ BIM geometry to WBS baseline.",
      },
      {
        title: "Critical Path Gantt (CPM)",
        href: "/schedule/gantt",
        badge: "+2 DAYS AHEAD",
        roles: ["OWNER", "QS"] as RoleFilter[],
        icon: Calendar,
        desc: "Primavera P6 .XER critical path, float calculation & DCMA-14 schedule health audit.",
      },
      {
        title: "Rebar BBS & Billet Nesting",
        href: "/engineering/bbs",
        badge: "IS 2502 / 13920",
        roles: ["SEOR", "QS"] as RoleFilter[],
        icon: Scale,
        desc: "Bar cut lengths, bend deductions, 50d lap splicing & diameter-wise steel tonnage.",
      },
      {
        title: "GFC Redlines & Site QR Anchors",
        href: "/drawings/redlines",
        badge: "G2 • REV R3",
        roles: ["SEOR", "FIELD"] as RoleFilter[],
        icon: Layers,
        desc: "ISO 19650 revision-locked drawing overlay and superseded sheet protection.",
      },
    ],
  },
  {
    group: "03 / Commercial Governance, CPWD Billing & Audit Closeout",
    items: [
      {
        title: "IS 1200 e-MB Measurement Book",
        href: "/finance/measurement-book",
        badge: "G3 • RA BILL #06",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: FileSpreadsheet,
        desc: "Certified item-level measurement ledger tied directly to the HQ Master BOQ.",
      },
      {
        title: "Clause 42 Material Reconciliation",
        href: "/materials/reconciliation",
        badge: "CEMENT ±3% / STEEL ±2%",
        roles: ["QS", "OWNER"] as RoleFilter[],
        icon: Scale,
        desc: "Theoretical vs. actual site consumption variance & 2× penal recovery calculation.",
      },
      {
        title: "Clause 10CA Price Escalation",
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
        desc: "Planned Value (PV), Earned Value (EV) & Actual Cost (AC) performance tracking.",
      },
      {
        title: "Hindrance Register & EOT",
        href: "/commercial/hindrance-eot",
        badge: "SCL PROTOCOL",
        roles: ["QS", "OWNER", "LENDER"] as RoleFilter[],
        icon: Calendar,
        desc: "Critical path concurrency analysis and CPWD Clause 5 EOT justification.",
      },
      {
        title: "BSA Sec. 63 Audit Vault",
        href: "/closeout/audit-vault",
        badge: "SHA-256 CHAIN",
        roles: ["OWNER", "LENDER"] as RoleFilter[],
        icon: CheckCircle2,
        desc: "Hash-chained project evidence archive and independent verification workbench.",
      },
    ],
  },
];

export default function SandboxDemoWorkspacePage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [showCampusTwin, setShowCampusTwin] = useState<boolean>(false);
  const { askQuadmax } = useQuadmaxDrawer();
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
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-xl px-4 sm:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/sandbox"
              className="h-10 w-10 rounded-xl border border-zinc-800 bg-zinc-950 flex items-center justify-center group"
              title="Back to Quadillar Website"
            >
              <QuadillarLogo size={26} mode="mark" className="text-white" strokeWidth={2.0} />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                  {SANDBOX_PROJECT_META.name} — Interactive Demo
                </h1>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                  18 LIVE MODULES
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
              href="/sandbox"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Website
            </Link>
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
            <QuadmaxQuickLauncher />
            <WorkspaceControls />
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
        {/* Website-Parity 4-Tower 3D Campus Stage (Same 3D Model Inside Demo Workspace) */}
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-950/75 backdrop-blur-xl overflow-hidden shadow-xl">
          <div className="px-4 sm:px-5 py-3 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  QCT-HQ-01 Live 4-Tower Campus Twin — Website 3D Parity Stage
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  Same 4-tower diamond geometry, crane wind interlock & weighbridge physics as the keynote film.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  askQuadmax("Summarize QCT-HQ-01 live holds across the 4-tower campus, crane TC-01 wind lock, and RA Bill #06.")
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 cursor-pointer transition"
              >
                <Sparkles className="h-3.5 w-3.5" /> Brief Campus
              </button>
              <Link
                href="/site/digital-twin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 transition"
              >
                <Box className="h-3.5 w-3.5" /> Full 3D Inspector
              </Link>
              <button
                type="button"
                onClick={() => setShowCampusTwin((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-2.5 py-1.5 text-[11px] text-zinc-300 cursor-pointer transition"
              >
                {showCampusTwin ? "Collapse 3D" : "Show 3D Campus"}
              </button>
            </div>
          </div>
          {showCampusTwin && (
            <div className="p-3 sm:p-4">
              <SandboxCampusCinemaStage compact initialStage={3} />
            </div>
          )}
        </section>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Contract Value</div>
            <div className="text-xl font-mono font-semibold mt-1">
              ₹{SANDBOX_PROJECT_META.contractValueCr.toFixed(2)} Cr
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">4-Tower Diamond Campus • 2B Tunnels</div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Artifact Pipeline</div>
            <div className="text-xl font-mono font-semibold text-emerald-300 mt-1">9 / 9 VERIFIED</div>
            <div className="text-[11px] text-zinc-400 mt-0.5">G1 BIM through G7 Lab/IoT</div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Open NCR Holds</div>
            <div className="text-xl font-mono font-semibold text-amber-300 mt-1">
              ₹{openLien.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">Auto-deducted on RA Bill #06</div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="text-[10px] font-mono uppercase text-zinc-500">Quality & Safety Logs</div>
            <div className="text-xl font-mono font-semibold mt-1">
              {SANDBOX_POUR_CARDS.length} Pours • {SANDBOX_PTW_RECORDS.length} PTWs
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {SANDBOX_NDT_READINGS.length} IS 13311 NDT Tests
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 col-span-2 lg:col-span-1">
            <div className="text-[10px] font-mono uppercase text-zinc-500">RA Bill #06 Net Payable</div>
            <div className="text-xl font-mono font-semibold text-sky-300 mt-1">
              ₹{(netBillingPreview / 10000000).toFixed(2)} Cr
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {SANDBOX_WEIGHBRIDGE_ENTRIES.length} Weigh Slips (1 Shortage)
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-mono text-sky-300">
            <Link2 className="h-4 w-4 shrink-0" />
            <span>LIVE CROSS-MODULE INTERLOCK ({SANDBOX_PROJECT_META.projectId})</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-300">
            <Link href="/quality/pour-cards" className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 hover:border-zinc-600">
              PC-HQ-2026-022 (37.56 MPa Fail)
            </Link>
            <span className="text-zinc-500">→</span>
            <Link href="/site/ndt" className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 hover:border-zinc-600">
              NDT Wall B-2 (3.28 km/s Hold)
            </Link>
            <span className="text-zinc-500">→</span>
            <Link href="/quality/ncr" className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 hover:border-zinc-600">
              NCR-HQ-2026-002 (₹1.00L Lien)
            </Link>
            <span className="text-zinc-500">→</span>
            <Link href="/site/gate-inward" className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 hover:border-zinc-600">
              WB-HQ-2026-0608 (-560 kg Steel • -₹72.8K)
            </Link>
            <span className="text-zinc-500">→</span>
            <Link href="/safety/ptw" className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 hover:border-zinc-600">
              TC-01 & TC-02 (16.4 m/s Lock)
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-400">
            Filter modules by project role — press{" "}
            <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px]">
              Shift+F
            </kbd>{" "}
            for fullscreen mode:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", "All Modules"],
                ["OWNER", "Project Director"],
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
        <footer className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-zinc-400">
          <span>Demo & Pilot Support — Quadillar ConTech Pvt. Ltd.</span>
          <a
            href={supportMailto("Quadillar LiveView Sandbox Support")}
            className="font-mono text-zinc-200 hover:text-white underline underline-offset-4 transition"
          >
            {SUPPORT_EMAIL}
          </a>
        </footer>
      </main>
    </div>
  );
}
