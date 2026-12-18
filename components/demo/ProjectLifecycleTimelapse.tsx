"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Sparkles,
  Watch,
} from "lucide-react";
import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";
import {
  mountQctHqCinemaEngine,
  type CinemaThemeMode,
  type QctHqCinemaEngineHandle,
} from "@/lib/bim/qctHqCinemaEngine";
import {
  CINEMA_CHAPTERS,
  getTimelineStamp,
  type DeviceFrameMode,
} from "@/lib/demo/cinemaTimelineData";
import { getActiveStoryBeat } from "@/lib/demo/cinemaStoryBeats";
import { StakeholderDeviceStage } from "@/components/demo/StakeholderDeviceStage";

interface ProjectLifecycleTimelapseProps {
  theme?: "auto" | "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  autoPlay?: boolean;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

const BASE_LOOP_DURATION_SEC = 62;

function detectCurrentAppTheme(): CinemaThemeMode {
  if (typeof window === "undefined") return "light";
  const html = document.documentElement;
  const body = document.body;
  const dataTheme = (html.getAttribute("data-theme") || body.getAttribute("data-theme") || "").toLowerCase();
  if (dataTheme === "light") return "light";
  if (dataTheme === "dark") return "dark";
  if (html.classList.contains("light") || body.classList.contains("light")) return "light";
  if (html.classList.contains("dark") || body.classList.contains("dark")) return "dark";

  for (const node of [body, html]) {
    const bg = window.getComputedStyle(node).backgroundColor;
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    if (m) {
      const alpha = m[4] !== undefined ? Number(m[4]) : 1;
      if (alpha > 0.1) {
        const lum = Number(m[1]) * 0.299 + Number(m[2]) * 0.587 + Number(m[3]) * 0.114;
        return lum > 140 ? "light" : "dark";
      }
    }
  }
  return "light";
}

function dialogueBadgeClass(tone: "info" | "warn" | "hold" | "ok", isLight: boolean): string {
  switch (tone) {
    case "hold":
      return isLight
        ? "bg-red-50 text-red-700 border-red-200"
        : "bg-red-500/20 text-red-300 border-red-500/40";
    case "warn":
      return isLight
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-amber-500/20 text-amber-300 border-amber-500/40";
    case "ok":
      return isLight
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
    default:
      return isLight
        ? "bg-sky-50 text-sky-700 border-sky-200"
        : "bg-sky-500/20 text-sky-300 border-sky-500/40";
  }
}

export function ProjectLifecycleTimelapse({
  theme = "auto",
  compact = false,
  initialStage = 0,
  autoPlay = true,
  onStageChange,
}: ProjectLifecycleTimelapseProps) {
  const initialChapter = CINEMA_CHAPTERS[initialStage] || CINEMA_CHAPTERS[0];

  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqCinemaEngineHandle | null>(null);
  const lastChapterRef = useRef<number>(initialChapter.index);

  const [resolvedTheme, setResolvedTheme] = useState<CinemaThemeMode>(
    theme === "dark" ? "dark" : "light"
  );
  const isLight = resolvedTheme === "light";

  const [progress, setProgress] = useState<number>(initialStage === 0 ? 0.01 : initialChapter.tFocus);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [deviceMode, setDeviceMode] = useState<DeviceFrameMode>("AUTO");
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  const stamp = useMemo(() => getTimelineStamp(progress), [progress]);
  const chapter = stamp.chapter;
  const beat = useMemo(() => getActiveStoryBeat(progress), [progress]);

  // Sync automatically with the page's Light / Dark theme when theme="auto"
  useEffect(() => {
    if (theme !== "auto") {
      setResolvedTheme(theme);
      return;
    }
    const sync = () => setResolvedTheme(detectCurrentAppTheme());
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    obs.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    return () => obs.disconnect();
  }, [theme]);

  // Sync native Fullscreen API exit
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!fullscreen) {
      setFullscreen(true);
      try {
        if (sectionRef.current?.requestFullscreen) {
          await sectionRef.current.requestFullscreen();
        }
      } catch {
        // Fallback to fixed overlay cleanly
      }
    } else {
      setFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
    }
  }, [fullscreen]);

  // Mount 60fps Three.js Cinema Engine
  useEffect(() => {
    if (!mountRef.current) return;
    const startTheme = theme === "auto" ? detectCurrentAppTheme() : theme;
    const handle = mountQctHqCinemaEngine(
      mountRef.current,
      startTheme,
      () => setAutoCamera(false)
    );
    handle.setProgress(progress);
    engineRef.current = handle;
    return () => {
      handle.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    engineRef.current?.setProgress(progress);
    if (chapter.index !== lastChapterRef.current) {
      lastChapterRef.current = chapter.index;
      onStageChange?.(chapter.index, chapter.focusElementId);
    }
  }, [progress, chapter.index, chapter.focusElementId, onStageChange]);

  // Smooth 60fps auto-playback loop (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (!document.hidden) {
        setProgress((prev) => {
          const next = prev + (dtSec * speed) / BASE_LOOP_DURATION_SEC;
          if (next >= 1) {
            setPlaying(false);
            return 1;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed]);

  const jumpToChapter = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(CINEMA_CHAPTERS.length - 1, idx));
    const target = CINEMA_CHAPTERS[clamped];
    setProgress(target.tFocus);
    engineRef.current?.setAutoCamera(true);
    setAutoCamera(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setProgress((prev) => (prev >= 0.995 ? 0 : prev));
    setPlaying((p) => !p);
  }, []);

  // Keyboard shortcuts (Escape always exits fullscreen cleanly)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && fullscreen) {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (!fullscreen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === " ") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        jumpToChapter(chapter.index - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        jumpToChapter(chapter.index + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen, toggleFullscreen, handleTogglePlay, jumpToChapter, chapter.index]);

  const wrapperCls = fullscreen
    ? `fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex flex-col justify-between gap-3 ${
        isLight ? "bg-[#f8fafc] text-zinc-900" : "bg-[#0d1016] text-zinc-100"
      }`
    : `w-full rounded-2xl border transition-colors ${
        isLight
          ? "border-zinc-200 bg-white text-zinc-900 shadow-sm"
          : "border-zinc-800 bg-zinc-950/90 text-zinc-100"
      } ${compact ? "p-3 sm:p-4 space-y-3" : "p-4 sm:p-5 space-y-3.5"}`;

  const stageHeight = fullscreen
    ? "h-[52dvh] min-h-[340px] max-h-[600px]"
    : compact
      ? "h-[360px] sm:h-[410px]"
      : "h-[380px] sm:h-[450px]";

  return (
    <section ref={sectionRef} className={wrapperCls}>
      {/* ZONE 1: Single Clean Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight">
            <Sparkles className="h-4 w-4 text-sky-600 shrink-0" />
            <span>QCT-HQ-01 Live Project Story</span>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] sm:text-[11px] font-mono ${
              isLight
                ? "border-zinc-200 bg-slate-50 text-zinc-700"
                : "border-zinc-800 bg-zinc-900 text-zinc-300"
            }`}
          >
            Day {String(stamp.day).padStart(3, "0")}/540 • Month {stamp.month} ({stamp.dateLabel}) • {stamp.rlLabel} •{" "}
            <strong className="text-sky-600">{stamp.physicalPct}%</strong>
          </span>
        </div>

        {/* Simple Video Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index - 1)}
            disabled={chapter.index === 0}
            aria-label="Previous stage"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition ${
              isLight
                ? "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold cursor-pointer transition ${
              isLight
                ? "bg-zinc-900 text-white hover:bg-zinc-800"
                : "bg-white text-zinc-950 hover:bg-zinc-200"
            }`}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause" : progress >= 0.995 ? "Replay" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index + 1)}
            disabled={chapter.index === CINEMA_CHAPTERS.length - 1}
            aria-label="Next stage"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition ${
              isLight
                ? "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div
            className={`inline-flex rounded-lg border p-0.5 text-[10px] font-mono ${
              isLight ? "border-zinc-200 bg-slate-50" : "border-zinc-800 bg-zinc-900"
            }`}
          >
            {([0.5, 1, 2] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`px-1.5 py-1 rounded cursor-pointer transition ${
                  speed === s
                    ? isLight
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-100 text-zinc-950"
                    : "text-zinc-500"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className={`h-8 px-2.5 rounded-lg border inline-flex items-center gap-1 text-[11px] font-mono cursor-pointer transition ${
              isLight
                ? "border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      {/* ZONE 2: Balanced Side-by-Side Stage (Left: Light 3D Building + Story Dialogue | Right: Authentic Device Twin Screens) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.32fr_0.96fr] gap-3.5 items-stretch">
        {/* Left: Crisp Architectural 3D Viewport + Overlaid Plain-English Story Dialogue Box */}
        <div
          className={`relative rounded-xl border overflow-hidden flex flex-col ${
            isLight ? "border-zinc-200 bg-[#f8fafc]" : "border-zinc-800 bg-[#111318]"
          }`}
        >
          {/* Minimal Resume Auto-Cam Pill (only appears if user manually dragged the 3D scene) */}
          {!autoCamera && (
            <button
              type="button"
              onClick={() => {
                setAutoCamera(true);
                engineRef.current?.resetCamera();
              }}
              className={`absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full border backdrop-blur-md px-2.5 py-1 text-[10px] font-mono cursor-pointer shadow-sm transition ${
                isLight
                  ? "border-zinc-300 bg-white/90 text-zinc-800 hover:bg-zinc-100"
                  : "border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              <RotateCcw className="h-3 w-3" /> Resume Camera
            </button>
          )}

          {/* 3D WebGL Canvas */}
          <div ref={mountRef} className={`w-full ${stageHeight}`} />

          {/* Live Story Dialogue Box (Plain-English Documentary Narration) */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10">
            <div
              className={`rounded-xl border backdrop-blur-md px-3.5 py-2.5 shadow-lg space-y-1 ${
                isLight
                  ? "border-zinc-200/95 bg-white/92 text-zinc-900"
                  : "border-zinc-700/80 bg-zinc-950/90 text-zinc-100"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-mono font-semibold tracking-wide ${dialogueBadgeClass(
                    beat.tone,
                    isLight
                  )}`}
                >
                  {beat.stageBadge}
                </span>
                <span className="text-[10px] font-mono text-zinc-500">
                  Drag 3D to inspect • Auto-narrating
                </span>
              </div>
              <div className="text-xs sm:text-[13px] font-semibold leading-snug">
                {beat.nowHappening}
              </div>
              <div className={`text-[11px] leading-snug ${isLight ? "text-zinc-600" : "text-zinc-400"}`}>
                {beat.plainExplanation}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Authentic Live Stakeholder Device Twin Stage */}
        <div
          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
            isLight ? "border-zinc-200 bg-slate-50/80" : "border-zinc-800 bg-zinc-900/50"
          }`}
        >
          {/* Slim Device Stage Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Live Screen Twin • Auto-Synced
              </div>
              <div className="text-xs font-semibold truncate">
                {beat.activeRoleLabel}
              </div>
            </div>

            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-[10px] font-mono ${
                isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-950"
              }`}
            >
              {(
                [
                  { id: "AUTO", label: "Auto", icon: Sparkles },
                  { id: "PHONE", label: "Phone", icon: Smartphone },
                  { id: "WATCH", label: "Watch", icon: Watch },
                  { id: "DESKTOP", label: "Web", icon: Monitor },
                ] as const
              ).map((d) => {
                const Icon = d.icon;
                const active = deviceMode === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDeviceMode(d.id)}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer transition ${
                      active
                        ? isLight
                          ? "bg-zinc-900 text-white"
                          : "bg-zinc-100 text-zinc-950"
                        : "text-zinc-500 hover:text-zinc-700"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span className="hidden sm:inline">{d.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Authentic Hardware Mockup(s) Showing Real Stage Data */}
          <StakeholderDeviceStage
            beat={beat}
            day={stamp.day}
            dateLabel={stamp.dateLabel}
            isLight={isLight}
            forcedDevice={deviceMode}
          />
        </div>
      </div>

      {/* ZONE 3: Smooth Scrubber + 7 Clean Milestone Pills + Single-Line Signal Flow */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-mono text-zinc-500 shrink-0">Day 0</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value));
            }}
            aria-label="Project lifecycle timeline scrubber"
            className={`flex-1 h-1.5 rounded-lg cursor-pointer ${
              isLight ? "accent-zinc-900" : "accent-zinc-100"
            }`}
          />
          <span className="text-[10px] font-mono text-zinc-500 shrink-0">Day 540</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0">
          {CINEMA_CHAPTERS.map((ch) => {
            const active = ch.index === chapter.index;
            const passed = progress >= ch.tEnd;
            return (
              <button
                key={ch.code}
                type="button"
                onClick={() => jumpToChapter(ch.index)}
                className={`min-w-[110px] lg:min-w-0 shrink-0 rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                  active
                    ? isLight
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-100 bg-zinc-100 text-zinc-950"
                    : passed
                      ? isLight
                        ? "border-zinc-300 bg-slate-100 text-zinc-700"
                        : "border-zinc-700 bg-zinc-900 text-zinc-300"
                      : isLight
                        ? "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-zinc-700"
                }`}
              >
                <div className="text-[10px] font-mono font-semibold truncate">{ch.shortLabel}</div>
                <div className={`text-[9px] truncate ${active ? "opacity-80" : "opacity-65"}`}>
                  {ch.cueBadge}
                </div>
              </button>
            );
          })}
        </div>

        {/* Single-Line Multimodal Ingestion Strip (Audio/Video/Sensor -> Quadmax AI -> Stakeholder Screen) */}
        <div
          className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
            isLight ? "border-zinc-200 bg-slate-50/90 text-zinc-700" : "border-zinc-800 bg-zinc-900/60 text-zinc-300"
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <Mic className="h-3.5 w-3.5 text-sky-600 shrink-0" />
            <span className="font-medium">{beat.signalFlow.capture}</span>
            <ArrowRight className="h-3 w-3 text-zinc-400 shrink-0" />
            <span className="text-sky-600 font-semibold">{beat.signalFlow.aiAction}</span>
            <ArrowRight className="h-3 w-3 text-zinc-400 shrink-0" />
            <span className="font-medium">{beat.signalFlow.screenOutput}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
