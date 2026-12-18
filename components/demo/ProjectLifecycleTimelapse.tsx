"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume1,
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
  getNarratorScriptForBeat,
  SIMPLE_CHAPTER_BUTTONS,
  VOICE_INGRESS_BY_BEAT,
  type DeviceSiteAction,
} from "@/lib/demo/cinemaStoryBeats";
import {
  CinemaAudioDirector,
  type SpeechProgressEvent,
  type SpokenLang,
} from "@/lib/demo/cinemaAudioDirector";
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

const BASE_LOOP_DURATION_SEC = 74;

const GUIDED_CHECKPOINTS: Array<GuidedCheckpointPrompt & { triggerT: number }> = [
  {
    beatId: "beat-03-b1-halt",
    triggerT: 0.142,
    targetDevice: "PHONE",
    isVoiceIngress: true,
    headline: "VOICE INGRESS 1 of 2 • BASEMENT LEAK",
    instruction:
      "Pick English, हिन्दी, or Hinglish on the Phone and tap 'Record Voice Note' (or speak into your real mic) to pause the basement pour in 3D.",
  },
  {
    beatId: "beat-06-wind-lock",
    triggerT: 0.372,
    targetDevice: "WATCH",
    headline: "TRY WATCH CONTROL • CRANE WIND STOP",
    instruction:
      "Tap the Owner Watch button below to freeze or resume Tower Crane TC-01 directly on the 3D site.",
  },
  {
    beatId: "beat-08-l5-holds",
    triggerT: 0.545,
    targetDevice: "PHONE",
    headline: "TRY PHONE APPROVAL • FLOOR 5 HOLD",
    instruction:
      "Tap 'Approve Fix in 3D' on the Phone below to turn Floor 5 green and switch the Office PC from PAYOUT LOCKED to SAFE TO PAY.",
  },
  {
    beatId: "beat-09-steel-audit",
    triggerT: 0.652,
    targetDevice: "PHONE",
    isVoiceIngress: true,
    headline: "VOICE INGRESS 2 of 2 • STEEL SHORTAGE",
    instruction:
      "Pick English, हिन्दी, or Hinglish on the Phone and tap 'Record Voice Note' to trigger the 3D North Gate alarm and deduct ₹72,800 automatically.",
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
  const audioRef = useRef<CinemaAudioDirector | null>(null);
  const lastChapterRef = useRef<number>(initialStage);
  const lastNarratedKeyRef = useRef<string | null>(null);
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
  const [speed, setSpeed] = useState<1 | 2 | 0.5>(1);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  // Audio Director & Live Transcription State
  const [narratorEnabled, setNarratorEnabled] = useState<boolean>(true);
  const [volumeLevel, setVolumeLevel] = useState<0 | 0.5 | 1>(1);
  const [liveTranscript, setLiveTranscript] = useState<SpeechProgressEvent | null>(null);

  // Multilingual Audio Ingress State (English / Hindi / Hinglish)
  const [ingressLang, setIngressLang] = useState<SpokenLang>("hinglish");
  const [ingressRecording, setIngressRecording] = useState<boolean>(false);
  const [ingressRealMic, setIngressRealMic] = useState<boolean>(false);
  const [ingressLiveText, setIngressLiveText] = useState<string>("");
  const [completedIngressBeats, setCompletedIngressBeats] = useState<string[]>([]);
  const [parsedIngressSummary, setParsedIngressSummary] = useState<{
    location: string;
    issue: string;
    impact: string;
  } | null>(null);

  // Interactive Phone/Watch -> 3D Site Control + Guided Checkpoint State
  const [craneLocked, setCraneLocked] = useState<boolean | null>(null);
  const [defectCleared, setDefectCleared] = useState<boolean | null>(null);
  const [gateFlagged, setGateFlagged] = useState<boolean | null>(null);
  const [b1VoiceHold, setB1VoiceHold] = useState<boolean | null>(null);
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

  // Initialize Glitch-Free Audio Director once
  useEffect(() => {
    const dir = new CinemaAudioDirector();
    dir.setVolume(volumeLevel);
    dir.setMuted(!narratorEnabled || volumeLevel === 0);
    audioRef.current = dir;
    return () => {
      dir.dispose();
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioRef.current?.setVolume(volumeLevel);
    audioRef.current?.setMuted(!narratorEnabled || volumeLevel === 0);
  }, [narratorEnabled, volumeLevel]);

  // Pause audio cleanly if browser tab is hidden
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) audioRef.current?.stop();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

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

  // Background Voice Director: narrates every beat & verbally prompts every interactive checkpoint (never glitches or overlaps!)
  const speakBeatOrPrompt = useCallback(
    (force = false) => {
      if (!audioRef.current || ingressRecording) return;
      if (!playing && !activeCheckpoint && !force) {
        audioRef.current.stop();
        return;
      }

      const ingressSpec = VOICE_INGRESS_BY_BEAT[beat.id];
      const key = activeCheckpoint ? `cp:${activeCheckpoint.beatId}` : `beat:${beat.id}`;
      if (!force && lastNarratedKeyRef.current === key) return;
      lastNarratedKeyRef.current = key;

      const textToSpeak = activeCheckpoint
        ? activeCheckpoint.isVoiceIngress && ingressSpec
          ? ingressSpec.narratorPrompt
          : activeCheckpoint.instruction
        : getNarratorScriptForBeat(beat);

      audioRef.current.speak({
        text: textToSpeak,
        language: "en",
        source: "NARRATOR",
        rate: speed === 2 ? 1.18 : speed === 0.5 ? 0.92 : 1.04,
        onProgress: (ev) => setLiveTranscript(ev),
      });
    },
    [beat, playing, activeCheckpoint, ingressRecording, speed]
  );

  useEffect(() => {
    speakBeatOrPrompt(false);
  }, [speakBeatOrPrompt]);

  useEffect(
    () => () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (droneTimerRef.current) clearTimeout(droneTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    },
    []
  );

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
      setB1VoiceHold(null);
      setIngressLiveText("");
      setParsedIngressSummary(null);
      engineRef.current?.setSiteOverrides({
        craneLocked: null,
        defectCleared: null,
        gateFlagged: null,
        b1VoiceHold: null,
        droneBoostNonce,
        pulseTarget: null,
      });
      onStageChange?.(beat.chapterIndex, null);
    }
  }, [progress, beat.chapterIndex, droneBoostNonce, onStageChange]);

  // Smooth 60fps playback with 4 Guided Checkpoints (including 2 Multilingual Voice Ingress moments)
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
                isVoiceIngress: cp.isVoiceIngress,
                headline: cp.headline,
                instruction: cp.instruction,
              });
              return cp.triggerT;
            }
          }

          if (next >= 1) {
            triggeredCheckpointsRef.current.clear();
            setCompletedIngressBeats([]);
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

  const showToast = useCallback((msg: string) => {
    setLiveEffectBanner(msg);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setLiveEffectBanner(null), 5400);
  }, []);

  const scheduleAutoResumeIfCheckpoint = useCallback(() => {
    if (!activeCheckpoint) return;
    setActiveCheckpoint(null);
    setResumingAfterAction(true);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      setResumingAfterAction(false);
      setPlaying(true);
    }, 2800);
  }, [activeCheckpoint]);

  // Execute Multilingual Audio Ingress -> Backend /api/v2/cinema-narration -> Real 3D & Screen Impact!
  const finalizeVoiceIngress = useCallback(
    async (spokenText: string, lang: SpokenLang, beatId: string) => {
      setIngressRecording(false);
      setIngressRealMic(false);
      audioRef.current?.playCue("ingress_done");

      let extracted = {
        location: beatId === "beat-09-steel-audit" ? "North Gate Weighbridge (WB-0608)" : "Basement B1 • Grid A-1",
        issue: beatId === "beat-09-steel-audit" ? "-560 kg (-2.84%) Steel Shortage" : "18mm Waterproof Seal Shift",
        impact:
          beatId === "beat-09-steel-audit"
            ? "₹72,800 Auto-Deducted & Entry Held in 3D"
            : "Basement B1 Pour Locked in 3D • Leak Prevented",
      };

      try {
        const res = await fetch("/api/v2/cinema-narration", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: spokenText, language: lang, beatId }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            extracted?: { location?: string; issue?: string; impact?: string };
          };
          if (data.extracted?.impact) {
            extracted = {
              location: data.extracted.location || extracted.location,
              issue: data.extracted.issue || extracted.issue,
              impact: data.extracted.impact,
            };
          }
        }
      } catch {
        // Clean deterministic fallback already prepared
      }

      setParsedIngressSummary(extracted);
      setCompletedIngressBeats((prev) => (prev.includes(beatId) ? prev : [...prev, beatId]));

      // Apply unmistakable live 3D site reaction!
      if (beatId === "beat-09-steel-audit") {
        setGateFlagged(true);
        engineRef.current?.setSiteOverrides({
          craneLocked,
          defectCleared,
          gateFlagged: true,
          b1VoiceHold,
          droneBoostNonce,
          pulseTarget: "GATE",
        });
        showToast(`Voice Ingress (${lang.toUpperCase()}) → North Gate ANPR Fired & ₹72,800 Deducted!`);
      } else {
        setB1VoiceHold(true);
        setDefectCleared(false);
        engineRef.current?.setSiteOverrides({
          craneLocked,
          defectCleared: false,
          gateFlagged,
          b1VoiceHold: true,
          droneBoostNonce,
          pulseTarget: "B1",
        });
        showToast(`Voice Ingress (${lang.toUpperCase()}) → Basement B1 Pour Paused in 3D!`);
      }

      scheduleAutoResumeIfCheckpoint();
    },
    [craneLocked, defectCleared, gateFlagged, b1VoiceHold, droneBoostNonce, showToast, scheduleAutoResumeIfCheckpoint]
  );

  const handleTriggerVoiceIngress = useCallback(
    (useRealMic: boolean) => {
      const spec = VOICE_INGRESS_BY_BEAT[beat.id];
      if (!spec || !audioRef.current) return;

      setPlaying(false);
      setIngressRecording(true);
      setParsedIngressSummary(null);

      const sampleText = spec.samples[ingressLang];

      const runSimulatedVoice = () => {
        setIngressRealMic(false);
        audioRef.current?.playCue("mic_start");
        setIngressLiveText("");
        audioRef.current?.speak({
          text: sampleText,
          language: ingressLang,
          source: "INGRESS",
          rate: 1.06,
          onProgress: (ev) => {
            setLiveTranscript(ev);
            setIngressLiveText(ev.words.slice(0, ev.activeWordIndex + 1).join(" "));
          },
          onDone: () => {
            void finalizeVoiceIngress(sampleText, ingressLang, beat.id);
          },
        });
      };

      if (useRealMic) {
        setIngressRealMic(true);
        setIngressLiveText("Speak now in English, Hindi, or Hinglish...");
        const started = audioRef.current.startLiveMic({
          language: ingressLang,
          onInterim: (txt) => {
            setIngressLiveText(txt);
            const words = txt.split(/\s+/).filter(Boolean);
            setLiveTranscript({
              text: txt,
              words,
              activeWordIndex: Math.max(0, words.length - 1),
              speaking: true,
              source: "INGRESS",
              language: ingressLang,
            });
          },
          onFinal: (txt) => {
            setIngressLiveText(txt);
            void finalizeVoiceIngress(txt, ingressLang, beat.id);
          },
          onError: () => {
            // Smooth fallback to realistic spoken multilingual sample so demo NEVER stalls on stage!
            runSimulatedVoice();
          },
        });
        if (!started) runSimulatedVoice();
      } else {
        runSimulatedVoice();
      }
    },
    [beat.id, ingressLang, finalizeVoiceIngress]
  );

  const handleSkipCheckpoint = useCallback(() => {
    audioRef.current?.stop();
    setIngressRecording(false);
    setIngressRealMic(false);
    setActiveCheckpoint(null);
    setResumingAfterAction(false);
    setPlaying(true);
  }, []);

  // Standard Phone / Watch -> 3D Site Controls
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
        audioRef.current?.playCue(nextCrane ? "alert" : "ingress_done");
      } else if (action.kind === "TOGGLE_DEFECT_CLEAR") {
        const currentlyCleared = defectCleared === true;
        nextDefect = !currentlyCleared;
        setDefectCleared(nextDefect);
        if (nextDefect) setB1VoiceHold(false);
        pulseTarget = beat.id === "beat-03-b1-halt" ? "B1" : "L5";
        msg = nextDefect ? action.bannerOn : action.bannerOff;
        audioRef.current?.playCue(nextDefect ? "ingress_done" : "alert");
      } else if (action.kind === "FLAG_GATE") {
        const currentlyFlagged = gateFlagged === true;
        nextGate = !currentlyFlagged;
        setGateFlagged(nextGate);
        pulseTarget = "GATE";
        msg = nextGate ? action.bannerOn : action.bannerOff;
        audioRef.current?.playCue(nextGate ? "alert" : "ingress_done");
      } else {
        nextNonce = droneBoostNonce + 1;
        setDroneBoostNonce(nextNonce);
        setDroneBoostActive(true);
        pulseTarget = "DRONE";
        audioRef.current?.playCue("mic_start");
        if (droneTimerRef.current) clearTimeout(droneTimerRef.current);
        droneTimerRef.current = setTimeout(() => setDroneBoostActive(false), 7500);
      }

      engineRef.current?.setSiteOverrides({
        craneLocked: nextCrane,
        defectCleared: nextDefect,
        gateFlagged: nextGate,
        b1VoiceHold: nextDefect ? false : b1VoiceHold,
        droneBoostNonce: nextNonce,
        pulseTarget,
      });

      showToast(msg);
      scheduleAutoResumeIfCheckpoint();
    },
    [craneLocked, defectCleared, gateFlagged, b1VoiceHold, droneBoostNonce, beat.id, showToast, scheduleAutoResumeIfCheckpoint]
  );

  const jumpToChapter = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(SIMPLE_CHAPTER_BUTTONS.length - 1, idx));
    const target = SIMPLE_CHAPTER_BUTTONS[clamped];
    audioRef.current?.stop();
    lastNarratedKeyRef.current = null;
    setIngressRecording(false);
    setIngressRealMic(false);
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
    setPlaying((p) => {
      if (p) audioRef.current?.stop();
      return !p;
    });
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 0.5 : 1));
  };

  const cycleVolume = () => {
    setVolumeLevel((prev) => {
      const next = prev === 1 ? 0.5 : prev === 0.5 ? 0 : 1;
      setNarratorEnabled(next > 0);
      return next;
    });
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
        if (activeCheckpoint) handleSkipCheckpoint();
        else setPlaying((p) => !p);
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
    ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_470px] xl:grid-cols-[minmax(0,1fr)_490px] gap-4 items-stretch flex-1"
    : "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_464px] 2xl:grid-cols-[minmax(0,1fr)_480px] gap-3.5 items-stretch";

  const stageHeight = fullscreen
    ? "h-[52dvh] min-h-[340px] max-h-[600px]"
    : compact
      ? "h-[350px] sm:h-[410px]"
      : "h-[370px] sm:h-[440px]";

  const displayedTranscriptWords =
    liveTranscript?.words && liveTranscript.words.length > 0
      ? liveTranscript.words
      : getNarratorScriptForBeat(beat).split(/\s+/);
  const displayedActiveWord = liveTranscript?.activeWordIndex ?? -1;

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
      {/* ZONE 1: Clean Header Bar + Audio Director Controls */}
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

        {/* Simple Playback + Audio Director Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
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

          {/* Narrator Audio On/Off + Volume Cycle */}
          <button
            type="button"
            onClick={() => {
              const next = !narratorEnabled;
              setNarratorEnabled(next);
              if (next && volumeLevel === 0) setVolumeLevel(1);
              if (next) setTimeout(() => speakBeatOrPrompt(true), 40);
            }}
            title="Toggle Background Narrator Audio"
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: narratorEnabled && volumeLevel > 0 ? "#0284c7" : isLight ? "#f8fafc" : "#181c24",
              color: narratorEnabled && volumeLevel > 0 ? "#ffffff" : isLight ? "#334155" : "#e4e4e7",
              border: `1px solid ${narratorEnabled && volumeLevel > 0 ? "#0284c7" : isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            {!narratorEnabled || volumeLevel === 0 ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : volumeLevel < 1 ? (
              <Volume1 className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {narratorEnabled && volumeLevel > 0 ? "Audio On" : "Muted"}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleVolume}
            title="Cycle Audio Volume (100% / 50% / Mute)"
            className="h-8 px-2 rounded-lg text-[10px] font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#475569" : "#a1a1aa",
            }}
          >
            {Math.round(volumeLevel * 100)}%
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
        {/* Left: Clean 3D Building + Live Word-by-Word Narrator & Voice Ingress Transcription Box */}
        <div className="flex flex-col gap-2.5 min-w-0">
          <div
            className="relative rounded-xl overflow-hidden flex-1"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#111318",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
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

          {/* Live Synchronized Narration & Voice Ingress Transcript Box */}
          <div
            className="rounded-xl p-3 sm:p-3.5 space-y-2"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#141820",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              borderLeft: `4px solid ${liveTranscript?.source === "INGRESS" ? "#0284c7" : toneHex(beat.tone)}`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wide"
                  style={{
                    color: liveTranscript?.source === "INGRESS" ? "#0284c7" : toneHex(beat.tone),
                  }}
                >
                  {liveTranscript?.source === "INGRESS" ? (
                    <>
                      <Mic className="h-3 w-3" />
                      LIVE FIELD AUDIO INGRESS ({liveTranscript.language.toUpperCase()})
                    </>
                  ) : (
                    <>
                      {beat.stageBadge} ({beatIdx + 1}/{CINEMA_STORY_BEATS.length})
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakBeatOrPrompt(true)}
                  className="text-[10px] font-mono underline cursor-pointer"
                  style={{ color: "#0284c7" }}
                >
                  Replay Voice
                </button>
                <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                  {liveTranscript?.speaking ? "● Live Transcript" : "Live Captions"}
                </span>
              </div>
            </div>

            {/* Word-by-Word Highlighted Live Transcription */}
            <div className="text-xs sm:text-[13px] leading-relaxed font-medium">
              {displayedTranscriptWords.map((word, idx) => {
                const isCurrent = idx === displayedActiveWord;
                const isSpoken = displayedActiveWord >= 0 && idx < displayedActiveWord;
                return (
                  <span
                    key={`${idx}-${word}`}
                    className="inline-block mr-1 rounded px-0.5 transition-colors duration-100"
                    style={{
                      backgroundColor: isCurrent
                        ? isLight
                          ? "#e0f2fe"
                          : "#0c4a6e"
                        : "transparent",
                      color: isCurrent
                        ? isLight
                          ? "#0369a1"
                          : "#bae6fd"
                        : isSpoken
                          ? isLight
                            ? "#0f172a"
                            : "#f8fafc"
                          : isLight
                            ? "#64748b"
                            : "#94a3b8",
                      fontWeight: isCurrent ? 700 : isSpoken ? 600 : 500,
                    }}
                  >
                    {word}
                  </span>
                );
              })}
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

        {/* Right: Fixed-Width Stakeholder Screen Twin Dock */}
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
              b1VoiceHold,
              droneBoostActive,
            }}
            activeCheckpoint={activeCheckpoint}
            resumingAfterAction={resumingAfterAction}
            voiceIngressState={{
              recording: ingressRecording,
              listeningRealMic: ingressRealMic,
              language: ingressLang,
              liveText: ingressLiveText,
              completedBeatIds: completedIngressBeats,
              parsedSummary: parsedIngressSummary,
            }}
            onSelectIngressLang={(lg) => {
              setIngressLang(lg);
              setIngressLiveText("");
            }}
            onTriggerVoiceIngress={handleTriggerVoiceIngress}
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
              audioRef.current?.stop();
              setPlaying(false);
              setActiveCheckpoint(null);
              lastNarratedKeyRef.current = null;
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
