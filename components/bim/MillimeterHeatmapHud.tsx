"use client";

import React from "react";

export default function MillimeterHeatmapHud() {
  return (
    <div className="bg-slate-950/85 backdrop-blur-md border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-300 shadow-lg max-w-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-cyan-400 tracking-wide">SPATIAL DEVIATION HUD</span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">0 SCANS</span>
      </div>
      <p className="text-[11px] text-slate-400 mt-1">
        Clean baseline active. Upload a scale-model IFC/GLB or dispatch a Bit 5 MapAnything 3D scan to populate millimeter deviations.
      </p>
    </div>
  );
}
