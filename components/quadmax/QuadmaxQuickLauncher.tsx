"use client";

import React, { useEffect, useState } from "react";
import { Cpu, X } from "lucide-react";
import {
  DEFAULT_QUADMAX_CONFIG,
  QUADMAX_CONFIG_EVENT,
  QUADMAX_OPEN_EVENT,
  QuadmaxUserConfig,
  readQuadmaxConfig,
  runQuadmaxHardwarePreflight,
} from "@/lib/quadmax/hardwarePreflight";
import { QuadmaxAssistantSettingsPanel } from "@/components/settings/QuadmaxAssistantSettingsPanel";

export function QuadmaxQuickLauncher({ compact = false }: { compact?: boolean }) {
  const [config, setConfig] = useState<QuadmaxUserConfig>(DEFAULT_QUADMAX_CONFIG);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setConfig(readQuadmaxConfig());
    const onChange = () => setConfig(readQuadmaxConfig());
    window.addEventListener(QUADMAX_CONFIG_EVENT, onChange);
    return () => window.removeEventListener(QUADMAX_CONFIG_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const handleClick = async () => {
    const latest = readQuadmaxConfig();
    if (!latest.enabled) {
      setModalOpen(true);
      return;
    }
    const report = await runQuadmaxHardwarePreflight();
    if (!report.assistantEligible) {
      setModalOpen(true);
      return;
    }
    window.dispatchEvent(new CustomEvent(QUADMAX_OPEN_EVENT));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={
          config.enabled
            ? "Open Quadmax Assistant (Ctrl+J)"
            : "Configure Quadmax Assistant"
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border transition cursor-pointer shrink-0 ${
          config.enabled
            ? "border-zinc-700 bg-zinc-800/90 hover:bg-zinc-800 text-zinc-100"
            : "border-zinc-800/90 bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
        } ${compact ? "h-8 px-2.5 text-xs" : "px-3 py-1.5 text-xs"}`}
      >
        <Cpu className={`h-3.5 w-3.5 ${config.enabled ? "text-emerald-400" : "text-zinc-400"}`} />
        <span className={compact ? "hidden sm:inline font-medium" : "font-medium"}>
          {config.enabled ? "Quadmax" : compact ? "Quadmax" : "Quadmax Setup"}
        </span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 pt-12 sm:pt-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[82dvh] flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#09090B] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-zinc-800 bg-zinc-950">
              <div className="text-xs font-semibold text-zinc-100">
                Quadmax Assistant & Hardware Preflight
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
                aria-label="Close Quadmax Setup Modal"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <QuadmaxAssistantSettingsPanel
                compact
                onOpenAssistant={() => {
                  setModalOpen(false);
                  window.dispatchEvent(new CustomEvent(QUADMAX_CONFIG_EVENT));
                  window.dispatchEvent(new CustomEvent(QUADMAX_OPEN_EVENT));
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default QuadmaxQuickLauncher;
