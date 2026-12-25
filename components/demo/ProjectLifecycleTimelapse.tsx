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
  CINEMA_STORY_BEATS,
  getActiveStoryBeat,
  getIngressAudioUrl,
  getNarratorAudioUrl,
  getNarratorDisplayLine,
  HINGLISH_EXTRA_LINES,
  SIMPLE_CHAPTER_BUTTONS,
  VOICE_INGRESS_BY_BEAT,
  type DeviceSiteAction,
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
  autoPlay = false,
  onStageChange,
}: ProjectLifecycleTimelapseProps) {
  const startFocus = SIMPLE_CHAPTER_BUTTONS[initialStage]?.tFocus ?? 0.005;
  const initialProgress = initialStage === 0 ? 0.005 : startFocus;

  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QctHqCinemaEngineHandle | null>(null);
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
  const [tempo, setTempo] = useState<0.9 | 1 | 1.15>(1);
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

  const setProgressImmediately = useCallback((nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    progressRef.current = clamped;
    beatStartTRef.current = clamped;
    beatPhaseProgressRef.current = 0;
    beatCompletedIdRef.current = null;
    lastUiSyncMsRef.current = performance.now();
    engineRef.current?.setProgress(clamped);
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
      onStageChange?.(beat.chapterIndex, null);
    } else if (beatChanged) {
      lastBeatIdRef.current = beat.id;
      if (beat.id === "beat-04-plinths") {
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
      } else if (beat.id === "beat-07-l4-climb") {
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
        location: beatId === "beat-09-steel-audit" ? "North Gate Weighbridge (WB-0608)" : "Basement B1 • Grid A-1",
        issue: beatId === "beat-09-steel-audit" ? "-560 kg (-2.84%) Steel Shortage" : "18mm Waterproof Seal Shift",
        impact:
          beatId === "beat-09-steel-audit"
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

      if (beatId === "beat-09-steel-audit") {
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
      const isWindOrL5 = targetBeat.id === "beat-06-wind-lock" || targetBeat.id === "beat-08-l5-holds";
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
        const afterKey = targetBeat.id === "beat-09-steel-audit" ? "gate-after" : "b1-after";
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

      if (targetBeat.id === "beat-06-wind-lock") {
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
        showToast("IS 875 Interlock → Tower Crane TC-01 PTW locked & HTTP 423 active");
        beatPhaseProgressRef.current = 1;
        if (!(await waitMs(token, 900))) return;
        setAutoTapTarget(null);
        beatCompletedIdRef.current = lastStartedBeatRef.current;
        beatBusyRef.current = false;
        return;
      }

      if (targetBeat.id === "beat-08-l5-holds") {
        setAutoTapTarget("PHONE");
        if (!(await waitMs(token, 380))) return;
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
        if (!(await waitMs(token, 1150))) return;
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

  const handleManualVoiceIngress = useCallback(
    (useRealMic: boolean) => {
      audioRef.current?.unlockFromUserGesture();
      const spec = VOICE_INGRESS_BY_BEAT[beat.id];
      if (!spec || !audioRef.current) return;

      const token = ++sequenceTokenRef.current;
      beatBusyRef.current = true;
      setIngressRecording(true);
      setParsedIngressSummary(null);
      setAutoTapTarget("PHONE");

      const sampleText = spec.samples[ingressLang];

      const runDictation = async () => {
        setIngressRealMic(false);
        audioRef.current?.playCue("mic_start");
        setIngressLiveText("");
        const ok = await playStudioStep(token, {
          audioUrl: getIngressAudioUrl(beat.id, ingressLang),
          displayText: sampleText,
          language: ingressLang,
          source: "INGRESS",
          phaseStart: beatPhaseProgressRef.current,
          phaseEnd: 0.95,
          onWord: (ev) => setIngressLiveText(ev.words.slice(0, ev.activeWordIndex + 1).join(" ")),
        });
        if (!ok) return;
        setIngressRecording(false);
        setAutoTapTarget(null);
        await applyParsedVoiceIngress(sampleText, ingressLang, beat.id);
        if (token === sequenceTokenRef.current) beatBusyRef.current = false;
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
              progress01: 0.5,
              source: "INGRESS",
              language: ingressLang,
            });
          },
          onFinal: (txt) => {
            setIngressLiveText(txt);
            setIngressRecording(false);
            setIngressRealMic(false);
            setAutoTapTarget(null);
            void applyParsedVoiceIngress(txt, ingressLang, beat.id).then(() => {
              if (token === sequenceTokenRef.current) beatBusyRef.current = false;
            });
          },
          onError: () => {
            void runDictation();
          },
        });
        if (!started) void runDictation();
      } else {
        void runDictation();
      }
    },
    [beat.id, ingressLang, playStudioStep, applyParsedVoiceIngress]
  );

  const handleManualDeviceAction = useCallback(
    (_source: "PHONE" | "WATCH", action: DeviceSiteAction) => {
      audioRef.current?.unlockFromUserGesture();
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
        scheduleTimer(() => setDroneBoostActive(false), 7500);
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
    },
    [craneLocked, defectCleared, gateFlagged, b1VoiceHold, droneBoostNonce, beat.id, scheduleTimer, showToast]
  );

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

  const cycleTempo = () => {
    audioRef.current?.unlockFromUserGesture();
    setTempo((prev) => (prev === 1 ? 1.15 : prev === 1.15 ? 0.9 : 1));
  };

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
    ? "fixed inset-0 z-50 overflow-y-auto lg:h-[100dvh] lg:overflow-hidden p-3 sm:p-5 flex flex-col gap-3"
    : `w-full rounded-2xl border ${compact ? "p-3 sm:p-4 space-y-3" : "p-4 sm:p-5 space-y-3.5"}`;

  const mainGridCls = fullscreen
    ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_470px] xl:grid-cols-[minmax(0,1fr)_490px] gap-4 items-stretch flex-1 min-h-0"
    : "grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_464px] 2xl:grid-cols-[minmax(0,1fr)_480px] gap-3.5 items-stretch";

  const stageMinHeight = fullscreen
    ? "min-h-[320px] lg:min-h-0"
    : compact
      ? "min-h-[380px] sm:min-h-[430px]"
      : "min-h-[400px] sm:min-h-[460px]";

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
      className={wrapperCls}
      style={{
        backgroundColor: isLight ? "#ffffff" : "#0d1016",
        color: isLight ? "#0f172a" : "#f4f4f5",
        borderColor: isLight ? "#e2e8f0" : "#27272a",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: "#0284c7" }} />
            <span>Simulated 3D Walkthrough • QCT-HQ-01</span>
          </div>
          <span
            className="ql-hide-micro rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold"
            style={{
              backgroundColor: isLight ? "#fffbeb" : "rgba(245, 158, 11, 0.12)",
              border: "1px solid rgba(245, 158, 11, 0.35)",
              color: isLight ? "#92400e" : "#fcd34d",
            }}
          >
            LIVE CODE • SIMULATED 3D
          </span>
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

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-lg p-0.5 text-[10px] font-mono font-semibold"
            style={{
              backgroundColor: isLight ? "#f1f5f9" : "#181c24",
              border: `1px solid ${isLight ? "#cbd5e1" : "#27272a"}`,
            }}
          >
            {(
              [
                { id: "en", label: "English" },
                { id: "hinglish", label: "Hinglish" },
              ] as const
            ).map((opt) => {
              const active = narratorLang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSwitchNarratorLang(opt.id)}
                  className="px-2 py-1 rounded-md cursor-pointer transition"
                  style={{
                    backgroundColor: active ? "#0284c7" : "transparent",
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
            className="ql-touch-target h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-mono font-semibold cursor-pointer"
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
            title="Change playback speed"
            className="h-8 px-2.5 rounded-lg text-[11px] font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#e4e4e7",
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
            title="Toggle Studio Narrator Audio"
            className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold cursor-pointer transition ${
              autoplayBlocked ? "animate-pulse" : ""
            }`}
            style={{
              backgroundColor: autoplayBlocked
                ? "#d97706"
                : narratorEnabled && volumeLevel > 0
                  ? "#0284c7"
                  : isLight
                    ? "#f8fafc"
                    : "#181c24",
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
                      : "#27272a"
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
              {autoplayBlocked
                ? "Tap for Sound"
                : narratorEnabled && volumeLevel > 0
                  ? "Audio On"
                  : "Muted"}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleVolume}
            title="Cycle Volume (100% / 50% / Mute)"
            className="ql-hide-micro h-8 px-2 rounded-lg text-[10px] font-mono font-semibold cursor-pointer"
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
            onClick={() => setShowCaptions((v) => !v)}
            title={showCaptions ? "Hide Transcription (Expands 3D View)" : "Show Transcription"}
            aria-label={showCaptions ? "Hide Captions" : "Show Captions"}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-mono font-semibold cursor-pointer transition"
            style={{
              backgroundColor: showCaptions ? (isLight ? "#f8fafc" : "#181c24") : "#0f172a",
              border: `1px solid ${showCaptions ? (isLight ? "#e2e8f0" : "#27272a") : "#0284c7"}`,
              color: showCaptions ? (isLight ? "#334155" : "#e4e4e7") : "#ffffff",
            }}
          >
            {showCaptions ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{showCaptions ? "Hide Text" : "Show Text"}</span>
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

      <div className={mainGridCls}>
        <div className="flex flex-col gap-2.5 min-w-0 min-h-0">
          <div
            className={`relative rounded-xl overflow-hidden flex-1 ${stageMinHeight}`}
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

            <div ref={mountRef} className="absolute inset-0 w-full h-full" />
            {!showCaptions && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1"
                style={{ backgroundColor: isLight ? "rgba(226,232,240,0.8)" : "rgba(39,39,42,0.8)" }}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${beatProgressPct}%`, backgroundColor: toneHex(beat.tone) }}
                />
              </div>
            )}
          </div>

          {showCaptions && (
            <div
              className="rounded-xl p-3 sm:p-3.5 flex flex-col justify-between gap-2 shrink-0 min-h-[104px]"
              style={{
                backgroundColor: isLight ? "#f8fafc" : "#141820",
                border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
                borderLeft: `4px solid ${
                  liveTranscript?.source === "INGRESS" || liveTranscript?.source === "QUADMAX_A"
                    ? "#0284c7"
                    : toneHex(beat.tone)
                }`,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wide"
                  style={{
                    color:
                      liveTranscript?.source === "INGRESS" || liveTranscript?.source === "QUADMAX_A"
                        ? "#0284c7"
                        : toneHex(beat.tone),
                  }}
                >
                  {liveTranscript?.source === "INGRESS" ? (
                    <>
                      <Mic className="h-3 w-3" />
                      LIVE FIELD VOICE ({liveTranscript.language.toUpperCase()})
                    </>
                  ) : liveTranscript?.source === "QUADMAX_Q" ? (
                    <>
                      <Sparkles className="h-3 w-3" />
                      OWNER ASKING QUADMAX AI
                    </>
                  ) : liveTranscript?.source === "QUADMAX_A" ? (
                    <>
                      <Sparkles className="h-3 w-3" />
                      QUADMAX AI LIVE RESPONSE
                    </>
                  ) : (
                    <>
                      {beat.stageBadge} ({beatIdx + 1}/{CINEMA_STORY_BEATS.length})
                    </>
                  )}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioRef.current?.unlockFromUserGesture();
                      stopEverythingCleanly();
                      setProgressImmediately(beat.tStart + 0.001);
                      lastStartedBeatRef.current = beat.id;
                      void runBeatChoreography(beat);
                    }}
                    className="text-[10px] font-mono underline cursor-pointer"
                    style={{ color: "#0284c7" }}
                  >
                    Replay Step
                  </button>
                  <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                    {liveTranscript?.speaking ? "● Synced Voice Live" : "Synced Captions"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCaptions(false)}
                    className="text-[10px] font-mono underline cursor-pointer"
                    style={{ color: "#64748b" }}
                  >
                    Hide
                  </button>
                </div>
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
          )}
        </div>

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
            onSelectIngressLang={(lg) => {
              setIngressLang(lg);
              setIngressLiveText("");
            }}
            onTriggerVoiceIngress={handleManualVoiceIngress}
            onTriggerAction={handleManualDeviceAction}
          />
        </div>
      </div>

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
              stopEverythingCleanly();
              lastStartedBeatRef.current = null;
              setPlaying(false);
              setProgressImmediately(Number(e.target.value));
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

        {/* ACTIVE_SITE_SENSORS: Honest Live-Rail vs. Simulated-Visual Telemetry Strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          <span className="inline-flex items-center gap-1 font-bold uppercase mr-1" style={{ color: "#64748b" }}>
            <Radio className="h-3 w-3" style={{ color: "#0284c7" }} />
            Telemetry & Rails:
          </span>
          {(
            [
              { label: "Hinglish PWA / Voice (Day-1)", on: progress >= 0.02, hot: beat.id === "beat-03-b1-halt" || beat.id === "beat-09-steel-audit" },
              { label: "Weighbridge & Clause 42 (Day-1)", on: progress >= 0.08 && progress < 0.93, hot: beat.id === "beat-09-steel-audit" || beat.id === "beat-09b-quadmax" },
              { label: "IS 6403 Geotech Check (Live)", on: progress >= 0.04 && progress < 0.32, hot: beat.id === "beat-02-excavate" },
              { label: "ASTM C1074 Curing Wire (Live)", on: progress >= 0.14 && progress < 0.87, hot: beat.id === "beat-05-superstructure" || beat.id === "beat-07-l4-climb" },
              { label: "IS 875 Crane Anemometer (Live)", on: progress >= 0.225 && progress < 0.855, hot: beat.id === "beat-06-wind-lock" },
              { label: "IS 13311 NDT / NABL Proof (Live)", on: progress >= 0.18 && progress < 0.90, hot: beat.id === "beat-04-plinths" || beat.id === "beat-08-l5-holds" },
              { label: "3D Drone & 3DCP Visuals (Simulated)", on: progress >= 0.02, hot: beat.id === "beat-01-plan" || beat.id === "beat-11-handover" },
            ] as const
          ).map((s) => (
            <span
              key={s.label}
              className="rounded-full px-2 py-0.5 transition-all"
              style={{
                backgroundColor: s.hot
                  ? "#0284c7"
                  : s.on
                    ? isLight
                      ? "#f1f5f9"
                      : "#1e2430"
                    : "transparent",
                color: s.hot
                  ? "#ffffff"
                  : s.on
                    ? isLight
                      ? "#334155"
                      : "#cbd5e1"
                    : isLight
                      ? "#94a3b8"
                      : "#52525b",
                border: `1px solid ${s.hot ? "#0284c7" : s.on ? (isLight ? "#cbd5e1" : "#334155") : (isLight ? "#e2e8f0" : "#27272a")}`,
              }}
            >
              {s.hot ? "● " : s.on ? "✓ " : "○ "}
              {s.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
