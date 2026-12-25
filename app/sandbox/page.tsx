"use client";

import React, { useEffect, useState } from "react";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import { SlidingPillTabs } from "@/components/ui/CraftControls";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  GitBranch,
  Layers,
  Mail,
  Menu,
  Moon,
  Play,
  Presentation,
  Radio,
  ShieldCheck,
  Sun,
  X,
  XCircle,
} from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import {
  InteractiveGovernanceShowcase,
  LazyCinemaStage,
  Reveal,
  SpotlightCard,
} from "@/components/website/WebsiteMotion";
import {
  ElevationScrollGauge,
  WebsiteScrollBackground,
} from "@/components/website/ScrollConstructionChoreography";
import { PRODUCTION_PUBLIC_URL } from "@/lib/sandbox/mode";
import {
  OPERATIONAL_TRUTHS,
  PLATFORM_METRICS,
  PLATFORM_VERSION,
} from "@/lib/v2/platformManifest";

type StakeholderKey = "owners" | "execution" | "design" | "commercial";

const ECOSYSTEM_STANDARDS = [
  "IS 456 / IS 1200 / IS 2502",
  "IS 875 / ASTM C1074 / IS 6403",
  "CPWD Clause 42 & 10CA",
  "Tally Prime XML & .XLSX",
  "BSA 2023 Sec. 63 Packs",
  "ISO 19650 & BCF 3.0",
  "Primavera P6 .XER",
  "Optional IFC4 / APS BIM",
];

const REALITY_GAP = [
  {
    legacy: "Drawings live in emails and WhatsApp groups — crews accidentally build off outdated sheets.",
    quadillar: "ISO 19650 revision-locked GFC drawings with site QR verification block superseded work.",
  },
  {
    legacy: "Quality failures, cube breaks, and material shortages surface weeks later during billing disputes.",
    quadillar: "Site physics, lab tests, and weighbridge tolerances interlock directly into milestone release gates.",
  },
  {
    legacy: "Progress updates are subjective photo dumps disconnected from schedules, quantities, and cashflow.",
    quadillar: "Vernacular voice/PWA logs, choke-point sensor checks (hoist, power clamp, weighbridge), and optional 3D BIM update one verifiable ledger.",
  },
  {
    legacy: "Audits and handovers require months of reconciling scattered spreadsheets and paper registers.",
    quadillar: "Every instruction, inspection, and RA Bill seals automatically into a SHA-256 evidentiary archive.",
  },
];

const FOUR_PILLARS = [
  {
    num: "01",
    eyebrow: "Day-1 Field Intake",
    title: "Zero-Hardware Mobile & Sensor Capture",
    desc: "Start with existing Excel BOQs, offline-first mobile registers (168h queue), and Hindi, Hinglish, or English site logs — then layer optional choke-point sensors (weighbridge, PLC, hoist, power clamps) as sites scale.",
    tags: ["Offline-First PWA", "Hinglish Intake", "13 IoT Streams"],
    href: "/voice",
    cta: "Try Field Intake",
    icon: Radio,
  },
  {
    num: "02",
    eyebrow: "Active Governance",
    title: "Triple-Physics & Signal Fusion Interlocks",
    desc: "Encode Indian engineering codes directly into daily permits and billing. Wind gusts (IS 875), slab maturity (ASTM C1074), footing SBC (IS 6403), and Clause 42 gaps lock certification until SEOR + NABL sign-off.",
    tags: ["IS 875 / ASTM / IS 6403", "Clause 42 Math", "HTTP 423 Lock"],
    href: "/quality/ncr",
    cta: "Inspect Live Gates",
    icon: Cpu,
  },
  {
    num: "03",
    eyebrow: "Verifiable Billing",
    title: "Cryptographic Ledger & Statutory Closeout",
    desc: "Bind certified IS 1200 e-MB measurements, escalations, compensating reversals, and EOT logs to an O(1) row-locked SHA-256 chain — exporting PDF, XLSX, balanced Tally Prime XML, and BSA Sec. 63 evidence packs.",
    tags: ["IS 1200 e-MB", "Tally XML & XLSX", "BSA Sec. 63"],
    href: "/finance/measurement-book",
    cta: "Open Billing Ledger",
    icon: FileSpreadsheet,
  },
  {
    num: "04",
    eyebrow: "Optional Spatial CDE",
    title: "3D BIM, GFC QR Locks & 4D Schedule",
    desc: "When projects supply IFC4/GFC drawings or Primavera P6 .XER schedules, mount the 3D twin, BCF 3.0 clash queue, QR-anchored revision checks, and 4D sequence — with zero Day-1 BIM prerequisite.",
    tags: ["IFC4 & BCF 3.0", "GFC QR Locks", "P6 .XER 4D"],
    href: "/site/digital-twin",
    cta: "Explore 3D Twin",
    icon: Box,
  },
];

