"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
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

  // Also mount if user previously enabled or opened drawer
  useEffect(() => {
    const cfg = readQuadmaxConfig();
    if (cfg.enabled) setMounted(true);
  }, []);

  if (!mounted) return null;
  return <QuadmaxOperationsAssistant mode="overlay" />;
}
