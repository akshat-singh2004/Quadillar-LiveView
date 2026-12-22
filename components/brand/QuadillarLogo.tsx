"use client";

import React from "react";

export type QuadillarLogoMode = "mark" | "draw" | "loader";

interface QuadillarLogoProps {
  size?: number;
  mode?: QuadillarLogoMode;
  className?: string;
  strokeWidth?: number;
  title?: string;
}

interface IsoPillarProps {
  cx: number;
  ty: number;
  by: number;
  dx?: number;
  dy?: number;
  sw: number;
  className: string;
}

function IsoPillar({ cx, ty, by, dx = 5, dy = 2.5, sw, className }: IsoPillarProps) {
  const topD = `M ${cx} ${ty - dy} L ${cx + dx} ${ty} L ${cx} ${ty + dy} L ${cx - dx} ${ty} Z`;
  const leftD = `M ${cx - dx} ${ty} L ${cx} ${ty + dy} L ${cx} ${by + dy} L ${cx - dx} ${by} Z`;
  const rightD = `M ${cx + dx} ${ty} L ${cx} ${ty + dy} L ${cx} ${by + dy} L ${cx + dx} ${by} Z`;

  return (
    <g className={`ql-pillar ${className}`}>
      <path
        d={leftD}
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={rightD}
        fill="currentColor"
        fillOpacity="0.24"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={topD}
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function QuadillarLogo({
  size = 32,
  mode = "mark",
  className = "",
  strokeWidth = 2.1,
  title = "Quadillar LiveView",
}: QuadillarLogoProps) {
  const modeClass =
    mode === "loader"
      ? "ql-logo-loader"
      : mode === "draw"
      ? "ql-logo-draw"
      : "ql-logo-mark";

  // Normalize caller strokeWidth (previously calibrated for 192px wide viewBox) onto crisp 64x64 grid
  const sw = Number(Math.max(1.2, Math.min(2.0, strokeWidth * 0.68)).toFixed(2));

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`ql-logo ${modeClass} select-none shrink-0 ${className}`}
    >
      <title>{title}</title>

      {/* Architectural Isometric Foundation Plinth (2:1 precision diamond + bevel) */}
      <g className="ql-slab">
        <path
          d="M 32 23 L 56 35 L 32 47 L 8 35 Z"
          fill="currentColor"
          fillOpacity="0.05"
          stroke="currentColor"
          strokeOpacity="0.48"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 8 35 L 32 47 L 32 51.5 L 8 39.5 Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeOpacity="0.72"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 56 35 L 32 47 L 32 51.5 L 56 39.5 Z"
          fill="currentColor"
          fillOpacity="0.28"
          stroke="currentColor"
          strokeOpacity="0.85"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Four Zero-Overlap Precision Pillars (Back-to-Front Isometric Stack) */}
      <IsoPillar cx={32} ty={11} by={25} sw={sw} className="ql-p-rear" />
      <IsoPillar cx={18} ty={20} by={33} sw={sw} className="ql-p-left" />
      <IsoPillar cx={46} ty={20} by={33} sw={sw} className="ql-p-right" />
      <IsoPillar cx={32} ty={31} by={42} sw={sw} className="ql-p-front" />
    </svg>
  );
}

export default QuadillarLogo;
