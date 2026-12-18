"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";
import {
  mountQctHqCinemaEngine,
  type CinemaThemeMode,
  type QctHqCinemaEngineHandle,
} from "@/lib/bim/qctHqCinemaEngine";
import { CINEMA_CHAPTERS, getTimelineStamp } from "@/lib/demo/cinemaTimelineData";
import { CINEMA_STORY_BEATS, getActiveStoryBeat } from "@/lib/demo/cinemaStoryBeats";
import { StakeholderDeviceStage } from "@/components/demo/StakeholderDeviceStage";

interface ProjectLifecycleTimelapseProps {
  theme?: "auto" | "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  autoPlay?: boolean;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

const BASE_LOOP_DURATION_SEC = 66;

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

function toneHex(tone: "info" | "warn" | "hold" | "ok"): string {
  switch (tone) {
    case "hold":
      return "#dc2626";
    case "warn":
      return "#d97706";
    case "ok":
      return "#059669";
    default:
      return "#0284c7";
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
  const lastSpokenBeatRef = useRef<string | null>(null);

  const [resolvedTheme, setResolvedTheme] = useState<CinemaThemeMode>(
    theme === "dark" ? "dark" : "light"
  );
  const isLight = resolvedTheme === "light";

  const [progress, setProgress] = useState<number>(initialStage === 0 ? 0.005 : initialChapter.tFocus);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [autoLoop, setAutoLoop] = useState<boolean>(true);
  const [voiceOn, setVoiceOn] = useState<boolean>(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  const stamp = useMemo(() => getTimelineStamp(progress), [progress]);
  const chapter = stamp.chapter;
  const beat = useMemo(() => getActiveStoryBeat(progress), [progress]);
  const beatIdx = useMemo(
    () => Math.max(0, CINEMA_STORY_BEATS.findIndex((b) => b.id === beat.id)),
    [beat.id]
  );
  const beatProgressPct = useMemo(() => {
    const span = Math.max(0.001, beat.tEnd - beat.tStart);
    return Math.max(0, Math.min(100, Math.round(((progress - beat.tStart) / span) * 100)));
  }, [progress, beat.tStart, beat.tEnd]);

  // Auto-sync Light/Dark theme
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

  // Browser Voiceover Narrator (reads each beat crisply when Voice is turned on)
  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    if (!voiceOn || !playing) {
      stopSpeech();
      lastSpokenBeatRef.current = null;
      return;
    }
    if (lastSpokenBeatRef.current === beat.id) return;
    lastSpokenBeatRef.current = beat.id;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(beat.nowHappening);
      utter.lang = "en-IN";
      utter.rate = speed === 2 ? 1.25 : speed === 0.5 ? 0.92 : 1.06;
      window.speechSynthesis.speak(utter);
    }
  }, [voiceOn, playing, beat.id, beat.nowHappening, speed, stopSpeech]);

  useEffect(() => () => stopSpeech(), [stopSpeech]);

  // Native Fullscreen exit sync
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
        // Fixed overlay fallback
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

