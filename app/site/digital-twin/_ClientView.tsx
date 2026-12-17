"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { useActiveProject } from "@/context/ProjectContext";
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
} from "@/lib/bim/qctHqThreeEngine";

interface SwarmHealthSnapshot {
  totalRuns: number;
  avgTtftMs: number;
  groundedCitationRatePct: number;
}

interface InlineSpecialistStream {
  loading: boolean;
  runId: string | null;
  agentName: string | null;
  model: string | null;
  ttftMs: number | null;
  text: string;
  error: string | null;
  feedbackSent: "accepted" | "edited" | null;
}

const DISCIPLINES: Array<{ id: QctHqDiscipline; label: string }> = [
  { id: "STRUCTURAL", label: "Structural RCC & Core" },
  { id: "ARCHITECTURE", label: "L5 Deck & Curtain Wall" },
  { id: "WING_3DCP", label: "3DCP R&D Wing" },
  { id: "SITE_PLANT", label: "Weighbridge & Crane TC-01" },
];

function statusStyle(status: QctHqAttestedElement["status"]): string {
  switch (status) {
    case "OPEN_HOLD":
      return "bg-red-500/15 text-red-300 border-red-500/40";
    case "VARIANCE_ALERT":
      return "bg-amber-500/15 text-amber-300 border-amber-500/40";
    case "VERIFIED_CLOSED":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
    default:
      return "bg-sky-500/15 text-sky-300 border-sky-500/40";
  }
}

