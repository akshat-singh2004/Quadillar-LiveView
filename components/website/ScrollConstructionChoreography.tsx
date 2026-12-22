"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from "lucide-react";

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function seg(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

// Precision 2:1 isometric projection anchored at (360, 398) inside 760x540 canvas
function iso(x: number, y: number, z = 0): [number, number] {
  return [360 + (x - y), 398 + (x + y) * 0.5 - z];
}

function pts(coords: Array<[number, number]>): string {
  return coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

interface BuildPhase {
  id: string;
  num: string;
  tag: string;
  title: string;
  desc: string;
  telemetry: string;
  targetProgress: number;
  start: number;
  end: number;
}

const PHASES: BuildPhase[] = [
  {
    id: "survey",
    num: "01",
    tag: "FOUNDATION & DATUM",
    title: "Survey the grid. Lock the foundation.",
    desc: "Before a single cubic meter is poured, BIM geometry, soil caissons, and structural tolerances align onto one deterministic spatial baseline.",
    telemetry: "DATUM LOCKED • 6 CAISSONS SEATED",
    targetProgress: 0.12,
    start: 0,
    end: 0.2,
  },
  {
    id: "crane",
    num: "02",
    tag: "CRANE & LOWER CORE",
    title: "Every lift governed by live physics.",
    desc: "As the tower crane climbs and swings structural decks into position, wind interlocks, pour cards, and cube tests verify each floor before the next rises.",
    telemetry: "TOWER CRANE ACTIVE • DECKS L1–L4",
    targetProgress: 0.36,
    start: 0.2,
    end: 0.46,
  },
  {
    id: "printing",
    num: "03",
    tag: "SUPERSTRUCTURE & 3DCP",
    title: "Traditional high-rise meets 3D concrete printing.",
    desc: "Upper structural floors rise floor-by-floor while an automated 3DCP gantry extrudes precision hollow concrete modules alongside the main tower.",
    telemetry: "DECKS L5–L8 • 3DCP GANTRY EXTRUDING",
    targetProgress: 0.62,
    start: 0.46,
    end: 0.72,
  },
  {
    id: "envelope",
    num: "04",
    tag: "FAÇADE & LASER VERIFICATION",
    title: "Curtain walls sealed. Every millimeter audited.",
    desc: "Perimeter glazing locks into the structural frame as an automated compliance scan verifies every deck against GFC revisions and material reconciliation.",
    telemetry: "ENVELOPE SEALED • G1–G7 SCAN PASS",
    targetProgress: 0.82,
    start: 0.72,
    end: 0.89,
  },
  {
    id: "handover",
    num: "05",
    tag: "CRYPTOGRAPHIC HANDOVER",
    title: "Built to specification. Sealed to the ledger.",
    desc: "The crane retracts and the completed structure hands over with an immutable SHA-256 evidence chain—zero disputed bills, zero blind spots.",
    telemetry: "SHA-256 CHAIN VERIFIED • HANDOVER READY",
    targetProgress: 0.98,
    start: 0.89,
    end: 1.01,
  },
];

const PILE_COORDS: Array<[number, number]> = [
  [-44, -44],
  [0, -44],
  [44, -44],
  [-44, 44],
  [0, 44],
  [44, 44],
];

const TOWER_HALF = 56;
const FLOOR_H = 24;
const TOTAL_FLOORS = 8;

export function ScrollConstructionChoreography() {
  const trackRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<number>(0);
  const displayRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    const computeTarget = () => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const scrolled = -rect.top;
      targetRef.current = clamp01(scrolled / scrollable);
    };

    const tick = () => {
      const diff = targetRef.current - displayRef.current;
      if (Math.abs(diff) < 0.00045) {
        displayRef.current = targetRef.current;
        setProgress(displayRef.current);
        rafRef.current = null;
        return;
      }
      // Spring-damped inertia: silky weighted glide on wheel & trackpad
      displayRef.current += diff * 0.11;
      setProgress(displayRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    const kick = () => {
      computeTarget();
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    computeTarget();
    displayRef.current = targetRef.current;
    setProgress(displayRef.current);

    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick, { passive: true });
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const jumpToPhase = (targetP: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: docTop + targetP * scrollable,
      behavior: "smooth",
    });
  };

  const activePhaseIdx = useMemo(() => {
    const idx = PHASES.findIndex((ph) => progress >= ph.start && progress < ph.end);
    return idx >= 0 ? idx : PHASES.length - 1;
  }, [progress]);
  const activePhase = PHASES[activePhaseIdx];

  // Derived choreography channels (0..1)
  const pGrid = easeOutCubic(seg(progress, 0.0, 0.12));
  const pPiles = easeOutCubic(seg(progress, 0.04, 0.17));
  const pPlinth = easeOutCubic(seg(progress, 0.1, 0.2));

  // Tower crane erection (0.14..0.28) and clean retraction at handover (0.90..0.99)
  const craneRise = easeOutCubic(seg(progress, 0.14, 0.25));
  const craneJib = easeOutCubic(seg(progress, 0.2, 0.3));
  const craneRetract = easeInOutQuad(seg(progress, 0.9, 0.99));
  const craneOpacity = clamp01(craneRise * (1 - craneRetract * 0.72));

  // Crane mast coordinates (x = 188, base y = 356, peak y = 66)
  const mastBaseY = 356;
  const mastFullH = 286;
  const mastTopY = mastBaseY - mastFullH * craneRise;
  const jibY = mastTopY + 12;
  const jibSpan = 305 * craneJib;
  const counterSpan = 74 * craneJib;

  // Determine which floor is actively being hoisted (Floors 0..7 across progress 0.22..0.72)
  const buildWave = seg(progress, 0.22, 0.72);
  const activeFloorFloat = buildWave * TOTAL_FLOORS;
  const activeFloorIdx = Math.min(TOTAL_FLOORS - 1, Math.floor(activeFloorFloat));
  const floorSubT = activeFloorFloat - Math.floor(activeFloorFloat);

  // Trolley glides smoothly across the jib in rhythm with active floor construction
  const craneWorking = progress >= 0.22 && progress <= 0.76;
  const trolleyTargetX = craneWorking
    ? 320 + Math.sin(activeFloorFloat * Math.PI * 1.15) * 46
    : 245;
  const trolleyX = 188 + Math.min(jibSpan - 16, Math.max(24, trolleyTargetX - 188));

  // Cable extends smoothly down toward active floor top, then retracts cleanly at handover
  const activeFloorTopZ = 10 + (activeFloorIdx + 1) * FLOOR_H;
  const activeFloorScreenY = 398 - activeFloorTopZ - 14;
  const dropPulse = craneWorking ? Math.sin(floorSubT * Math.PI) : 0;
  const cableEndY = craneWorking
    ? jibY + 26 + (activeFloorScreenY - (jibY + 26)) * (0.52 + 0.48 * dropPulse)
    : jibY + 26 * (1 - craneRetract * 0.5);

  // 3DCP Robotic Gantry (Right pad: x in [86, 140], y in [-82, -28])
  const pGantry = easeOutCubic(seg(progress, 0.42, 0.52));
  const pPrint = clamp01(seg(progress, 0.48, 0.74));
  const totalPrintLayers = 9;
  const printedLayersFloat = pPrint * totalPrintLayers;
  const nozzleOsc = Math.sin(printedLayersFloat * Math.PI * 2);

  // Curtain Wall Glazing & Holographic Verification Scan
  const pGlass = easeInOutQuad(seg(progress, 0.68, 0.84));
  const pScan = seg(progress, 0.75, 0.91);
  const scanActive = progress > 0.75 && progress < 0.92;
  const scanZ = pScan * (TOTAL_FLOORS * FLOOR_H + 14);

  // Crown Seal (0.88..1.0)
  const pSeal = easeOutCubic(seg(progress, 0.87, 0.98));

  // Elevation readout (+0.0m to +42.0m)
  const elevationM = (progress * 42).toFixed(1);
  const floorsCompleted = Math.min(
    TOTAL_FLOORS,
    Math.floor(seg(progress, 0.22, 0.72) * TOTAL_FLOORS + 0.15)
  );

  // Site ground diamond corners
  const siteCorners: Array<[number, number]> = [
    iso(-138, -138, 0),
    iso(152, -138, 0),
    iso(152, 128, 0),
    iso(-138, 128, 0),
  ];

  // Main tower plinth corners
  const plinthTop = (z: number): Array<[number, number]> => [
    iso(-TOWER_HALF - 10, -TOWER_HALF - 10, z),
    iso(TOWER_HALF + 10, -TOWER_HALF - 10, z),
    iso(TOWER_HALF + 10, TOWER_HALF + 10, z),
    iso(-TOWER_HALF - 10, TOWER_HALF + 10, z),
  ];

  return (
    <section
      id="scroll-build"
      ref={trackRef}
      className="ql-mkt-surface ql-mkt-border-b relative min-h-[250vh] lg:min-h-[285vh]"
    >
      <div className="sticky top-16 sm:top-[70px] min-h-[calc(100dvh-70px)] flex items-center py-4 sm:py-6 lg:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 w-full space-y-4 lg:space-y-6">
          {/* Top Header + Live Telemetry Strip */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="ql-mkt-muted text-[11px] font-mono uppercase tracking-[0.2em]">
                Scroll-Driven Architectural Sequence
              </div>
              <h2 className="ql-mkt-ink text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-[-0.03em]">
                Scroll to watch a governed structure rise.
              </h2>
            </div>

            <div className="ql-mkt-pill inline-flex items-center gap-3 rounded-full border px-4 py-1.5 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                ELEV +{elevationM}m
              </span>
              <span className="opacity-35">|</span>
              <span>
                LEVEL {floorsCompleted}/{TOTAL_FLOORS}
              </span>
              <span className="opacity-35 hidden sm:inline">|</span>
              <span className="hidden sm:inline">{Math.round(progress * 100)}%</span>
            </div>
          </div>

          {/* Split Kinetic Stage: Left Narrative + Right Architectural Blueprint Canvas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left Synchronized Phase Narrative */}
            <div className="lg:col-span-5 space-y-5 order-2 lg:order-1">
              <div
                key={activePhase.id}
                className="ql-stage-swap ql-mkt-card rounded-3xl border p-4 sm:p-6 lg:p-7 space-y-3 sm:space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="ql-mkt-chip rounded-full border px-3 py-1 text-[10px] font-mono tracking-wider">
                    PHASE {activePhase.num} • {activePhase.tag}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-500">
                    {Math.round(progress * 100)}%
                  </span>
                </div>

                <h3 className="ql-mkt-ink text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
                  {activePhase.title}
                </h3>
                <p className="ql-mkt-muted text-sm leading-relaxed">{activePhase.desc}</p>

                <div className="pt-3 ql-mkt-border-t flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{activePhase.telemetry}</span>
                  </span>
                </div>
              </div>

              {/* Interactive Phase Stepper (Click any stage to glide straight there) */}
              <div className="flex sm:grid sm:grid-cols-5 gap-1.5 overflow-x-auto snap-x snap-mandatory pb-1 sm:pb-0">
                {PHASES.map((ph, idx) => {
                  const isCurrent = idx === activePhaseIdx;
                  const isDone = progress >= ph.end;
                  return (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => jumpToPhase(ph.targetProgress)}
                      className={`group shrink-0 min-w-[92px] sm:min-w-0 snap-start rounded-2xl border p-2.5 text-left transition-all duration-300 cursor-pointer ${
                        isCurrent
                          ? "ql-mkt-btn-primary shadow-sm scale-[1.02]"
                          : "ql-mkt-subcard hover:-translate-y-0.5"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono opacity-80">{ph.num}</span>
                        {isDone && !isCurrent && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        )}
                      </div>
                      <div className="text-[10px] font-medium truncate mt-1">
                        {ph.tag.split(" ")[0]}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="ql-mkt-muted text-[11px] font-mono">
                  Keep scrolling to build — scroll up to reverse
                </span>
                <Link
                  href="/sandbox/workspace"
                  className="ql-mkt-ink inline-flex items-center gap-1 text-xs font-semibold hover:opacity-75 transition"
                >
                  Open Live Demo <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Precision Isometric Construction Engine (Pure 60fps Vector CAD) */}
            <div className="lg:col-span-7 order-1 lg:order-2">
              <div className="ql-arch-stage ql-mkt-card rounded-3xl border relative overflow-hidden p-3 sm:p-4 shadow-sm">
                {/* Top-Left Live CAD HUD Corner */}
                <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2">
                  <span className="ql-mkt-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono">
                    <Layers className="h-3 w-3" /> ISO-2:1 KINETIC TWIN
                  </span>
                </div>

                {/* Top-Right Seal Badge on Handover */}
                <div
                  className="pointer-events-none absolute top-4 right-4 z-10 transition-all duration-500"
                  style={{
                    opacity: pSeal,
                    transform: `translateY(${(1 - pSeal) * -8}px)`,
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[10px] font-mono font-semibold text-emerald-500">
                    <ShieldCheck className="h-3.5 w-3.5" /> SHA-256 SEALED
                  </span>
                </div>

                <svg
                  viewBox="0 0 760 540"
                  className="w-full h-auto max-h-[36dvh] sm:max-h-[44dvh] lg:max-h-[58dvh] select-none block"
                  role="img"
                  aria-label="Scroll-driven isometric construction animation showing foundation piles, rising tower crane, 8-story building assembly, 3D concrete printing gantry, and verification scan"
                >
                  <defs>
                    <linearGradient id="qlScanBeam" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="var(--arch-accent)" stopOpacity="0.05" />
                      <stop offset="50%" stopColor="var(--arch-accent)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--arch-accent)" stopOpacity="0.05" />
                    </linearGradient>
                    <linearGradient id="qlGlassShade" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--arch-glass)" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="var(--arch-glass)" stopOpacity="0.25" />
                    </linearGradient>
                  </defs>

                  {/* 1. Isometric Site Ground Grid & Datum Lines */}
                  <g style={{ opacity: 0.25 + 0.75 * pGrid }}>
                    <polygon
                      points={pts(siteCorners)}
                      fill="var(--arch-slab)"
                      fillOpacity="0.45"
                      stroke="var(--arch-grid)"
                      strokeWidth="1.2"
                    />
                    {[-90, -45, 0, 45, 90].map((v) => {
                      const [x1, y1] = iso(v, -138, 0);
                      const [x2, y2] = iso(v, 128, 0);
                      const [x3, y3] = iso(-138, v, 0);
                      const [x4, y4] = iso(152, v, 0);
                      return (
                        <g key={v} stroke="var(--arch-grid)" strokeWidth="0.75" opacity="0.65">
                          <line x1={x1} y1={y1} x2={x2} y2={y2} />
                          <line x1={x3} y1={y3} x2={x4} y2={y4} />
                        </g>
                      );
                    })}

                    {/* Survey Laser Datum Sweep (Phase 1) */}
                    {progress < 0.24 && (
                      <line
                        x1={iso(-138 + progress * 1200, -138, 2)[0]}
                        y1={iso(-138 + progress * 1200, -138, 2)[1]}
                        x2={iso(-138 + progress * 1200, 128, 2)[0]}
                        y2={iso(-138 + progress * 1200, 128, 2)[1]}
                        stroke="var(--arch-accent)"
                        strokeWidth="1.8"
                        opacity={clamp01(1 - progress / 0.24)}
                      />
                    )}
                  </g>

                  {/* 2. Deep Foundation Caisson Piles Driving Into Ground */}
                  <g>
                    {PILE_COORDS.map(([px, py], idx) => {
                      const pileP = easeOutCubic(seg(pPiles, idx * 0.1, idx * 0.1 + 0.55));
                      const depth = 42 * pileP;
                      const [tx, ty] = iso(px, py, 0);
                      const [bx, by] = iso(px, py, -depth);
                      return (
                        <g key={`${px}-${py}`} opacity={pileP > 0.02 ? 0.85 : 0}>
                          <line
                            x1={tx}
                            y1={ty}
                            x2={bx}
                            y2={by}
                            stroke="var(--arch-line)"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                            strokeDasharray="4 2"
                            opacity="0.55"
                          />
                          <circle cx={tx} cy={ty} r="3.2" fill="var(--arch-accent)" opacity={pileP} />
                        </g>
                      );
                    })}
                  </g>

                  {/* 3. Precision Architectural Foundation Plinth */}
                  {pPlinth > 0.01 && (
                    <g
                      style={{
                        opacity: pPlinth,
                        transform: `translateY(${(1 - pPlinth) * -14}px)`,
                      }}
                    >
                      {/* Plinth left bevel */}
                      <polygon
                        points={pts([
                          iso(-TOWER_HALF - 10, TOWER_HALF + 10, 10),
                          iso(TOWER_HALF + 10, TOWER_HALF + 10, 10),
                          iso(TOWER_HALF + 10, TOWER_HALF + 10, 0),
                          iso(-TOWER_HALF - 10, TOWER_HALF + 10, 0),
                        ])}
                        fill="var(--arch-wall-l)"
                        stroke="var(--arch-line)"
                        strokeWidth="1.1"
                      />
                      {/* Plinth right bevel */}
                      <polygon
                        points={pts([
                          iso(TOWER_HALF + 10, -TOWER_HALF - 10, 10),
                          iso(TOWER_HALF + 10, TOWER_HALF + 10, 10),
                          iso(TOWER_HALF + 10, TOWER_HALF + 10, 0),
                          iso(TOWER_HALF + 10, -TOWER_HALF - 10, 0),
                        ])}
                        fill="var(--arch-wall-r)"
                        stroke="var(--arch-line)"
                        strokeWidth="1.1"
                      />
                      {/* Plinth top surface */}
                      <polygon
                        points={pts(plinthTop(10))}
                        fill="var(--arch-slab)"
                        stroke="var(--arch-line)"
                        strokeWidth="1.2"
                      />
                    </g>
                  )}

                  {/* 4. Articulated Tower Crane (Left Pad — Erecting, Hoisting & Retracting) */}
                  {craneRise > 0.01 && (
                    <g style={{ opacity: craneOpacity }}>
                      {/* Crane Concrete Base Pad */}
                      <polygon
                        points={pts([
                          iso(-138, 12, 6),
                          iso(-114, 12, 6),
                          iso(-114, 36, 6),
                          iso(-138, 36, 6),
                        ])}
                        fill="var(--arch-slab)"
                        stroke="var(--arch-crane)"
                        strokeWidth="1.2"
                      />

                      {/* Crane Lattice Vertical Mast */}
                      <line
                        x1="182"
                        y1={mastBaseY}
                        x2="182"
                        y2={mastTopY}
                        stroke="var(--arch-crane)"
                        strokeWidth="1.7"
                      />
                      <line
                        x1="194"
                        y1={mastBaseY}
                        x2="194"
                        y2={mastTopY}
                        stroke="var(--arch-crane)"
                        strokeWidth="1.7"
                      />
                      {/* Mast Cross-Bracing Segments */}
                      {Array.from({ length: 11 }).map((_, segIdx) => {
                        const yBot = mastBaseY - segIdx * 24;
                        const yTop = yBot - 24;
                        if (yTop < mastTopY - 2) return null;
                        return (
                          <g key={segIdx} stroke="var(--arch-crane)" strokeWidth="0.9" opacity="0.68">
                            <line x1="182" y1={yBot} x2="194" y2={yTop} />
                            <line x1="194" y1={yBot} x2="182" y2={yTop} />
                            <line x1="182" y1={yTop} x2="194" y2={yTop} />
                          </g>
                        );
                      })}

                      {/* Apex Tower Head & Operator Cab */}
                      {craneJib > 0.02 && (
                        <g>
                          {/* A-Frame Apex */}
                          <path
                            d={`M 182 ${jibY} L 188 ${mastTopY - 22} L 194 ${jibY}`}
                            fill="none"
                            stroke="var(--arch-crane)"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          {/* Slewing Cab */}
                          <rect
                            x="194"
                            y={jibY + 2}
                            width="11"
                            height="12"
                            rx="2"
                            fill="var(--arch-slab)"
                            stroke="var(--arch-crane)"
                            strokeWidth="1.3"
                          />

                          {/* Counter-Jib + Counterweights */}
                          <line
                            x1="188"
                            y1={jibY}
                            x2={188 - counterSpan}
                            y2={jibY}
                            stroke="var(--arch-crane)"
                            strokeWidth="2"
                          />
                          <line
                            x1="188"
                            y1={jibY - 9}
                            x2={188 - counterSpan * 0.85}
                            y2={jibY}
                            stroke="var(--arch-crane)"
                            strokeWidth="1.1"
                            opacity="0.7"
                          />
                          {craneJib > 0.55 && (
                            <rect
                              x={188 - counterSpan + 4}
                              y={jibY + 1}
                              width="20"
                              height="10"
                              rx="1.5"
                              fill="var(--arch-crane)"
                              opacity="0.85"
                            />
                          )}

                          {/* Main Horizontal Lattice Jib */}
                          <line
                            x1="188"
                            y1={jibY}
                            x2={188 + jibSpan}
                            y2={jibY}
                            stroke="var(--arch-crane)"
                            strokeWidth="2.1"
                          />
                          <line
                            x1="188"
                            y1={jibY - 10}
                            x2={188 + jibSpan * 0.96}
                            y2={jibY - 2}
                            stroke="var(--arch-crane)"
                            strokeWidth="1.2"
                            opacity="0.75"
                          />
                          {/* Jib Truss Webbing */}
                          {Array.from({ length: 12 }).map((_, jIdx) => {
                            const xL = 198 + jIdx * 23;
                            if (xL + 18 > 188 + jibSpan) return null;
                            return (
                              <path
                                key={jIdx}
                                d={`M ${xL} ${jibY} L ${xL + 11} ${jibY - 8} L ${xL + 22} ${jibY}`}
                                fill="none"
                                stroke="var(--arch-crane)"
                                strokeWidth="0.9"
                                opacity="0.6"
                              />
                            );
                          })}

                          {/* Tension Guy Cables from Apex */}
                          <line
                            x1="188"
                            y1={mastTopY - 22}
                            x2={188 - counterSpan * 0.9}
                            y2={jibY}
                            stroke="var(--arch-crane)"
                            strokeWidth="1"
                            opacity="0.6"
                          />
                          <line
                            x1="188"
                            y1={mastTopY - 22}
                            x2={188 + jibSpan * 0.52}
                            y2={jibY - 6}
                            stroke="var(--arch-crane)"
                            strokeWidth="1"
                            opacity="0.6"
                          />
                          <line
                            x1="188"
                            y1={mastTopY - 22}
                            x2={188 + jibSpan * 0.9}
                            y2={jibY - 2}
                            stroke="var(--arch-crane)"
                            strokeWidth="1"
                            opacity="0.55"
                          />

                          {/* Sliding Trolley + Hoist Cable + Structural Beam Load */}
                          {craneJib > 0.65 && (
                            <g>
                              <rect
                                x={trolleyX - 8}
                                y={jibY + 1}
                                width="16"
                                height="6"
                                rx="1.5"
                                fill="var(--arch-accent)"
                              />
                              <line
                                x1={trolleyX - 2}
                                y1={jibY + 7}
                                x2={trolleyX - 2}
                                y2={cableEndY}
                                stroke="var(--arch-crane)"
                                strokeWidth="1"
                                opacity="0.7"
                              />
                              <line
                                x1={trolleyX + 2}
                                y1={jibY + 7}
                                x2={trolleyX + 2}
                                y2={cableEndY}
                                stroke="var(--arch-crane)"
                                strokeWidth="1"
                                opacity="0.7"
                              />
                              {/* Hook Block */}
                              <rect
                                x={trolleyX - 4}
                                y={cableEndY - 3}
                                width="8"
                                height="6"
                                rx="1.5"
                                fill="var(--arch-crane)"
                              />
                              {/* Suspended Structural Beam While Hoisting */}
                              {craneWorking && (
                                <g>
                                  <line
                                    x1={trolleyX}
                                    y1={cableEndY + 3}
                                    x2={trolleyX - 18}
                                    y2={cableEndY + 13}
                                    stroke="var(--arch-accent)"
                                    strokeWidth="1"
                                    opacity="0.8"
                                  />
                                  <line
                                    x1={trolleyX}
                                    y1={cableEndY + 3}
                                    x2={trolleyX + 18}
                                    y2={cableEndY + 13}
                                    stroke="var(--arch-accent)"
                                    strokeWidth="1"
                                    opacity="0.8"
                                  />
                                  <line
                                    x1={trolleyX - 22}
                                    y1={cableEndY + 13}
                                    x2={trolleyX + 22}
                                    y2={cableEndY + 13}
                                    stroke="var(--arch-accent)"
                                    strokeWidth="3.2"
                                    strokeLinecap="round"
                                  />
                                </g>
                              )}
                            </g>
                          )}
                        </g>
                      )}
                    </g>
                  )}

                  {/* 5. Main 8-Story Isometric Architectural Tower Rising Floor by Floor */}
                  <g>
                    {Array.from({ length: TOTAL_FLOORS }).map((_, i) => {
                      const fStart = 0.22 + (i / TOTAL_FLOORS) * 0.48;
                      const fEnd = fStart + 0.085;
                      const fp = easeOutCubic(seg(progress, fStart, fEnd));
                      if (fp <= 0.01) return null;

                      const zBot = 10 + i * FLOOR_H;
                      const zTop = zBot + FLOOR_H;
                      const dropOffset = (1 - fp) * 26;
                      const isJustSeated = fp > 0.78 && fp < 0.99;

                      // Floor corners (slightly inset on top crown floor for architectural step-back)
                      const h = i === TOTAL_FLOORS - 1 ? TOWER_HALF - 8 : TOWER_HALF;
                      const pN = iso(-h, -h, zTop + dropOffset);
                      const pE = iso(h, -h, zTop + dropOffset);
                      const pS = iso(h, h, zTop + dropOffset);
                      const pW = iso(-h, h, zTop + dropOffset);

                      const bE = iso(h, -h, zBot + dropOffset);
                      const bS = iso(h, h, zBot + dropOffset);
                      const bW = iso(-h, h, zBot + dropOffset);

                      // Mid-span structural columns for architectural rhythm
                      const colLeftTop = iso(0, h, zTop + dropOffset);
                      const colLeftBot = iso(0, h, zBot + dropOffset);
                      const colRightTop = iso(h, 0, zTop + dropOffset);
                      const colRightBot = iso(h, 0, zBot + dropOffset);

                      // Glass glazing reveal for this floor
                      const floorGlass = clamp01(pGlass * 1.35 - i * 0.06);

                      return (
                        <g key={i} style={{ opacity: fp }}>
                          {/* Left Facade Structural Plane */}
                          <polygon
                            points={pts([pW, pS, bS, bW])}
                            fill={floorGlass > 0.05 ? "url(#qlGlassShade)" : "var(--arch-wall-l)"}
                            fillOpacity={0.35 + floorGlass * 0.55}
                            stroke="var(--arch-line)"
                            strokeWidth="1.15"
                            strokeLinejoin="round"
                          />
                          {/* Right Facade Structural Plane */}
                          <polygon
                            points={pts([pS, pE, bE, bS])}
                            fill={floorGlass > 0.05 ? "url(#qlGlassShade)" : "var(--arch-wall-r)"}
                            fillOpacity={0.45 + floorGlass * 0.55}
                            stroke="var(--arch-line)"
                            strokeWidth="1.15"
                            strokeLinejoin="round"
                          />

                          {/* Structural Columns & Curtain Mullions */}
                          <line
                            x1={colLeftTop[0]}
                            y1={colLeftTop[1]}
                            x2={colLeftBot[0]}
                            y2={colLeftBot[1]}
                            stroke="var(--arch-line)"
                            strokeWidth="1"
                            opacity="0.7"
                          />
                          <line
                            x1={colRightTop[0]}
                            y1={colRightTop[1]}
                            x2={colRightBot[0]}
                            y2={colRightBot[1]}
                            stroke="var(--arch-line)"
                            strokeWidth="1"
                            opacity="0.7"
                          />

                          {/* Floor Deck Slab Top */}
                          <polygon
                            points={pts([pN, pE, pS, pW])}
                            fill="var(--arch-slab)"
                            stroke={isJustSeated ? "var(--arch-accent)" : "var(--arch-line)"}
                            strokeWidth={isJustSeated ? "1.8" : "1.25"}
                            strokeLinejoin="round"
                          />

                          {/* Subtle Slab Edge Accent When Floor Verifies */}
                          {scanActive && Math.abs(scanZ - zTop) < 20 && (
                            <polygon
                              points={pts([pN, pE, pS, pW])}
                              fill="var(--arch-accent)"
                              fillOpacity="0.22"
                              stroke="var(--arch-accent)"
                              strokeWidth="1.8"
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {/* 6. 3D Concrete Printing (3DCP) Robotic Gantry & Layered Pavilion (Right Pad) */}
                  {pGantry > 0.01 && (
                    <g style={{ opacity: pGantry }}>
                      {/* Gantry Rails */}
                      <line
                        x1={iso(84, -84, 0)[0]}
                        y1={iso(84, -84, 0)[1]}
                        x2={iso(144, -84, 0)[0]}
                        y2={iso(144, -84, 0)[1]}
                        stroke="var(--arch-line)"
                        strokeWidth="1.4"
                      />
                      <line
                        x1={iso(84, -24, 0)[0]}
                        y1={iso(84, -24, 0)[1]}
                        x2={iso(144, -24, 0)[0]}
                        y2={iso(144, -24, 0)[1]}
                        stroke="var(--arch-line)"
                        strokeWidth="1.4"
                      />
                      {/* 4 Gantry Portal Posts */}
                      {[
                        [84, -84],
                        [144, -84],
                        [144, -24],
                        [84, -24],
                      ].map(([gx, gy], idx) => {
                        const [b1, b2] = iso(gx, gy, 0);
                        const [t1, t2] = iso(gx, gy, 56 * pGantry);
                        return (
                          <line
                            key={idx}
                            x1={b1}
                            y1={b2}
                            x2={t1}
                            y2={t2}
                            stroke="var(--arch-line)"
                            strokeWidth="1.4"
                            opacity="0.75"
                          />
                        );
                      })}
                      {/* Top Gantry Frame */}
                      <polygon
                        points={pts([
                          iso(84, -84, 56 * pGantry),
                          iso(144, -84, 56 * pGantry),
                          iso(144, -24, 56 * pGantry),
                          iso(84, -24, 56 * pGantry),
                        ])}
                        fill="none"
                        stroke="var(--arch-line)"
                        strokeWidth="1.2"
                        opacity="0.7"
                      />

                      {/* Printed 3DCP Contour Layers Stacking Up */}
                      {Array.from({ length: totalPrintLayers }).map((_, lIdx) => {
                        const lp = clamp01(printedLayersFloat - lIdx);
                        if (lp <= 0.02) return null;
                        const lz = 3 + lIdx * 4.2;
                        const activeLayer = lp > 0.05 && lp < 0.98;
                        return (
                          <polygon
                            key={lIdx}
                            points={pts([
                              iso(94, -74, lz),
                              iso(134, -74, lz),
                              iso(134, -34, lz),
                              iso(94, -34, lz),
                            ])}
                            fill="var(--arch-slab)"
                            fillOpacity="0.88"
                            stroke={activeLayer ? "var(--arch-accent)" : "var(--arch-line)"}
                            strokeWidth={activeLayer ? "1.6" : "1"}
                            opacity={lp}
                          />
                        );
                      })}

                      {/* Active Extruder Bridge & Glowing Nozzle Tip */}
                      {pPrint > 0.01 && pPrint < 0.99 && (
                        <g>
                          {(() => {
                            const bridgeX = 114 + nozzleOsc * 18;
                            const curZ = 4 + printedLayersFloat * 4.2;
                            const [a1, a2] = iso(bridgeX, -84, 56);
                            const [b1, b2] = iso(bridgeX, -24, 56);
                            const [nTopX, nTopY] = iso(bridgeX, -54, 56);
                            const [nTipX, nTipY] = iso(bridgeX, -54, curZ);
                            return (
                              <>
                                <line
                                  x1={a1}
                                  y1={a2}
                                  x2={b1}
                                  y2={b2}
                                  stroke="var(--arch-accent)"
                                  strokeWidth="1.6"
                                />
                                <line
                                  x1={nTopX}
                                  y1={nTopY}
                                  x2={nTipX}
                                  y2={nTipY}
                                  stroke="var(--arch-crane)"
                                  strokeWidth="1.8"
                                />
                                <circle cx={nTipX} cy={nTipY} r="3.4" fill="var(--arch-accent)" />
                              </>
                            );
                          })()}
                        </g>
                      )}
                    </g>
                  )}

                  {/* 7. Holographic Verification Scan Plane Sweeping Base -> Crown */}
                  {scanActive && (
                    <g>
                      <polygon
                        points={pts([
                          iso(-TOWER_HALF - 16, -TOWER_HALF - 16, scanZ),
                          iso(TOWER_HALF + 16, -TOWER_HALF - 16, scanZ),
                          iso(TOWER_HALF + 16, TOWER_HALF + 16, scanZ),
                          iso(-TOWER_HALF - 16, TOWER_HALF + 16, scanZ),
                        ])}
                        fill="url(#qlScanBeam)"
                        stroke="var(--arch-accent)"
                        strokeWidth="1.8"
                      />
                    </g>
                  )}

                  {/* 8. Handover Cryptographic Governance Crown Halo */}
                  {pSeal > 0.02 && (
                    <g
                      style={{
                        opacity: pSeal,
                        transform: `translateY(${(1 - pSeal) * 10}px)`,
                      }}
                    >
                      <polygon
                        points={pts([
                          iso(-38, -38, 10 + TOTAL_FLOORS * FLOOR_H + 22),
                          iso(38, -38, 10 + TOTAL_FLOORS * FLOOR_H + 22),
                          iso(38, 38, 10 + TOTAL_FLOORS * FLOOR_H + 22),
                          iso(-38, 38, 10 + TOTAL_FLOORS * FLOOR_H + 22),
                        ])}
                        fill="none"
                        stroke="var(--arch-accent)"
                        strokeWidth="1.6"
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx={iso(0, 0, 10 + TOTAL_FLOORS * FLOOR_H + 22)[0]}
                        cy={iso(0, 0, 10 + TOTAL_FLOORS * FLOOR_H + 22)[1]}
                        r="4.5"
                        fill="var(--arch-accent)"
                      />
                    </g>
                  )}
                </svg>

                {/* Bottom Micro Progress Bar Inside Stage */}
                <div className="mt-2 h-1 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${Math.max(2, progress * 100)}%`,
                      backgroundColor: "var(--arch-accent)",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const RAIL_MARKERS = [
  { id: "scroll-build", label: "BUILD", elev: "42m" },
  { id: "what-we-do", label: "GAP", elev: "30m" },
  { id: "how-it-works", label: "PILLARS", elev: "20m" },
  { id: "solutions", label: "ROLES", elev: "10m" },
  { id: "twin-stage", label: "3D TWIN", elev: "0m" },
];

export function ElevationScrollGauge() {
  const [pagePct, setPagePct] = useState(0);

  useEffect(() => {
    const update = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setPagePct(clamp01(window.scrollY / max));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <aside
      aria-label="Architectural elevation scroll progress"
      className="hidden 2xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-3 select-none"
    >
      <div className="ql-mkt-muted text-[9px] font-mono tracking-widest uppercase">
        +{Math.round(pagePct * 42)}m
      </div>
      <div className="relative h-44 w-[2px] rounded-full bg-zinc-500/25 overflow-visible">
        <div
          className="absolute top-0 left-0 w-full rounded-full"
          style={{
            height: `${pagePct * 100}%`,
            backgroundColor: "var(--arch-accent)",
          }}
        />
        {/* Live Crane Hook Indicator */}
        <div
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border-2 shadow-sm"
          style={{
            top: `${pagePct * 100}%`,
            backgroundColor: "var(--mkt-bg)",
            borderColor: "var(--arch-accent)",
          }}
        />
      </div>
      <div className="flex flex-col items-center gap-1.5">
        {RAIL_MARKERS.map((m) => (
          <a
            key={m.id}
            href={`#${m.id}`}
            title={`Jump to ${m.label}`}
            className="ql-mkt-muted hover:ql-mkt-ink text-[8px] font-mono tracking-wider opacity-60 hover:opacity-100 transition"
          >
            {m.label}
          </a>
        ))}
      </div>
    </aside>
  );
}