const STAKEHOLDER_VIEWS: Record<
  StakeholderKey,
  {
    tab: string;
    eyebrow: string;
    headline: string;
    summary: string;
    points: string[];
    routes: { title: string; subtitle: string; href: string }[];
  }
> = {
  owners: {
    tab: "Owners & Developers",
    eyebrow: "Capital & Timeline Certainty",
    headline: "Know the exact state of every build without walking the site blind.",
    summary:
      "Monitor structural health, schedule velocity, and certified cashflow across single or multi-site portfolios from one executive surface.",
    points: [
      "Event-driven Defense Score (1–3s connected push) reflecting verified physical progress and open quality holds.",
      "Cross-site contractor risk visibility before releasing milestone payments.",
      "Earned Value S-Curves and tamper-evident audit archives ready for boards and lenders.",
    ],
    routes: [
      {
        title: "Executive Defense War Room",
        subtitle: "Portfolio release readiness and live interlock status",
        href: "/executive/war-room",
      },
      {
        title: "EVM S-Curve Cashflow",
        subtitle: "ISO 21508 planned, earned, and actual performance curves",
        href: "/executive/evm-scurve",
      },
      {
        title: "BSA Sec. 63 Audit Vault",
        subtitle: "Cryptographic project archive and independent verification",
        href: "/closeout/audit-vault",
      },
    ],
  },
  execution: {
    tab: "Site & Execution Teams",
    eyebrow: "Frictionless Field Velocity",
    headline: "Built for real job sites — low signal, heavy gloves, and fast shifts.",
    summary:
      "Replace clipboards and end-of-day data entry with structured field capture that speaks your site's language and survives offline.",
    points: [
      "Log defects, pour cards, and daily progress via Hindi, Hinglish, or English voice notes.",
      "Automated weighbridge variance checks and threshold-triggered Permit-to-Work safety locks (IS 875 / ASTM C1074 / IS 6403).",
      "Offline-first architecture syncs cleanly with zero duplicate entries once connectivity returns.",
    ],
    routes: [
      {
        title: "Permit to Work & Site Physics",
        subtitle: "Tower-crane wind lockout and confined-space safety interlocks",
        href: "/safety/ptw",
      },
      {
        title: "Gate Inward & Weighbridge",
        subtitle: "Material challan checks and SHA-256 inward slips",
        href: "/site/gate-inward",
      },
      {
        title: "Vernacular Field Intake",
        subtitle: "Structured multilingual voice and text logging",
        href: "/voice",
      },
    ],
  },
  design: {
    tab: "Architects & Engineers",
    eyebrow: "Design-to-Site Fidelity",
    headline: "Ensure what gets poured matches the exact revision you signed off.",
    summary:
      "Connect uploaded IFC4/GFC drawings and BCF 3.0 clash queues directly into field inspections, rebar schedules, and SEOR + NABL sign-offs.",
    points: [
      "QR-anchored GFC redlines prevent execution off superseded drawing revisions.",
      "Deterministic IS 2502 Bar Bending Schedules with cut lengths, bends, and lap splicing.",
      "Round-trip buildingSMART BCF 3.0 clash packages synced back into native BIM tools.",
    ],
    routes: [
      {
        title: "3D BIM Digital Twin",
        subtitle: "Interactive spatial model linked to live structural records",
        href: "/site/digital-twin",
      },
      {
        title: "Rebar BBS & Steel Nesting",
        subtitle: "Deterministic bar schedules and diameter-wise tonnage",
        href: "/engineering/bbs",
      },
      {
        title: "BIM Clash Matrix (BCF 3.0)",
        subtitle: "Cross-discipline clash tracking and BCF package export",
        href: "/engineering/clashes",
      },
    ],
  },
  commercial: {
    tab: "QS, Lenders & Auditors",
    eyebrow: "Zero-Drift Contract Math",
    headline: "Every measurement, escalation, and claim backed by deterministic code.",
    summary:
      "Anchor Indian statutory billing and contract reconciliation to deterministic IS/CPWD math and hash-chained logs so fewer claims turn into prolonged disputes.",
    points: [
      "Itemized IS 1200 e-MB measurement books with automatic NCR and Clause 42 adjustments.",
      "CPWD Clause 10CA price escalation and SCL Protocol critical-path EOT concurrency analysis.",
      "One-click PDF, OpenXML XLSX, balanced Tally XML, and Section 63 evidentiary bundles.",
    ],
    routes: [
      {
        title: "IS 1200 e-MB & RA Billing",
        subtitle: "Certified measurement books and statutory deduction cascades",
        href: "/finance/measurement-book",
      },
      {
        title: "Clause 42 Material Audit",
        subtitle: "Theoretical vs. actual cement and steel reconciliation",
        href: "/materials/reconciliation",
      },
      {
        title: "Hindrance Register & EOT",
        subtitle: "Critical-path delay concurrency and CPWD Clause 5 analysis",
        href: "/commercial/hindrance-eot",
      },
    ],
  },
};

