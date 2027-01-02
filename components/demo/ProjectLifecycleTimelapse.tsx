"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Radio,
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
import { isSandboxMode } from "@/lib/sandbox/mode";
import { getTimelineStamp } from "@/lib/demo/cinemaTimelineData";
import {
  CINEMA_VIDEO_MANIFEST,
  getVideoClipForBeat,
} from "@/lib/demo/cinemaVideoManifest";
import {
  CINEMA_STORY_BEATS,
  getActiveStoryBeat,
  getIngressAudioUrl,
  getNarratorAudioUrl,
  getNarratorDisplayLine,
  HINGLISH_EXTRA_LINES,
  SIMPLE_CHAPTER_BUTTONS,
  VOICE_INGRESS_BY_BEAT,
  type StoryDialogueBeat,
} from "@/lib/demo/cinemaStoryBeats";
import {
  CinemaAudioDirector,
  type NarratorLang,
  type SpeechProgressEvent,
  type SpokenLang,
} from "@/lib/demo/cinemaAudioDirector";
import {
  StakeholderDeviceStage,
  type QuadmaxLiveDemoState,
} from "@/components/demo/StakeholderDeviceStage";

interface ProjectLifecycleTimelapseProps {
  theme?: "auto" | "dark" | "light";
  compact?: boolean;
  initialStage?: number;
  autoPlay?: boolean;
  onStageChange?: (stageIndex: number, focusElementId: QctHqElementId | null) => void;
}

function detectCurrentAppTheme(): CinemaThemeMode {
  if (typeof window === "undefined") return "dark";
  const html = document.documentElement;
  const body = document.body;
  const dataTheme = (html.getAttribute("data-theme") || body.getAttribute("data-theme") || "").toLowerCase();
  if (dataTheme === "light") return "light";
  if (dataTheme === "dark") return "dark";
  if (
    html.classList.contains("ql-theme-light") ||
    body.classList.contains("ql-theme-light") ||
    html.classList.contains("light") ||
    body.classList.contains("light")
  ) {
    return "light";
  }
  return "dark";
}

function toneHex(tone: "info" | "warn" | "hold" | "ok", isLight = false): string {
  switch (tone) {
    case "hold":
      return isLight ? "#b91c1c" : "#f87171";
    case "warn":
      return isLight ? "#b45309" : "#fbbf24";
    case "ok":
      return isLight ? "#047857" : "#34d399";
    default:
      return isLight ? "#0369a1" : "#38bdf8";
  }
}

