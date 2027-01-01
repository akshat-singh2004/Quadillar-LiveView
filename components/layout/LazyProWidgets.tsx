"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Sparkles } from "lucide-react";
import {
  QUADMAX_OPEN_EVENT,
  readQuadmaxConfig,
} from "@/lib/quadmax/hardwarePreflight";

const QuadmaxOperationsAssistant = dynamic(
  () => import("@/components/quadmax/QuadmaxOperationsAssistant"),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/components/layout/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);

export function LazyCommandPalette() {
  const [mounted, setMounted] = useState(false);
  const [openOnMount, setOpenOnMount] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (!mounted) {
          e.preventDefault();
          setOpenOnMount(true);
          setMounted(true);
        }
      }
    };
    const onOpenEvent = () => {
      if (!mounted) {
        setOpenOnMount(true);
        setMounted(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("quadillar:open-palette", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("quadillar:open-palette", onOpenEvent);
    };
  }, [mounted]);

  if (!mounted) return null;
  return <CommandPalette initialOpen={openOnMount} />;
}

export function LazyQuadmaxWidgets() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const onOpenReq = () => setMounted(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "j") {
        setMounted(true);
      }
    };
    window.addEventListener(QUADMAX_OPEN_EVENT, onOpenReq);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(QUADMAX_OPEN_EVENT, onOpenReq);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    const cfg = readQuadmaxConfig();
    if (cfg.enabled) setMounted(true);
  }, []);

  const handleLaunchPreview = () => {
    setMounted(true);
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent(QUADMAX_OPEN_EVENT, {
          detail: {
            prompt:
              "Summarize live QCT-HQ-01 escrow holds, Floor 5 NCRs, and RA Bill #06 release readiness.",
          },
        })
      );
    }, 120);
  };

  if (!mounted) {
    return (
      <div className="fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={handleLaunchPreview}
          data-quadmax-demo-launcher="true"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-zinc-700/90 bg-zinc-950/95 px-4 py-2 text-[13px] font-medium text-zinc-100 shadow-2xl backdrop-blur-md hover:border-zinc-500 hover:bg-zinc-900 transition cursor-pointer"
        >
          <Sparkles className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Ask Quadmax AI</span>
        </button>
      </div>
    );
  }

  return <QuadmaxOperationsAssistant mode="overlay" />;
}
