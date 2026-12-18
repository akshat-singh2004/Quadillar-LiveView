"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Tag,
  Video,
  Watch,
} from "lucide-react";
import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";
import {
  mountQctHqCinemaEngine,
  type QctHqCinemaEngineHandle,
} from "@/lib/bim/qctHqCinemaEngine";
import {
  CINEMA_CHAPTERS,
  getChapterBroadcastSpec,
  getHardwareLifecycleStates,
  getTimelineStamp,
  STAKEHOLDER_ROLES,
  type CompanionWindowSpec,
  type DeviceFrameMode,
  type EscalationFlowStep,
  type StakeholderRoleId,
} from "@/lib/demo/cinemaTimelineData";

interface ProjectLifecycleTimelapseProps {
  theme?: "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

type LowerTrayTab = "COMPANIONS" | "FLOW" | "INGESTION" | "HARDWARE";

const BASE_LOOP_DURATION_SEC = 58;

function badgeToneClass(kind: string, isLight: boolean): string {
  if (kind === "ACTIVE_HALT" || kind === "BILLING_LOCK" || kind === "hold") {
    return isLight
      ? "border-red-200 bg-red-50 text-red-700"
      : "border-red-500/40 bg-red-500/15 text-red-300";
  }
  if (kind === "HALT_CLEARED" || kind === "HANDOVER" || kind === "ok") {
    return isLight
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  }
  if (kind === "LIVE_HSE" || kind === "warn") {
    return isLight
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return isLight
    ? "border-sky-200 bg-sky-50 text-sky-700"
    : "border-sky-500/40 bg-sky-500/15 text-sky-300";
}

function valueToneClass(tone: "ok" | "warn" | "hold" | "neutral" | undefined, isLight: boolean): string {
  switch (tone) {
    case "hold":
      return isLight ? "text-red-700 font-semibold" : "text-red-300 font-semibold";
    case "warn":
      return isLight ? "text-amber-700 font-semibold" : "text-amber-300 font-semibold";
    case "ok":
      return isLight ? "text-emerald-700 font-semibold" : "text-emerald-300 font-semibold";
    default:
      return isLight ? "text-zinc-800" : "text-zinc-200";
  }
}

function flowStepClass(tone: EscalationFlowStep["tone"], isLight: boolean): string {
  switch (tone) {
    case "alert":
      return isLight ? "border-amber-200 bg-amber-50/80" : "border-amber-500/40 bg-amber-500/10";
    case "lock":
      return isLight ? "border-red-200 bg-red-50/80" : "border-red-500/40 bg-red-500/10";
    case "clear":
      return isLight ? "border-emerald-200 bg-emerald-50/80" : "border-emerald-500/40 bg-emerald-500/10";
    case "source":
      return isLight ? "border-sky-200 bg-sky-50/80" : "border-sky-500/40 bg-sky-500/10";
    default:
      return isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/70";
  }
}

export function ProjectLifecycleTimelapse({
  theme = "dark",
  compact = false,
  initialStage = 3,
  onStageChange,
}: ProjectLifecycleTimelapseProps) {
  const isLight = theme === "light";
  const initialChapter = CINEMA_CHAPTERS[initialStage] || CINEMA_CHAPTERS[0];

  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqCinemaEngineHandle | null>(null);
  const lastChapterRef = useRef<number>(initialChapter.index);

  const [progress, setProgress] = useState<number>(initialChapter.tFocus);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [sensorsVisible, setSensorsVisible] = useState<boolean>(true);
  const [labelsVisible, setLabelsVisible] = useState<boolean>(true);
  const [role, setRole] = useState<StakeholderRoleId>("OWNER");
  const [deviceMode, setDeviceMode] = useState<DeviceFrameMode>("AUTO");
  const [watchActionAck, setWatchActionAck] = useState<string | null>(null);
  const [promotedCompanionId, setPromotedCompanionId] = useState<string | null>(null);

  // Part 4 (v5.7.8): Container-aware responsive profile & Cinema Fullscreen presenter mode
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(1280);
  const [viewportHeight, setViewportHeight] = useState<number>(820);
  const [activeTrayTab, setActiveTrayTab] = useState<LowerTrayTab>("COMPANIONS");
  const [expandAllTrays, setExpandAllTrays] = useState<boolean>(false);

  const isNarrow = containerWidth < 720;
  const isMidOrSplit = containerWidth >= 720 && containerWidth < 1120;
  const isUltrawide = containerWidth >= 1480;
  const isShortScreen = viewportHeight < 740;
  const useTabbedTrays = !expandAllTrays && (compact || fullscreen || isNarrow || isMidOrSplit || isShortScreen);

  const stamp = useMemo(() => getTimelineStamp(progress), [progress]);
  const hardwareStates = useMemo(() => getHardwareLifecycleStates(progress), [progress]);
  const chapter = stamp.chapter;
  const broadcast = useMemo(() => getChapterBroadcastSpec(chapter.index), [chapter.index]);
  const scopedView = chapter.stakeholderViews[role];
  const activeDevice: "DESKTOP" | "PHONE" | "WATCH" =
    deviceMode === "AUTO" ? chapter.suggestedDevice : deviceMode;

  const promotedCompanion: CompanionWindowSpec | null = useMemo(
    () => broadcast.companions.find((c) => c.id === promotedCompanionId) || null,
    [broadcast.companions, promotedCompanionId]
  );

  // Measure host container & window height live for uncanny screen shapes
  useEffect(() => {
    const updateWin = () => {
      if (typeof window !== "undefined") setViewportHeight(window.innerHeight);
    };
    updateWin();
    window.addEventListener("resize", updateWin);

    let ro: ResizeObserver | null = null;
    if (sectionRef.current && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect?.width;
        if (w) setContainerWidth(Math.round(w));
      });
      ro.observe(sectionRef.current);
    }
    return () => {
      window.removeEventListener("resize", updateWin);
      ro?.disconnect();
    };
  }, []);

