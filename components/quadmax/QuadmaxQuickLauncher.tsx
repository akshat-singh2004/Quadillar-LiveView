"use client";

import React from "react";
import { Cpu, Sparkles } from "lucide-react";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";

export function QuadmaxQuickLauncher({ compact = false }: { compact?: boolean }) {
  const { open, toggleOpen, entitlement } = useQuadmaxDrawer();
  const isAutopilot = entitlement.tier === "autopilot";

  return (
    <button
      type="button"
      onClick={toggleOpen}
      title={
        open
          ? "Collapse QuadMax Drawer (Ctrl+J)"
          : `Open ${entitlement.tierLabel} Drawer (Ctrl+J)`
      }
      aria-expanded={open}
      className={`inline-flex items-center gap-1.5 rounded-lg border transition cursor-pointer shrink-0 ${
        open
          ? "border-sky-500/45 bg-sky-500/15 text-white"
          : "border-zinc-800/90 bg-zinc-900/80 hover:bg-zinc-800 text-zinc-200 hover:text-white"
      } ${compact ? "h-8 px-2.5 text-xs" : "px-3 py-1.5 text-xs"}`}
    >
      {isAutopilot ? (
        <Sparkles
          className={`h-3.5 w-3.5 ${open ? "text-emerald-300" : "text-emerald-400"}`}
        />
      ) : (
        <Cpu className={`h-3.5 w-3.5 ${open ? "text-sky-300" : "text-sky-400"}`} />
      )}
      <span className={compact ? "hidden sm:inline font-medium" : "font-medium"}>
        QuadMax
      </span>
      {!compact && (
        <span className="hidden md:inline rounded bg-zinc-950/90 border border-zinc-800 px-1 py-0.5 text-[10px] font-mono text-zinc-400">
          {isAutopilot ? "AUTO" : "CORE"}
        </span>
      )}
    </button>
  );
}

export default QuadmaxQuickLauncher;
