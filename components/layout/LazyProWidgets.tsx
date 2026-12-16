"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  QUADMAX_CONFIG_EVENT,
  QUADMAX_OPEN_EVENT,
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
  const [readyToMount, setReadyToMount] = useState(false);
  const [openOnMount, setOpenOnMount] = useState(false);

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

    const onOpenReq = () => {
      setOpenOnMount(true);
      void evaluate();
    };

    void evaluate();
    const onChange = () => void evaluate();
    window.addEventListener(QUADMAX_CONFIG_EVENT, onChange);
    window.addEventListener(QUADMAX_OPEN_EVENT, onOpenReq);
    return () => {
      active = false;
      window.removeEventListener(QUADMAX_CONFIG_EVENT, onChange);
      window.removeEventListener(QUADMAX_OPEN_EVENT, onOpenReq);
    };
  }, []);

  if (!readyToMount) return null;
  return <QuadmaxOperationsAssistant initialOpen={openOnMount} />;
}
