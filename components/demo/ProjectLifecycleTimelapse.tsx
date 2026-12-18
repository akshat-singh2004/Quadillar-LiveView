"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type { QctHqElementId } from "@/lib/bim/qctHqTwinManifest";
import {
  mountQctHqCinemaEngine,
  type CinemaThemeMode,
  type QctHqCinemaEngineHandle,
} from "@/lib/bim/qctHqCinemaEngine";
import { getTimelineStamp } from "@/lib/demo/cinemaTimelineData";
import {
  CINEMA_STORY_BEATS,
  getActiveStoryBeat,
  SIMPLE_CHAPTER_BUTTONS,
  type DeviceSiteAction,
} from "@/lib/demo/cinemaStoryBeats";
import {
  StakeholderDeviceStage,
  type GuidedCheckpointPrompt,
} from "@/components/demo/StakeholderDeviceStage";

interface ProjectLifecycleTimelapseProps {
  theme?: "auto" | "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  autoPlay?: boolean;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

const BASE_LOOP_DURATION_SEC = 68;

const GUIDED_CHECKPOINTS: Array<GuidedCheckpointPrompt & { triggerT: number }> = [
  {
    beatId: "beat-03-b1-halt",
    triggerT: 0.145,
    targetDevice: "PHONE",
    headline: "TRY IT LIVE (1 of 3) • BASEMENT LEAK",
    instruction: "Tap 'Approve Fix in 3D' on the Site Phone below to clear the Basement B1 hold and watch the 3D site turn green.",
  },
  {
    beatId: "beat-06-wind-lock",
    triggerT: 0.372,
    targetDevice: "WATCH",
    headline: "TRY IT LIVE (2 of 3) • CRANE WIND STOP",
    instruction: "Tap the Owner Watch button below to unlock or freeze Tower Crane TC-01 directly on the 3D site.",
  },
  {
    beatId: "beat-08-l5-holds",
    triggerT: 0.545,
    targetDevice: "PHONE",
    headline: "TRY IT LIVE (3 of 3) • FLOOR 5 HOLD",
    instruction: "Tap 'Approve Fix in 3D' on the Phone below to fix Floor 5 in 3D and switch the Office PC from PAYOUT LOCKED to SAFE TO PAY.",
  },
];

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
  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqCinemaEngineHandle | null>(null);
  const lastChapterRef = useRef<number>(initialStage);
  const lastSpokenBeatRef = useRef<string | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const droneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggeredCheckpointsRef = useRef<Set<string>>(new Set());

  const [resolvedTheme, setResolvedTheme] = useState<CinemaThemeMode>(
    theme === "dark" ? "dark" : "light"
  );
  const isLight = resolvedTheme === "light";

  const startFocus = SIMPLE_CHAPTER_BUTTONS[initialStage]?.tFocus ?? 0.005;
  const [progress, setProgress] = useState<number>(initialStage === 0 ? 0.005 : startFocus);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [voiceOn, setVoiceOn] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 2 | 0.5>(1);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  // Interactive Phone/Watch -> 3D Site Control + Guided Checkpoint Pause State
  const [craneLocked, setCraneLocked] = useState<boolean | null>(null);
  const [defectCleared, setDefectCleared] = useState<boolean | null>(null);
  const [gateFlagged, setGateFlagged] = useState<boolean | null>(null);
  const [droneBoostNonce, setDroneBoostNonce] = useState<number>(0);
  const [droneBoostActive, setDroneBoostActive] = useState<boolean>(false);
  const [liveEffectBanner, setLiveEffectBanner] = useState<string | null>(null);
  const [activeCheckpoint, setActiveCheckpoint] = useState<GuidedCheckpointPrompt | null>(null);
  const [resumingAfterAction, setResumingAfterAction] = useState<boolean>(false);

  const stamp = useMemo(() => getTimelineStamp(progress), [progress]);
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