export default function QuadillarFlagshipWebsite() {
  const [activeTab, setActiveTab] = useState<StakeholderKey>("owners");
  const [isLight, setIsLight] = useState<boolean>(false);
  const [scrolled, setScrolled] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [liveMeta, setLiveMeta] = useState<{
    apiVersion: string;
    liveCount: number | null;
    totalRails: number | null;
    iotStreamCount: number;
  }>({
    apiVersion: PLATFORM_VERSION,
    liveCount: null,
    totalRails: null,
    iotStreamCount: PLATFORM_METRICS.iotStreamCount,
  });

  useEffect(() => {
    const syncTheme = () =>
      setIsLight(document.documentElement.classList.contains("ql-theme-light"));
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    fetch("/api/v2/readiness", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setLiveMeta({
          apiVersion: d.apiVersion || PLATFORM_VERSION,
          liveCount: typeof d.liveCount === "number" ? d.liveCount : null,
          totalRails: typeof d.totalRails === "number" ? d.totalRails : null,
          iotStreamCount: typeof d.iotStreamCount === "number" ? d.iotStreamCount : PLATFORM_METRICS.iotStreamCount,
        });
      })
      .catch(() => {});

    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const toggleTheme = () => {
    const nextLight = !document.documentElement.classList.contains("ql-theme-light");
    document.documentElement.classList.toggle("ql-theme-light", nextLight);
    try {
      localStorage.setItem("ql_theme", nextLight ? "light" : "dark");
    } catch {}
    setIsLight(nextLight);
  };

  const role = STAKEHOLDER_VIEWS[activeTab];

  return (
    <div className="ql-mkt-root relative min-h-[100dvh] antialiased">
      <WebsiteScrollBackground />
      <ElevationScrollGauge />
      {/* Precision Sticky Navbar */}
      <header
        className={`ql-mkt-nav sticky top-0 z-50 border-b lg:backdrop-blur-xl transition-shadow duration-300 ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-4">
          <Link href="/sandbox" className="flex items-center gap-3 shrink-0 group">
            <span className="ql-brand-tile inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-[1.03]">
              <QuadillarLogo size={32} mode="mark" />
            </span>
            <div className="leading-none">
              <div className="ql-mkt-ink text-[15px] font-semibold tracking-tight">Quadillar</div>
              <div className="ql-mkt-muted text-[10px] font-mono uppercase tracking-[0.18em] mt-1">
                LiveView
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-8 text-[13px] font-medium">
            <a href="#what-we-do" className="ql-mkt-nav-link transition-colors">
              What We Do
            </a>
            <a href="#how-it-works" className="ql-mkt-nav-link transition-colors">
              How It Works
            </a>
            <a href="#solutions" className="ql-mkt-nav-link transition-colors">
              Solutions
            </a>
            <a href="#twin-stage" className="ql-mkt-nav-link transition-colors">
              3D Walkthrough
            </a>
            <Link href="/deck" className="ql-mkt-nav-link transition-colors">
              Pitch Deck
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
              title={isLight ? "Switch to dark mode" : "Switch to light mode"}
              className="ql-mkt-icon-btn ql-touch-target inline-flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer"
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
              className="ql-mkt-btn-primary ql-touch-target inline-flex items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-xs font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] shadow-sm"
            >
              Live Demo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileNavOpen}
              className="ql-mkt-icon-btn ql-touch-target lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="lg:hidden ql-mkt-border-t ql-mkt-surface ql-safe-x ql-safe-bottom sm:px-8 py-4 space-y-3 ql-origin-drawer">
            <nav className="ql-micro-stack grid grid-cols-2 gap-2 text-sm font-medium">
              <a
                href="#what-we-do"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-subcard rounded-xl border px-3.5 py-2.5 ql-mkt-ink"
              >
                What We Do
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-subcard rounded-xl border px-3.5 py-2.5 ql-mkt-ink"
              >
                How It Works
              </a>
              <a
                href="#solutions"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-subcard rounded-xl border px-3.5 py-2.5 ql-mkt-ink"
              >
                Solutions
              </a>
              <a
                href="#twin-stage"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-subcard rounded-xl border px-3.5 py-2.5 ql-mkt-ink"
              >
                3D Walkthrough
              </a>
              <Link
                href="/deck"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-subcard rounded-xl border px-3.5 py-2.5 ql-mkt-ink"
              >
                Pitch Deck
              </Link>
            </nav>
            <div className="pt-2 ql-mkt-border-t flex items-center gap-2">
              <a
                href={`${PRODUCTION_PUBLIC_URL}/login`}
                className="ql-mkt-btn-secondary flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-medium transition"
              >
                Sign In <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/sandbox/workspace"
                onClick={() => setMobileNavOpen(false)}
                className="ql-mkt-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition"
              >
                Live Demo <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="pt-1 text-center">
              <a
                href={supportMailto("Quadillar LiveView Inquiry")}
                className="ql-mkt-muted hover:ql-mkt-ink inline-flex items-center gap-1.5 text-[11px] font-mono transition"
              >
                <Mail className="h-3 w-3" /> Support: {SUPPORT_EMAIL}
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* 1. Editorial Hero + Interactive Governance Engine Showcase */}
        <section className="ql-mkt-hero ql-mkt-border-b relative overflow-hidden">
          <div className="ql-mkt-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-16 sm:py-24 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
              {/* Left Narrative Column */}
              <div className="lg:col-span-6 space-y-7">
                <Reveal delayMs={0}>
                  <div className="ql-mkt-pill tabular-nums inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-[11px] font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span>
                      Construction Governance OS • v{liveMeta.apiVersion}
                      {liveMeta.liveCount !== null && liveMeta.totalRails !== null
                        ? ` • ${liveMeta.liveCount}/${liveMeta.totalRails} Rails Live`
                        : ""}
                      {` • ${liveMeta.iotStreamCount} IoT Streams`}
                    </span>
                  </div>
                </Reveal>

                <Reveal delayMs={70}>
                  <h1 className="ql-mkt-ink text-4xl sm:text-5xl lg:text-[58px] font-semibold tracking-[-0.035em] leading-[1.03]">
                    Build without blind spots.
                  </h1>
                </Reveal>

                <Reveal delayMs={140}>
                  <p className="ql-mkt-muted text-base sm:text-[17px] leading-[1.65] max-w-xl">
                    Quadillar LiveView connects existing Excel BOQs, daily Hindi/Hinglish site
                    logs, Indian engineering codes, and statutory RA billing into one deterministic
                    operating system — starting on Day 1 without mandatory drones, VR, or BIM
                    hardware.
                  </p>
                </Reveal>

                <Reveal delayMs={210}>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/sandbox/workspace"
                      className="ql-mkt-btn-primary inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] shadow-sm"
                    >
                      Explore Live Demo <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/deck"
                      className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-all duration-200"
                    >
                      <Presentation className="h-4 w-4" /> Pitch Deck
                    </Link>
                    <a
                      href="#twin-stage"
                      className="ql-mkt-nav-link inline-flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium transition"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> 3D Walkthrough
                    </a>
                  </div>
                </Reveal>

                <Reveal delayMs={280}>
                  <div className="pt-6 ql-mkt-border-t flex flex-wrap items-center gap-x-6 gap-y-2 text-xs ql-mkt-muted font-mono">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> DPIIT Recognized
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" /> Incubated at AKTU FOAP NIC
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Offline-First Field Architecture
                    </span>
                  </div>
                </Reveal>
              </div>

              {/* Right Interactive Governance Engine Showcase */}
              <Reveal delayMs={160} className="lg:col-span-6">
                <InteractiveGovernanceShowcase />
              </Reveal>
            </div>
          </div>
        </section>

        {/* 2. Standards & AEC Ecosystem Strip */}
        <section className="ql-mkt-subtle ql-mkt-border-b">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-8 space-y-3.5">
            <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em] text-center">
              Native to Engineering Standards, BIM Pipelines & Statutory Compliance
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              {ECOSYSTEM_STANDARDS.map((item) => (
                <span
                  key={item}
                  className="ql-mkt-chip rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 3. What We Do — Closing the Physical-to-Financial Reality Gap */}
        <section id="what-we-do" className="scroll-mt-20 ql-mkt-surface ql-mkt-border-b">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 sm:py-28 space-y-14">
            <Reveal>
              <div className="max-w-3xl space-y-3">
                <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
                  01 / What We Do
                </div>
                <h2 className="ql-mkt-ink text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.1]">
                  Construction software shouldn't just store files. It should govern outcomes.
                </h2>
                <p className="ql-mkt-muted text-base leading-relaxed max-w-2xl">
                  Conventional platforms treat drawings, site inspections, material deliveries, and
                  contractor bills as separate folders. Quadillar binds them into one living system
                  where every physical event automatically enforces its engineering and financial
                  consequence.
                </p>
              </div>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {REALITY_GAP.map((row, idx) => (
                <Reveal key={row.legacy} delayMs={idx * 70}>
                  <SpotlightCard className="ql-mkt-card h-full rounded-3xl border p-6 sm:p-7 space-y-5 transition-all duration-300">
                    <div className="flex items-start gap-3">
                      <XCircle className="h-4 w-4 text-zinc-400 shrink-0 mt-1" />
                      <div>
                        <div className="ql-mkt-muted text-[10px] font-mono uppercase tracking-wider">
                          Fragmented Status Quo
                        </div>
                        <p className="ql-mkt-muted text-sm leading-relaxed mt-1">{row.legacy}</p>
                      </div>
                    </div>
                    <div className="ql-mkt-border-t pt-4 flex items-start gap-3">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-1" />
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          With Quadillar LiveView
                        </div>
                        <p className="ql-mkt-ink text-sm font-medium leading-relaxed mt-1">
                          {row.quadillar}
                        </p>
                      </div>
                    </div>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 4. How We Do It — The Four Architectural Pillars */}
        <section id="how-it-works" className="scroll-mt-20 ql-mkt-subtle ql-mkt-border-b">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 sm:py-28 space-y-14">
            <Reveal>
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-2xl space-y-3">
                  <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
                    02 / How We Do It
                  </div>
                  <h2 className="ql-mkt-ink text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.1]">
                    Four interconnected pillars. One continuous chain of truth.
                  </h2>
                </div>
                <Link
                  href="/manual"
                  className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Read Architecture Manual
                </Link>
              </div>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {FOUR_PILLARS.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <Reveal key={pillar.num} delayMs={idx * 75}>
                    <SpotlightCard className="ql-mkt-card group h-full rounded-3xl border p-7 sm:p-8 flex flex-col justify-between gap-8 transition-all duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="ql-mkt-icon-box inline-flex h-11 w-11 items-center justify-center rounded-2xl border transition-transform duration-300 group-hover:-translate-y-0.5">
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="ql-mkt-muted text-xs font-mono">
                            {pillar.num} / {pillar.eyebrow}
                          </span>
                        </div>
                        <h3 className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight">
                          {pillar.title}
                        </h3>
                        <p className="ql-mkt-muted text-sm leading-relaxed">{pillar.desc}</p>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {pillar.tags.map((t) => (
                            <span
                              key={t}
                              className="ql-mkt-chip rounded-md border px-2.5 py-1 text-[11px] font-mono"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>

                      <Link
                        href={pillar.href}
                        className="ql-mkt-ink inline-flex items-center gap-1.5 text-sm font-semibold group-hover:gap-2.5 transition-all"
                      >
                        {pillar.cta} <ArrowRight className="h-4 w-4" />
                      </Link>
                    </SpotlightCard>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. Built for Every Team — Interactive Role Switcher */}
        <section id="solutions" className="scroll-mt-20 ql-mkt-surface ql-mkt-border-b">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 sm:py-28 space-y-10">
            <Reveal>
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-xl space-y-3">
                  <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
                    03 / Solutions by Role
                  </div>
                  <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight">
                    Every stakeholder sees their workspace. Everyone shares one truth.
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  <SlidingPillTabs<StakeholderKey>
                    value={activeTab}
                    onChange={setActiveTab}
                    className="inline-flex flex-wrap items-center gap-1 rounded-2xl sm:rounded-full border ql-mkt-card p-1"
                    pillClassName={`rounded-full shadow-sm ${
                      isLight ? "bg-[#111215]" : "bg-white"
                    }`}
                    tabClassName="rounded-full px-4 py-2 text-xs sm:text-sm font-medium"
                    activeTextClassName={isLight ? "text-white" : "text-zinc-950"}
                    inactiveTextClassName={
                      isLight
                        ? "text-zinc-600 hover:text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    }
                    items={(Object.keys(STAKEHOLDER_VIEWS) as StakeholderKey[]).map((key) => ({
                      value: key,
                      label: STAKEHOLDER_VIEWS[key].tab,
                    }))}
                  />
                </div>
              </div>
            </Reveal>

            <div
              key={activeTab}
              className="ql-stage-swap ql-mkt-card rounded-3xl border p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
            >
              <div className="lg:col-span-5 space-y-5">
                <div className="ql-mkt-pill inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-mono">
                  {role.eyebrow}
                </div>
                <h3 className="ql-mkt-ink text-2xl sm:text-[28px] font-semibold tracking-tight leading-snug">
                  {role.headline}
                </h3>
                <p className="ql-mkt-muted text-sm leading-relaxed">{role.summary}</p>
                <ul className="space-y-3 pt-1">
                  {role.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5 text-sm ql-mkt-ink">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    href="/sandbox/workspace"
                    className="ql-mkt-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-semibold transition-all hover:scale-[1.02]"
                  >
                    Open Interactive Demo Hub <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 gap-3.5">
                {role.routes.map((rt) => (
                  <Link
                    key={rt.href}
                    href={rt.href}
                    className="ql-mkt-subcard group rounded-2xl border p-5 flex items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="space-y-1">
                      <div className="ql-mkt-ink text-sm font-semibold">{rt.title}</div>
                      <p className="ql-mkt-muted text-xs leading-relaxed">{rt.subtitle}</p>
                    </div>
                    <ArrowRight className="ql-mkt-muted h-4 w-4 shrink-0 group-hover:translate-x-1 transition-transform" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. Theme-Adaptive 3D Spatial Walkthrough Stage (Syncs Live with Light & Dark Mode) */}
        <section id="twin-stage" className="ql-mkt-subtle ql-mkt-border-b scroll-mt-20">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 sm:py-28 space-y-8">
            <Reveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
                    04 / Simulated 3D Lifecycle Walkthrough (Reference Build QCT-HQ-01)
                  </div>
                  <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-[-0.03em]">
                    See how field events trigger governance locks in 3D.
                  </h2>
                  <p className="ql-mkt-muted text-sm leading-relaxed">
                    This on-demand WebGL simulation uses a scripted reference site (QCT-HQ-01) to
                    illustrate how live software interlocks — Hinglish holds, IS 875 wind lockouts,
                    Clause 42 deductions, and SEOR sign-offs — propagate across roles. Visual drone,
                    3DCP wing, and smartwatch frames are conceptual illustrations, not Day-1
                    hardware requirements.
                  </p>
                </div>
                <Link
                  href="/sandbox/workspace"
                  className="ql-mkt-btn-secondary inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition shrink-0"
                >
                  Open Full Demo Workspace <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Reveal>

            <LazyCinemaStage />
          </div>
        </section>

        {/* 6B. Engineering Scope & Honest Operational Boundaries (Dynamic Manifest) */}
        <section id="operational-truth" className="scroll-mt-20 ql-mkt-surface ql-mkt-border-b">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 space-y-10">
            <div className="max-w-2xl space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-500">
                Engineering Transparency • v{liveMeta.apiVersion}
              </div>
              <h2 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight">
                What the software enforces — and where physical reality stays in charge.
              </h2>
              <p className="ql-mkt-muted text-sm sm:text-base leading-relaxed">
                {PLATFORM_METRICS.reconciliationLagNote}. Every capability below is verified across{" "}
                {PLATFORM_METRICS.phaseChecksCount} automated checks ({PLATFORM_METRICS.ciGateCount} CI gates) with explicit physical boundaries.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {OPERATIONAL_TRUTHS.map((item) => (
                <SpotlightCard key={item.id} className="ql-mkt-card rounded-2xl border p-6 space-y-3">
                  <div className="text-sm font-semibold ql-mkt-ink">{item.label}</div>
                  <p className="text-xs sm:text-sm ql-mkt-muted leading-relaxed">{item.reality}</p>
                  <p className="text-xs ql-mkt-muted leading-relaxed pt-3 ql-mkt-border-t">
                    <span className="font-mono uppercase tracking-wider text-emerald-500 mr-1.5">Boundary:</span>
                    {item.boundary}
                  </p>
                </SpotlightCard>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Signature Architectural Closing Band */}
        <section className="ql-mkt-surface">
          <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-20 sm:py-28">
            <Reveal>
              <div className="ql-mkt-dark-band rounded-[32px] border p-8 sm:p-14 relative overflow-hidden">
                <div
                  className="pointer-events-none absolute -right-12 -bottom-16 opacity-[0.07] text-white hidden md:block"
                  aria-hidden="true"
                >
                  <QuadillarLogo size={300} mode="mark" />
                </div>

                <div className="relative max-w-2xl space-y-6">
                  <div className="inline-flex items-center gap-3">
                    <QuadillarLogo size={38} mode="draw" className="text-white" />
                    <span className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-400">
                      Quadillar ConTech
                    </span>
                  </div>
                  <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-semibold tracking-[-0.03em] text-white leading-[1.08]">
                    Experience the full operating system in your browser.
                  </h2>
                  <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                    Test every deterministic engineering, physics, and statutory billing engine
                    inside our isolated sandbox — or inspect live production rail status, pilot
                    boundaries, and technical documentation before committing a site.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/sandbox/workspace"
                      className="inline-flex items-center gap-2 rounded-full bg-white text-zinc-950 hover:bg-zinc-200 px-6 py-3 text-sm font-semibold transition-all hover:scale-[1.02]"
                    >
                      Launch Live Demo <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/deck"
                      className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 hover:bg-white/10 px-5 py-3 text-sm font-medium text-white transition"
                    >
                      <Presentation className="h-4 w-4" /> Pitch Deck
                    </Link>
                    <a
                      href={`${PRODUCTION_PUBLIC_URL}/login`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-zinc-300 hover:text-white hover:border-white/30 transition"
                    >
                      Production Sign In <ArrowUpRight className="h-4 w-4" />
                    </a>
                    <a
                      href={supportMailto("Pilot & Support Inquiry")}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-zinc-300 hover:text-white hover:border-white/30 transition"
                    >
                      <Mail className="h-4 w-4" /> {SUPPORT_EMAIL}
                    </a>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Enterprise Minimalist Footer */}
      <footer className="ql-mkt-dark-band ql-safe-bottom relative z-10 border-t border-white/10">
        <div className="ql-wall-container max-w-7xl mx-auto ql-safe-x sm:px-8 py-14 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3 group">
                <span className="ql-brand-tile inline-flex h-10 w-10 items-center justify-center rounded-xl border">
                  <QuadillarLogo size={30} mode="mark" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">Quadillar ConTech Pvt. Ltd.</div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Quadillar LiveView Governance OS
                  </div>
                </div>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
                Deterministic construction governance binding 3D BIM, site physics, quality control,
                and statutory commercial billing into a single cryptographic operating system.
              </p>
              <div className="text-[11px] font-mono text-zinc-500 space-y-1">
                <div>DPIIT Recognized (DIPP261734) • Incubated at AKTU FOAP NIC, Lucknow</div>
                <div>CIN: U43299UP2026PTC247112</div>
                <div className="pt-1">
                  <a
                    href={supportMailto("Quadillar Support")}
                    className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition"
                  >
                    <Mail className="h-3.5 w-3.5" /> {SUPPORT_EMAIL}
                  </a>
                </div>
              </div>
            </div>

            <div className="md:col-span-2 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Platform
              </div>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li>
                  <a href="#what-we-do" className="hover:text-white transition">
                    What We Do
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white transition">
                    Four Pillars
                  </a>
                </li>
                <li>
                  <a href="#solutions" className="hover:text-white transition">
                    Role Workspaces
                  </a>
                </li>
                <li>
                  <a href="#twin-stage" className="hover:text-white transition">
                    3D Walkthrough
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Resources
              </div>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li>
                  <Link href="/sandbox/workspace" className="hover:text-white transition">
                    Interactive Live Demo
                  </Link>
                </li>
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
                  <Link href="/closeout/audit-vault" className="hover:text-white transition">
                    Verify Artifact
                  </Link>
                </li>
                <li>
                  <a href={supportMailto("Contact Support")} className="hover:text-white transition">
                    Contact Support
                  </a>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-white transition">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white transition">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-zinc-500">
            <div>© {new Date().getFullYear()} Quadillar ConTech Private Limited. All rights reserved.</div>
            <div className="font-mono">Built in Lucknow, India</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