  // Sync native browser Fullscreen API exit back to React state
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setFullscreen(false);
      }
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
        // Fallback to fixed-viewport cinema overlay gracefully
      }
    } else {
      setFullscreen(false);
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore if not in native fullscreen
      }
    }
  }, [fullscreen]);

  // Mount 60fps Three.js Cinema Engine
  useEffect(() => {
    if (!mountRef.current) return;
    const handle = mountQctHqCinemaEngine(
      mountRef.current,
      theme,
      () => setAutoCamera(false)
    );
    handle.setProgress(progress);
    handle.setSensorsVisible(sensorsVisible);
    handle.setLabelsVisible(labelsVisible);
    engineRef.current = handle;
    return () => {
      handle.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setSensorsVisible(sensorsVisible);
  }, [sensorsVisible]);

  useEffect(() => {
    engineRef.current?.setLabelsVisible(labelsVisible);
  }, [labelsVisible]);

  useEffect(() => {
    engineRef.current?.setProgress(progress);
    if (chapter.index !== lastChapterRef.current) {
      lastChapterRef.current = chapter.index;
      setWatchActionAck(null);
      setPromotedCompanionId(null);
      onStageChange?.(chapter.index, chapter.focusElementId);
    }
  }, [progress, chapter.index, chapter.focusElementId, onStageChange]);

  // Smooth 60fps playback loop
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setProgress((prev) => {
        const next = prev + (dtSec * speed) / BASE_LOOP_DURATION_SEC;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed]);

  const jumpToChapter = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(CINEMA_CHAPTERS.length - 1, idx));
    const target = CINEMA_CHAPTERS[clamped];
    setPlaying(false);
    setProgress(target.tFocus);
    setWatchActionAck(null);
    setPromotedCompanionId(null);
    engineRef.current?.setAutoCamera(true);
    setAutoCamera(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setProgress((prev) => (prev >= 0.995 ? 0 : prev));
    setPlaying((p) => !p);
  }, []);

  // Presenter Keyboard Controls (Escape always closes fullscreen overlay cleanly)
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
      } else if (e.key.toLowerCase() === "l") {
        setLabelsVisible((v) => !v);
      } else if (e.key.toLowerCase() === "r") {
        setSensorsVisible((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen, toggleFullscreen, handleTogglePlay, jumpToChapter, chapter.index]);

  const handleResumeAutoCam = () => {
    setAutoCamera(true);
    engineRef.current?.resetCamera();
  };

  const wrapperCls = fullscreen
    ? `fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex flex-col gap-3 ${
        isLight ? "bg-[#f8fafc] text-zinc-900" : "bg-[#09090b] text-zinc-100"
      }`
    : `${
        isLight
          ? "rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-sm"
          : "rounded-2xl border border-zinc-800 bg-zinc-900/70 text-zinc-100"
      } ${compact ? "p-3 sm:p-4 space-y-3" : "p-3.5 sm:p-5 space-y-3.5"}`;

  const subCardCls = isLight
    ? "rounded-xl border border-zinc-200 bg-slate-50/90"
    : "rounded-xl border border-zinc-800 bg-zinc-950/85";

  // Adaptive 3D viewport height: guarantees generous WebGL real estate on phones, short screens, and ultrawide
  const canvasHeightClass = fullscreen
    ? isNarrow
      ? "h-[40dvh] min-h-[240px]"
      : "h-[54dvh] min-h-[340px] max-h-[620px]"
    : isNarrow
      ? "h-[38dvh] min-h-[240px] max-h-[320px]"
      : isShortScreen || compact
        ? "h-[44dvh] min-h-[290px] max-h-[390px]"
        : isUltrawide
          ? "h-[480px]"
          : "h-[390px] sm:h-[430px]";

  const mainGridClass = isUltrawide
    ? "grid grid-cols-1 xl:grid-cols-[1.42fr_0.82fr] gap-4"
    : "grid grid-cols-1 xl:grid-cols-[1.24fr_0.94fr] gap-3.5";

  const renderCompanionsBlock = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_0.55fr] gap-2.5">
      {broadcast.companions.map((comp) => {
        const isPromoted = promotedCompanionId === comp.id;
        return (
          <div
            key={comp.id}
            className={`rounded-xl border p-2.5 sm:p-3 flex flex-col justify-between gap-2 transition ${
              isPromoted
                ? isLight
                  ? "border-zinc-900 bg-zinc-50"
                  : "border-sky-500/60 bg-sky-500/10"
                : isLight
                  ? "border-zinc-200 bg-slate-50/80"
                  : "border-zinc-800 bg-zinc-950/75"
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold truncate">{comp.moduleTitle}</div>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${badgeToneClass(
                    comp.tone,
                    isLight
                  )}`}
                >
                  {comp.badge}
                </span>
              </div>
              <div className="text-[11px] text-zinc-500 leading-snug">{comp.interlockReason}</div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 text-[10px] font-mono">
              <span className="text-zinc-500 truncate">{comp.liveFigure}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPromotedCompanionId(isPromoted ? null : comp.id)}
                  className={`px-2 py-0.5 rounded border cursor-pointer transition ${
                    isLight
                      ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                      : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                  }`}
                >
                  {isPromoted ? "Focused" : "Spotlight"}
                </button>
                <Link
                  href={comp.href}
                  className="inline-flex items-center gap-0.5 text-sky-500 hover:underline"
                >
                  Open <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>
        );
      })}

      <div
        className={`rounded-xl border border-dashed p-2.5 sm:p-3 flex flex-col justify-between gap-1.5 ${
          isLight
            ? "border-zinc-300 bg-zinc-50/60 text-zinc-500"
            : "border-zinc-800 bg-zinc-950/40 text-zinc-500"
        }`}
      >
        <div className="text-[10px] font-mono uppercase tracking-wider">Off-Stage Now</div>
        <div className="flex flex-wrap gap-1">
          {broadcast.retiredModules.map((rm) => (
            <span
              key={rm}
              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/60"
              }`}
            >
              {rm}
            </span>
          ))}
        </div>
        <div className="text-[9px] font-mono opacity-75">Pulls in automatically when needed</div>
      </div>
    </div>
  );

  const renderFlowchartBlock = () => (
    <div className={`${subCardCls} p-3 space-y-2`}>
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <GitBranch className="h-3 w-3 text-sky-500" />
          Live Escalation & Verification Flowchart
        </span>
        <span>Stage {chapter.code} / 07</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {broadcast.escalationFlow.map((step, i) => (
          <div key={step.code} className="relative flex items-stretch">
            <div
              className={`flex-1 rounded-lg border px-2.5 py-2 space-y-0.5 ${flowStepClass(
                step.tone,
                isLight
              )}`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                <span>STEP {step.code}</span>
                {i < broadcast.escalationFlow.length - 1 && (
                  <ArrowRight className="h-3 w-3 opacity-60 hidden lg:inline" />
                )}
              </div>
              <div className="text-[11px] font-semibold leading-tight">{step.label}</div>
              <div className="text-[10px] text-zinc-500 leading-tight">{step.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderIngestionBlock = () => (
    <div className={`${subCardCls} p-3 grid grid-cols-1 md:grid-cols-4 gap-2.5 text-[11px]`}>
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-zinc-500">
          <Mic className="h-3 w-3 text-sky-500" /> Field Audio
        </div>
        <div className={isLight ? "text-zinc-700" : "text-zinc-300"}>
          {chapter.multimodalIngestion.audioInput}
        </div>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-zinc-500">
          <Video className="h-3 w-3 text-sky-500" /> Site Video & Drone
        </div>
        <div className={isLight ? "text-zinc-700" : "text-zinc-300"}>
          {chapter.multimodalIngestion.videoInput}
        </div>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-zinc-500">
          <Radio className="h-3 w-3 text-sky-500" /> IoT & Lab Telemetry
        </div>
        <div className={isLight ? "text-zinc-700" : "text-zinc-300"}>
          {chapter.multimodalIngestion.sensorData}
        </div>
      </div>
      <div
        className={`space-y-0.5 md:border-l md:pl-2.5 ${
          isLight ? "border-zinc-200" : "border-zinc-800"
        }`}
      >
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-sky-500 font-semibold">
          <Sparkles className="h-3 w-3" /> Quadmax AI Synthesis
        </div>
        <div className={isLight ? "text-zinc-800 font-medium" : "text-zinc-100 font-medium"}>
          {chapter.multimodalIngestion.aiSynthesis}
        </div>
      </div>
    </div>
  );

  const renderHardwareBlock = () => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
        <span>On-Site Cameras, Sensors & Drone Lifecycle</span>
        <span>{sensorsVisible ? "Visible in 3D" : "Hidden in 3D"}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
        {hardwareStates.map((hw) => {
          const dotCls =
            hw.status === "ALERT"
              ? "bg-red-500"
              : hw.status === "ACTIVE"
                ? "bg-sky-500"
                : hw.status === "CLEARED"
                  ? "bg-emerald-500"
                  : hw.status === "REMOVED"
                    ? "bg-zinc-500/60"
                    : "bg-zinc-400/40";
          const borderCls =
            hw.status === "ALERT"
              ? isLight
                ? "border-red-200 bg-red-50/70"
                : "border-red-500/40 bg-red-500/10"
              : hw.status === "REMOVED"
                ? isLight
                  ? "border-zinc-200/70 bg-zinc-50/60 opacity-70"
                  : "border-zinc-800/60 bg-zinc-950/40 opacity-65"
                : isLight
                  ? "border-zinc-200 bg-white"
                  : "border-zinc-800 bg-zinc-950/70";
          return (
            <div key={hw.id} className={`rounded-lg border px-2 py-1.5 text-[10px] ${borderCls}`}>
              <div className="flex items-center gap-1.5 font-mono font-semibold truncate">
                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotCls}`} />
                <span className="truncate">{hw.label}</span>
              </div>
              <div className="text-[9px] text-zinc-500 truncate mt-0.5">{hw.detail}</div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section ref={sectionRef} className={wrapperCls}>
      {/* Top Broadcast Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span className="truncate">Interactive 540-Day Demo Cinema • QCT-HQ-01</span>
            {fullscreen && !isNarrow && (
              <span className="text-[10px] text-zinc-500">
                • Space: Play · ←/→: Chapter · Esc: Exit
              </span>
            )}
          </div>
          {!fullscreen && (
            <h2 className={`${compact || isNarrow ? "text-sm sm:text-base" : "text-base sm:text-lg"} font-semibold tracking-tight`}>
              From Day 0 Excavation to BSA-63 Handover — Focus-and-Dock Live Stage
            </h2>
          )}
        </div>

        {/* Playback & Presenter Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index - 1)}
            disabled={chapter.index === 0}
            aria-label="Previous chapter"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition ${
              isLight
                ? "border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-mono font-semibold cursor-pointer transition ${
              isLight
                ? "bg-zinc-900 text-white hover:bg-zinc-800"
                : "bg-zinc-100 text-zinc-950 hover:bg-white"
            }`}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>
              {playing ? "Pause" : progress >= 0.995 ? "Replay" : isNarrow ? "Play" : "Play Film"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index + 1)}
            disabled={chapter.index === CINEMA_CHAPTERS.length - 1}
            aria-label="Next chapter"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition ${
              isLight
                ? "border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div
            className={`inline-flex rounded-lg border p-0.5 text-[10px] font-mono ${
              isLight ? "border-zinc-300 bg-zinc-50" : "border-zinc-700 bg-zinc-950"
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
                      : "bg-zinc-200 text-zinc-950"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={fullscreen ? "Exit Cinema Fullscreen (Esc)" : "Cinema Fullscreen Presenter Mode"}
            aria-label={fullscreen ? "Exit Cinema Fullscreen" : "Enter Cinema Fullscreen"}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono cursor-pointer transition ${
              fullscreen
                ? isLight
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-sky-500/60 bg-sky-500/15 text-sky-200"
                : isLight
                  ? "border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                  : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200"
            }`}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? "Exit" : "Cinema"}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Live 60fps 3D Micro-Construction Canvas + Large Spotlight Window */}
      <div className={mainGridClass}>
        {/* Left: Live 3D Cinema Viewport with Floating World Callouts */}
        <div
          className={`relative rounded-xl border overflow-hidden flex flex-col ${
            isLight ? "border-zinc-200 bg-[#f8fafc]" : "border-zinc-800 bg-[#0b0d10]"
          }`}
        >
          {/* Floating Timestamp & Viewport Controls HUD */}
          <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex flex-wrap items-center justify-between gap-1.5">
            <div
              className={`rounded-lg border backdrop-blur-md px-2.5 py-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-mono ${
                isLight
                  ? "border-zinc-200/90 bg-white/88 text-zinc-800"
                  : "border-zinc-700/80 bg-zinc-950/85 text-zinc-100"
              }`}
            >
              <span className="font-semibold">D{String(stamp.day).padStart(3, "0")}/540</span>
              <span className="opacity-40">•</span>
              <span className="hidden sm:inline">M{stamp.month} ({stamp.dateLabel})</span>
              <span className="sm:hidden">M{stamp.month}</span>
              <span className="opacity-40">•</span>
              <span>{stamp.rlLabel}</span>
              <span className="opacity-40">•</span>
              <span className="text-sky-500 font-semibold">{stamp.physicalPct}%</span>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSensorsVisible((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border backdrop-blur-md px-2 py-1 text-[10px] font-mono cursor-pointer transition ${
                  sensorsVisible
                    ? isLight
                      ? "border-sky-300 bg-sky-50/90 text-sky-800 hover:bg-sky-100"
                      : "border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
                    : isLight
                      ? "border-zinc-300 bg-white/90 text-zinc-500 hover:bg-zinc-100"
                      : "border-zinc-700 bg-zinc-950/90 text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {sensorsVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span className="hidden sm:inline">Field Rig</span>
              </button>
              <button
                type="button"
                onClick={() => setLabelsVisible((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border backdrop-blur-md px-2 py-1 text-[10px] font-mono cursor-pointer transition ${
                  labelsVisible
                    ? isLight
                      ? "border-zinc-300 bg-white/90 text-zinc-800 hover:bg-zinc-100"
                      : "border-zinc-600 bg-zinc-900/90 text-zinc-200 hover:bg-zinc-800"
                    : isLight
                      ? "border-zinc-200 bg-white/75 text-zinc-400"
                      : "border-zinc-800 bg-zinc-950/80 text-zinc-500"
                }`}
              >
                <Tag className="h-3 w-3" />
                <span className="hidden sm:inline">Labels</span>
              </button>
              <span
                className={`rounded-md border backdrop-blur-md px-2 py-1 text-[10px] font-mono font-semibold ${badgeToneClass(
                  chapter.cueKind,
                  isLight
                )}`}
              >
                {chapter.cueBadge}
              </span>
              {!autoCamera && (
                <button
                  type="button"
                  onClick={handleResumeAutoCam}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-mono cursor-pointer transition ${
                    isLight
                      ? "border-zinc-300 bg-white/90 text-zinc-800 hover:bg-zinc-100"
                      : "border-zinc-700 bg-zinc-950/90 text-zinc-200 hover:bg-zinc-800"
                  }`}
                >
                  <RotateCcw className="h-3 w-3" /> Auto
                </button>
              )}
            </div>
          </div>

          {/* 3D WebGL Canvas */}
          <div ref={mountRef} className={`w-full ${canvasHeightClass}`} />

          {/* Bottom Live Micro-Activity Caption */}
          <div
            className={`border-t px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
              isLight
                ? "border-zinc-200 bg-white/95 text-zinc-700"
                : "border-zinc-800 bg-zinc-950/95 text-zinc-300"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Camera className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              <span className="truncate font-medium">{chapter.microActivity}</span>
            </div>
            <span className="text-[10px] font-mono text-zinc-500 shrink-0 hidden sm:inline">
              Drag to orbit anytime
            </span>
          </div>
        </div>

        {/* Right: Large Spotlight Window */}
        <div className={`${subCardCls} p-3 sm:p-4 flex flex-col justify-between gap-2.5`}>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-sky-500 font-semibold min-w-0">
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {promotedCompanion ? "Companion Spotlight" : `Spotlight • ${broadcast.spotlightModule}`}
                </span>
              </div>
              {promotedCompanion ? (
                <button
                  type="button"
                  onClick={() => setPromotedCompanionId(null)}
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border cursor-pointer transition shrink-0 ${
                    isLight
                      ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  Return
                </button>
              ) : (
                <div
                  className={`inline-flex items-center rounded-lg border p-0.5 text-[10px] font-mono shrink-0 ${
                    isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900"
                  }`}
                >
                  {(
                    [
                      { id: "AUTO", label: "Auto", icon: Sparkles },
                      { id: "DESKTOP", label: "Web", icon: Monitor },
                      { id: "PHONE", label: "Phone", icon: Smartphone },
                      { id: "WATCH", label: "Watch", icon: Watch },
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
                            : "text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span className="hidden sm:inline">{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                isLight ? "border-zinc-200 bg-white text-zinc-700" : "border-zinc-800 bg-zinc-900/70 text-zinc-300"
              }`}
            >
              <span className="font-mono text-[10px] uppercase text-zinc-500 mr-1.5">Why Here:</span>
              {promotedCompanion ? promotedCompanion.coreRequirement : broadcast.coreRequirement}
            </div>

            {!promotedCompanion && (
              <div className="flex flex-wrap items-center gap-1">
                {STAKEHOLDER_ROLES.map((r) => {
                  const active = role === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRole(r.id)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-mono cursor-pointer transition ${
                        active
                          ? isLight
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-zinc-200 bg-zinc-100 text-zinc-950"
                          : isLight
                            ? "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"
                            : "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-600"
                      }`}
                    >
                      {r.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex-1 flex items-center justify-center py-0.5">
            {promotedCompanion ? (
              <div
                className={`w-full rounded-xl border p-3.5 space-y-2.5 ${
                  isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold">{promotedCompanion.moduleTitle}</div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border ${badgeToneClass(
                      promotedCompanion.tone,
                      isLight
                    )}`}
                  >
                    {promotedCompanion.badge}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500">
                  {promotedCompanion.routeLabel} • {promotedCompanion.liveFigure}
                </div>
                <p className={`text-xs leading-relaxed ${isLight ? "text-zinc-700" : "text-zinc-300"}`}>
                  <span className="font-semibold text-sky-500">Interlock: </span>
                  {promotedCompanion.interlockReason}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {promotedCompanion.stakeholdersHelped.map((st) => (
                    <span
                      key={st}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                        isLight ? "border-zinc-200 bg-slate-50 text-zinc-700" : "border-zinc-800 bg-zinc-950 text-zinc-300"
                      }`}
                    >
                      Helps: {st}
                    </span>
                  ))}
                </div>
                <Link
                  href={promotedCompanion.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isLight ? "bg-zinc-900 text-white hover:bg-zinc-800" : "bg-zinc-100 text-zinc-950 hover:bg-white"
                  }`}
                >
                  Open Live Module <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : activeDevice === "WATCH" ? (
              <div className="w-full max-w-[250px] rounded-[2rem] border-4 border-zinc-700 bg-zinc-950 text-zinc-100 p-4 shadow-xl space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                  <span>LIVEVIEW WATCH</span>
                  <span>{stamp.dateLabel.slice(0, 6)}</span>
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-white">{scopedView.watchTitle}</div>
                  <div className={`text-sm font-mono ${valueToneClass(scopedView.tone, false)}`}>
                    {scopedView.watchMetric}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">{scopedView.aiSummary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWatchActionAck(`${scopedView.watchAction} logged at Day ${stamp.day}`)}
                  className="w-full rounded-full bg-zinc-100 hover:bg-white text-zinc-950 py-1.5 text-[11px] font-mono font-semibold cursor-pointer transition"
                >
                  {watchActionAck ? "✓ Logged on Wrist" : scopedView.watchAction}
                </button>
                {watchActionAck && (
                  <div className="text-[10px] font-mono text-emerald-400 text-center">
                    {watchActionAck}
                  </div>
                )}
              </div>
            ) : activeDevice === "PHONE" ? (
              <div
                className={`w-full max-w-[310px] rounded-[1.75rem] border-2 p-3 shadow-lg space-y-2 ${
                  isLight
                    ? "border-zinc-800 bg-white text-zinc-900"
                    : "border-zinc-700 bg-zinc-950 text-zinc-100"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span className="truncate">{scopedView.scopeTag}</span>
                  <span className="text-sky-500 shrink-0">PWA • Offline</span>
                </div>
                <div className="text-xs font-semibold leading-snug">{scopedView.headline}</div>
                <div
                  className={`rounded-lg border p-2 text-[11px] leading-relaxed ${
                    isLight ? "border-zinc-200 bg-slate-50 text-zinc-700" : "border-zinc-800 bg-zinc-900 text-zinc-300"
                  }`}
                >
                  {scopedView.phonePrompt}
                </div>
                <div className="space-y-1">
                  {scopedView.metrics.slice(0, 2).map((m) => (
                    <div
                      key={m.label}
                      className={`flex items-center justify-between text-[11px] rounded-md border px-2 py-1 ${
                        isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/60"
                      }`}
                    >
                      <span className="text-zinc-500">{m.label}</span>
                      <span className={`font-mono ${valueToneClass(m.tone, isLight)}`}>{m.value}</span>
                    </div>
                  ))}
                </div>
                <Link
                  href={scopedView.primaryActionHref}
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition ${
                    isLight ? "bg-zinc-900 text-white hover:bg-zinc-800" : "bg-zinc-100 text-zinc-950 hover:bg-white"
                  }`}
                >
                  {scopedView.primaryActionLabel} <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ) : (
              <div
                className={`w-full rounded-xl border overflow-hidden ${
                  isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/70"
                }`}
              >
                <div
                  className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
                    isLight ? "border-zinc-200 bg-slate-50" : "border-zinc-800 bg-zinc-950/80"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 truncate">
                    {scopedView.tone === "hold" ? (
                      <ShieldAlert className="h-3.5 w-3.5 text-red-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    )}
                    <span className="truncate">{scopedView.scopeTag}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${badgeToneClass(
                      chapter.cueKind,
                      isLight
                    )}`}
                  >
                    {scopedView.statusPill}
                  </span>
                </div>

                <div className="p-3 space-y-2">
                  <div className="text-xs sm:text-sm font-semibold leading-snug">
                    {scopedView.headline}
                  </div>
                  <div className="space-y-1">
                    {scopedView.metrics.map((m) => (
                      <div
                        key={m.label}
                        className={`rounded-lg border px-2.5 py-1 flex items-center justify-between gap-2 text-[11px] ${
                          isLight ? "border-zinc-200 bg-slate-50/70" : "border-zinc-800/80 bg-zinc-950/60"
                        }`}
                      >
                        <span className="text-zinc-500">{m.label}</span>
                        <span className={`font-mono ${valueToneClass(m.tone, isLight)}`}>{m.value}</span>
                      </div>
                    ))}
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? "text-zinc-600" : "text-zinc-400"}`}>
                    <span className="font-semibold text-sky-500">Quadmax AI: </span>
                    {scopedView.aiSummary}
                  </p>
                  <Link
                    href={scopedView.primaryActionHref}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      isLight
                        ? "bg-zinc-900 text-white hover:bg-zinc-800"
                        : "bg-zinc-100 text-zinc-950 hover:bg-white"
                    }`}
                  >
                    {scopedView.primaryActionLabel} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Continuous Video Scrubber + Horizontal-Safe Chapter Pills */}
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
            aria-label="Continuous 540-day construction time-lapse scrubber"
            className={`flex-1 h-1.5 rounded-lg cursor-pointer ${
              isLight ? "accent-zinc-900" : "accent-zinc-100"
            }`}
          />
          <span className="text-[10px] font-mono text-zinc-500 shrink-0">Day 540</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0">
          {CINEMA_CHAPTERS.map((ch) => {
            const active = ch.index === chapter.index;
            const passed = progress >= ch.tEnd;
            return (
              <button
                key={ch.code}
                type="button"
                onClick={() => jumpToChapter(ch.index)}
                className={`min-w-[116px] lg:min-w-0 shrink-0 rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                  active
                    ? isLight
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-zinc-100 text-zinc-950"
                    : passed
                      ? isLight
                        ? "border-zinc-300 bg-zinc-100 text-zinc-700"
                        : "border-zinc-700 bg-zinc-900 text-zinc-300"
                      : isLight
                        ? "border-zinc-200 bg-white text-zinc-500"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-500"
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
      </div>

      {/* Adaptive Lower Intelligence Trays: Tabbed on Compact / Mobile / Short Screens, Full Wall on Wide Desktop */}
      {useTabbedTrays ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "COMPANIONS", label: "Companion Dock" },
                  { id: "FLOW", label: "Escalation Flow" },
                  { id: "INGESTION", label: "Audio / Video / IoT" },
                  { id: "HARDWARE", label: "Sensors & Drone" },
                ] as const
              ).map((tb) => {
                const active = activeTrayTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setActiveTrayTab(tb.id)}
                    className={`rounded-md border px-2.5 py-1 text-[10px] font-mono cursor-pointer transition ${
                      active
                        ? isLight
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-zinc-100 text-zinc-950"
                        : isLight
                          ? "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"
                          : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-600"
                    }`}
                  >
                    {tb.label}
                  </button>
                );
              })}
            </div>
            {!isNarrow && (
              <button
                type="button"
                onClick={() => setExpandAllTrays(true)}
                className="text-[10px] font-mono text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                Show All Panels
              </button>
            )}
          </div>

          {activeTrayTab === "COMPANIONS" && renderCompanionsBlock()}
          {activeTrayTab === "FLOW" && renderFlowchartBlock()}
          {activeTrayTab === "INGESTION" && renderIngestionBlock()}
          {activeTrayTab === "HARDWARE" && renderHardwareBlock()}
        </div>
      ) : (
        <div className="space-y-3">
          {expandAllTrays && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setExpandAllTrays(false)}
                className="text-[10px] font-mono text-zinc-500 hover:text-zinc-300 cursor-pointer"
              >
                Switch to Compact Tabs
              </button>
            </div>
          )}
          {renderCompanionsBlock()}
          {renderFlowchartBlock()}
          {renderIngestionBlock()}
          {renderHardwareBlock()}
        </div>
      )}
    </section>
  );
}
