"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Sparkles } from "lucide-react";

const QuadmaxKernelFloatingWidget = dynamic(
  () => import("@/components/QuadmaxKernelFloatingWidget"),
  { ssr: false }
);
const QuadmaxAutonomousOperator = dynamic(
  () => import("@/components/QuadmaxAutonomousOperator"),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/components/layout/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);

export function LazyCommandPalette() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        setMounted(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!mounted) return null;
  return <CommandPalette />;
}

export function LazyQuadmaxWidgets() {
  const [activated, setActivated] = useState(false);

  if (!activated) {
    return (
      <button
        type="button"
        onClick={() => setActivated(true)}
        className="fixed bottom-20 right-4 lg:bottom-5 lg:right-5 z-40 inline-flex items-center gap-2 rounded-full border border-zinc-700/80 bg-zinc-900/95 px-3.5 py-2 text-xs font-mono text-zinc-200 shadow-lg backdrop-blur hover:border-zinc-500 hover:bg-zinc-800 transition cursor-pointer"
        title="Load Quadmax AI Kernel"
      >
        <Sparkles className="h-3.5 w-3.5 text-sky-400" />
        <span>Quadmax AI</span>
      </button>
    );
  }

  return (
    <>
      <QuadmaxAutonomousOperator />
      <QuadmaxKernelFloatingWidget />
    </>
  );
}
