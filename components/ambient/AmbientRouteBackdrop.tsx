"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

type AmbientMotif =
  | "none"
  | "masterplan"
  | "auth-datum"
  | "keynote-horizon"
  | "drafting-ruler"
  | "command-contours"
  | "field-wind"
  | "field-gate"
  | "field-voice"
  | "eng-structural"
  | "eng-lab"
  | "merkle-lattice";

const QUIET_PREFIXES = [
  "/site/digital-twin",
  "/engineering/4d-simulator",
  "/site/360-tour",
  "/site/vr-walkthrough",
  "/site/gis",
  "/finance/",
  "/materials/reconciliation",
  "/schedule/gantt",
  "/commercial/hindrance-eot",
  "/contracts/",
  "/executive/evm-scurve",
  "/system/commercial-gates",
];

function resolveMotif(pathname: string): AmbientMotif {
  // /sandbox renders its dedicated z-0 WebsiteScrollBackground directly
  if (pathname === "/sandbox") return "none";
  if (QUIET_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) return "none";

  if (
    pathname === "/" ||
    pathname === "/v2" ||
    pathname === "/projects" ||
    pathname === "/workspace" ||
    pathname === "/sandbox/workspace"
  ) {
    return "masterplan";
  }

  if (
    pathname === "/login" ||
    pathname === "/auth" ||
    pathname === "/onboarding" ||
    pathname.startsWith("/verify/")
  ) {
    return "auth-datum";
  }

  if (pathname === "/deck") return "keynote-horizon";

  if (pathname === "/manual" || pathname === "/changelog" || pathname === "/settings" || pathname === "/privacy" || pathname === "/terms") {
    return "drafting-ruler";
  }

  if (
    pathname === "/executive/war-room" ||
    pathname === "/console" ||
    pathname === "/milestones" ||
    pathname === "/quality/governance-hub"
  ) {
    return "command-contours";
  }

  if (pathname === "/safety/ptw" || pathname === "/site/wind-stability") {
    return "field-wind";
  }

  if (pathname === "/voice") return "field-voice";

  if (
    pathname === "/site/gate-inward" ||
    pathname === "/operations/plant-machinery" ||
    pathname === "/site/dpr" ||
    pathname === "/site/labor" ||
    pathname === "/site/qr-anchors" ||
    pathname === "/telemetry/live"
  ) {
    return "field-gate";
  }

  if (
    pathname === "/engineering/bbs" ||
    pathname === "/engineering/clashes" ||
    pathname === "/engineering/geotechnical" ||
    pathname === "/drawings/redlines"
  ) {
    return "eng-structural";
  }

  if (
    pathname === "/quality/ncr" ||
    pathname === "/quality/pour-cards" ||
    pathname === "/site/ndt" ||
    pathname === "/engineering/concrete-maturity" ||
    pathname === "/quality/scan-vs-bim"
  ) {
    return "eng-lab";
  }

  if (
    pathname.startsWith("/closeout/") ||
    pathname.startsWith("/handover/") ||
    pathname.startsWith("/compliance/")
  ) {
    return "merkle-lattice";
  }

  return "none";
}

function DraftingRulerBackdrop() {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    const update = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setPct(Math.max(0, Math.min(1, window.scrollY / max)));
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
    <svg viewBox="0 0 1440 900" preserveAspectRatio="none" className="w-full h-full">
      {/* Left & Right Swiss Drafting Coordinate Rails */}
      <g stroke="var(--arch-line)" strokeWidth="1" opacity="0.5">
        <line x1="22" y1="70" x2="22" y2="830" />
        <line x1="1418" y1="70" x2="1418" y2="830" />
        {Array.from({ length: 25 }).map((_, i) => {
          const y = 70 + i * 31.6;
          const major = i % 4 === 0;
          return (
            <g key={i}>
              <line x1="22" y1={y} x2={major ? 36 : 29} y2={y} />
              <line x1="1418" y1={y} x2={major ? 1404 : 1411} y2={y} />
            </g>
          );
        })}
      </g>
      {/* Live Scroll Elevation Needle */}
      <g>
        <line
          x1="14"
          y1={70 + pct * 760}
          x2="44"
          y2={70 + pct * 760}
          stroke="var(--arch-accent)"
          strokeWidth="2"
        />
        <circle cx="1418" cy={70 + pct * 760} r="4" fill="var(--arch-accent)" />
      </g>
    </svg>
  );
}

