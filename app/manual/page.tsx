"use client";

import React, { useMemo, useState } from "react";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import { SlidingPillTabs } from "@/components/ui/CraftControls";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Layers,
  Presentation,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { PLATFORM_VERSION, RECENT_MANUAL_MODULES } from "@/lib/v2/platformManifest";

interface ModuleGuide {
  name: string;
  route: string;
  gate: string;
  standard: string;
  who: string;
  simpleAction: string;
  systemOutput: string;
}

const ROLE_GUIDES = [
  {
    role: "Homeowner / Developer (Primary Owner)",
    badge: "Root Control",
    steps: [
      "Open /projects → Create your project (name, scale tier, contract value).",
      "Click Team → Invite your Architect, SEOR, QS, and Contractor with one-time links.",
      "Review Stage Gates on / — the release button only unlocks when upstream drawings, proofs, and quality checks are clean.",
      "Use Pro Console (/console) or Evidence Vault (/closeout/audit-vault) anytime you want full audit telemetry.",
    ],
  },
  {
    role: "Site Engineer (Field Execution)",
    badge: "Field Speed",
    steps: [
      "Open /voice (or WhatsApp) and speak or type in Hindi/Hinglish/English what happened on site.",
      "Attach site photos or weighbridge challans — every file is hashed with SHA-256 automatically.",
      "Log Pour Cards (/quality/pour-cards), Permits (/safety/ptw), and Gate Inward slips (/site/gate-inward) directly from your phone.",
      "Works offline in basements for up to 168 hours via IndexedDB sync queue.",
    ],
  },
  {
    role: "Architect / SEOR / MEP Consultant",
    badge: "Technical Freeze",
    steps: [
      "Upload GFC sheets (.pdf) or 3D BIM (.ifc/.glb) straight inside any locked gate screen.",
      "Freeze drawing revisions so older sheets flag RED when site teams scan QR tags (/site/qr-anchors).",
      "Inspect concrete cubes (/quality/pour-cards), UPV/SonReb (/site/ndt), and maturity (/engineering/concrete-maturity) before authorizing formwork stripping.",
      "Clear or reject contractor remediation photos on open NCR liens (/quality/ncr).",
    ],
  },
  {
    role: "QS / Billing & Accountant",
    badge: "Zero Drift",
    steps: [
      "Upload the itemized BOQ (.csv/.xlsx) on /finance/measurement-book to unlock IS 1200 takeoffs.",
      "Review Clause 42 material variance (/materials/reconciliation) and Clause 10CA price escalation (/finance/price-escalation).",
      "Generate RA Bills (/finance/ra-bills) with automatic GST, TDS, BOCW, Retention, and open NCR lien withholding.",
      "Export balanced Tally Prime XML, PDF, and XLSX in one click.",
    ],
  },
  {
    role: "Contractor / Sub-Contractor",
    badge: "Fix & Unblock",
    steps: [
      "Check assigned NCR holds (/quality/ncr) to see exact defect details and withheld ₹ amounts.",
      "Log daily labor muster (/site/labor) and plant hours (/operations/plant-machinery).",
      "Upload geotagged remediation proof (+ NABL lab ref for structural holds) so the SEOR can verify and clear holds for the next RA Bill.",
    ],
  },
  {
    role: "Bank Valuer / RERA / Arbitrator",
    badge: "Read-Only Proof",
    steps: [
      "Sign in with read-only Lender/Auditor oversight (write mutations return HTTP 403).",
      "Open /closeout/audit-vault to download the BSA Sec. 63 evidence pack (.zip).",
      "Drop any exported JSON/dossier into /closeout/verify-dossier to verify every SHA-256 hash independently.",
    ],
  },
];

