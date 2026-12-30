"use client";

import React, { useEffect, useRef, useState } from "react";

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

// Isometric projection anchored slightly right-of-center inside wide 1280x760 backdrop
function iso(x: number, y: number, z = 0): [number, number] {
  return [790 + (x - y), 548 + (x + y) * 0.5 - z];
}

function pts(coords: Array<[number, number]>): string {
  return coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

const PILE_COORDS: Array<[number, number]> = [
  [-60, -60],
  [0, -60],
  [60, -60],
  [-60, 60],
  [0, 60],
  [60, 60],
];

const TOWER_HALF = 76;
const FLOOR_H = 34;
const TOTAL_FLOORS = 8;

/**
 * Strictly background scroll-driven construction choreography for the flagship website.
 * Lives at fixed z-0 (pointer-events: none) so the crane, 8-story tower, and 3DCP gantry
 * assemble smoothly behind cards and typography as the user scrolls naturally down the page.
 */
export function WebsiteScrollBackground() {
  const targetRef = useRef<number>(0);
  const displayRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    const computeTarget = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetRef.current = clamp01(window.scrollY / maxScroll);
    };

    const tick = () => {
      const diff = targetRef.current - displayRef.current;
      if (Math.abs(diff) < 0.0004) {
        displayRef.current = targetRef.current;
        setProgress(displayRef.current);
        rafRef.current = null;
        return;
      }
      displayRef.current += diff * 0.1;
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

  // Choreography channels mapped across the full page scroll (0.0 -> 1.0)
  const pGrid = 0.45 + 0.55 * easeOutCubic(seg(progress, 0.0, 0.12));
  const pPiles = easeOutCubic(seg(progress, 0.02, 0.16));
  const pPlinth = easeOutCubic(seg(progress, 0.06, 0.18));

  // Tower crane erection (0.08..0.24) & retraction near footer (0.90..1.0)
  const craneRise = easeOutCubic(seg(progress, 0.08, 0.22));
  const craneJib = easeOutCubic(seg(progress, 0.14, 0.26));
  const craneRetract = easeInOutQuad(seg(progress, 0.9, 1.0));
  const craneOpacity = clamp01(craneRise * (1 - craneRetract * 0.65));

  const mastX = 532;
  const mastBaseY = 498;
  const mastFullH = 408;
  const mastTopY = mastBaseY - mastFullH * craneRise;
  const jibY = mastTopY + 14;
  const jibSpan = 425 * craneJib;
  const counterSpan = 104 * craneJib;

  // Floor assembly wave across main reading scroll (0.16..0.76)
  const buildWave = seg(progress, 0.16, 0.76);
  const activeFloorFloat = buildWave * TOTAL_FLOORS;
  const activeFloorIdx = Math.min(TOTAL_FLOORS - 1, Math.floor(activeFloorFloat));
  const floorSubT = activeFloorFloat - Math.floor(activeFloorFloat);

  const craneWorking = progress >= 0.16 && progress <= 0.8;
  const trolleyTargetX = craneWorking
    ? 756 + Math.sin(activeFloorFloat * Math.PI * 1.15) * 66
    : 630;
  const trolleyX = mastX + Math.min(jibSpan - 20, Math.max(30, trolleyTargetX - mastX));

  const activeFloorTopZ = 14 + (activeFloorIdx + 1) * FLOOR_H;
  const activeFloorScreenY = 548 - activeFloorTopZ - 20;
  const dropPulse = craneWorking ? Math.sin(floorSubT * Math.PI) : 0;
  const cableEndY = craneWorking
    ? jibY + 34 + (activeFloorScreenY - (jibY + 34)) * (0.48 + 0.52 * dropPulse)
    : jibY + 32 * (1 - craneRetract * 0.5);

  // Adjacent 3DCP Robotic Gantry (Right Pad)
  const pGantry = easeOutCubic(seg(progress, 0.36, 0.48));
  const pPrint = clamp01(seg(progress, 0.44, 0.78));
  const totalPrintLayers = 10;
  const printedLayersFloat = pPrint * totalPrintLayers;
  const nozzleOsc = Math.sin(printedLayersFloat * Math.PI * 2);

  // Curtain Wall & Verification Scan
  const pGlass = easeInOutQuad(seg(progress, 0.66, 0.86));
  const pScan = seg(progress, 0.72, 0.92);
  const scanActive = progress > 0.72 && progress < 0.93;
  const scanZ = pScan * (TOTAL_FLOORS * FLOOR_H + 18);
  const pSeal = easeOutCubic(seg(progress, 0.86, 0.98));

  const siteCorners: Array<[number, number]> = [
    iso(-200, -200, 0),
    iso(220, -200, 0),
    iso(220, 180, 0),
    iso(-200, 180, 0),
  ];

  const plinthTop = (z: number): Array<[number, number]> => [
    iso(-TOWER_HALF - 14, -TOWER_HALF - 14, z),
    iso(TOWER_HALF + 14, -TOWER_HALF - 14, z),
    iso(TOWER_HALF + 14, TOWER_HALF + 14, z),
    iso(-TOWER_HALF - 14, TOWER_HALF + 14, z),
  ];

  return (
    <div
      aria-hidden="true"
      className="ql-amb-layer ql-amb-skyline fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Subtle architectural parallax drift tied to page scroll */}
      <div
        className="w-full h-full flex items-center justify-center"
        style={{
          transform: `translate3d(0, ${(0.5 - progress) * 24}px, 0)`,
        }}
      >
        <svg
          viewBox="0 0 1280 760"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full object-cover"
        >
          <defs>
            <linearGradient id="qlBgScan" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--arch-accent)" stopOpacity="0.03" />
              <stop offset="50%" stopColor="var(--arch-accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--arch-accent)" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="qlBgGlass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--arch-glass)" stopOpacity="0.85" />
              <stop offset="100%" stopColor="var(--arch-glass)" stopOpacity="0.18" />
            </linearGradient>
          </defs>

          {/* Distant Secondary Skyline Silhouettes (Left Margin Depth) */}
          <g opacity={0.18 + 0.14 * progress} stroke="var(--arch-grid)" strokeWidth="1" fill="none">
            <path d="M 80 680 L 80 430 L 145 398 L 210 430 L 210 680" />
            <line x1="145" y1="398" x2="145" y2="680" />
            <path d="M 225 680 L 225 495 L 278 468 L 330 495 L 330 680" />
            <line x1="278" y1="468" x2="278" y2="680" />
            {/* Secondary Distant Luffing Crane Silhouette */}
            <line x1="178" y1="414" x2="178" y2="256" strokeDasharray="3 3" />
            <line x1="142" y1="268" x2="310" y2="268" />
            <line x1="178" y1="256" x2="300" y2="268" opacity="0.65" />
          </g>

          {/* 1. Isometric Site Ground Grid */}
          <g style={{ opacity: pGrid }}>
            <polygon
              points={pts(siteCorners)}
              fill="var(--arch-slab)"
              fillOpacity="0.32"
              stroke="var(--arch-grid)"
              strokeWidth="1.2"
            />
            {[-140, -70, 0, 70, 140].map((v) => {
              const [x1, y1] = iso(v, -200, 0);
              const [x2, y2] = iso(v, 180, 0);
              const [x3, y3] = iso(-200, v, 0);
              const [x4, y4] = iso(220, v, 0);
              return (
                <g key={v} stroke="var(--arch-grid)" strokeWidth="0.85" opacity="0.7">
                  <line x1={x1} y1={y1} x2={x2} y2={y2} />
                  <line x1={x3} y1={y3} x2={x4} y2={y4} />
                </g>
              );
            })}
          </g>

          {/* 2. Deep Foundation Caisson Piles */}
          <g>
            {PILE_COORDS.map(([px, py], idx) => {
              const pileP = easeOutCubic(seg(pPiles, idx * 0.09, idx * 0.09 + 0.55));
              const depth = 56 * pileP;
              const [tx, ty] = iso(px, py, 0);
              const [bx, by] = iso(px, py, -depth);
              return (
                <g key={`${px}-${py}`} opacity={pileP > 0.02 ? 0.78 : 0}>
                  <line
                    x1={tx}
                    y1={ty}
                    x2={bx}
                    y2={by}
                    stroke="var(--arch-line)"
                    strokeWidth="3.2"
                    strokeDasharray="5 3"
                    opacity="0.5"
                  />
                  <circle cx={tx} cy={ty} r="3.4" fill="var(--arch-accent)" opacity={pileP} />
                </g>
              );
            })}
          </g>

          {/* 3. Foundation Plinth */}
          {pPlinth > 0.01 && (
            <g style={{ opacity: pPlinth, transform: `translateY(${(1 - pPlinth) * -14}px)` }}>
              <polygon
                points={pts([
                  iso(-TOWER_HALF - 14, TOWER_HALF + 14, 14),
                  iso(TOWER_HALF + 14, TOWER_HALF + 14, 14),
                  iso(TOWER_HALF + 14, TOWER_HALF + 14, 0),
                  iso(-TOWER_HALF - 14, TOWER_HALF + 14, 0),
                ])}
                fill="var(--arch-wall-l)"
                stroke="var(--arch-line)"
                strokeWidth="1.2"
              />
              <polygon
                points={pts([
                  iso(TOWER_HALF + 14, -TOWER_HALF - 14, 14),
                  iso(TOWER_HALF + 14, TOWER_HALF + 14, 14),
                  iso(TOWER_HALF + 14, TOWER_HALF + 14, 0),
                  iso(TOWER_HALF + 14, -TOWER_HALF - 14, 0),
                ])}
                fill="var(--arch-wall-r)"
                stroke="var(--arch-line)"
                strokeWidth="1.2"
              />
              <polygon
                points={pts(plinthTop(14))}
                fill="var(--arch-slab)"
                stroke="var(--arch-line)"
                strokeWidth="1.3"
              />
            </g>
          )}

          {/* 4. Primary Articulated Lattice Tower Crane */}
          {craneRise > 0.01 && (
            <g style={{ opacity: craneOpacity }}>
              <line x1={mastX - 8} y1={mastBaseY} x2={mastX - 8} y2={mastTopY} stroke="var(--arch-crane)" strokeWidth="1.8" />
              <line x1={mastX + 8} y1={mastBaseY} x2={mastX + 8} y2={mastTopY} stroke="var(--arch-crane)" strokeWidth="1.8" />
              {Array.from({ length: 13 }).map((_, segIdx) => {
                const yBot = mastBaseY - segIdx * 30;
                const yTop = yBot - 30;
                if (yTop < mastTopY - 2) return null;
                return (
                  <g key={segIdx} stroke="var(--arch-crane)" strokeWidth="0.95" opacity="0.65">
                    <line x1={mastX - 8} y1={yBot} x2={mastX + 8} y2={yTop} />
                    <line x1={mastX + 8} y1={yBot} x2={mastX - 8} y2={yTop} />
                    <line x1={mastX - 8} y1={yTop} x2={mastX + 8} y2={yTop} />
                  </g>
                );
              })}

              {craneJib > 0.02 && (
                <g>
                  <path
                    d={`M ${mastX - 8} ${jibY} L ${mastX} ${mastTopY - 28} L ${mastX + 8} ${jibY}`}
                    fill="none"
                    stroke="var(--arch-crane)"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <rect
                    x={mastX + 8}
                    y={jibY + 2}
                    width="14"
                    height="15"
                    rx="2"
                    fill="var(--arch-slab)"
                    stroke="var(--arch-crane)"
                    strokeWidth="1.3"
                  />
                  <line x1={mastX} y1={jibY} x2={mastX - counterSpan} y2={jibY} stroke="var(--arch-crane)" strokeWidth="2.2" />
                  <line x1={mastX} y1={jibY - 12} x2={mastX - counterSpan * 0.85} y2={jibY} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.7" />
                  {craneJib > 0.55 && (
                    <rect x={mastX - counterSpan + 6} y={jibY + 1} width="26" height="12" rx="1.5" fill="var(--arch-crane)" opacity="0.82" />
                  )}

                  <line x1={mastX} y1={jibY} x2={mastX + jibSpan} y2={jibY} stroke="var(--arch-crane)" strokeWidth="2.2" />
                  <line x1={mastX} y1={jibY - 13} x2={mastX + jibSpan * 0.96} y2={jibY - 2} stroke="var(--arch-crane)" strokeWidth="1.2" opacity="0.7" />
                  {Array.from({ length: 14 }).map((_, jIdx) => {
                    const xL = mastX + 14 + jIdx * 29;
                    if (xL + 22 > mastX + jibSpan) return null;
                    return (
                      <path
                        key={jIdx}
                        d={`M ${xL} ${jibY} L ${xL + 14} ${jibY - 10} L ${xL + 28} ${jibY}`}
                        fill="none"
                        stroke="var(--arch-crane)"
                        strokeWidth="0.95"
                        opacity="0.58"
                      />
                    );
                  })}

                  <line x1={mastX} y1={mastTopY - 28} x2={mastX - counterSpan * 0.9} y2={jibY} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.58" />
                  <line x1={mastX} y1={mastTopY - 28} x2={mastX + jibSpan * 0.52} y2={jibY - 8} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.58" />
                  <line x1={mastX} y1={mastTopY - 28} x2={mastX + jibSpan * 0.9} y2={jibY - 3} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.52" />

                  {craneJib > 0.65 && (
                    <g>
                      <rect x={trolleyX - 10} y={jibY + 1} width="20" height="7" rx="1.5" fill="var(--arch-accent)" />
                      <line x1={trolleyX - 2.5} y1={jibY + 8} x2={trolleyX - 2.5} y2={cableEndY} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.7" />
                      <line x1={trolleyX + 2.5} y1={jibY + 8} x2={trolleyX + 2.5} y2={cableEndY} stroke="var(--arch-crane)" strokeWidth="1.1" opacity="0.7" />
                      <rect x={trolleyX - 5} y={cableEndY - 3} width="10" height="7" rx="1.5" fill="var(--arch-crane)" />
                      {craneWorking && (
                        <g>
                          <line x1={trolleyX} y1={cableEndY + 4} x2={trolleyX - 24} y2={cableEndY + 16} stroke="var(--arch-accent)" strokeWidth="1.1" opacity="0.82" />
                          <line x1={trolleyX} y1={cableEndY + 4} x2={trolleyX + 24} y2={cableEndY + 16} stroke="var(--arch-accent)" strokeWidth="1.1" opacity="0.82" />
                          <line x1={trolleyX - 30} y1={cableEndY + 16} x2={trolleyX + 30} y2={cableEndY + 16} stroke="var(--arch-accent)" strokeWidth="3.6" strokeLinecap="round" />
                        </g>
                      )}
                    </g>
                  )}
                </g>
              )}
            </g>
          )}

          {/* 5. Rising 8-Story Isometric Tower */}
          <g>
            {Array.from({ length: TOTAL_FLOORS }).map((_, i) => {
              const fStart = 0.16 + (i / TOTAL_FLOORS) * 0.58;
              const fEnd = fStart + 0.095;
              const fp = easeOutCubic(seg(progress, fStart, fEnd));
              if (fp <= 0.01) return null;

              const zBot = 14 + i * FLOOR_H;
              const zTop = zBot + FLOOR_H;
              const dropOffset = (1 - fp) * 32;
              const isJustSeated = fp > 0.78 && fp < 0.99;

              const h = i === TOTAL_FLOORS - 1 ? TOWER_HALF - 11 : TOWER_HALF;
              const pN = iso(-h, -h, zTop + dropOffset);
              const pE = iso(h, -h, zTop + dropOffset);
              const pS = iso(h, h, zTop + dropOffset);
              const pW = iso(-h, h, zTop + dropOffset);
              const bE = iso(h, -h, zBot + dropOffset);
              const bS = iso(h, h, zBot + dropOffset);
              const bW = iso(-h, h, zBot + dropOffset);

              const colLeftTop = iso(0, h, zTop + dropOffset);
              const colLeftBot = iso(0, h, zBot + dropOffset);
              const colRightTop = iso(h, 0, zTop + dropOffset);
              const colRightBot = iso(h, 0, zBot + dropOffset);
              const floorGlass = clamp01(pGlass * 1.35 - i * 0.06);

              return (
                <g key={i} style={{ opacity: fp }}>
                  <polygon
                    points={pts([pW, pS, bS, bW])}
                    fill={floorGlass > 0.05 ? "url(#qlBgGlass)" : "var(--arch-wall-l)"}
                    fillOpacity={0.3 + floorGlass * 0.45}
                    stroke="var(--arch-line)"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <polygon
                    points={pts([pS, pE, bE, bS])}
                    fill={floorGlass > 0.05 ? "url(#qlBgGlass)" : "var(--arch-wall-r)"}
                    fillOpacity={0.38 + floorGlass * 0.45}
                    stroke="var(--arch-line)"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <line x1={colLeftTop[0]} y1={colLeftTop[1]} x2={colLeftBot[0]} y2={colLeftBot[1]} stroke="var(--arch-line)" strokeWidth="1" opacity="0.65" />
                  <line x1={colRightTop[0]} y1={colRightTop[1]} x2={colRightBot[0]} y2={colRightBot[1]} stroke="var(--arch-line)" strokeWidth="1" opacity="0.65" />
                  <polygon
                    points={pts([pN, pE, pS, pW])}
                    fill="var(--arch-slab)"
                    fillOpacity="0.72"
                    stroke={isJustSeated ? "var(--arch-accent)" : "var(--arch-line)"}
                    strokeWidth={isJustSeated ? "2" : "1.3"}
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}
          </g>

          {/* 6. 3DCP Robotic Gantry & Printed Pavilion (Right Pad) */}
          {pGantry > 0.01 && (
            <g style={{ opacity: pGantry }}>
              {[
                [114, -118],
                [196, -118],
                [196, -36],
                [114, -36],
              ].map(([gx, gy], idx) => {
                const [b1, b2] = iso(gx, gy, 0);
                const [t1, t2] = iso(gx, gy, 78 * pGantry);
                return <line key={idx} x1={b1} y1={b2} x2={t1} y2={t2} stroke="var(--arch-line)" strokeWidth="1.5" opacity="0.7" />;
              })}
              <polygon
                points={pts([
                  iso(114, -118, 78 * pGantry),
                  iso(196, -118, 78 * pGantry),
                  iso(196, -36, 78 * pGantry),
                  iso(114, -36, 78 * pGantry),
                ])}
                fill="none"
                stroke="var(--arch-line)"
                strokeWidth="1.3"
                opacity="0.7"
              />
              {Array.from({ length: totalPrintLayers }).map((_, lIdx) => {
                const lp = clamp01(printedLayersFloat - lIdx);
                if (lp <= 0.02) return null;
                const lz = 4 + lIdx * 5.6;
                const activeLayer = lp > 0.05 && lp < 0.98;
                return (
                  <polygon
                    key={lIdx}
                    points={pts([
                      iso(128, -104, lz),
                      iso(182, -104, lz),
                      iso(182, -50, lz),
                      iso(128, -50, lz),
                    ])}
                    fill="var(--arch-slab)"
                    fillOpacity="0.75"
                    stroke={activeLayer ? "var(--arch-accent)" : "var(--arch-line)"}
                    strokeWidth={activeLayer ? "1.7" : "1"}
                    opacity={lp}
                  />
                );
              })}
              {pPrint > 0.01 && pPrint < 0.99 && (
                <g>
                  {(() => {
                    const bx = 155 + nozzleOsc * 24;
                    const curZ = 5 + printedLayersFloat * 5.6;
                    const [a1, a2] = iso(bx, -118, 78);
                    const [b1, b2] = iso(bx, -36, 78);
                    const [n1, n2] = iso(bx, -77, 78);
                    const [t1, t2] = iso(bx, -77, curZ);
                    return (
                      <>
                        <line x1={a1} y1={a2} x2={b1} y2={b2} stroke="var(--arch-accent)" strokeWidth="1.7" />
                        <line x1={n1} y1={n2} x2={t1} y2={t2} stroke="var(--arch-crane)" strokeWidth="1.8" />
                        <circle cx={t1} cy={t2} r="3.8" fill="var(--arch-accent)" />
                      </>
                    );
                  })()}
                </g>
              )}
            </g>
          )}

          {/* 7. Verification Scan Plane */}
          {scanActive && (
            <polygon
              points={pts([
                iso(-TOWER_HALF - 22, -TOWER_HALF - 22, scanZ),
                iso(TOWER_HALF + 22, -TOWER_HALF - 22, scanZ),
                iso(TOWER_HALF + 22, TOWER_HALF + 22, scanZ),
                iso(-TOWER_HALF - 22, TOWER_HALF + 22, scanZ),
              ])}
              fill="url(#qlBgScan)"
              stroke="var(--arch-accent)"
              strokeWidth="1.8"
            />
          )}

          {/* 8. Handover Crown Seal */}
          {pSeal > 0.02 && (
            <g style={{ opacity: pSeal }}>
              <polygon
                points={pts([
                  iso(-52, -52, 14 + TOTAL_FLOORS * FLOOR_H + 28),
                  iso(52, -52, 14 + TOTAL_FLOORS * FLOOR_H + 28),
                  iso(52, 52, 14 + TOTAL_FLOORS * FLOOR_H + 28),
                  iso(-52, 52, 14 + TOTAL_FLOORS * FLOOR_H + 28),
                ])}
                fill="none"
                stroke="var(--arch-accent)"
                strokeWidth="1.6"
                strokeDasharray="7 5"
              />
              <circle
                cx={iso(0, 0, 14 + TOTAL_FLOORS * FLOOR_H + 28)[0]}
                cy={iso(0, 0, 14 + TOTAL_FLOORS * FLOOR_H + 28)[1]}
                r="5"
                fill="var(--arch-accent)"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

const RAIL_MARKERS = [
  { id: "what-we-do", label: "GAP" },
  { id: "how-it-works", label: "PILLARS" },
  { id: "solutions", label: "ROLES" },
  { id: "twin-stage", label: "3D TWIN" },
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
      <div className="ql-mkt-muted text-[10px] font-mono tracking-widest uppercase">
        +{Math.round(pagePct * 42)}m
      </div>
      <div className="relative h-40 w-[2px] rounded-full bg-zinc-500/25 overflow-visible">
        <div
          className="absolute top-0 left-0 w-full rounded-full"
          style={{
            height: `${pagePct * 100}%`,
            backgroundColor: "var(--arch-accent)",
          }}
        />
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
            className="ql-mkt-muted hover:ql-mkt-ink text-[10px] font-mono tracking-wider opacity-80 hover:opacity-100 transition"
          >
            {m.label}
          </a>
        ))}
      </div>
    </aside>
  );
}