  // Smooth 60fps hands-free playback loop (auto-loops cleanly so viewers never have to click Replay)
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
            if (autoLoop) return 0.002;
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
  }, [playing, speed, autoLoop]);

  const jumpToChapter = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(CINEMA_CHAPTERS.length - 1, idx));
    const target = CINEMA_CHAPTERS[clamped];
    lastSpokenBeatRef.current = null;
    setProgress(target.tFocus);
    engineRef.current?.setAutoCamera(true);
    setAutoCamera(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setProgress((prev) => (prev >= 0.995 ? 0 : prev));
    setPlaying((p) => !p);
  }, []);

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
    ? "fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex flex-col justify-between gap-3"
    : `w-full rounded-2xl border ${compact ? "p-3 sm:p-4 space-y-3" : "p-4 sm:p-5 space-y-3.5"}`;

  const stageHeight = fullscreen
    ? "h-[48dvh] min-h-[320px] max-h-[540px]"
    : compact
      ? "h-[330px] sm:h-[370px]"
      : "h-[350px] sm:h-[400px]";

  return (
    <section
      ref={sectionRef}
      className={wrapperCls}
      style={{
        backgroundColor: isLight ? "#ffffff" : "#0d1016",
        color: isLight ? "#0f172a" : "#f4f4f5",
        borderColor: isLight ? "#e2e8f0" : "#27272a",
      }}
    >
      {/* ZONE 1: Single Clean Header & Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: "#0284c7" }} />
            <span>QCT-HQ-01 Live Project Film</span>
          </div>
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-mono"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#d4d4d8",
            }}
          >
            Day {String(stamp.day).padStart(3, "0")}/540 • M{stamp.month} ({stamp.dateLabel}) • {stamp.rlLabel} •{" "}
            <strong style={{ color: "#0284c7" }}>{stamp.physicalPct}%</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Voiceover Narrator Toggle */}
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            title="Toggle Spoken Voiceover Narration"
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: voiceOn ? "#0284c7" : isLight ? "#f8fafc" : "#181c24",
              color: voiceOn ? "#ffffff" : isLight ? "#334155" : "#e4e4e7",
              border: `1px solid ${voiceOn ? "#0284c7" : isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceOn ? "Voice On" : "Voice Off"}</span>
          </button>

          {/* Auto-Loop Toggle */}
          <button
            type="button"
            onClick={() => setAutoLoop((l) => !l)}
            title={autoLoop ? "Continuous Auto-Loop On" : "Auto-Loop Off"}
            className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[10px] font-mono cursor-pointer transition"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              color: autoLoop ? "#0284c7" : "#71717a",
              border: `1px solid ${autoLoop ? "#0284c755" : isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index - 1)}
            disabled={chapter.index === 0}
            aria-label="Previous stage"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{
              backgroundColor: isLight ? "#ffffff" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#0f172a" : "#ffffff",
              color: isLight ? "#ffffff" : "#09090b",
            }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause" : progress >= 0.995 ? "Replay" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToChapter(chapter.index + 1)}
            disabled={chapter.index === CINEMA_CHAPTERS.length - 1}
            aria-label="Next stage"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{
              backgroundColor: isLight ? "#ffffff" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div
            className="inline-flex rounded-lg p-0.5 text-[10px] font-mono"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {([0.5, 1, 2] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className="px-1.5 py-1 rounded cursor-pointer"
                style={{
                  backgroundColor: speed === s ? (isLight ? "#0f172a" : "#ffffff") : "transparent",
                  color: speed === s ? (isLight ? "#ffffff" : "#09090b") : "#71717a",
                }}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-mono cursor-pointer"
            style={{
              backgroundColor: isLight ? "#ffffff" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      {/* ZONE 2: Balanced Side-by-Side Stage (Left: Unobstructed 3D + Dedicated Dialogue Box | Right: Fixed 3-Device Twin Dock) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.22fr_1.04fr] gap-3.5 items-stretch">
        {/* Left Column: Clean 3D Building Canvas + Dedicated Below-Canvas Subtitle / Dialogue Box */}
        <div className="flex flex-col gap-2.5">
          <div
            className="relative rounded-xl overflow-hidden flex-1"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#111318",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {!autoCamera && (
              <button
                type="button"
                onClick={() => {
                  setAutoCamera(true);
                  engineRef.current?.resetCamera();
                }}
                className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold cursor-pointer shadow-sm"
                style={{
                  backgroundColor: isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.9)",
                  color: isLight ? "#0f172a" : "#f8fafc",
                  border: `1px solid ${isLight ? "#cbd5e1" : "#3f3f46"}`,
                }}
              >
                <RotateCcw className="h-3 w-3" /> Resume Camera
              </button>
            )}

            <div ref={mountRef} className={`w-full ${stageHeight}`} />
          </div>

          {/* Dedicated Cinema Narration / Dialogue Box (Never covers the 3D building!) */}
          <div
            className="rounded-xl p-3 sm:p-3.5 space-y-1.5"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#141820",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              borderLeft: `4px solid ${toneHex(beat.tone)}`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wide"
                  style={{ color: toneHex(beat.tone) }}
                >
                  {beat.stageBadge}
                </span>
                <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                  ({beatIdx + 1} / {CINEMA_STORY_BEATS.length})
                </span>
              </div>
              <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                {voiceOn ? "Voiceover Active" : "Live Captions • Click Voice On for Audio"}
              </span>
            </div>

            <div className="text-xs sm:text-sm font-semibold leading-snug">
              {beat.nowHappening}
            </div>
            <div className="text-[11px] sm:text-xs leading-relaxed" style={{ color: isLight ? "#475569" : "#a1a1aa" }}>
              {beat.plainExplanation}
            </div>

            {/* Live Beat Reading Progress Bar */}
            <div
              className="h-1 w-full rounded-full overflow-hidden pt-0.5"
              style={{ backgroundColor: isLight ? "#e2e8f0" : "#27272a" }}
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${beatProgressPct}%`, backgroundColor: toneHex(beat.tone) }}
              />
            </div>
          </div>
        </div>

        {/* Right Column: Consistent, Non-Jumping 3-Device Twin Dock (Desktop Top, Phone Left, Watch Right) */}
        <div
          className="rounded-xl p-3 sm:p-3.5 flex flex-col justify-between gap-2.5"
          style={{
            backgroundColor: isLight ? "#f8fafc" : "#141820",
            border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: "#64748b" }}>
                Synced Stakeholder Screens • Fixed View
              </div>
              <div className="text-xs font-semibold">
                Now Highlighting: <span style={{ color: toneHex(beat.tone) }}>{beat.activeRoleLabel}</span>
              </div>
            </div>
            <span
              className="text-[9px] font-mono px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: isLight ? "#ffffff" : "#181c24",
                border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
                color: "#64748b",
              }}
            >
              PC • Phone • Watch
            </span>
          </div>

          <StakeholderDeviceStage
            beat={beat}
            day={stamp.day}
            dateLabel={stamp.dateLabel}
            isLight={isLight}
          />
        </div>
      </div>

      {/* ZONE 3: Smooth Scrubber + 7 Clean Chapter Pills + Single-Line Signal Flow */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-mono shrink-0" style={{ color: "#64748b" }}>
            Day 0
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => {
              setPlaying(false);
              lastSpokenBeatRef.current = null;
              setProgress(Number(e.target.value));
            }}
            aria-label="Project lifecycle timeline scrubber"
            className="flex-1 h-1.5 rounded-lg cursor-pointer accent-sky-600"
          />
          <span className="text-[10px] font-mono shrink-0" style={{ color: "#64748b" }}>
            Day 540
          </span>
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
                className="min-w-[110px] lg:min-w-0 shrink-0 rounded-lg px-2 py-1.5 text-left transition cursor-pointer"
                style={{
                  backgroundColor: active
                    ? isLight
                      ? "#0f172a"
                      : "#f4f4f5"
                    : passed
                      ? isLight
                        ? "#f1f5f9"
                        : "#1e2430"
                      : isLight
                        ? "#ffffff"
                        : "#11141a",
                  color: active
                    ? isLight
                      ? "#ffffff"
                      : "#09090b"
                    : isLight
                      ? "#475569"
                      : "#a1a1aa",
                  border: `1px solid ${active ? (isLight ? "#0f172a" : "#f4f4f5") : isLight ? "#e2e8f0" : "#27272a"}`,
                }}
              >
                <div className="text-[10px] font-mono font-semibold truncate">{ch.shortLabel}</div>
                <div className="text-[9px] truncate opacity-75">{ch.cueBadge}</div>
              </button>
            );
          })}
        </div>

        {/* Single-Line Multimodal Ingestion Flow */}
        <div
          className="rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]"
          style={{
            backgroundColor: isLight ? "#f8fafc" : "#141820",
            border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
          }}
        >
          <Mic className="h-3.5 w-3.5 shrink-0" style={{ color: "#0284c7" }} />
          <span className="font-medium">{beat.signalFlow.capture}</span>
          <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
          <span className="font-semibold" style={{ color: "#0284c7" }}>
            {beat.signalFlow.aiAction}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
          <span className="font-medium">{beat.signalFlow.screenOutput}</span>
        </div>
      </div>
    </section>
  );
}