function MasterplanScrollFrame() {
  const upperTowerRef = useRef<SVGGElement | null>(null);
  const lowerTowerRef = useRef<SVGGElement | null>(null);
  const leftTowerRef = useRef<SVGGElement | null>(null);
  const arcLayerRef = useRef<SVGGElement | null>(null);
  const railNeedleRef = useRef<SVGLineElement | null>(null);
  const railDotRef = useRef<SVGCircleElement | null>(null);
  const progressBarRef = useRef<SVGLineElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / max));
      const y = 76 + p * 748;

      if (upperTowerRef.current) {
        upperTowerRef.current.setAttribute("transform", `translate(0 ${(-p * 52).toFixed(2)})`);
      }
      if (lowerTowerRef.current) {
        lowerTowerRef.current.setAttribute("transform", `translate(0 ${(p * 44).toFixed(2)})`);
      }
      if (leftTowerRef.current) {
        leftTowerRef.current.setAttribute("transform", `translate(0 ${(-p * 34).toFixed(2)})`);
      }
      if (arcLayerRef.current) {
        arcLayerRef.current.setAttribute("transform", `translate(0 ${(-p * 18).toFixed(2)})`);
      }
      if (railNeedleRef.current) {
        railNeedleRef.current.setAttribute("y1", y.toFixed(1));
        railNeedleRef.current.setAttribute("y2", y.toFixed(1));
      }
      if (railDotRef.current) {
        railDotRef.current.setAttribute("cy", y.toFixed(1));
      }
      if (progressBarRef.current) {
        progressBarRef.current.setAttribute("y2", y.toFixed(1));
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
      {/* Subtle Swiss Architectural Framing Grid */}
      <g stroke="var(--arch-line)" strokeWidth="0.7" opacity="0.28" fill="none">
        <line x1="28" y1="76" x2="28" y2="824" />
        <line x1="1412" y1="76" x2="1412" y2="824" />
        <line x1="28" y1="76" x2="1412" y2="76" strokeDasharray="3 9" />
        <line x1="28" y1="824" x2="1412" y2="824" strokeDasharray="3 9" />
        {Array.from({ length: 17 }).map((_, i) => {
          const ty = 76 + i * 46.75;
          const major = i % 4 === 0;
          return (
            <g key={i}>
              <line x1="28" y1={ty} x2={major ? 42 : 34} y2={ty} />
              <line x1="1412" y1={ty} x2={major ? 1398 : 1406} y2={ty} />
            </g>
          );
        })}
      </g>

      {/* Scroll-Driven Elevation Datum Track */}
      <g fill="none">
        <line
          ref={progressBarRef}
          x1="28"
          y1="76"
          x2="28"
          y2="76"
          stroke="var(--arch-accent)"
          strokeWidth="1.5"
          opacity="0.7"
        />
        <line
          ref={railNeedleRef}
          x1="20"
          y1="76"
          x2="46"
          y2="76"
          stroke="var(--arch-accent)"
          strokeWidth="1.8"
        />
        <circle ref={railDotRef} cx="1412" cy="76" r="3.5" fill="var(--arch-accent)" />
      </g>

      {/* Upper-Right Multi-Tower Isometric Elevation (Scroll Parallax) */}
      <g ref={upperTowerRef} stroke="var(--arch-line)" strokeWidth="1.05" fill="none" opacity="0.68">
        <path d="M 1010 154 L 1160 78 L 1310 154 L 1160 230 Z" />
        <path d="M 1098 130 L 1160 98 L 1222 130 L 1160 162 Z" />
        <path d="M 1098 130 L 1098 54 L 1160 22 L 1222 54 L 1222 130" />
        <line x1="1160" y1="22" x2="1160" y2="98" />
        <path d="M 1098 86 L 1160 54 L 1222 86" opacity="0.55" />
        <path d="M 1098 108 L 1160 76 L 1222 108" opacity="0.45" />
        <circle cx="1160" cy="118" r="3.2" fill="var(--arch-accent)" className="ql-amb-pulse" />
      </g>

      {/* Lower-Right Structural Block (Counter-Parallax) */}
      <g ref={lowerTowerRef} stroke="var(--arch-line)" strokeWidth="1.05" fill="none" opacity="0.62">
        <path d="M 1170 760 L 1305 692 L 1430 756 L 1295 824 Z" />
        <path d="M 1238 730 L 1238 638 L 1295 610 L 1352 638 L 1352 730" />
        <line x1="1295" y1="610" x2="1295" y2="704" />
        <path d="M 1238 672 L 1295 644 L 1352 672" opacity="0.5" />
        <circle cx="1295" cy="644" r="3.2" fill="var(--arch-accent)" className="ql-amb-pulse" />
      </g>

      {/* Lower-Left Site Node (Gentle Upward Drift) */}
      <g ref={leftTowerRef} stroke="var(--arch-line)" strokeWidth="1.05" fill="none" opacity="0.62">
        <path d="M -16 792 L 122 722 L 260 792 L 122 862 Z" />
        <path d="M 64 768 L 64 686 L 122 658 L 180 686 L 180 768" />
        <line x1="122" y1="658" x2="122" y2="742" />
        <circle cx="122" cy="692" r="3.2" fill="var(--arch-accent)" className="ql-amb-pulse" />
      </g>

      {/* Breathing Inter-Site Governance Arcs */}
      <g ref={arcLayerRef} fill="none" stroke="var(--arch-accent)" strokeWidth="1.15" strokeDasharray="6 6" className="ql-amb-dash" opacity="0.72">
        <path d="M 1160 118 Q 1345 385 1295 644" />
        <path d="M 122 692 Q 660 886 1295 704" opacity="0.55" />
      </g>
    </svg>
  );
}

