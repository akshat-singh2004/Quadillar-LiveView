"use client";

import React from "react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

export function QuadillarWatermark({ theme = "dark" }: { theme?: "dark" | "light" }) {
  const isLight = theme === "light";
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed bottom-3 left-3.5 z-30 hidden sm:flex items-center gap-1.5 select-none transition-opacity duration-300 ${
        isLight ? "text-[#1D1D1F] opacity-[0.16]" : "text-white opacity-[0.15]"
      }`}
    >
      <QuadillarLogo size={20} mode="mark" strokeWidth={2.4} />
      <span className="text-[10px] font-mono tracking-[0.22em] uppercase">Quadillar</span>
    </div>
  );
}

export default QuadillarWatermark;
