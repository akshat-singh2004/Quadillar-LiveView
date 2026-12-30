"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ProjectLifecycleTimelapse } from "@/components/demo/ProjectLifecycleTimelapse";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { useActiveProject } from "@/context/ProjectContext";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import {
  QCT_HQ_ATTESTED_ELEMENTS,
  QCT_HQ_CANONICAL_IFC,
  type QctHqAttestedElement,
  type QctHqDiscipline,
  type QctHqElementId,
} from "@/lib/bim/qctHqTwinManifest";
import {
  mountQctHqThreeTwin,
  type QctHqTwinEngineHandle,
  type TwinThemeMode,
} from "@/lib/bim/qctHqThreeEngine";

interface InlineQuadmaxStream {
  loading: boolean;
  runId: string | null;
  text: string;
  error: string | null;
  feedbackSent: "accepted" | "edited" | null;
}

const DISCIPLINES: Array<{ id: QctHqDiscipline; label: string }> = [
  { id: "STRUCTURAL", label: "Structural RCC & Core" },
  { id: "ARCHITECTURE", label: "L5 Deck & Curtain Wall" },
  { id: "WING_3DCP", label: "R&D Wing (Conceptual 3DCP)" },
  { id: "SITE_PLANT", label: "Weighbridge WB-0608 & Cranes TC-01/TC-02" },
];

