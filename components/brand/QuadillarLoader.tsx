"use client";

import React from "react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";

export function QuadillarLoader({
  label = "Loading Quadillar LiveView…",
  sublabel,
  fullscreen = false,
  size = 68,
  theme = "dark",
}: {
  label?: string;
  sublabel?: string;
  fullscreen?: boolean;
  size?: number;
  theme?: "dark" | "light";
}) {
  const isLight = theme === "light";
  return (
    <div
      className={`flex flex-col items-center justify-center gap-4 select-none ${
        fullscreen ? "min-h-[100dvh]" : "min-h-[55vh]"
      } ${isLight ? "bg-[#F5F5F7] text-[#1D1D1F]" : "bg-[#09090B] text-zinc-100"}`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center">
        <div
          className={`absolute inset-0 rounded-full blur-2xl ${
            isLight ? "bg-black/[0.06]" : "bg-sky-500/15"
          }`}
        />
        <QuadillarLogo
          size={size}
          mode="loader"
          strokeWidth={2.1}
          className={isLight ? "text-[#1D1D1F] relative" : "text-white relative"}
        />
      </div>
      <div className="text-center space-y-1">
        <div
          className={`text-xs font-mono tracking-wider uppercase ${
            isLight ? "text-black/70" : "text-zinc-300"
          }`}
        >
          {label}
        </div>
        {sublabel && (
          <div className={`text-[11px] ${isLight ? "text-black/45" : "text-zinc-500"}`}>
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
}

export default QuadillarLoader;