const GATE_TABLE = [
  { gate: "G0 • Bootstrap", upload: "Project creation form", unlocks: "/, /projects, /console, /settings, /voice, /site/dpr, /closeout/audit-vault" },
  { gate: "G1 • 3D BIM", upload: ".ifc, .glb, .gltf, .rvt, .nwd", unlocks: "/site/digital-twin, /site/vr-walkthrough, /engineering/clashes, /engineering/bbs, /workspace" },
  { gate: "G1 • LiDAR / 360°", upload: ".las, .laz, .e57, .ply / 360° photo", unlocks: "/quality/scan-vs-bim, /site/360-tour" },
  { gate: "G2 • GFC Drawings", upload: "Signed GFC .pdf / .dwg sheets", unlocks: "/drawings/redlines, /site/qr-anchors, Stage 1 Blueprint Freeze" },
  { gate: "G3 • BOQ Baseline", upload: "IS 1200 BOQ .csv / .xlsx", unlocks: "/finance/measurement-book, /finance/price-escalation, /materials/reconciliation" },
  { gate: "G4 • Baseline Schedule", upload: "Primavera P6 .xer / MS Project .xml", unlocks: "/schedule/gantt, /engineering/4d-simulator (+G1), /commercial/hindrance-eot" },
  { gate: "G5 • Field Reality", upload: "Site photo, DPR, NCR, or challan", unlocks: "/quality/ncr, /quality/pour-cards, /safety/ptw, /site/gate-inward" },
  { gate: "G6 • Certified Billing", upload: "Certified e-MB & RA Bill entries", unlocks: "/executive/evm-scurve (+G3+G4), /finance/ra-bills, Tally Prime XML" },
  { gate: "G7 • Sensors & Lab", upload: "LoRaWAN telemetry or NABL PDF", unlocks: "/engineering/concrete-maturity, /site/ndt, /telemetry/live" },
];