function detectAppTheme(): TwinThemeMode {
  if (typeof window === "undefined") return "light";
  const html = document.documentElement;
  const body = document.body;

  const dataTheme = (html.getAttribute("data-theme") || body.getAttribute("data-theme") || "").toLowerCase();
  if (dataTheme === "dark") return "dark";
  if (dataTheme === "light") return "light";

  if (html.classList.contains("dark") || body.classList.contains("dark")) return "dark";
  if (html.classList.contains("light") || body.classList.contains("light")) return "light";

  // Fallback: inspect computed page background luminance
  for (const node of [body, html]) {
    const bg = window.getComputedStyle(node).backgroundColor;
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    if (m) {
      const alpha = m[4] !== undefined ? Number(m[4]) : 1;
      if (alpha > 0.1) {
        const lum = Number(m[1]) * 0.299 + Number(m[2]) * 0.587 + Number(m[3]) * 0.114;
        return lum > 145 ? "light" : "dark";
      }
    }
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function statusStyle(status: QctHqAttestedElement["status"], isDark: boolean): string {
  switch (status) {
    case "OPEN_HOLD":
      return isDark
        ? "bg-red-500/15 text-red-300 border-red-500/40"
        : "bg-red-50 text-red-700 border-red-200";
    case "VARIANCE_ALERT":
      return isDark
        ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
        : "bg-amber-50 text-amber-800 border-amber-200";
    case "VERIFIED_CLOSED":
      return isDark
        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
        : "bg-emerald-50 text-emerald-700 border-emerald-200";
    default:
      return isDark
        ? "bg-sky-500/15 text-sky-300 border-sky-500/40"
        : "bg-sky-50 text-sky-700 border-sky-200";
  }
}

export default function DigitalTwinBimPage() {
  const { activeProject } = useActiveProject();
  const { askQuadmax } = useQuadmaxDrawer();
  const activeProjObj = activeProject as { id?: string; projectId?: string; name?: string } | null;
  const activeProjectId = activeProjObj?.id || activeProjObj?.projectId || "";
  const isCanonicalSandbox = isSandboxMode() || activeProjectId === "QCT-HQ-01";

  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqTwinEngineHandle | null>(null);

  const [theme, setTheme] = useState<TwinThemeMode>("light");
  const isDark = theme === "dark";

  const [selectedId, setSelectedId] = useState<QctHqElementId | null>("GRID-C3-GIRDER");
  const [hoveredId, setHoveredId] = useState<QctHqElementId | null>(null);
  const [xrayFacade, setXrayFacade] = useState(true);
  const [blockersOnly, setBlockersOnly] = useState(false);
  const [showTimelapse, setShowTimelapse] = useState(false);
  const [visibleDisciplines, setVisibleDisciplines] = useState<Record<QctHqDiscipline, boolean>>({
    STRUCTURAL: true,
    ARCHITECTURE: true,
    WING_3DCP: true,
    SITE_PLANT: true,
  });
  const [streamState, setStreamState] = useState<InlineQuadmaxStream>({
    loading: false,
    runId: null,
    text: "",
    error: null,
    feedbackSent: null,
  });

  const selectedElement = useMemo(
    () => QCT_HQ_ATTESTED_ELEMENTS.find((e) => e.id === selectedId) || null,
    [selectedId]
  );

  const hoveredElement = useMemo(
    () => QCT_HQ_ATTESTED_ELEMENTS.find((e) => e.id === hoveredId) || null,
    [hoveredId]
  );

  // Continuously sync with the application's light/dark theme
  useEffect(() => {
    const syncTheme = () => setTheme(detectAppTheme());
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", syncTheme);

    return () => {
      observer.disconnect();
      media.removeEventListener("change", syncTheme);
    };
  }, []);

  // Mount pure Three.js engine in canonical Sandbox / QCT-HQ-01 mode
  useEffect(() => {
    if (!isCanonicalSandbox || showTimelapse || !mountRef.current) return;
    const handle = mountQctHqThreeTwin(
      mountRef.current,
      {
        onSelect: (id) => {
          setSelectedId(id);
          setStreamState({
            loading: false,
            runId: null,
            text: "",
            error: null,
            feedbackSent: null,
          });
        },
        onHover: (id) => setHoveredId(id),
      },
      detectAppTheme()
    );
    engineRef.current = handle;

    // Focus element from ?focus=<ELEMENT_ID> deep-link if valid
    const urlFocus = new URLSearchParams(window.location.search).get("focus");
    if (urlFocus && QCT_HQ_ATTESTED_ELEMENTS.some((el) => el.id === urlFocus)) {
      const validId = urlFocus as QctHqElementId;
      setSelectedId(validId);
      handle.focusElement(validId);
    }

    // Listen for silent spatial-focus events emitted by the global Quadmax drawer
    const onSpatialFocus = (ev: Event) => {
      const detail = (ev as CustomEvent<{ focusIds?: string[] }>).detail;
      const match = (detail?.focusIds || []).find((id) =>
        QCT_HQ_ATTESTED_ELEMENTS.some((el) => el.id === id)
      ) as QctHqElementId | undefined;
      if (!match) return;
      setSelectedId(match);
      handle.focusElement(match);
    };
    window.addEventListener("quadmax:spatial-focus", onSpatialFocus);

    return () => {
      window.removeEventListener("quadmax:spatial-focus", onSpatialFocus);
      handle.dispose();
      engineRef.current = null;
    };
  }, [isCanonicalSandbox, showTimelapse]);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setSelectedHighlight(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setXrayFacade(xrayFacade);
  }, [xrayFacade]);

  useEffect(() => {
    engineRef.current?.setBlockersOnly(blockersOnly);
  }, [blockersOnly]);

  // Escape clears active selection drawer cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSelectAndFocus = useCallback((id: QctHqElementId) => {
    setSelectedId(id);
    setStreamState({
      loading: false,
      runId: null,
      text: "",
      error: null,
      feedbackSent: null,
    });
    engineRef.current?.focusElement(id);
  }, []);

  const handleTimelapseStageChange = useCallback(
    (stageIndex: number, focusElId: QctHqElementId | null) => {
      engineRef.current?.setConstructionStage(stageIndex);
      if (focusElId) {
        setSelectedId(focusElId);
        engineRef.current?.focusElement(focusElId);
      } else {
        setSelectedId(null);
        engineRef.current?.resetView();
      }
    },
    []
  );

  const handleToggleTimelapse = useCallback(() => {
    setShowTimelapse((prev) => {
      const next = !prev;
      if (!next) {
        engineRef.current?.setConstructionStage(null);
      } else {
        engineRef.current?.setConstructionStage(3);
      }
      return next;
    });
  }, []);

  const handleToggleDiscipline = useCallback((disc: QctHqDiscipline) => {
    setVisibleDisciplines((prev) => {
      const next = !prev[disc];
      engineRef.current?.setDisciplineVisible(disc, next);
      return { ...prev, [disc]: next };
    });
  }, []);

  const handleDownloadIfc = useCallback(async () => {
    const res = await fetch(QCT_HQ_CANONICAL_IFC.publicUrl);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = QCT_HQ_CANONICAL_IFC.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  // Backend specialist routing executes silently inside /api/v2/quadmax-chat
  const handleAskQuadmax = useCallback(async (el: QctHqAttestedElement) => {
    setStreamState({
      loading: true,
      runId: null,
      text: "",
      error: null,
      feedbackSent: null,
    });

    const contextSummary = [
      `QCT-HQ-01 (${QCT_HQ_CANONICAL_IFC.subtitle})`,
      `Selected Element: ${el.name} [${el.ifcClass} GlobalId=${el.ifcGlobalId}] at ${el.elevation}`,
      `L1 Spec: ${el.attestation.l1Spec}`,
      `L2 Field: ${el.attestation.l2Field}`,
      `L3 Commercial: ${el.attestation.l3Commercial}`,
      `L4 Legal: ${el.attestation.l4Legal}`,
    ].join(" | ");

    try {
      const res = await fetch("/api/v2/quadmax-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: el.specialistPrompt,
          projectId: QCT_HQ_CANONICAL_IFC.projectId,
          pathname: "/site/digital-twin",
          contextSummary,
        }),
      });
      if (!res.ok || !res.body) {
        setStreamState((s) => ({
          ...s,
          loading: false,
          error: `Quadmax unavailable (HTTP ${res.status}).`,
        }));
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const l of lines) {
          if (!l.startsWith("data:")) continue;
          const evt = JSON.parse(l.slice(5).trim());
          if (evt.meta?.runId) {
            setStreamState((s) => ({ ...s, runId: evt.meta.runId }));
          }
          if (evt.delta) {
            setStreamState((s) => ({ ...s, text: s.text + evt.delta }));
          }
          if (evt.done) {
            setStreamState((s) => ({
              ...s,
              loading: false,
              runId: evt.runId || s.runId,
            }));
          }
          if (evt.error) {
            setStreamState((s) => ({ ...s, loading: false, error: String(evt.error) }));
          }
        }
      }
      setStreamState((s) => ({ ...s, loading: false }));
    } catch (err) {
      setStreamState((s) => ({
        ...s,
        loading: false,
        error: err instanceof Error ? err.message : "Stream error",
      }));
    }
  }, []);

  const handleSubmitFeedback = useCallback(
    async (verdict: "accepted" | "edited") => {
      if (!streamState.runId) return;
      try {
        await fetch("/api/v2/swarm-telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            runId: streamState.runId,
            projectId: QCT_HQ_CANONICAL_IFC.projectId,
            verdict,
          }),
        });
        setStreamState((s) => ({ ...s, feedbackSent: verdict }));
      } catch {
        // Non-blocking
      }
    },
    [streamState.runId]
  );

  // Strict Production Zero-Ghost Gate (theme-aware)
  if (!isCanonicalSandbox) {
    return (
      <div
        className={`min-h-[calc(100vh-4rem)] p-8 flex items-center justify-center ${
          isDark ? "bg-zinc-950 text-zinc-100" : "bg-slate-50 text-zinc-900"
        }`}
      >
        <div
          className={`max-w-xl w-full rounded-xl border p-6 space-y-4 ${
            isDark ? "border-zinc-800 bg-zinc-900/70" : "border-zinc-200 bg-white shadow-sm"
          }`}
        >
          <div className={`text-xs uppercase tracking-widest ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
            Zero-Ghost Spatial Gate • Production Workspace
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            No Attested 3D BIM Asset Uploaded for {activeProjObj?.name || "Active Project"}
          </h1>
          <p className={`text-sm leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
            Production Digital Twin strictly enforces tenant isolation and never falls back to sample models.
            Upload a SHA-256 hashed <code className="font-mono">.ifc</code>,{" "}
            <code className="font-mono">.rvt</code>, or <code className="font-mono">.dwg</code> via the
            Direct-to-S3 Multipart Pipeline (up to 2,048 MB) to bind GlobalIds, NCR holds, and RA billing.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/console"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                isDark
                  ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                  : "bg-zinc-900 text-white hover:bg-zinc-800"
              }`}
            >
              Open Direct-to-S3 BIM Uploader
            </Link>
            <Link
              href="/quality/ncr"
              className={`px-4 py-2 rounded-lg border text-sm transition ${
                isDark
                  ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                  : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              View NCR Quality Liens
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-[calc(100vh-4rem)] flex flex-col transition-colors ${
        isDark ? "bg-[#0b0d10] text-zinc-100" : "bg-[#f8fafc] text-zinc-900"
      }`}
    >
      {/* Top Attestation & Provenance Strip */}
      <header
        className={`border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${
          isDark ? "border-zinc-800/80 bg-zinc-950/90" : "border-zinc-200 bg-white/95"
        }`}
      >
        <div className="space-y-0.5">
          <div className={`flex items-center gap-2 text-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
            <span className={`font-mono font-medium ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
              {QCT_HQ_CANONICAL_IFC.projectId}
            </span>
            <span>•</span>
            <span>{QCT_HQ_CANONICAL_IFC.schema}</span>
            <span>•</span>
            <span className="font-mono">SHA-256 {QCT_HQ_CANONICAL_IFC.sha256.slice(0, 12)}…</span>
          </div>
          <h1 className="text-base font-semibold tracking-tight">
            {QCT_HQ_CANONICAL_IFC.projectName} — {QCT_HQ_CANONICAL_IFC.subtitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTimelapse}
            className={`text-xs px-3 py-1.5 rounded-md border font-medium transition ${
              showTimelapse
                ? isDark
                  ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                  : "border-zinc-900 bg-zinc-900 text-white"
                : isDark
                  ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                  : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100"
            }`}
          >
            {showTimelapse ? "Exit Time-Lapse" : "Project Time-Lapse"}
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadIfc()}
            className={`text-xs px-3 py-1.5 rounded-md border transition ${
              isDark
                ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100"
            }`}
          >
            Download Canonical .IFC ({(QCT_HQ_CANONICAL_IFC.bytes / 1024).toFixed(1)} KB)
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.resetView()}
            className={`text-xs px-3 py-1.5 rounded-md border transition ${
              isDark
                ? "border-zinc-800 text-zinc-300 hover:bg-zinc-900"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            Reset Camera
          </button>
        </div>
      </header>

      {/* Main 3-Column Spatial Workspace or Full 540-Day Cinema Time-Lapse */}
      {showTimelapse ? (
        <div className="flex-1 p-4 sm:p-5">
          <ProjectLifecycleTimelapse
            theme={isDark ? "dark" : "light"}
            initialStage={3}
            autoPlay
          />
        </div>
      ) : (
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[270px_1fr_390px] min-h-[640px]">
        {/* Left Control & Attested Element Index */}
        <aside
          className={`border-r p-4 space-y-5 overflow-y-auto ${
            isDark ? "border-zinc-800/80 bg-zinc-950/75" : "border-zinc-200 bg-white/90"
          }`}
        >
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              Viewport Mode
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setXrayFacade((v) => !v)}
                className={`flex-1 text-xs py-1.5 px-2.5 rounded-md border transition ${
                  xrayFacade
                    ? isDark
                      ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                      : "border-zinc-900 bg-zinc-900 text-white"
                    : isDark
                      ? "border-zinc-800 bg-zinc-900/50 text-zinc-400"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600"
                }`}
              >
                X-Ray Shell
              </button>
              <button
                type="button"
                onClick={() => setBlockersOnly((v) => !v)}
                className={`flex-1 text-xs py-1.5 px-2.5 rounded-md border transition ${
                  blockersOnly
                    ? isDark
                      ? "border-red-500/60 bg-red-500/15 text-red-200"
                      : "border-red-300 bg-red-50 text-red-700"
                    : isDark
                      ? "border-zinc-800 bg-zinc-900/50 text-zinc-400"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600"
                }`}
              >
                Blockers Only
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              Attested Elements ({QCT_HQ_ATTESTED_ELEMENTS.length})
            </div>
            <div className="space-y-1.5">
              {QCT_HQ_ATTESTED_ELEMENTS.map((el) => {
                const active = el.id === selectedId;
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => handleSelectAndFocus(el.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition ${
                      active
                        ? isDark
                          ? "border-zinc-500 bg-zinc-900 text-zinc-100"
                          : "border-zinc-900 bg-zinc-100/90 text-zinc-900"
                        : isDark
                          ? "border-zinc-800/80 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                          : "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{el.shortLabel}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${statusStyle(
                          el.status,
                          isDark
                        )}`}
                      >
                        {el.financialBadge}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1 truncate">
                      {el.elevation} · {el.ifcClass}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              Discipline Layers
            </div>
            {DISCIPLINES.map((d) => (
              <label
                key={d.id}
                className={`flex items-center justify-between text-xs py-1 cursor-pointer ${
                  isDark ? "text-zinc-300" : "text-zinc-700"
                }`}
              >
                <span>{d.label}</span>
                <input
                  type="checkbox"
                  checked={visibleDisciplines[d.id]}
                  onChange={() => handleToggleDiscipline(d.id)}
                  className={isDark ? "accent-zinc-200" : "accent-zinc-900"}
                />
              </label>
            ))}
          </div>
        </aside>

        {/* Center 3D WebGL Canvas */}
        <main className={`relative min-h-[480px] ${isDark ? "bg-[#0b0d10]" : "bg-[#f8fafc]"}`}>
          <div ref={mountRef} className="w-full h-full min-h-[540px]" />

          {/* Hover HUD */}
          {hoveredElement && (
            <div
              className={`pointer-events-none absolute top-3 left-3 rounded-md border px-3 py-1.5 text-xs ${
                isDark
                  ? "border-zinc-700/80 bg-zinc-950/90 text-zinc-100"
                  : "border-zinc-200 bg-white/95 text-zinc-900 shadow-sm"
              }`}
            >
              <div className="font-medium">{hoveredElement.name}</div>
              <div className={`text-[11px] ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                {hoveredElement.ifcClass} · {hoveredElement.elevation} · {hoveredElement.financialBadge}
              </div>
            </div>
          )}

          {/* Ergonomic Floating Bottom Viewport Dock + Live Financial Telemetry */}
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-2 pointer-events-none">
            <div className="flex justify-center">
              <div
                className={`pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1 rounded-full border px-2 py-1.5 backdrop-blur-xl shadow-lg ${
                  isDark
                    ? "border-zinc-700/80 bg-zinc-950/90 text-zinc-200"
                    : "border-zinc-300 bg-white/95 text-zinc-800"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setXrayFacade((v) => !v)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                    xrayFacade
                      ? isDark
                        ? "bg-zinc-100 text-zinc-950"
                        : "bg-zinc-900 text-white"
                      : isDark
                        ? "hover:bg-zinc-800 text-zinc-300"
                        : "hover:bg-zinc-100 text-zinc-700"
                  }`}
                >
                  X-Ray Shell
                </button>
                <button
                  type="button"
                  onClick={() => setBlockersOnly((v) => !v)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                    blockersOnly
                      ? "bg-red-500 text-white"
                      : isDark
                        ? "hover:bg-zinc-800 text-zinc-300"
                        : "hover:bg-zinc-100 text-zinc-700"
                  }`}
                >
                  Blockers Only
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.resetView()}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                    isDark ? "hover:bg-zinc-800 text-zinc-300" : "hover:bg-zinc-100 text-zinc-700"
                  }`}
                >
                  Reset View
                </button>
                <button
                  type="button"
                  onClick={handleToggleTimelapse}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                    isDark
                      ? "bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                      : "bg-sky-50 hover:bg-sky-100 text-sky-800"
                  }`}
                >
                  4-Tower Cinema
                </button>
                {selectedElement && (
                  <button
                    type="button"
                    onClick={() =>
                      askQuadmax(
                        `Diagnose 3D element ${selectedElement.name} (${selectedElement.id}, ${selectedElement.ifcGlobalId}): explain its current ${selectedElement.status} status, financial badge (${selectedElement.financialBadge}), and exact steps to clear it.`
                      )
                    }
                    className="rounded-full bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer transition"
                  >
                    Ask QuadMax
                  </button>
                )}
              </div>
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[11px] backdrop-blur-md ${
                isDark
                  ? "border-zinc-800/80 bg-zinc-950/85 text-zinc-400"
                  : "border-zinc-200 bg-white/90 text-zinc-600 shadow-sm"
              }`}
            >
              <span>Stage: {QCT_HQ_CANONICAL_IFC.currentStage}</span>
              <span className={`font-mono ${isDark ? "text-zinc-300" : "text-zinc-800"}`}>
                RA-BILL-06: ₹3.42 Cr · Open NCR Liens: ₹2,45,000 · Cl.42 Recovery: ₹72,800
              </span>
            </div>
          </div>
        </main>

        {/* Right 5-Level Attestation & Quadmax Inspector */}
        <aside
          className={`border-l p-4 overflow-y-auto space-y-4 ${
            isDark ? "border-zinc-800/80 bg-zinc-950/90" : "border-zinc-200 bg-white/95"
          }`}
        >
          {!selectedElement ? (
            <div className="text-sm text-zinc-500 py-8 text-center">
              Click any structural member, NCR marker, weighbridge pad, or tower crane in the 3D twin to inspect
              its L0–L4 attested records.
            </div>
          ) : (
            <>
              <div className={`space-y-1.5 border-b pb-3 ${isDark ? "border-zinc-800/80" : "border-zinc-200"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded border ${statusStyle(
                      selectedElement.status,
                      isDark
                    )}`}
                  >
                    {selectedElement.status.replace("_", " ")}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {selectedElement.ifcClass}
                  </span>
                </div>
                <h2 className="text-sm font-semibold">{selectedElement.name}</h2>
                <div className={`text-[11px] flex flex-wrap gap-x-3 gap-y-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                  <span>{selectedElement.elevation}</span>
                  <span className="font-mono">GlobalId: {selectedElement.ifcGlobalId}</span>
                </div>
              </div>

              {/* 5-Level Attestation Stack */}
              <div className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                  5-Level System Attestation (L0 → L4)
                </div>
                {(
                  [
                    ["L0 • Asset Provenance", selectedElement.attestation.l0Asset],
                    ["L1 • Engineering Spec", selectedElement.attestation.l1Spec],
                    ["L2 • Field Quality & Sensors", selectedElement.attestation.l2Field],
                    ["L3 • Commercial & e-MB Parity", selectedElement.attestation.l3Commercial],
                    ["L4 • BSA-63 Legal Vault", selectedElement.attestation.l4Legal],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className={`rounded-lg border p-2.5 space-y-0.5 ${
                      isDark ? "border-zinc-800/80 bg-zinc-900/50" : "border-zinc-200 bg-slate-50/80"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</div>
                    <div className={`text-xs leading-relaxed ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                      {val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quiet Inline Quadmax Copilot Action */}
              <div className={`space-y-2 pt-2 border-t ${isDark ? "border-zinc-800/80" : "border-zinc-200"}`}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={streamState.loading}
                    onClick={() => void handleAskQuadmax(selectedElement)}
                    className={`flex-1 text-xs font-medium py-2 px-3 rounded-lg disabled:opacity-60 transition ${
                      isDark
                        ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                        : "bg-zinc-900 text-white hover:bg-zinc-800"
                    }`}
                  >
                    {streamState.loading ? "Analyzing with Quadmax…" : "Ask Quadmax"}
                  </button>
                  <Link
                    href={selectedElement.deepLinkHref}
                    className={`text-xs py-2 px-3 rounded-lg border transition ${
                      isDark
                        ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                        : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    {selectedElement.deepLinkLabel}
                  </Link>
                </div>

                {(streamState.text || streamState.error) && (
                  <div
                    className={`rounded-lg border p-3 space-y-2 ${
                      isDark ? "border-zinc-800 bg-zinc-900/70" : "border-zinc-200 bg-slate-50"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
                      Quadmax
                    </div>
                    {streamState.error ? (
                      <div className={`text-xs ${isDark ? "text-red-300" : "text-red-700"}`}>
                        {streamState.error}
                      </div>
                    ) : (
                      <div
                        className={`text-xs whitespace-pre-wrap leading-relaxed ${
                          isDark ? "text-zinc-200" : "text-zinc-800"
                        }`}
                      >
                        {streamState.text}
                      </div>
                    )}
                    {!streamState.loading && streamState.runId && !streamState.error && (
                      <div
                        className={`flex items-center justify-between pt-1.5 border-t text-[11px] ${
                          isDark ? "border-zinc-800/70" : "border-zinc-200"
                        }`}
                      >
                        <span className="text-zinc-500">Helpful?</span>
                        {streamState.feedbackSent ? (
                          <span className={isDark ? "text-emerald-400" : "text-emerald-700"}>
                            Noted
                          </span>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSubmitFeedback("accepted")}
                              className={`px-2 py-0.5 rounded border ${
                                isDark
                                  ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                                  : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                              }`}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSubmitFeedback("edited")}
                              className={`px-2 py-0.5 rounded border ${
                                isDark
                                  ? "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
                                  : "border-zinc-300 text-zinc-500 hover:bg-zinc-100"
                              }`}
                            >
                              Refine
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      )}
    </div>
  );
}
