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
 * Exact 2:1 isometric open-wireframe Quadillar mark.
 * Proportional user-space stroke prevents stroke merging at 20-36px while keeping
 * editorial hairlines at hero sizes.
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

  // Calibrated in SVG user units (viewBox width = 192) for ~0.75-1.15px razor-sharp hairlines at small sizes
  const sw =
    strokeWidth !== undefined && strokeWidth >= 3
      ? strokeWidth
      : size <= 24
      ? 5.2
      : size <= 36
      ? 4.4
      : size <= 64
      ? 3.5
      : size <= 140
      ? 2.7
      : 2.1;

  const common = {
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: sw,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="24 56 192 128"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`ql-logo ${modeClass} select-none shrink-0 overflow-visible ${className}`}
    >
      <title>{title}</title>

      {/* Precision 2:1 Isometric Base Diamond */}
      <path className="ql-slab" d="M 120 85 L 206 128 L 120 171 L 34 128 Z" {...common} />

      {/* Rear Tall Pillar (North Core — meets base top & Front pillar cap) */}
      <g className="ql-pillar ql-p-rear">
        <path className="ql-cap" d="M 120 68 L 137 76.5 L 120 85 L 103 76.5 Z" {...common} />
        <line x1="103" y1="76.5" x2="103" y2="118.5" {...common} />
        <line x1="120" y1="85" x2="120" y2="110" {...common} />
        <line x1="137" y1="76.5" x2="137" y2="118.5" {...common} />
      </g>

      {/* Left Flanking Pillar (West — closed left face, open bottom-right) */}
      <g className="ql-pillar ql-p-left">
        <path className="ql-cap" d="M 76 90 L 93 98.5 L 76 107 L 59 98.5 Z" {...common} />
        <path d="M 59 98.5 L 59 136.5 L 76 145 L 76 107" {...common} />
        <line x1="93" y1="98.5" x2="93" y2="136.5" {...common} />
      </g>

      {/* Right Flanking Pillar (East — closed left face, open bottom-right) */}
      <g className="ql-pillar ql-p-right">
        <path className="ql-cap" d="M 164 90 L 181 98.5 L 164 107 L 147 98.5 Z" {...common} />
        <path d="M 147 98.5 L 147 136.5 L 164 145 L 164 107" {...common} />
        <line x1="181" y1="98.5" x2="181" y2="136.5" {...common} />
      </g>

      {/* Front Anchor Pillar (South — closed left face, open bottom-right) */}
      <g className="ql-pillar ql-p-front">
        <path className="ql-cap" d="M 120 110 L 137 118.5 L 120 127 L 103 118.5 Z" {...common} />
        <path d="M 103 118.5 L 103 156.5 L 120 165 L 120 127" {...common} />
        <line x1="137" y1="118.5" x2="137" y2="156.5" {...common} />
      </g>
    </svg>
  );
}

export default QuadillarLogo;