export default function DigitalTwinBimPage() {
  const { activeProject } = useActiveProject();
  const activeProjObj = activeProject as { id?: string; projectId?: string; name?: string } | null;
  const activeProjectId = activeProjObj?.id || activeProjObj?.projectId || "";
  const isCanonicalSandbox = isSandboxMode() || activeProjectId === "QCT-HQ-01";

  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqTwinEngineHandle | null>(null);

  const [selectedId, setSelectedId] = useState<QctHqElementId | null>("GRID-C3-GIRDER");
  const [hoveredId, setHoveredId] = useState<QctHqElementId | null>(null);
  const [xrayFacade, setXrayFacade] = useState(true);
  const [blockersOnly, setBlockersOnly] = useState(false);
  const [visibleDisciplines, setVisibleDisciplines] = useState<Record<QctHqDiscipline, boolean>>({
    STRUCTURAL: true,
    ARCHITECTURE: true,
    WING_3DCP: true,
    SITE_PLANT: true,
  });
  const [swarmHealth, setSwarmHealth] = useState<SwarmHealthSnapshot | null>(null);
  const [streamState, setStreamState] = useState<InlineSpecialistStream>({
    loading: false,
    runId: null,
    agentName: null,
    model: null,
    ttftMs: null,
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

  // Mount pure Three.js engine in canonical Sandbox / QCT-HQ-01 mode
  useEffect(() => {
    if (!isCanonicalSandbox || !mountRef.current) return;
    const handle = mountQctHqThreeTwin(mountRef.current, {
      onSelect: (id) => {
        setSelectedId(id);
        setStreamState({
          loading: false,
          runId: null,
          agentName: null,
          model: null,
          ttftMs: null,
          text: "",
          error: null,
          feedbackSent: null,
        });
      },
      onHover: (id) => setHoveredId(id),
    });
    engineRef.current = handle;
    return () => {
      handle.dispose();
      engineRef.current = null;
    };
  }, [isCanonicalSandbox]);

  useEffect(() => {
    engineRef.current?.setSelectedHighlight(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setXrayFacade(xrayFacade);
  }, [xrayFacade]);

  useEffect(() => {
    engineRef.current?.setBlockersOnly(blockersOnly);
  }, [blockersOnly]);

  // Escape key clears active selection drawer cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Load lightweight swarm telemetry health pill
  const refreshSwarmHealth = useCallback(async () => {
    if (!isCanonicalSandbox) return;
    try {
      const res = await fetch("/api/v2/swarm-telemetry?projectId=QCT-HQ-01", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok) {
        setSwarmHealth({
          totalRuns: Number(data.totalRuns) || 0,
          avgTtftMs: Number(data.avgTtftMs) || 0,
          groundedCitationRatePct: Number(data.groundedCitationRatePct) || 100,
        });
      }
    } catch {
      // Quiet fail — telemetry pill is auxiliary
    }
  }, [isCanonicalSandbox]);

  useEffect(() => {
    void refreshSwarmHealth();
  }, [refreshSwarmHealth]);

  const handleSelectAndFocus = useCallback((id: QctHqElementId) => {
    setSelectedId(id);
    setStreamState({
      loading: false,
      runId: null,
      agentName: null,
      model: null,
      ttftMs: null,
      text: "",
      error: null,
      feedbackSent: null,
    });
    engineRef.current?.focusElement(id);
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

  const handleAskSpecialist = useCallback(
    async (el: QctHqAttestedElement) => {
      setStreamState({
        loading: true,
        runId: null,
        agentName: el.governingAgentName,
        model: null,
        ttftMs: null,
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
            error: `Specialist unavailable (HTTP ${res.status}).`,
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
            if (evt.meta) {
              setStreamState((s) => ({
                ...s,
                runId: evt.meta.runId || s.runId,
                agentName: evt.meta.agentName || s.agentName,
                model: evt.model || s.model,
              }));
            }
            if (evt.delta) {
              setStreamState((s) => ({ ...s, text: s.text + evt.delta }));
            }
            if (evt.done) {
              setStreamState((s) => ({
                ...s,
                loading: false,
                runId: evt.runId || s.runId,
                model: evt.model || s.model,
                ttftMs: evt.ttftMs ?? s.ttftMs,
              }));
            }
            if (evt.error) {
              setStreamState((s) => ({ ...s, loading: false, error: String(evt.error) }));
            }
          }
        }
        setStreamState((s) => ({ ...s, loading: false }));
        void refreshSwarmHealth();
      } catch (err) {
        setStreamState((s) => ({
          ...s,
          loading: false,
          error: err instanceof Error ? err.message : "Stream error",
        }));
      }
    },
    [refreshSwarmHealth]
  );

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
        void refreshSwarmHealth();
      } catch {
        // Non-blocking
      }
    },
    [streamState.runId, refreshSwarmHealth]
  );

  // Strict Production Zero-Ghost Gate: never render QCT-HQ-01 demo data on real tenant projects
  if (!isCanonicalSandbox) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-zinc-950 text-zinc-100 p-8 flex items-center justify-center">
        <div className="max-w-xl w-full rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
          <div className="text-xs uppercase tracking-widest text-zinc-400">
            Zero-Ghost Spatial Gate • Production Workspace
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            No Attested 3D BIM Asset Uploaded for {activeProjObj?.name || "Active Project"}
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Production Digital Twin strictly enforces tenant isolation and never falls back to sample models.
            Upload a SHA-256 hashed <code className="text-zinc-200">.ifc</code>,{" "}
            <code className="text-zinc-200">.rvt</code>, or <code className="text-zinc-200">.dwg</code> via
            the Direct-to-S3 Multipart Pipeline (up to 2,048 MB) to bind GlobalIds, NCR holds, and RA billing.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/console"
              className="px-4 py-2 rounded-lg bg-zinc-100 text-zinc-950 text-sm font-medium hover:bg-white transition"
            >
              Open Direct-to-S3 BIM Uploader
            </Link>
            <Link
              href="/quality/ncr"
              className="px-4 py-2 rounded-lg border border-zinc-700 text-zinc-200 text-sm hover:bg-zinc-800 transition"
            >
              View NCR Quality Liens
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#0b0d10] text-zinc-100 flex flex-col">
      {/* Top Attestation & Provenance Strip */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-mono text-zinc-200">{QCT_HQ_CANONICAL_IFC.projectId}</span>
            <span>•</span>
            <span>{QCT_HQ_CANONICAL_IFC.schema}</span>
            <span>•</span>
            <span className="font-mono">SHA-256 {QCT_HQ_CANONICAL_IFC.sha256.slice(0, 12)}…</span>
          </div>
          <h1 className="text-base font-semibold tracking-tight text-zinc-100">
            {QCT_HQ_CANONICAL_IFC.projectName} — {QCT_HQ_CANONICAL_IFC.subtitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {swarmHealth && (
            <span className="text-xs font-mono px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300">
              Swarm: {swarmHealth.totalRuns} runs · {swarmHealth.avgTtftMs || "—"}ms avg ·{" "}
              {swarmHealth.groundedCitationRatePct}% grounded
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleDownloadIfc()}
            className="text-xs px-3 py-1.5 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 transition"
          >
            Download Canonical .IFC ({(QCT_HQ_CANONICAL_IFC.bytes / 1024).toFixed(1)} KB)
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.resetView()}
            className="text-xs px-3 py-1.5 rounded-md border border-zinc-800 text-zinc-300 hover:bg-zinc-900 transition"
          >
            Reset Camera
          </button>
        </div>
      </header>

      {/* Main 3-Column Ergonomic Spatial Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[270px_1fr_390px] min-h-[640px]">
        {/* Left Control & Attested Element Index */}
        <aside className="border-r border-zinc-800/80 bg-zinc-950/75 p-4 space-y-5 overflow-y-auto">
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
                    ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                    : "border-zinc-800 bg-zinc-900/50 text-zinc-400"
                }`}
              >
                X-Ray Shell
              </button>
              <button
                type="button"
                onClick={() => setBlockersOnly((v) => !v)}
                className={`flex-1 text-xs py-1.5 px-2.5 rounded-md border transition ${
                  blockersOnly
                    ? "border-red-500/60 bg-red-500/15 text-red-200"
                    : "border-zinc-800 bg-zinc-900/50 text-zinc-400"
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
                        ? "border-zinc-500 bg-zinc-900 text-zinc-100"
                        : "border-zinc-800/80 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{el.shortLabel}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${statusStyle(el.status)}`}>
                        {el.financialBadge}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-1 truncate">
                      {el.governingAgentName}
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
                className="flex items-center justify-between text-xs text-zinc-300 py-1 cursor-pointer"
              >
                <span>{d.label}</span>
                <input
                  type="checkbox"
                  checked={visibleDisciplines[d.id]}
                  onChange={() => handleToggleDiscipline(d.id)}
                  className="accent-zinc-200"
                />
              </label>
            ))}
          </div>
        </aside>

        {/* Center 3D WebGL Canvas */}
        <main className="relative bg-[#0b0d10] min-h-[480px]">
          <div ref={mountRef} className="w-full h-full min-h-[540px]" />

          {/* Hover HUD */}
          {hoveredElement && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-zinc-700/80 bg-zinc-950/90 px-3 py-1.5 text-xs">
              <div className="font-medium text-zinc-100">{hoveredElement.name}</div>
              <div className="text-[11px] text-zinc-400">
                {hoveredElement.ifcClass} · {hoveredElement.elevation} · {hoveredElement.financialBadge}
              </div>
            </div>
          )}

          {/* Bottom Summary Metrics Bar */}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/85 px-3.5 py-2 text-[11px] text-zinc-400">
            <span>Stage: {QCT_HQ_CANONICAL_IFC.currentStage}</span>
            <span className="font-mono text-zinc-300">
              RA-BILL-06: ₹3.42 Cr · Open NCR Liens: ₹2,45,000 · Cl.42 Recovery: ₹72,800
            </span>
          </div>
        </main>

        {/* Right 5-Level Attestation & Governing Swarm Specialist Inspector */}
        <aside className="border-l border-zinc-800/80 bg-zinc-950/90 p-4 overflow-y-auto space-y-4">
          {!selectedElement ? (
            <div className="text-sm text-zinc-400 py-8 text-center">
              Click any structural member, NCR marker, weighbridge pad, or tower crane in the 3D twin to inspect
              its L0–L4 attested records.
            </div>
          ) : (
            <>
              <div className="space-y-1.5 border-b border-zinc-800/80 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${statusStyle(selectedElement.status)}`}>
                    {selectedElement.status.replace("_", " ")}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {selectedElement.ifcClass}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-zinc-100">{selectedElement.name}</h2>
                <div className="text-[11px] text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>{selectedElement.elevation}</span>
                  <span className="font-mono">GlobalId: {selectedElement.ifcGlobalId}</span>
                </div>
                <div className="text-[11px] text-zinc-300 pt-1">
                  Governing Specialist:{" "}
                  <span className="font-medium text-zinc-100">{selectedElement.governingAgentName}</span>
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
                    className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5 space-y-0.5"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</div>
                    <div className="text-xs text-zinc-200 leading-relaxed">{val}</div>
                  </div>
                ))}
              </div>

              {/* Inline Specialist Invocation + Human Acceptance Telemetry */}
              <div className="space-y-2 pt-1 border-t border-zinc-800/80">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={streamState.loading}
                    onClick={() => void handleAskSpecialist(selectedElement)}
                    className="flex-1 text-xs font-medium py-2 px-3 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white disabled:opacity-60 transition"
                  >
                    {streamState.loading
                      ? `Streaming ${selectedElement.governingAgentName}…`
                      : `Ask ${selectedElement.governingAgentName}`}
                  </button>
                  <Link
                    href={selectedElement.deepLinkHref}
                    className="text-xs py-2 px-3 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 transition"
                  >
                    {selectedElement.deepLinkLabel}
                  </Link>
                </div>

                {(streamState.text || streamState.error) && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                      <span>{streamState.agentName || selectedElement.governingAgentName}</span>
                      <span>
                        {streamState.model ? `${streamState.model}` : "streaming"}
                        {streamState.ttftMs ? ` · ${streamState.ttftMs}ms` : ""}
                      </span>
                    </div>
                    {streamState.error ? (
                      <div className="text-xs text-red-300">{streamState.error}</div>
                    ) : (
                      <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                        {streamState.text}
                      </div>
                    )}
                    {!streamState.loading && streamState.runId && !streamState.error && (
                      <div className="flex items-center justify-between pt-1 border-t border-zinc-800/70 text-[11px]">
                        <span className="text-zinc-500">Telemetry check:</span>
                        {streamState.feedbackSent ? (
                          <span className="text-emerald-400 font-mono">
                            Logged ({streamState.feedbackSent})
                          </span>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSubmitFeedback("accepted")}
                              className="px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSubmitFeedback("edited")}
                              className="px-2 py-0.5 rounded border border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
                            >
                              Flag Edit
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
    </div>
  );
}
