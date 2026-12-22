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

/**
 * Exact architectural 30-degree isometric wireframe mark (Quadillar 4-pillar + plinth).
 * Uses non-scaling-stroke so hairline geometry stays razor-sharp at 20px icons and 180px hero frames.
 */
export function QuadillarLogo({
  size = 32,
  mode = "mark",
  className = "",
  strokeWidth,
  title = "Quadillar LiveView",
}: QuadillarLogoProps) {
  const modeClass =
    mode === "loader"
      ? "ql-logo-loader"
      : mode === "draw"
      ? "ql-logo-draw"
      : "ql-logo-mark";

  // Crisp screen-pixel hairline stroke calibrated to icon size
  const screenStroke =
    strokeWidth !== undefined && strokeWidth <= 2.2
      ? Number(Math.max(1.0, Math.min(2.0, size <= 36 ? 1.15 : strokeWidth * 0.72)).toFixed(2))
      : size <= 28
      ? 1.1
      : size <= 48
      ? 1.25
      : size <= 96
      ? 1.45
      : 1.75;

  const common = {
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: screenStroke,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    vectorEffect: "non-scaling-stroke" as const,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="24 38 192 164"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`ql-logo ${modeClass} select-none shrink-0 overflow-visible ${className}`}
    >
      <title>{title}</title>

      {/* Isometric Foundation Diamond (true 30-degree ratio, top vertex meets Rear cap bottom) */}
      <path className="ql-slab" d="M 120 80 L 206 130 L 120 180 L 34 130 Z" {...common} />

      {/* Rear Tall Pillar (North Core) */}
      <g className="ql-pillar ql-p-rear">
        <path className="ql-cap" d="M 120 60 L 137 70 L 120 80 L 103 70 Z" {...common} />
        <line x1="103" y1="70" x2="103" y2="118" {...common} />
        <line x1="120" y1="80" x2="120" y2="108" {...common} />
        <line x1="137" y1="70" x2="137" y2="118" {...common} />
      </g>

      {/* Left Flanking Pillar (West — closed left face, signature open bottom-right) */}
      <g className="ql-pillar ql-p-left">
        <path className="ql-cap" d="M 76 85.8 L 93 95.7 L 76 105.6 L 59 95.7 Z" {...common} />
        <path d="M 59 95.7 L 59 138.7 L 76 148.6 L 76 105.6" {...common} />
        <line x1="93" y1="95.7" x2="93" y2="138.7" {...common} />
      </g>

      {/* Right Flanking Pillar (East — closed left face, signature open bottom-right) */}
      <g className="ql-pillar ql-p-right">
        <path className="ql-cap" d="M 164 85.8 L 181 95.7 L 164 105.6 L 147 95.7 Z" {...common} />
        <path d="M 147 95.7 L 147 138.7 L 164 148.6 L 164 105.6" {...common} />
        <line x1="181" y1="95.7" x2="181" y2="138.7" {...common} />
      </g>

      {/* Front Anchor Pillar (South — closed left face, signature open bottom-right) */}
      <g className="ql-pillar ql-p-front">
        <path className="ql-cap" d="M 120 108 L 137 118 L 120 128 L 103 118 Z" {...common} />
        <path d="M 103 118 L 103 161 L 120 171 L 120 128" {...common} />
        <line x1="137" y1="118" x2="137" y2="161" {...common} />
      </g>
    </svg>
  );
}

export default QuadillarLogo;
