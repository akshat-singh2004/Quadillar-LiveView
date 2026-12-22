"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import {
  isSandboxMode,
  PRODUCTION_PUBLIC_URL,
  resetSandboxLocalState,
} from "@/lib/sandbox/mode";
import { SANDBOX_PROJECT_META } from "@/lib/sandbox/referenceProject";

export function SandboxBanner() {
  const pathname = usePathname();
  if (!isSandboxMode()) return null;
  if (pathname === "/sandbox") return null;

  const handleReset = () => {
    resetSandboxLocalState();
    window.location.reload();
  };

  return (
    <div className="ql-sandbox-bar border-b border-zinc-800/90 bg-zinc-950 text-zinc-300 px-3 sm:px-5 py-1.5 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-200 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Interactive Sandbox
          </span>
          <span className="truncate text-zinc-400 text-[11px]">
            {SANDBOX_PROJECT_META.name} ({SANDBOX_PROJECT_META.projectId}) — isolated local session
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-[11px]">
          <Link href="/sandbox" className="text-zinc-400 hover:text-white transition">
            Website
          </Link>
          <Link href="/sandbox/workspace" className="text-zinc-200 hover:text-white transition font-medium">
            Demo Hub
          </Link>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
          <a
            href={`${PRODUCTION_PUBLIC_URL}/login`}
            className="ql-sandbox-cta inline-flex items-center gap-0.5 rounded-md bg-zinc-100 hover:bg-white px-2.5 py-0.5 font-medium text-zinc-950 transition"
          >
            Production <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

export default SandboxBanner;