export function ProjectLifecycleTimelapse({
  theme = "auto",
  compact = false,
  initialStage = 0,
  autoPlay = false,
  onStageChange,
}: ProjectLifecycleTimelapseProps) {
  const startFocus = SIMPLE_CHAPTER_BUTTONS[initialStage]?.tFocus ?? 0.005;
  const initialProgress = initialStage === 0 ? 0.005 : startFocus;

  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqCinemaEngineHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [preferVideoMode, setPreferVideoMode] = useState<boolean>(CINEMA_VIDEO_MANIFEST.enabled);
  const [videoLoadFailed, setVideoLoadFailed] = useState<boolean>(false);
  const audioRef = useRef<CinemaAudioDirector | null>(null);

  // High-frequency refs (60fps engine progression with ZERO React re-render storm)
  const progressRef = useRef<number>(initialProgress);
  const beatStartTRef = useRef<number>(initialProgress);
  const beatPhaseProgressRef = useRef<number>(0);
  const lastUiSyncMsRef = useRef<number>(0);

  const sequenceTokenRef = useRef<number>(0);
  const beatBusyRef = useRef<boolean>(false);
  const beatCompletedIdRef = useRef<string | null>(null);
  const lastStartedBeatRef = useRef<string | null>(null);
  const lastChapterRef = useRef<number>(initialStage);
  const lastBeatIdRef = useRef<string>(getActiveStoryBeat(initialProgress).id);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const [resolvedTheme, setResolvedTheme] = useState<CinemaThemeMode>(
    theme === "light" ? "light" : "dark"
  );
  const isLight = resolvedTheme === "light";

  const [progress, setProgress] = useState<number>(initialProgress);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [tempo, setTempo] = useState<1 | 1.15 | 1.5>(1);
  const [narratorLang, setNarratorLang] = useState<NarratorLang>("en");
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);

  const [narratorEnabled, setNarratorEnabled] = useState<boolean>(true);
  const [volumeLevel, setVolumeLevel] = useState<0 | 0.5 | 1>(1);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [liveTranscript, setLiveTranscript] = useState<SpeechProgressEvent | null>(null);

  const [autoTapTarget, setAutoTapTarget] = useState<"PHONE" | "WATCH" | "QUADMAX" | null>(null);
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
  const [quadmaxState, setQuadmaxState] = useState<QuadmaxLiveDemoState>({
    phase: "IDLE",
    questionText: "",
    answerText: "",
  });

  const [craneLocked, setCraneLocked] = useState<boolean | null>(null);
  const [defectCleared, setDefectCleared] = useState<boolean | null>(null);
  const [gateFlagged, setGateFlagged] = useState<boolean | null>(null);
  const [b1VoiceHold, setB1VoiceHold] = useState<boolean | null>(null);
  const [droneBoostNonce, setDroneBoostNonce] = useState<number>(0);
  const [droneBoostActive, setDroneBoostActive] = useState<boolean>(false);
  const [liveEffectBanner, setLiveEffectBanner] = useState<string | null>(null);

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

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }, []);

  const showToast = useCallback(
    (msg: string) => {
      setLiveEffectBanner(msg);
      scheduleTimer(() => setLiveEffectBanner(null), 5000);
    },
    [scheduleTimer]
  );

  const activeVideoClip = useMemo(
    () => (CINEMA_VIDEO_MANIFEST.enabled && preferVideoMode && !videoLoadFailed ? getVideoClipForBeat(beat.id) : null),
    [beat.id, preferVideoMode, videoLoadFailed]
  );

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeVideoClip) return;
    vid.playbackRate = tempo;
    if (playing) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [activeVideoClip, playing, tempo]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeVideoClip || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    const span = Math.max(0.001, beat.tEnd - beat.tStart);
    const localU = Math.max(0, Math.min(1, (progress - beat.tStart) / span));
    const targetSec = localU * vid.duration;
    if (Math.abs(vid.currentTime - targetSec) > 0.12) {
      vid.currentTime = targetSec;
    }
  }, [activeVideoClip, beat.tEnd, beat.tStart, progress]);

    const setProgressImmediately = useCallback((nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    progressRef.current = clamped;
    beatStartTRef.current = clamped;
    beatPhaseProgressRef.current = 0;
    beatCompletedIdRef.current = null;
    lastUiSyncMsRef.current = performance.now();
    engineRef.current?.setProgress(clamped);
    const vid = videoRef.current;
    if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
      const span = Math.max(0.001, beat.tEnd - beat.tStart);
      const localU = Math.max(0, Math.min(1, (clamped - beat.tStart) / span));
      try {
        vid.currentTime = localU * vid.duration;
      } catch {}
    }
    setProgress(clamped);
  }, []);

  useEffect(() => {
    const dir = new CinemaAudioDirector();
    dir.setVolume(volumeLevel);
    dir.setMuted(!narratorEnabled || volumeLevel === 0);
    dir.setAutoplayBlockedListener((blocked) => setAutoplayBlocked(blocked));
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

  useEffect(() => {
    audioRef.current?.setPlaybackRate(tempo);
  }, [tempo]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        sequenceTokenRef.current++;
        beatBusyRef.current = false;
        beatCompletedIdRef.current = null;
        audioRef.current?.stop();
      } else if (playing) {
        lastStartedBeatRef.current = null;
        setProgress(progressRef.current);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [playing]);

  useEffect(
    () => () => {
      clearScheduledTimers();
    },
    [clearScheduledTimers]
  );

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

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    audioRef.current?.unlockFromUserGesture();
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

  useEffect(() => {
    if (!mountRef.current) return;
    const startTheme = theme === "auto" ? detectCurrentAppTheme() : theme;
    const handle = mountQctHqCinemaEngine(
      mountRef.current,
      startTheme,
      () => setAutoCamera(false)
    );
    handle.setProgress(progressRef.current);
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

  // Clean chapter & intra-chapter override resets (prevents B1 hold bleeding into Beat 4 or crane lock into Beat 7)
  useEffect(() => {
    const chapterChanged = beat.chapterIndex !== lastChapterRef.current;
    const beatChanged = beat.id !== lastBeatIdRef.current;

    if (chapterChanged) {
      lastChapterRef.current = beat.chapterIndex;
      lastBeatIdRef.current = beat.id;
      setCraneLocked(null);
      setDefectCleared(null);
      setGateFlagged(null);
      setB1VoiceHold(null);
      setIngressLiveText("");
      setParsedIngressSummary(null);
      setAutoTapTarget(null);
      engineRef.current?.setSiteOverrides({
        craneLocked: null,
        defectCleared: null,
        gateFlagged: null,
        b1VoiceHold: null,
        droneBoostNonce,
        pulseTarget: null,
      });
      setAutoCamera(true);
      engineRef.current?.setAutoCamera(true);
      onStageChange?.(beat.chapterIndex, null);
    } else if (beatChanged) {
      lastBeatIdRef.current = beat.id;
      if (beat.id === "stage-03-curing") {
        setB1VoiceHold(null);
        setDefectCleared(null);
        setIngressLiveText("");
        setParsedIngressSummary(null);
        engineRef.current?.setSiteOverrides({
          craneLocked,
          defectCleared: null,
          gateFlagged,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: null,
        });
      } else if (beat.id === "stage-05-steel") {
        setCraneLocked(null);
        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared,
          gateFlagged,
          b1VoiceHold,
          droneBoostNonce,
          pulseTarget: null,
        });
      }
    }
  }, [beat.chapterIndex, beat.id, craneLocked, defectCleared, gateFlagged, b1VoiceHold, droneBoostNonce, onStageChange]);

  const playStudioStep = useCallback(
    (
      token: number,
      opts: {
        audioUrl: string;
        displayText: string;
        language: SpokenLang;
        source: SpeechProgressEvent["source"];
        phaseStart?: number;
        phaseEnd?: number;
        rate?: number;
        onWord?: (ev: SpeechProgressEvent) => void;
      }
    ) =>
      new Promise<boolean>((resolve) => {
        if (token !== sequenceTokenRef.current || !audioRef.current) {
          resolve(false);
          return;
        }
        const pStart = opts.phaseStart ?? 0;
        const pEnd = opts.phaseEnd ?? 1;
        audioRef.current.playClip({
          audioUrl: opts.audioUrl,
          displayText: opts.displayText,
          language: opts.language,
          source: opts.source,
          rate: opts.rate ?? tempo,
          onClock: (clipP) => {
            if (token !== sequenceTokenRef.current) return;
            beatPhaseProgressRef.current = Math.max(
              beatPhaseProgressRef.current,
              pStart + (pEnd - pStart) * clipP
            );
          },
          onProgress: (ev: SpeechProgressEvent) => {
            if (token !== sequenceTokenRef.current) return;
            setLiveTranscript(ev);
            opts.onWord?.(ev);
          },
          onDone: () => resolve(token === sequenceTokenRef.current),
        });
      }),
    [tempo]
  );

  const waitMs = useCallback(
    (token: number, ms: number) =>
      new Promise<boolean>((resolve) => {
        scheduleTimer(() => resolve(token === sequenceTokenRef.current), ms);
      }),
    [scheduleTimer]
  );

  const applyParsedVoiceIngress = useCallback(
    async (spokenText: string, lang: SpokenLang, beatId: string) => {
      audioRef.current?.playCue("ingress_done");
      let extracted = {
        location: beatId === "stage-05-steel" ? "North Gate Weighbridge (WB-0608)" : "Basement B1 • Grid A-1",
        issue: beatId === "stage-05-steel" ? "-560 kg (-2.84%) Steel Shortage" : "18mm Waterproof Seal Shift",
        impact:
          beatId === "stage-05-steel"
            ? "₹72,800 Auto-Deducted & Entry Held in 3D"
            : "Basement B1 Pour Locked in 3D • Leak Prevented",
      };

      if (isSandboxMode()) {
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
          // Deterministic local extraction already populated
        }
      }

      setParsedIngressSummary(extracted);
      setCompletedIngressBeats((prev) => (prev.includes(beatId) ? prev : [...prev, beatId]));

      if (beatId === "stage-05-steel") {
        setGateFlagged(true);
        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared: null,
          gateFlagged: true,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: "GATE",
        });
        showToast(`Voice Ingress (${lang === "hi" ? "HINDI" : lang.toUpperCase()}) → North Gate Alarm Fired & ₹72,800 Cut!`);
      } else {
        setB1VoiceHold(true);
        setDefectCleared(false);
        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared: false,
          gateFlagged: null,
          b1VoiceHold: true,
          droneBoostNonce,
          pulseTarget: "B1",
        });
        showToast(`Voice Ingress (${lang.toUpperCase()}) → Basement B1 Pour Locked in 3D!`);
      }
    },
    [droneBoostNonce, showToast]
  );

  const runBeatChoreography = useCallback(
    async (targetBeat: StoryDialogueBeat, langOverride?: NarratorLang) => {
      const activeLang = langOverride ?? narratorLang;
      const token = ++sequenceTokenRef.current;
      beatBusyRef.current = true;
      beatStartTRef.current = Math.max(targetBeat.tStart, Math.min(targetBeat.tEnd - 0.002, progressRef.current));
      beatPhaseProgressRef.current = 0;

      setAutoTapTarget(null);
      setIngressRecording(false);
      setIngressRealMic(false);
      setQuadmaxState({ phase: "IDLE", questionText: "", answerText: "" });

      const ingressSpec = VOICE_INGRESS_BY_BEAT[targetBeat.id];
      const hasQuadmax = Boolean(targetBeat.quadmaxSpotlight);
      const isWindOrL5 = targetBeat.id === "stage-04-wind" || targetBeat.id === "stage-06-l5-hold";
      const introPhaseEnd = ingressSpec ? 0.42 : hasQuadmax ? 0.2 : isWindOrL5 ? 0.82 : 0.96;

      const ok1 = await playStudioStep(token, {
        audioUrl: getNarratorAudioUrl(targetBeat.id, activeLang),
        displayText: getNarratorDisplayLine(targetBeat, activeLang),
        language: activeLang,
        source: "NARRATOR",
        phaseStart: 0,
        phaseEnd: introPhaseEnd,
      });
      if (!ok1) return;

      if (ingressSpec) {
        const chosenLang: SpokenLang = ingressSpec.defaultLang;
        setIngressLang(chosenLang);
        setIngressLiveText("");
        setAutoTapTarget("PHONE");
        if (!(await waitMs(token, 380))) return;

        setIngressRecording(true);
        audioRef.current?.playCue("mic_start");
        const dictationText = ingressSpec.samples[chosenLang];
        const okDict = await playStudioStep(token, {
          audioUrl: getIngressAudioUrl(targetBeat.id, chosenLang),
          displayText: dictationText,
          language: chosenLang,
          source: "INGRESS",
          phaseStart: 0.42,
          phaseEnd: 0.78,
          onWord: (ev) => setIngressLiveText(ev.words.slice(0, ev.activeWordIndex + 1).join(" ")),
        });
        if (!okDict) return;

        setIngressRecording(false);
        setAutoTapTarget(null);
        await applyParsedVoiceIngress(dictationText, chosenLang, targetBeat.id);
        if (token !== sequenceTokenRef.current) return;

        if (!(await waitMs(token, 300))) return;
        const afterKey = targetBeat.id === "stage-05-steel" ? "gate-after" : "b1-after";
        const afterText =
          activeLang === "hinglish"
            ? HINGLISH_EXTRA_LINES[afterKey]
            : ingressSpec.afterImpactNarration;

        await playStudioStep(token, {
          audioUrl: `/audio/cinema/${activeLang}/${afterKey}.mp3`,
          displayText: afterText,
          language: activeLang,
          source: "NARRATOR",
          phaseStart: 0.78,
          phaseEnd: 0.98,
        });
        beatPhaseProgressRef.current = 1;
        if (!(await waitMs(token, 350))) return;
        beatCompletedIdRef.current = lastStartedBeatRef.current;
        beatBusyRef.current = false;
        return;
      }

      if (targetBeat.id === "stage-04-wind") {
        setAutoTapTarget("WATCH");
        if (!(await waitMs(token, 350))) return;
        setCraneLocked(true);
        audioRef.current?.playCue("alert");
        engineRef.current?.setSiteOverrides({
          craneLocked: true,
          defectCleared: null,
          gateFlagged: null,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: "CRANE",
        });
        showToast("IS 875 Interlock → Tower Crane TC-01 & TC-02 PTWs locked & HTTP 423 active");
        beatPhaseProgressRef.current = 1;
        if (!(await waitMs(token, 900))) return;
        setAutoTapTarget(null);
        beatCompletedIdRef.current = lastStartedBeatRef.current;
        beatBusyRef.current = false;
        return;
      }

      if (targetBeat.id === "stage-06-l5-hold" && targetBeat.quadmaxSpotlight) {
        const qm = targetBeat.quadmaxSpotlight;
        const qText = activeLang === "hinglish" ? HINGLISH_EXTRA_LINES["quadmax-q"] : qm.ownerQuestion;
        const aText = activeLang === "hinglish" ? HINGLISH_EXTRA_LINES["quadmax-a"] : qm.quadmaxReply;
        setAutoTapTarget("QUADMAX");
        audioRef.current?.playCue("quadmax");
        setQuadmaxState({ phase: "ASKING", questionText: "", answerText: "" });
        const okQ = await playStudioStep(token, {
          audioUrl: `/audio/cinema/${activeLang}/quadmax-q.mp3`,
          displayText: qText,
          language: activeLang,
          source: "QUADMAX_Q",
          phaseStart: 0.45,
          phaseEnd: 0.6,
          onWord: (ev) =>
            setQuadmaxState((prev) => ({
              ...prev,
              phase: "ASKING",
              questionText: ev.words.slice(0, ev.activeWordIndex + 1).join(" "),
            })),
        });
        if (!okQ) return;
        if (!(await waitMs(token, 240))) return;
        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared: false,
          gateFlagged: true,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: "L5",
        });
        setQuadmaxState((prev) => ({ ...prev, phase: "ANSWERING", answerText: "" }));
        const okA = await playStudioStep(token, {
          audioUrl: `/audio/cinema/${activeLang}/quadmax-a.mp3`,
          displayText: aText,
          language: activeLang,
          source: "QUADMAX_A",
          phaseStart: 0.6,
          phaseEnd: 0.9,
          onWord: (ev) =>
            setQuadmaxState((prev) => ({
              ...prev,
              phase: "ANSWERING",
              answerText: ev.words.slice(0, ev.activeWordIndex + 1).join(" "),
            })),
        });
        if (!okA) return;
        setQuadmaxState((prev) => ({ ...prev, phase: "DONE" }));
        setAutoTapTarget("PHONE");
        if (!(await waitMs(token, 320))) return;
        setDefectCleared(true);
        audioRef.current?.playCue("ingress_done");
        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared: true,
          gateFlagged: null,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: "L5",
        });
        showToast("SEOR + NABL Sign-Off → Floor 5 hold cleared & RA-06 unlocked");
        beatPhaseProgressRef.current = 1;
        if (!(await waitMs(token, 950))) return;
        setAutoTapTarget(null);
        beatCompletedIdRef.current = lastStartedBeatRef.current;
        beatBusyRef.current = false;
        return;
      }

      if (targetBeat.quadmaxSpotlight) {
        const qm = targetBeat.quadmaxSpotlight;
        const qText = activeLang === "hinglish" ? HINGLISH_EXTRA_LINES["quadmax-q"] : qm.ownerQuestion;
        const aText = activeLang === "hinglish" ? HINGLISH_EXTRA_LINES["quadmax-a"] : qm.quadmaxReply;

        setAutoTapTarget("QUADMAX");
        audioRef.current?.playCue("quadmax");
        setQuadmaxState({ phase: "ASKING", questionText: "", answerText: "" });

        const okQ = await playStudioStep(token, {
          audioUrl: `/audio/cinema/${activeLang}/quadmax-q.mp3`,
          displayText: qText,
          language: activeLang,
          source: "QUADMAX_Q",
          phaseStart: 0.2,
          phaseEnd: 0.42,
          onWord: (ev) =>
            setQuadmaxState((prev) => ({
              ...prev,
              phase: "ASKING",
              questionText: ev.words.slice(0, ev.activeWordIndex + 1).join(" "),
            })),
        });
        if (!okQ) return;

        if (!(await waitMs(token, 300))) return;

        engineRef.current?.setSiteOverrides({
          craneLocked: null,
          defectCleared: false,
          gateFlagged: true,
          b1VoiceHold: null,
          droneBoostNonce,
          pulseTarget: "QUADMAX",
        });
        showToast("Quadmax AI → Highlighting ₹2.45L Floor 5 holds & ₹72.8K North Gate steel gap in 3D!");

        setQuadmaxState((prev) => ({ ...prev, phase: "ANSWERING", answerText: "" }));
        const okA = await playStudioStep(token, {
          audioUrl: `/audio/cinema/${activeLang}/quadmax-a.mp3`,
          displayText: aText,
          language: activeLang,
          source: "QUADMAX_A",
          phaseStart: 0.42,
          phaseEnd: 0.98,
          onWord: (ev) =>
            setQuadmaxState((prev) => ({
              ...prev,
              phase: "ANSWERING",
              answerText: ev.words.slice(0, ev.activeWordIndex + 1).join(" "),
            })),
        });
        if (!okA) return;

        setQuadmaxState((prev) => ({ ...prev, phase: "DONE" }));
        setAutoTapTarget(null);
        beatPhaseProgressRef.current = 1;
        if (!(await waitMs(token, 550))) return;
        beatCompletedIdRef.current = lastStartedBeatRef.current;
        beatBusyRef.current = false;
        return;
      }

      beatPhaseProgressRef.current = 1;
      if (!(await waitMs(token, 320))) return;
      beatCompletedIdRef.current = lastStartedBeatRef.current;
      beatBusyRef.current = false;
    },
    [narratorLang, playStudioStep, waitMs, applyParsedVoiceIngress, droneBoostNonce, showToast]
  );

  useEffect(() => {
    if (!playing) return;
    if (lastStartedBeatRef.current === beat.id) return;
    lastStartedBeatRef.current = beat.id;
    beatCompletedIdRef.current = null;
    beatBusyRef.current = true;
    void runBeatChoreography(beat);
  }, [playing, beat, runBeatChoreography]);

  // Smooth Audio-Paced 60fps Loop:
  // Pushes continuous progress directly to Three.js via refs (zero 60fps React churn) and syncs UI chrome at ~10Hz + beat transitions.
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!document.hidden) {
        const prev = progressRef.current;
        const curBeat = getActiveStoryBeat(prev);
        let next = prev;

        if (beatBusyRef.current) {
          const endCap = Math.min(0.9985, curBeat.tEnd - 0.0008);
          const span = Math.max(0.001, endCap - beatStartTRef.current);
          const targetT = beatStartTRef.current + span * Math.min(1, beatPhaseProgressRef.current);
          const alpha = 1 - Math.exp(-5.0 * dtSec);
          next = Math.max(prev, prev + (targetT - prev) * alpha);
        } else if (beatCompletedIdRef.current === curBeat.id) {
          // Beat finished its speech & breath -> glide cleanly across into the next beat (or loop cleanly)
          beatCompletedIdRef.current = null;
          const stepIntoNext = Math.min(1, curBeat.tEnd + 0.0005);
          if (curBeat.tEnd >= 1) {
            lastStartedBeatRef.current = null;
            beatStartTRef.current = 0.002;
            beatPhaseProgressRef.current = 0;
            setCompletedIngressBeats([]);
            setLiveTranscript(null);
            setQuadmaxState({ phase: "IDLE", questionText: "", answerText: "" });
            setCraneLocked(null);
            setDefectCleared(null);
            setGateFlagged(null);
            setB1VoiceHold(null);
            engineRef.current?.setSiteOverrides({
              craneLocked: null,
              defectCleared: null,
              gateFlagged: null,
              b1VoiceHold: null,
              droneBoostNonce: 0,
              pulseTarget: null,
            });
            next = 0.002;
          } else {
            next = Math.max(prev + dtSec * 0.015, stepIntoNext);
          }
        }

        progressRef.current = next;
        engineRef.current?.setProgress(next);

        const crossedBeat = getActiveStoryBeat(next).id !== curBeat.id;
        if (crossedBeat || now - lastUiSyncMsRef.current >= 100) {
          lastUiSyncMsRef.current = now;
          setProgress(next);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const stopEverythingCleanly = useCallback(() => {
    sequenceTokenRef.current++;
    beatBusyRef.current = false;
    beatCompletedIdRef.current = null;
    lastStartedBeatRef.current = null;
    clearScheduledTimers();
    audioRef.current?.stop();
    setIngressRecording(false);
    setIngressRealMic(false);
    setAutoTapTarget(null);
  }, [clearScheduledTimers]);

  const handleSwitchNarratorLang = (nextLang: NarratorLang) => {
    audioRef.current?.unlockFromUserGesture();
    if (nextLang === narratorLang) return;
    setNarratorLang(nextLang);
    if (playing) {
      stopEverythingCleanly();
      lastStartedBeatRef.current = beat.id;
      void runBeatChoreography(beat, nextLang);
    }
  };

  const jumpToChapter = useCallback(
    (idx: number) => {
      audioRef.current?.unlockFromUserGesture();
      const clamped = Math.max(0, Math.min(SIMPLE_CHAPTER_BUTTONS.length - 1, idx));
      const target = SIMPLE_CHAPTER_BUTTONS[clamped];
      stopEverythingCleanly();
      lastStartedBeatRef.current = null;
      setProgressImmediately(target.tFocus);
      setPlaying(true);
      engineRef.current?.setAutoCamera(true);
      setAutoCamera(true);
    },
    [stopEverythingCleanly, setProgressImmediately]
  );

  const handleTogglePlay = () => {
    audioRef.current?.unlockFromUserGesture();
    if (playing) {
      stopEverythingCleanly();
      setPlaying(false);
    } else {
      lastStartedBeatRef.current = null;
      setPlaying(true);
    }
  };

  const SPEED_PRESETS = [1, 1.15, 1.5] as const;
  const cycleTempo = useCallback(() => {
    setTempo((prev) => {
      const idx = SPEED_PRESETS.findIndex((s) => Math.abs(s - prev) < 0.02);
      const next = SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
      audioRef.current?.setPlaybackRate(next);
      return next;
    });
  }, []);

  const cycleVolume = () => {
    audioRef.current?.unlockFromUserGesture();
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
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        jumpToChapter(beat.chapterIndex - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        jumpToChapter(beat.chapterIndex + 1);
      } else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setShowCaptions((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen, toggleFullscreen, jumpToChapter, beat.chapterIndex, playing]);

  const wrapperCls = fullscreen
    ? "fixed inset-0 z-50 h-[100dvh] overflow-y-auto overscroll-contain lg:overflow-hidden p-3 sm:p-5 ql-safe-x ql-safe-bottom flex flex-col gap-3"
    : `w-full rounded-2xl border ${compact ? "p-3 sm:p-4 space-y-3" : "p-3.5 sm:p-5 space-y-3.5"}`;

  const mainGridCls = fullscreen
    ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_356px] xl:grid-cols-[minmax(0,1fr)_376px] gap-3.5 items-stretch lg:flex-1 lg:min-h-0"
    : "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_348px] xl:grid-cols-[minmax(0,1fr)_368px] gap-3.5 items-stretch";

  // Explicit mobile height prevents fullscreen flex overlap; lg:flex-1 fills full cinema frame on desktop
  const stageHeightCls = fullscreen
    ? "shrink-0 h-[44dvh] min-h-[260px] lg:h-auto lg:min-h-0 lg:flex-1"
    : compact
      ? "shrink-0 h-[310px] sm:h-[390px] lg:h-auto lg:min-h-[410px] lg:flex-1"
      : "shrink-0 h-[320px] sm:h-[420px] lg:h-auto lg:min-h-[440px] lg:flex-1";

  const displayedTranscriptWords =
    liveTranscript?.words && liveTranscript.words.length > 0
      ? liveTranscript.words
      : getNarratorDisplayLine(beat, narratorLang).split(/\s+/);
  const displayedActiveWord = liveTranscript?.activeWordIndex ?? -1;

  return (
    <section
      ref={sectionRef}
      onClickCapture={() => {
        if (autoplayBlocked) {
          audioRef.current?.unlockFromUserGesture();
          setAutoplayBlocked(false);
          stopEverythingCleanly();
          lastStartedBeatRef.current = beat.id;
          if (playing) void runBeatChoreography(beat);
        }
      }}
      className={`ql-cinema-shell ${wrapperCls}`}
      style={{
        backgroundColor: isLight ? "#ffffff" : "#0b0e14",
        color: isLight ? "#0f172a" : "#f4f4f5",
        borderColor: isLight ? "rgba(15, 23, 42, 0.1)" : "rgba(255, 255, 255, 0.08)",
      }}
    >
      {/* 1. SINGLE-ROW KEYNOTE HEADER (Zero 4-row mobile control clutter) */}
      <div className="ql-cinema-header shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="ql-cinema-title-text inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight truncate">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: "#0284c7" }} />
            <span className="truncate">Simulated 3D Walkthrough • QCT-HQ-01</span>
          </div>
          <span
            className="ql-hide-micro hidden md:inline-flex rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold shrink-0"
            style={{
              backgroundColor: isLight ? "#fffbeb" : "rgba(245, 158, 11, 0.12)",
              border: "1px solid rgba(245, 158, 11, 0.35)",
              color: isLight ? "#92400e" : "#fcd34d",
            }}
          >
            LIVE CODE • SIMULATED 3D
          </span>
        </div>

        <div className="ql-cinema-controls-dock flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center h-9 rounded-xl p-0.5 text-[11px] font-mono font-semibold shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: isLight ? "#f1f5f9" : "#151922",
              border: `1px solid ${isLight ? "#cbd5e1" : "rgba(255,255,255,0.1)"}`,
            }}
          >
            {(
              [
                { id: "en", label: "EN" },
                { id: "hinglish", label: "HI" },
              ] as const
            ).map((opt) => {
              const active = narratorLang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSwitchNarratorLang(opt.id)}
                  title={opt.id === "en" ? "English Studio Audio" : "Hinglish Studio Audio"}
                  className="h-full px-2.5 rounded-[10px] cursor-pointer transition inline-flex items-center justify-center"
                  style={{
                    backgroundColor: active ? "#0369a1" : "transparent",
                    color: active ? "#ffffff" : isLight ? "#475569" : "#a1a1aa",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="ql-touch-target hidden sm:inline-flex h-9 px-3.5 rounded-xl items-center justify-center gap-1.5 text-xs font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: isLight ? "#0f172a" : "#ffffff",
              color: isLight ? "#ffffff" : "#09090b",
            }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? "Pause" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={cycleTempo}
            title="Playback Speed (1x / 1.15x / 1.5x)"
            aria-label={`Playback speed ${tempo}x`}
            className="ql-touch-target tabular-nums h-9 px-3 rounded-xl inline-flex items-center justify-center text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: tempo !== 1 ? "#0369a1" : isLight ? "#f8fafc" : "#151922",
              border: `1px solid ${tempo !== 1 ? "#0369a1" : isLight ? "#e2e8f0" : "rgba(255,255,255,0.1)"}`,
              color: tempo !== 1 ? "#ffffff" : isLight ? "#334155" : "#e4e4e7",
            }}
          >
            {tempo}x
          </button>

          <button
            type="button"
            onClick={() => {
              audioRef.current?.unlockFromUserGesture();
              if (autoplayBlocked) {
                setAutoplayBlocked(false);
                stopEverythingCleanly();
                lastStartedBeatRef.current = beat.id;
                if (playing) void runBeatChoreography(beat);
                return;
              }
              const next = !narratorEnabled;
              setNarratorEnabled(next);
              if (next && volumeLevel === 0) setVolumeLevel(1);
              if (!next) audioRef.current?.stop();
            }}
            title="Toggle Studio Audio"
            aria-label={narratorEnabled && volumeLevel > 0 ? "Mute Audio" : "Unmute Audio"}
            className={`ql-touch-target h-9 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition ${
              autoplayBlocked ? "animate-pulse" : ""
            }`}
            style={{
              backgroundColor: autoplayBlocked
                ? "#d97706"
                : narratorEnabled && volumeLevel > 0
                  ? "#0369a1"
                  : isLight
                    ? "#f8fafc"
                    : "#151922",
              color:
                autoplayBlocked || (narratorEnabled && volumeLevel > 0)
                  ? "#ffffff"
                  : isLight
                    ? "#334155"
                    : "#e4e4e7",
              border: `1px solid ${
                autoplayBlocked
                  ? "#d97706"
                  : narratorEnabled && volumeLevel > 0
                    ? "#0284c7"
                    : isLight
                      ? "#e2e8f0"
                      : "rgba(255,255,255,0.1)"
              }`,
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
              {autoplayBlocked ? "Tap Sound" : narratorEnabled && volumeLevel > 0 ? "Audio" : "Muted"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            title={showCaptions ? "Hide Captions" : "Show Captions"}
            aria-label={showCaptions ? "Hide Captions" : "Show Captions"}
            className="ql-touch-target ql-cinema-cc-btn ql-hide-micro h-9 w-9 rounded-xl inline-flex items-center justify-center cursor-pointer transition"
            style={{
              backgroundColor: showCaptions ? (isLight ? "#f8fafc" : "#151922") : "#0f172a",
              border: `1px solid ${showCaptions ? (isLight ? "#e2e8f0" : "rgba(255,255,255,0.1)") : "#0284c7"}`,
              color: showCaptions ? (isLight ? "#334155" : "#d4d4d8") : "#ffffff",
            }}
          >
            {showCaptions ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="ql-touch-target h-9 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#151922",
              border: `1px solid ${isLight ? "#e2e8f0" : "rgba(255,255,255,0.1)"}`,
              color: isLight ? "#334155" : "#e4e4e7",
            }}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{fullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN CINEMA STAGE (Left: Full-Bleed 3D Canvas + Clean Captions | Right: Single-Focus Hardware) */}
      <div className={mainGridCls}>
        <div className="flex flex-col gap-2.5 min-w-0 lg:min-h-0">
          <div
            className={`ql-cinema-viewport group relative rounded-2xl overflow-hidden ${stageHeightCls}`}
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#0c0e13",
              border: `1px solid ${isLight ? "rgba(15,23,42,0.09)" : "rgba(255,255,255,0.08)"}`,
            }}
          >
            {/* Collision-Proof Top Safe-Zone Flex Bar (Stage Pill + Auto Camera — zero overlap at any width!) */}
            <div
              data-viewport-hud-top="true"
              className="pointer-events-none absolute top-2 inset-x-2 z-10 flex items-start justify-between gap-1.5"
            >
              <span
                className="ql-viewport-stage-badge ql-cinema-oled-shield tabular-nums inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold backdrop-blur-md min-w-0 max-w-full"
                style={{
                  backgroundColor: isLight ? "rgba(255,255,255,0.88)" : "rgba(12,14,19,0.82)",
                  color: isLight ? "#0f172a" : "#f8fafc",
                  border: `1px solid ${isLight ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.12)"}`,
                }}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: toneHex(beat.tone, isLight) }} />
                <span className="truncate">{beat.stageBadge}</span>
                <span className="ql-viewport-pct-chip opacity-60 shrink-0">•</span>
                <span className="ql-viewport-pct-chip shrink-0">{stamp.physicalPct}% Built</span>
              </span>

              {!autoCamera && (
                <button
                  type="button"
                  onClick={() => {
                    setAutoCamera(true);
                    engineRef.current?.resetCamera();
                  }}
                  className="pointer-events-auto shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold cursor-pointer shadow-sm"
                  style={{
                    backgroundColor: isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.9)",
                    color: isLight ? "#0f172a" : "#f8fafc",
                    border: `1px solid ${isLight ? "#cbd5e1" : "#3f3f46"}`,
                  }}
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span className="hidden sm:inline">Auto</span>
                </button>
              )}
            </div>

            {/* Centered Hero Play/Pause Control Inside 3D Model Window (Scales cleanly down to 128px screens!) */}
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <button
                type="button"
                data-center-play-btn="true"
                onClick={handleTogglePlay}
                aria-label={playing ? "Pause 3D Walkthrough" : "Play 3D Walkthrough"}
                className={`ql-center-play-btn pointer-events-auto rounded-full inline-flex items-center justify-center cursor-pointer shadow-xl backdrop-blur-md transition-all duration-200 ${
                  playing
                    ? "opacity-25 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 scale-95 hover:scale-100"
                    : "opacity-100 scale-100"
                }`}
                style={{
                  backgroundColor: "rgba(12, 14, 19, 0.72)",
                  color: "#ffffff",
                  border: "1.5px solid rgba(255, 255, 255, 0.28)",
                }}
              >
                {playing ? <Pause /> : <Play className="translate-x-[1px]" />}
              </button>
            </div>

            {liveEffectBanner && (
              <div className="pointer-events-none absolute bottom-11 inset-x-3 z-20 flex justify-center">
                <div
                  className="ql-cinema-oled-shield inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-mono font-semibold shadow-lg backdrop-blur-md"
                  style={{
                    backgroundColor: "rgba(15, 23, 42, 0.92)",
                    color: "#ffffff",
                    border: "1px solid rgba(56, 189, 248, 0.55)",
                  }}
                >
                  <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: "#38bdf8" }} />
                  <span className="line-clamp-2 text-center">{liveEffectBanner}</span>
                </div>
              </div>
            )}


            <div ref={mountRef} className="absolute inset-0 w-full h-full" />

            {activeVideoClip && (
              <video
                ref={videoRef}
                data-hybrid-cinema-video="true"
                key={activeVideoClip.src}
                src={activeVideoClip.src}
                muted
                playsInline
                preload="auto"
                onError={() => setVideoLoadFailed(true)}
                className="absolute inset-0 z-[5] w-full h-full object-cover"
              />
            )}

            {CINEMA_VIDEO_MANIFEST.enabled && !videoLoadFailed && (
              <button
                type="button"
                onClick={() => setPreferVideoMode((v) => !v)}
                className="absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold cursor-pointer shadow-sm"
                style={{
                  backgroundColor: isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.9)",
                  color: isLight ? "#0f172a" : "#f8fafc",
                  border: `1px solid ${isLight ? "#cbd5e1" : "#3f3f46"}`,
                }}
              >
                {preferVideoMode ? "Switch to Interactive 3D" : "Switch to Rendered Film"}
              </button>
            )}

            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[3px]"
              style={{ backgroundColor: isLight ? "rgba(226,232,240,0.65)" : "rgba(255,255,255,0.08)" }}
            >
              <div
                className="h-full transition-all duration-150"
                style={{ width: `${beatProgressPct}%`, backgroundColor: toneHex(beat.tone, isLight) }}
              />
            </div>
          </div>

          {/* 3-Second Visual Cause -> Rule -> Outcome Explainer Strip */}
          <div
            data-shorts-explainer-strip="true"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0"
          >
            {[
              { step: "01 • SITE SEES", value: beat.signalFlow.caught, accent: "#0ea5e9" },
              { step: "02 • ENGINE CHECKS", value: beat.signalFlow.checked, accent: "#f59e0b" },
              { step: "03 • OUTCOME", value: beat.signalFlow.updated, accent: toneHex(beat.tone, isLight) },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl px-3 py-2 flex flex-col gap-0.5 min-w-0"
                style={{
                  backgroundColor: isLight ? "#f8fafc" : "#11151d",
                  border: `1px solid ${isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.07)"}`,
                }}
              >
                <span
                  className="text-[9.5px] font-mono font-bold tracking-wider uppercase"
                  style={{ color: item.accent }}
                >
                  {item.step}
                </span>
                <span
                  className="text-[11px] font-semibold truncate"
                  style={{ color: isLight ? "#0f172a" : "#f1f5f9" }}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          {/* Clean Compact Studio Subtitle Bar (Zero vertical clutter) */}
          {showCaptions && (
            <div
              className="shrink-0 rounded-xl px-3.5 py-2.5 flex flex-col justify-between gap-1.5 min-h-[82px]"
              style={{
                backgroundColor: isLight ? "#f8fafc" : "#11151d",
                border: `1px solid ${isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.07)"}`,
                borderLeft: `3px solid ${
                  liveTranscript?.source === "INGRESS" || liveTranscript?.source === "QUADMAX_A"
                    ? "#0284c7"
                    : toneHex(beat.tone, isLight)
                }`,
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span
                  className="inline-flex items-center gap-1 font-bold uppercase tracking-wide truncate"
                  style={{
                    color:
                      liveTranscript?.source === "INGRESS" || liveTranscript?.source === "QUADMAX_A"
                        ? "#0284c7"
                        : toneHex(beat.tone, isLight),
                  }}
                >
                  {liveTranscript?.source === "INGRESS" ? (
                    <>
                      <Mic className="h-3 w-3 shrink-0" />
                      LIVE FIELD VOICE ({liveTranscript.language.toUpperCase()})
                    </>
                  ) : liveTranscript?.source === "QUADMAX_Q" ? (
                    <>
                      <Sparkles className="h-3 w-3 shrink-0" />
                      OWNER → QUADMAX AI
                    </>
                  ) : liveTranscript?.source === "QUADMAX_A" ? (
                    <>
                      <Sparkles className="h-3 w-3 shrink-0" />
                      QUADMAX AI BRIEFING
                    </>
                  ) : (
                    <>
                      {beat.stageBadge} ({beatIdx + 1}/{CINEMA_STORY_BEATS.length})
                    </>
                  )}
                </span>

                <span className="shrink-0" style={{ color: isLight ? "#475569" : "#94a3b8" }}>
                  {liveTranscript?.speaking ? "● Synced Voice Live" : "Synced Captions"}
                </span>
              </div>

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
                            : "rgba(56, 189, 248, 0.2)"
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
            </div>
          )}
        </div>

        {/* Right: Single-Focus Keynote Hardware Dock */}
        <div
          className="shrink-0 rounded-2xl p-3.5 flex flex-col justify-between"
          style={{
            backgroundColor: isLight ? "#f8fafc" : "#11151d",
            border: `1px solid ${isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.07)"}`,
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
            autoTapTarget={autoTapTarget}
            voiceIngressState={{
              recording: ingressRecording,
              listeningRealMic: ingressRealMic,
              language: ingressLang,
              liveText: ingressLiveText,
              completedBeatIds: completedIngressBeats,
              parsedSummary: parsedIngressSummary,
            }}
            quadmaxState={quadmaxState}
          />
        </div>
      </div>

      {/* 3. SLEEK 7-SEGMENT KEYNOTE CHAPTER SCRUBBER (Replaces 4 redundant bottom strips) */}
      <div className="shrink-0 space-y-2">
        <div className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="7-Stage Construction Governance Timeline">
          {SIMPLE_CHAPTER_BUTTONS.map((ch) => {
            const active = ch.index === beat.chapterIndex;
            const passed = progress >= ch.tEnd;
            const stageFill = passed ? 100 : active ? beatProgressPct : 0;
            return (
              <button
                key={ch.title}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => jumpToChapter(ch.index)}
                className="group text-left rounded-xl px-2 py-1.5 transition cursor-pointer min-w-0"
                style={{
                  backgroundColor: active
                    ? isLight
                      ? "#0f172a"
                      : "rgba(255,255,255,0.1)"
                    : isLight
                      ? "#f8fafc"
                      : "rgba(255,255,255,0.03)",
                  color: active
                    ? "#ffffff"
                    : isLight
                      ? "#475569"
                      : "#a1a1aa",
                  border: `1px solid ${
                    active
                      ? isLight
                        ? "#0f172a"
                        : "rgba(56,189,248,0.45)"
                      : isLight
                        ? "rgba(15,23,42,0.08)"
                        : "rgba(255,255,255,0.06)"
                  }`,
                }}
              >
                <div
                  className="h-1 w-full rounded-full overflow-hidden mb-1.5"
                  style={{ backgroundColor: active ? "rgba(255,255,255,0.22)" : isLight ? "#e2e8f0" : "rgba(255,255,255,0.08)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${stageFill}%`,
                      backgroundColor: active ? "#38bdf8" : passed ? "#10b981" : "transparent",
                    }}
                  />
                </div>
                <div className="md:hidden text-[10px] font-mono font-bold text-center">{ch.shortCode}</div>
                <div className="hidden md:block text-[10px] font-mono font-semibold truncate">{ch.title}</div>
                <div className="hidden md:block text-[10px] truncate opacity-70">{ch.subtitle}</div>
              </button>
            );
          })}
        </div>

        {/* Single quiet desktop telemetry flow line (zero mobile clutter) */}
        <div
          className="hidden sm:flex items-center justify-between gap-3 px-1 text-[10.5px] font-mono"
          style={{ color: isLight ? "#475569" : "#94a3b8" }}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <Radio className="h-3 w-3 shrink-0" style={{ color: "#0284c7" }} />
            <span className="truncate">{beat.signalFlow.caught}</span>
            <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
            <span className="font-semibold truncate" style={{ color: isLight ? "#0369a1" : "#38bdf8" }}>
              {beat.signalFlow.checked}
            </span>
            <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
            <span className="truncate">{beat.signalFlow.updated}</span>
          </div>
          <span className="shrink-0 opacity-75">Day-1 Rails Live • 3D Visuals Simulated</span>
        </div>
      </div>
    </section>
  );
}
