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

  return (
    <svg
      width={size}
      height={size}
      viewBox="24 58 192 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`ql-logo ${modeClass} select-none shrink-0 ${className}`}
    >
      <title>{title}</title>

      {/* Isometric Foundation Slab (2:1 precision rhombus) */}
      <path
        className="ql-slab"
        d="M 120 85 L 206 128 L 120 171 L 34 128 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
      />

      {/* Rear Tall Pillar (North Core) */}
      <g className="ql-pillar ql-p-rear">
        <path
          className="ql-cap"
          d="M 120 69 L 136 77 L 120 85 L 104 77 Z"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
        <path
          className="ql-edge"
          d="M 104 77 L 104 118 M 120 85 L 120 110 M 136 77 L 136 118"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
      </g>

      {/* Left Flanking Pillar (West) */}
      <g className="ql-pillar ql-p-left">
        <path
          className="ql-cap"
          d="M 78 90 L 94 98 L 78 106 L 62 98 Z"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
        <path
          className="ql-edge"
          d="M 62 98 L 62 135 L 78 143 L 78 106 M 94 98 L 94 135"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
      </g>

      {/* Right Flanking Pillar (East) */}
      <g className="ql-pillar ql-p-right">
        <path
          className="ql-cap"
          d="M 162 90 L 178 98 L 162 106 L 146 98 Z"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
        <path
          className="ql-edge"
          d="M 146 98 L 146 135 L 162 143 L 162 106 M 178 98 L 178 135"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
      </g>

      {/* Front Anchor Pillar (South) */}
      <g className="ql-pillar ql-p-front">
        <path
          className="ql-cap"
          d="M 120 110 L 136 118 L 120 126 L 104 118 Z"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
        <path
          className="ql-edge"
          d="M 104 118 L 104 155 L 120 163 L 120 126 M 136 118 L 136 155"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
        />
      </g>
    </svg>
  );
}

export default QuadillarLogo;
