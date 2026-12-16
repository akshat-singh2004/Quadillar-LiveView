"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  QUADMAX_CONFIG_EVENT,
  readQuadmaxConfig,
  runQuadmaxHardwarePreflight,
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        setMounted(true);
      }
    };
    const onOpenEvent = () => {
      if (!mounted) {
        setMounted(true);
        window.setTimeout(() => {
          window.dispatchEvent(new Event("quadillar:open-palette"));
        }, 120);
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
  return <CommandPalette />;
}

export function LazyQuadmaxWidgets() {
  const [readyToMount, setReadyToMount] = useState(false);

  useEffect(() => {
    let active = true;

    const evaluate = async () => {
      const cfg = readQuadmaxConfig();
      if (!cfg.enabled) {
        if (active) setReadyToMount(false);
        return;
      }
      const report = await runQuadmaxHardwarePreflight();
      if (active) {
        setReadyToMount(Boolean(cfg.enabled && report.assistantEligible));
      }
    };

    void evaluate();
    const onChange = () => void evaluate();
    window.addEventListener(QUADMAX_CONFIG_EVENT, onChange);
    return () => {
      active = false;
      window.removeEventListener(QUADMAX_CONFIG_EVENT, onChange);
    };
  }, []);

  if (!readyToMount) return null;
  return <QuadmaxOperationsAssistant />;
}