export function AmbientRouteBackdrop({ liteField = false }: { liteField?: boolean }) {
  const pathname = usePathname() || "/";
  const motif = resolveMotif(pathname);

  if (liteField || motif === "none") return null;

  return (
    <div
      aria-hidden="true"
      data-ambient-motif={motif}
      className="ql-amb-layer ql-amb-route fixed inset-0 z-[5] pointer-events-none overflow-hidden select-none"
    >
      {motif === "masterplan" && <MasterplanScrollFrame />}

      {motif === "auth-datum" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
          {/* Concentric Architectural Security Reticle */}
          <g transform="translate(720 450)" fill="none" stroke="var(--arch-line)">
            <circle r="310" strokeWidth="1" strokeDasharray="4 10" opacity="0.55" className="ql-amb-spin" />
            <circle r="390" strokeWidth="0.9" strokeDasharray="18 14" opacity="0.35" className="ql-amb-spin-rev" />
            <line x1="-460" y1="0" x2="-335" y2="0" strokeWidth="1" opacity="0.45" />
            <line x1="335" y1="0" x2="460" y2="0" strokeWidth="1" opacity="0.45" />
            <line x1="0" y1="-400" x2="0" y2="-330" strokeWidth="1" opacity="0.45" />
            <line x1="0" y1="330" x2="0" y2="400" strokeWidth="1" opacity="0.45" />
          </g>
          {/* Corner Precision Crop Marks */}
          <g stroke="var(--arch-accent)" strokeWidth="1.4" opacity="0.65" fill="none">
            <path d="M 48 84 L 48 48 L 84 48" />
            <path d="M 1392 84 L 1392 48 L 1356 48" />
            <path d="M 48 816 L 48 852 L 84 852" />
            <path d="M 1392 816 L 1392 852 L 1356 852" />
          </g>
        </svg>
      )}

      {motif === "keynote-horizon" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="none" className="w-full h-full">
          {/* Two-Point Perspective Architectural Vanishing Rays */}
          <g stroke="var(--arch-line)" strokeWidth="0.9" opacity="0.42" fill="none">
            <line x1="0" y1="540" x2="1440" y2="540" />
            {[-420, -210, 0, 210, 420].map((offset) => (
              <g key={offset}>
                <line x1="0" y1="540" x2="1440" y2={540 + offset} />
                <line x1="1440" y1="540" x2="0" y2={540 + offset} />
              </g>
            ))}
          </g>
          <line x1="720" y1="36" x2="720" y2="96" stroke="var(--arch-accent)" strokeWidth="1.2" opacity="0.6" />
          <line x1="720" y1="804" x2="720" y2="864" stroke="var(--arch-accent)" strokeWidth="1.2" opacity="0.6" />
        </svg>
      )}

      {motif === "drafting-ruler" && <DraftingRulerBackdrop />}

      {motif === "command-contours" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMin slice" className="w-full h-full">
          {/* Upper-Right Topographic / Load Contours & Quiet Defense Sweep */}
          <g transform="translate(1240 160)" fill="none">
            {[110, 175, 240, 315, 395].map((r, idx) => (
              <circle
                key={r}
                r={r}
                stroke="var(--arch-line)"
                strokeWidth="1"
                strokeDasharray={idx % 2 === 0 ? "none" : "6 8"}
                opacity={0.45 - idx * 0.06}
              />
            ))}
            <g className="ql-amb-spin">
              <line x1="0" y1="0" x2="0" y2="-315" stroke="var(--arch-accent)" strokeWidth="1.5" opacity="0.7" />
              <circle cx="0" cy="-175" r="3.5" fill="var(--arch-accent)" />
            </g>
          </g>
        </svg>
      )}

      {motif === "field-wind" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMin slice" className="w-full h-full">
          {/* Aerodynamic Wind Streamlines (IS 875 Safety Motif) */}
          <g fill="none" stroke="var(--arch-accent)" strokeWidth="1.2" strokeDasharray="18 14" className="ql-amb-dash">
            <path d="M -80 120 C 320 70, 680 175, 1520 110" opacity="0.6" />
            <path d="M -80 185 C 420 135, 860 245, 1520 175" opacity="0.45" />
            <path d="M -80 760 C 380 710, 920 820, 1520 740" opacity="0.4" />
          </g>
          <g transform="translate(1310 155)" fill="none" stroke="var(--arch-line)" opacity="0.55">
            <circle r="76" strokeDasharray="3 6" />
            <path d="M -54 0 L 54 0 M 0 -54 L 0 54" strokeWidth="0.9" />
          </g>
        </svg>
      )}

      {motif === "field-gate" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMax slice" className="w-full h-full">
          {/* Bottom-Right Isometric Weighbridge & Telemetry Grid */}
          <g stroke="var(--arch-line)" strokeWidth="1.1" fill="none" opacity="0.65">
            <path d="M 1030 780 L 1220 685 L 1410 780 L 1220 875 Z" />
            <path d="M 1085 780 L 1220 712 L 1355 780 L 1220 848 Z" stroke="var(--arch-accent)" />
            <line x1="1152" y1="746" x2="1288" y2="814" opacity="0.55" />
            <line x1="1288" y1="746" x2="1152" y2="814" opacity="0.55" />
          </g>
          <g stroke="var(--arch-accent)" strokeWidth="1.2" strokeDasharray="5 7" className="ql-amb-dash">
            <line x1="1220" y1="685" x2="1220" y2="520" opacity="0.55" />
          </g>
        </svg>
      )}

      {motif === "field-voice" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="none" className="w-full h-full">
          {/* Flowing Acoustic Vernacular Frequency Ribbons */}
          <g fill="none" stroke="var(--arch-accent)" strokeWidth="1.3" className="ql-amb-wave">
            <path d="M 0 740 Q 180 685 360 740 T 720 740 T 1080 740 T 1440 740" opacity="0.55" />
            <path d="M 0 780 Q 180 835 360 780 T 720 780 T 1080 780 T 1440 780" opacity="0.38" />
          </g>
        </svg>
      )}

      {motif === "eng-structural" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMax slice" className="w-full h-full">
          {/* Structural Steel Stirrup & Rebar Cross-Section Drafting Lines */}
          <g transform="translate(1150 610)" fill="none" stroke="var(--arch-line)" strokeWidth="1.2" opacity="0.62">
            <rect x="0" y="0" width="210" height="210" rx="18" />
            <rect x="22" y="22" width="166" height="166" rx="10" stroke="var(--arch-accent)" />
            <line x1="22" y1="105" x2="188" y2="105" strokeDasharray="5 5" />
            <line x1="105" y1="22" x2="105" y2="188" strokeDasharray="5 5" />
            {[36, 105, 174].map((x) =>
              [36, 174].map((y) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="5.5" fill="var(--arch-line)" opacity="0.7" />
              ))
            )}
          </g>
        </svg>
      )}

      {motif === "eng-lab" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMax slice" className="w-full h-full">
          {/* Ultrasonic Pulse Arcs & Concrete Strength Hydration Curve */}
          <g transform="translate(1280 760)" fill="none" stroke="var(--arch-accent)" strokeWidth="1.2">
            <path d="M -140 0 A 140 140 0 0 1 0 -140" opacity="0.6" className="ql-amb-pulse" />
            <path d="M -210 0 A 210 210 0 0 1 0 -210" opacity="0.4" strokeDasharray="6 6" className="ql-amb-dash" />
            <path d="M -280 0 A 280 280 0 0 1 0 -280" opacity="0.25" />
          </g>
          <path
            d="M 980 860 C 1060 770, 1170 725, 1390 715"
            fill="none"
            stroke="var(--arch-line)"
            strokeWidth="1.3"
            strokeDasharray="6 5"
            opacity="0.5"
          />
        </svg>
      )}

      {motif === "merkle-lattice" && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice" className="w-full h-full">
          {/* Vertical Cryptographic SHA-256 Diamond Chain on Right Margin */}
          <g fill="none" stroke="var(--arch-line)" strokeWidth="1.2" opacity="0.62">
            <line x1="1340" y1="110" x2="1340" y2="790" stroke="var(--arch-accent)" strokeDasharray="6 6" className="ql-amb-dash" />
            {[160, 310, 460, 610, 760].map((cy, idx) => (
              <g key={cy}>
                <path d={`M 1340 ${cy - 24} L 1372 ${cy} L 1340 ${cy + 24} L 1308 ${cy} Z`} />
                <circle
                  cx="1340"
                  cy={cy}
                  r="4"
                  fill="var(--arch-accent)"
                  style={{ animationDelay: `${idx * 350}ms` }}
                  className="ql-amb-pulse"
                />
              </g>
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}