const MODULES: ModuleGuide[] = [
  ...RECENT_MANUAL_MODULES,
  { name: "Universal Workspace", route: "/", gate: "G0", standard: "Role-Locked OS", who: "All Roles", simpleAction: "View stage gates, team roster, and upload evidence.", systemOutput: "Live project status & SHA-256 event chain." },
  { name: "3D BIM Digital Twin", route: "/site/digital-twin", gate: "G1_bim", standard: "IFC2x3 / IFC4 / SVF2", who: "Arch / SEOR / Owner", simpleAction: "Upload project BIM and inspect storeys/layers.", systemOutput: "Interactive 3D spatial workspace." },
  { name: "LiDAR Scan vs BIM", route: "/quality/scan-vs-bim", gate: "G1_bim + G1_lidar", standard: "IS 456 Tolerance", who: "QA / SEOR", simpleAction: "Upload point cloud against uploaded BIM.", systemOutput: "Millimeter deviation heatmap." },
  { name: "360° Reality Tour", route: "/site/360-tour", gate: "G1_tour360", standard: "Equirectangular Capture", who: "Owner / PMC", simpleAction: "Upload 360° site image and drop snag pins.", systemOutput: "Walkable room-by-room visual archive." },
  { name: "BIM Clash Matrix", route: "/engineering/clashes", gate: "G1_bim", standard: "buildingSMART BCF 3.0", who: "BIM / MEP / SEOR", simpleAction: "Review discipline conflicts & export BCF ZIP.", systemOutput: "Revit/Navisworks round-trip clash queue." },
  { name: "4D Sequence Simulator", route: "/engineering/4d-simulator", gate: "G1_bim + G4", standard: "CPM + Spatial 4D", who: "Planner / Owner", simpleAction: "Scrub timeline across BIM + WBS baseline.", systemOutput: "Visual planned vs actual construction sequence." },
  { name: "GFC Redlines & QR Anchors", route: "/drawings/redlines", gate: "G2_gfc", standard: "ISO 19650 Revisioning", who: "Arch / Site Eng", simpleAction: "Pin remarks on frozen GFC PDFs & print QR tags.", systemOutput: "Superseded drawing protection on site." },
  { name: "Field Voice / WhatsApp Intake", route: "/voice", gate: "G0", standard: "Hindi / Hinglish / EN", who: "Site Engineer", simpleAction: "Dictate or type site updates in plain speech.", systemOutput: "Structured ledger event & defect flags." },
  { name: "NCR Quality Liens", route: "/quality/ncr", gate: "G5_field", standard: "IS 13311 / Escrow Hold", who: "QA / SEOR / QS", simpleAction: "Log defect, UPV reading, and rupee hold.", systemOutput: "SHA-256 sealed NCR & withholding total." },
  { name: "Pour Cards & IS 516 Cubes", route: "/quality/pour-cards", gate: "G5_field", standard: "IS 516 / IS 456 Cl. 15.4", who: "Site Eng / QA", simpleAction: "Enter 3 cube crushing loads in kN.", systemOutput: "Automatic MPa mean & ±15% range pass/fail." },
  { name: "Permit to Work (PTW)", route: "/safety/ptw", gate: "G5_field", standard: "IS 875 Wind / Confined O₂", who: "Safety Officer", simpleAction: "Enter measured wind speed & gas readings.", systemOutput: "Automatic lockout alert at ≥15 m/s or unsafe O₂/LEL." },
  { name: "Gate Inward & Weighbridge", route: "/site/gate-inward", gate: "G5_field", standard: "Challan Reconciliation", who: "Storekeeper / Security", simpleAction: "Enter gross, tare, and billed challan weight.", systemOutput: "Automated shortage flag & SHA-256 weigh slip." },
  { name: "NDT (UPV & SonReb)", route: "/site/ndt", gate: "G7_telemetry", standard: "IS 13311 Combined SonReb", who: "SEOR / Lab Eng", simpleAction: "Enter path length, transit time (µs) & rebound R.", systemOutput: "UPV grade & advisory in-situ strength screening." },
  { name: "Concrete Maturity", route: "/engineering/concrete-maturity", gate: "G7_telemetry", standard: "ASTM C1074 Nurse-Saul", who: "SEOR / Site Eng", simpleAction: "Track thermal history after pour timestamp.", systemOutput: "Formwork deshuttering readiness screening." },
  { name: "Rebar BBS & Nesting", route: "/engineering/bbs", gate: "G1_bim", standard: "IS 2502 / IS 13920", who: "Billing / SEOR", simpleAction: "Compute cut lengths, bends, and 12m lap splices.", systemOutput: "Diameter-wise steel tonnage schedule." },
  { name: "IS 1200 e-MB", route: "/finance/measurement-book", gate: "G3_boq", standard: "IS 1200 Measurement", who: "QS / Billing", simpleAction: "Record certified dimensions against BOQ items.", systemOutput: "Verified billable quantities." },
  { name: "Clause 10CA Escalation", route: "/finance/price-escalation", gate: "G3_boq", standard: "CPWD Clause 10CA", who: "QS / Contractor", simpleAction: "Apply base vs current WPI material indices.", systemOutput: "Deterministic escalation adjustment." },
  { name: "Clause 42 Material Recon", route: "/materials/reconciliation", gate: "G3_boq", standard: "CPWD Clause 42", who: "QS / Store", simpleAction: "Compare theoretical BOQ vs actual issue qty.", systemOutput: "Cement ±3% / Steel ±2% audit & 2× penal recovery." },
  { name: "Master Schedule (CPM)", route: "/schedule/gantt", gate: "G4_schedule", standard: "Primavera P6 .XER / DCMA-14", who: "Planner", simpleAction: "Inspect critical path and total float.", systemOutput: "Forward/backward pass delay analysis." },
  { name: "Hindrance & EOT", route: "/commercial/hindrance-eot", gate: "G4_schedule", standard: "SCL Protocol / CPWD Cl. 5", who: "Contracts / PMC", simpleAction: "Log hindrance events against critical path.", systemOutput: "Concurrency & justified EOT calculation." },
  { name: "EVM S-Curve", route: "/executive/evm-scurve", gate: "G3 + G4 + G6", standard: "ISO 21508 EVM", who: "Director / Lender", simpleAction: "Review PV, EV, AC, CPI, and SPI curves.", systemOutput: "Verified cost & schedule variance tracking." },
  { name: "RA Bills & Commercial Gates", route: "/finance/ra-bills", gate: "G6_billing", standard: "GST / TDS / BOCW / Tally XML", who: "QS / Accountant", simpleAction: "Review certified payable after deductions & liens.", systemOutput: "PDF, XLSX & balanced Tally Prime XML." },
  { name: "Evidence Vault & Verify", route: "/closeout/audit-vault", gate: "G0", standard: "BSA Sec. 63 / SHA-256 Chain", who: "Owner / Lender / Legal", simpleAction: "Download dossier ZIP or verify any hash.", systemOutput: "Tamper-evident project audit trail." },
];

