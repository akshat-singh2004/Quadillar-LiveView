"use client";

import React from "react";
import Link from "next/link";
import { RotateCcw, ArrowUpRight, FlaskConical } from "lucide-react";
import {
  isSandboxMode,
  PRODUCTION_PUBLIC_URL,
  resetSandboxLocalState,
} from "@/lib/sandbox/mode";
import { SANDBOX_PROJECT_META } from "@/lib/sandbox/referenceProject";

export function SandboxBanner() {
  if (!isSandboxMode()) return null;

  const handleReset = () => {
    resetSandboxLocalState();
    window.location.reload();
  };

  return (
    <div className="sticky top-0 z-50 border-b border-amber-500/30 bg-amber-950/90 backdrop-blur-md text-amber-100 px-3 sm:px-5 py-1.5 text-[11px] font-mono">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 shrink-0">
            <FlaskConical className="h-3 w-3" /> INTERACTIVE SANDBOX
          </span>
          <span className="truncate text-amber-100/90">
            {SANDBOX_PROJECT_META.name} • ₹{SANDBOX_PROJECT_META.contractValueCr} Cr • Client-Only Reference State
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/sandbox"
            className="rounded border border-amber-400/30 bg-amber-900/40 hover:bg-amber-900/80 px-2 py-0.5 text-amber-100 transition"
          >
            Hub
          </Link>
          <Link
            href="/manual"
            className="rounded border border-amber-400/30 bg-amber-900/40 hover:bg-amber-900/80 px-2 py-0.5 text-amber-100 transition"
          >
            Manual
          </Link>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 px-2 py-0.5 text-amber-100 cursor-pointer transition"
            title="Reset all local sandbox edits back to pristine reference project"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
          <a
            href={`${PRODUCTION_PUBLIC_URL}/login`}
            className="inline-flex items-center gap-0.5 rounded bg-zinc-100 hover:bg-white px-2 py-0.5 font-semibold text-zinc-950 transition"
          >
            Production OS <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

export default SandboxBanner;