  // Browser Voiceover Narrator
  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    if (!voiceOn || (!playing && !activeCheckpoint)) {
      stopSpeech();
      lastSpokenBeatRef.current = null;
      return;
    }
    const speakKey = activeCheckpoint ? `cp-${activeCheckpoint.beatId}` : beat.id;
    if (lastSpokenBeatRef.current === speakKey) return;
    lastSpokenBeatRef.current = speakKey;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const text = activeCheckpoint ? activeCheckpoint.instruction : beat.nowHappening;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-IN";
      utter.rate = speed === 2 ? 1.2 : speed === 0.5 ? 0.92 : 1.04;
      window.speechSynthesis.speak(utter);
    }
  }, [voiceOn, playing, activeCheckpoint, beat.id, beat.nowHappening, speed, stopSpeech]);

  useEffect(() => () => {
    stopSpeech();
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    if (droneTimerRef.current) clearTimeout(droneTimerRef.current);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
  }, [stopSpeech]);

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
    if (beat.chapterIndex !== lastChapterRef.current) {
      lastChapterRef.current = beat.chapterIndex;
      setCraneLocked(null);
      setDefectCleared(null);
      setGateFlagged(null);
      engineRef.current?.setSiteOverrides({
        craneLocked: null,
        defectCleared: null,
        gateFlagged: null,
        droneBoostNonce,
        pulseTarget: null,
      });
      onStageChange?.(beat.chapterIndex, null);
    }
  }, [progress, beat.chapterIndex, droneBoostNonce, onStageChange]);

  // Smooth 60fps playback with 3 Guided Auto-Pause Checkpoints (pauses cleanly so viewer can tap Phone/Watch!)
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

          // Check if playback just crossed one of the 3 definitive Guided Checkpoints
          for (const cp of GUIDED_CHECKPOINTS) {
            if (
              prev < cp.triggerT &&
              next >= cp.triggerT &&
              !triggeredCheckpointsRef.current.has(cp.beatId)
            ) {
              triggeredCheckpointsRef.current.add(cp.beatId);
              setPlaying(false);
              setActiveCheckpoint({
                beatId: cp.beatId,
                targetDevice: cp.targetDevice,
                headline: cp.headline,
                instruction: cp.instruction,
              });
              return cp.triggerT;
            }
          }

          if (next >= 1) {
            triggeredCheckpointsRef.current.clear();
            return 0.002;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed]);

  const handleSkipCheckpoint = useCallback(() => {
    setActiveCheckpoint(null);
    setResumingAfterAction(false);
    setPlaying(true);
  }, []);

  // Handle Live Phone / Watch -> 3D Construction Site Commands!
  const handleDeviceAction = useCallback(
    (_source: "PHONE" | "WATCH", action: DeviceSiteAction) => {
      let nextCrane = craneLocked;
      let nextDefect = defectCleared;
      let nextGate = gateFlagged;
      let nextNonce = droneBoostNonce;
      let pulseTarget: "CRANE" | "L5" | "B1" | "GATE" | "DRONE" = "DRONE";
      let msg = action.bannerOn;

      if (action.kind === "TOGGLE_CRANE_LOCK") {
        const currentlyLocked = craneLocked !== null ? craneLocked : beat.id === "beat-06-wind-lock";
        nextCrane = !currentlyLocked;
        setCraneLocked(nextCrane);
        pulseTarget = "CRANE";
        msg = nextCrane ? action.bannerOn : action.bannerOff;
      } else if (action.kind === "TOGGLE_DEFECT_CLEAR") {
        const currentlyCleared = defectCleared === true;
        nextDefect = !currentlyCleared;
        setDefectCleared(nextDefect);
        pulseTarget = beat.id === "beat-03-b1-halt" ? "B1" : "L5";
        msg = nextDefect ? action.bannerOn : action.bannerOff;
      } else if (action.kind === "FLAG_GATE") {
        const currentlyFlagged = gateFlagged === true;
        nextGate = !currentlyFlagged;
        setGateFlagged(nextGate);
        pulseTarget = "GATE";
        msg = nextGate ? action.bannerOn : action.bannerOff;
      } else {
        nextNonce = droneBoostNonce + 1;
        setDroneBoostNonce(nextNonce);
        setDroneBoostActive(true);
        pulseTarget = "DRONE";
        if (droneTimerRef.current) clearTimeout(droneTimerRef.current);
        droneTimerRef.current = setTimeout(() => setDroneBoostActive(false), 7500);
      }

      engineRef.current?.setSiteOverrides({
        craneLocked: nextCrane,
        defectCleared: nextDefect,
        gateFlagged: nextGate,
        droneBoostNonce: nextNonce,
        pulseTarget,
      });

      setLiveEffectBanner(msg);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => setLiveEffectBanner(null), 5000);

      // If we were paused on a Guided Checkpoint, celebrate the live 3D change for 2.4s then auto-resume!
      if (activeCheckpoint) {
        setActiveCheckpoint(null);
        setResumingAfterAction(true);
        if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = setTimeout(() => {
          setResumingAfterAction(false);
          setPlaying(true);
        }, 2400);
      }
    },
    [craneLocked, defectCleared, gateFlagged, droneBoostNonce, beat.id, activeCheckpoint]
  );

  const jumpToChapter = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(SIMPLE_CHAPTER_BUTTONS.length - 1, idx));
    const target = SIMPLE_CHAPTER_BUTTONS[clamped];
    lastSpokenBeatRef.current = null;
    setActiveCheckpoint(null);
    setResumingAfterAction(false);
    setProgress(target.tFocus);
    engineRef.current?.setAutoCamera(true);
    setAutoCamera(true);
  }, []);

  const handleTogglePlay = () => {
    if (activeCheckpoint) {
      handleSkipCheckpoint();
      return;
    }
    setPlaying((p) => !p);
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 0.5 : 1));
  };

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
        if (activeCheckpoint) {
          handleSkipCheckpoint();
        } else {
          setPlaying((p) => !p);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        jumpToChapter(beat.chapterIndex - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        jumpToChapter(beat.chapterIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen, toggleFullscreen, jumpToChapter, beat.chapterIndex, activeCheckpoint, handleSkipCheckpoint]);

  const wrapperCls = fullscreen
    ? "fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex flex-col justify-between gap-3"
    : `w-full rounded-2xl border ${compact ? "p-3 sm:p-4 space-y-3" : "p-4 sm:p-5 space-y-3.5"}`;

  const mainGridCls = fullscreen
    ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_465px] xl:grid-cols-[minmax(0,1fr)_485px] gap-4 items-stretch flex-1"
    : "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_460px] 2xl:grid-cols-[minmax(0,1fr)_475px] gap-3.5 items-stretch";

  const stageHeight = fullscreen
    ? "h-[54dvh] min-h-[360px] max-h-[620px]"
    : compact
      ? "h-[360px] sm:h-[420px]"
      : "h-[380px] sm:h-[450px]";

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
      {/* ZONE 1: Clean 4-Control Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: "#0284c7" }} />
            <span>How a Full Project Runs on Quadillar</span>
          </div>
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-mono"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#d4d4d8",
            }}
          >
            Month {stamp.month} of 18 • {beat.levelLabel} •{" "}
            <strong style={{ color: "#0284c7" }}>{stamp.physicalPct}% Built</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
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
            <span>{playing ? "Pause" : activeCheckpoint ? "Resume" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            title="Change playback speed"
            className="h-8 px-2.5 rounded-lg text-[11px] font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#e4e4e7",
            }}
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            title="Toggle spoken voiceover"
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: voiceOn ? "#0284c7" : isLight ? "#f8fafc" : "#181c24",
              color: voiceOn ? "#ffffff" : isLight ? "#334155" : "#e4e4e7",
              border: `1px solid ${voiceOn ? "#0284c7" : isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceOn ? "Voice On" : "Voice"}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#e4e4e7",
            }}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      {/* ZONE 2: Wide 3D Stage + Fixed-Width Portrait Phone/Watch/PC Twin Dock */}
      <div className={mainGridCls}>
        {/* Left: Clean 3D Building + Live Site Command Toast + Plain-English Dialogue Box */}
        <div className="flex flex-col gap-2.5 min-w-0">
          <div
            className="relative rounded-xl overflow-hidden flex-1"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#111318",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {/* Live Interactive Effect Confirmation Banner on the 3D Site */}
            {liveEffectBanner && (
              <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex justify-center">
                <div
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-mono font-bold shadow-lg"
                  style={{
                    backgroundColor: "#0f172a",
                    color: "#ffffff",
                    border: "1px solid #38bdf8",
                  }}
                >
                  <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: "#38bdf8" }} />
                  <span>{liveEffectBanner}</span>
                </div>
              </div>
            )}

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
                <RotateCcw className="h-3 w-3" /> Auto Camera
              </button>
            )}

            <div ref={mountRef} className={`w-full ${stageHeight}`} />
          </div>

          {/* Plain-English Story Dialogue Box (Never Covers Building) */}
          <div
            className="rounded-xl p-3 sm:p-3.5 space-y-1.5"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#141820",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              borderLeft: `4px solid ${toneHex(beat.tone)}`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wide"
                style={{ color: toneHex(beat.tone) }}
              >
                {beat.stageBadge} ({beatIdx + 1}/{CINEMA_STORY_BEATS.length})
              </span>
              <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                {activeCheckpoint
                  ? "Paused for interactive demo →"
                  : voiceOn
                    ? "Voiceover speaking"
                    : "Drag 3D building to inspect anytime"}
              </span>
            </div>

            <div className="text-xs sm:text-sm font-semibold leading-snug">
              {beat.nowHappening}
            </div>
            <div
              className="text-[11px] sm:text-xs leading-relaxed"
              style={{ color: isLight ? "#475569" : "#a1a1aa" }}
            >
              {beat.plainExplanation}
            </div>

            <div
              className="h-1 w-full rounded-full overflow-hidden"
              style={{ backgroundColor: isLight ? "#e2e8f0" : "#27272a" }}
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{ width: `${beatProgressPct}%`, backgroundColor: toneHex(beat.tone) }}
              />
            </div>
          </div>
        </div>

        {/* Right: Fixed-Width Stakeholder Screen Twin Dock (Zero Vertical Dead Space) */}
        <div
          className="rounded-xl p-3 flex flex-col gap-2.5"
          style={{
            backgroundColor: isLight ? "#f8fafc" : "#141820",
            border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
          }}
        >
          <StakeholderDeviceStage
            beat={beat}
            dateLabel={stamp.dateLabel}
            isLight={isLight}
            fullscreen={fullscreen}
            siteEffects={{
              craneLocked,
              defectCleared,
              gateFlagged,
              droneBoostActive,
            }}
            activeCheckpoint={activeCheckpoint}
            resumingAfterAction={resumingAfterAction}
            onSkipCheckpoint={handleSkipCheckpoint}
            onTriggerAction={handleDeviceAction}
          />
        </div>
      </div>

      {/* ZONE 3: Timeline Scrubber + 7 Plain-English Steps + 3-Part Story Strip */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-mono shrink-0" style={{ color: "#64748b" }}>
            Start
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => {
              setPlaying(false);
              setActiveCheckpoint(null);
              lastSpokenBeatRef.current = null;
              setProgress(Number(e.target.value));
            }}
            aria-label="Project timeline slider"
            className="flex-1 h-1.5 rounded-lg cursor-pointer accent-sky-600"
          />
          <span className="text-[10px] font-mono shrink-0" style={{ color: "#64748b" }}>
            Handover
          </span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0">
          {SIMPLE_CHAPTER_BUTTONS.map((ch) => {
            const active = ch.index === beat.chapterIndex;
            const passed = progress >= ch.tEnd;
            return (
              <button
                key={ch.title}
                type="button"
                onClick={() => jumpToChapter(ch.index)}
                className="min-w-[116px] lg:min-w-0 shrink-0 rounded-lg px-2 py-1.5 text-left transition cursor-pointer"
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
                <div className="text-[10px] font-mono font-semibold truncate">{ch.title}</div>
                <div className="text-[9px] truncate opacity-75">{ch.subtitle}</div>
              </button>
            );
          })}
        </div>

        {/* Dead-Simple 3-Step Story Strip */}
        <div
          className="rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]"
          style={{
            backgroundColor: isLight ? "#f8fafc" : "#141820",
            border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
          }}
        >
          <span className="font-semibold">1. {beat.signalFlow.caught}</span>
          <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
          <span className="font-semibold" style={{ color: "#0284c7" }}>
            2. {beat.signalFlow.checked}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
          <span className="font-semibold">3. {beat.signalFlow.updated}</span>
        </div>
      </div>
    </section>
  );
}