export default function OperatorManualPage() {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"roles" | "gates" | "modules">("roles");

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MODULES;
    return MODULES.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.route.toLowerCase().includes(q) ||
        m.standard.toLowerCase().includes(q) ||
        m.who.toLowerCase().includes(q) ||
        m.simpleAction.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/96 lg:bg-[#09090B]/90 lg:backdrop-blur-xl ql-safe-x sm:px-8 min-h-[56px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg border border-white/[0.08] bg-zinc-950 flex items-center justify-center group shrink-0">
            <QuadillarLogo size={22} mode="mark" className="text-white" strokeWidth={2.4} />
          </div>
          <span className="text-sm font-semibold tracking-tight truncate">Quadillar Operator Manual</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/deck"
            className="ql-hide-micro inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <Presentation className="h-3.5 w-3.5" /> Deck
          </Link>
          <Link
            href="/changelog"
            className="ql-hide-micro hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <GitBranch className="h-3.5 w-3.5" /> Roadmap
          </Link>
          <WorkspaceControls compact />
          <Link
            href="/projects"
            className="ql-touch-target inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition"
          >
            Workspace <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="ql-surface-enter ql-wall-container ql-safe-x ql-safe-bottom max-w-6xl mx-auto sm:px-8 py-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-[11px] font-mono uppercase text-sky-300">
              <BookOpen className="h-3 w-3" /> Standard Operating Manual • v{PLATFORM_VERSION} • Production & Sandbox
            </div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Role-Based Operating Procedures & Module Reference
            </h1>
            <p className="text-sm text-zinc-400">
              Select a project designation, inspect G0–G7 artifact prerequisites, or search any module and IS/CPWD standard below.
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
            <SlidingPillTabs<"roles" | "gates" | "modules">
              value={tab}
              onChange={setTab}
              className="inline-flex flex-wrap items-center gap-1"
              pillClassName="rounded-lg bg-zinc-100 shadow-sm"
              tabClassName="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
              activeTextClassName="text-zinc-950 font-semibold"
              inactiveTextClassName="text-zinc-400 hover:text-zinc-100"
              items={[
                { id: "roles", label: "Role Operating Procedures", icon: Users },
              { id: "gates", label: "G0–G7 Gates", icon: Layers },
              { id: "modules", label: "All Modules", icon: Shield },
              ].map((t) => {
                const Icon = t.icon;
                return {
                  value: t.id as "roles" | "gates" | "modules",
                  label: (
                    <>
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </>
                  ),
                };
              })}
            />
          </div>
        </div>

        {/* TAB 1: ROLE PLAYBOOKS */}
        {tab === "roles" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ROLE_GUIDES.map((g) => (
              <div
                key={g.role}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-white">{g.role}</h2>
                  <span className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-mono text-zinc-300">
                    {g.badge}
                  </span>
                </div>
                <ol className="space-y-2.5 text-xs text-zinc-300">
                  {g.steps.map((st, idx) => (
                    <li key={st} className="flex items-start gap-2.5">
                      <span className="h-5 w-5 rounded-full bg-zinc-800 text-zinc-200 font-mono text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: ARTIFACT GATES */}
        {tab === "gates" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 text-xs text-amber-200 leading-relaxed">
              <strong>Why screens show a Lock Gate on a new project:</strong> In Production mode,
              LiveView refuses to render fake 3D boxes, clashes, or S-curves before your real project
              files exist. Upload the required file right inside the gate card to notarize its SHA-256
              and unlock the screen immediately.
            </div>

            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/50">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-950/70 font-mono text-[11px] uppercase text-zinc-400">
                  <tr>
                    <th className="p-3.5">Gate</th>
                    <th className="p-3.5">Required File / Input</th>
                    <th className="p-3.5">Routes Unlocked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {GATE_TABLE.map((row) => (
                    <tr key={row.gate} className="hover:bg-zinc-900/80">
                      <td className="p-3.5 font-mono font-semibold text-zinc-100 whitespace-nowrap">
                        {row.gate}
                      </td>
                      <td className="p-3.5 text-zinc-300">{row.upload}</td>
                      <td className="p-3.5 font-mono text-[11px] text-sky-300">{row.unlocks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: FULL MODULE ENCYCLOPEDIA */}
        {tab === "modules" && (
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search module, route, or IS/CPWD code (e.g. IS 456, Tally, BIM)…"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 pl-10 pr-4 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredModules.map((m) => (
                <div
                  key={m.route}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-white">{m.name}</div>
                        <div className="text-[10px] font-mono text-zinc-500">{m.route}</div>
                      </div>
                      <span className="shrink-0 rounded bg-zinc-950 border border-zinc-800 px-2 py-0.5 text-[10px] font-mono text-sky-300">
                        {m.gate}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400">
                      {m.standard} • {m.who}
                    </div>
                    <div className="text-xs text-zinc-300 space-y-1 pt-1">
                      <div className="flex items-start gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{m.simpleAction}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 pl-5">→ {m.systemOutput}</div>
                    </div>
                  </div>
                  <Link
                    href={m.route}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-300 hover:text-white pt-1"
                  >
                    Open Route <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-10 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">Need onboarding or technical support?</div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Reach the Quadillar engineering & deployment desk directly by email.
            </p>
          </div>
          <a
            href={supportMailto("Quadillar LiveView Support")}
            className="inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-mono text-zinc-100 transition shrink-0"
          >
            {SUPPORT_EMAIL}
          </a>
        </div>
      </main>
    </div>
  );
}
