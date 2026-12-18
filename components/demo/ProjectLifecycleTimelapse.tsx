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
  type StoryDialogueBeat,
} from "@/lib/demo/cinemaStoryBeats";
import {
  CinemaAudioDirector,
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

const BASE_VISUAL_DURATION_SEC = 105; // Calm visual tempo; speech-gate ensures zero clipped sentences!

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

  const sequenceTokenRef = useRef<number>(0);
  const beatBusyRef = useRef<boolean>(false);
  const lastStartedBeatRef = useRef<string | null>(null);
  const lastChapterRef = useRef<number>(initialStage);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const [resolvedTheme, setResolvedTheme] = useState<CinemaThemeMode>(
    theme === "dark" ? "dark" : "light"
  );
  const isLight = resolvedTheme === "light";

  const startFocus = SIMPLE_CHAPTER_BUTTONS[initialStage]?.tFocus ?? 0.005;
  const [progress, setProgress] = useState<number>(initialStage === 0 ? 0.005 : startFocus);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [tempo, setTempo] = useState<0.85 | 1 | 1.2>(0.85);
  const [autoCamera, setAutoCamera] = useState<boolean>(true);
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  // Audio Director & Live Word-by-Word Transcript
  const [narratorEnabled, setNarratorEnabled] = useState<boolean>(true);
  const [volumeLevel, setVolumeLevel] = useState<0 | 0.5 | 1>(1);
  const [liveTranscript, setLiveTranscript] = useState<SpeechProgressEvent | null>(null);

  // Hands-Free Auto-Tap + Voice Ingress + Quadmax Live Demo State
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

  // Live 3D Site Effects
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
      scheduleTimer(() => setLiveEffectBanner(null), 5200);
    },
    [scheduleTimer]
  );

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

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        sequenceTokenRef.current++;
        beatBusyRef.current = false;
        audioRef.current?.stop();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(
    () => () => {
      clearScheduledTimers();
    },
    [clearScheduledTimers]
  );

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
    }
  }, [progress, beat.chapterIndex, droneBoostNonce, onStageChange]);

  // Helper: speak one step and resolve ONLY when completely finished (zero mid-sentence cutoffs!)
  const speakStep = useCallback(
    (
      token: number,
      opts: {
        displayText: string;
        spokenText?: string;
        language: SpokenLang;
        source: SpeechProgressEvent["source"];
        rate?: number;
        onWord?: (ev: SpeechProgressEvent) => void;
      }
    ) =>
      new Promise<boolean>((resolve) => {
        if (token !== sequenceTokenRef.current || !audioRef.current) {
          resolve(false);
          return;
        }
        audioRef.current.speak({
          displayText: opts.displayText,
          spokenText: opts.spokenText,
          language: opts.language,
          source: opts.source,
          rate: opts.rate ?? tempo,
          onProgress: (ev) => {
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

  // Execute backend multilingual parser + apply real 3D effect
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
        // Fallback already populated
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

  // Full Choreographed Hands-Free Beat Runner (Narrates -> Auto-Taps Phone/Watch/Quadmax -> Fires 3D Impact -> Breath Pause -> Next Beat!)
  const runBeatChoreography = useCallback(
    async (targetBeat: StoryDialogueBeat) => {
      const token = ++sequenceTokenRef.current;
      beatBusyRef.current = true;
      setAutoTapTarget(null);
      setIngressRecording(false);
      setIngressRealMic(false);
      setQuadmaxState({ phase: "IDLE", questionText: "", answerText: "" });

      // 1. Calm Indian-accent narrator introduces the beat completely (ZERO cutoffs!)
      const ok1 = await speakStep(token, {
        displayText: getNarratorScriptForBeat(targetBeat),
        language: "en",
        source: "NARRATOR",
        rate: tempo,
      });
      if (!ok1) return;

      // 2A. VOICE INGRESS #1 (Hinglish) & #2 (Pure Hindi if OS supports hi-IN, else crisp Indian English)
      const ingressSpec = VOICE_INGRESS_BY_BEAT[targetBeat.id];
      if (ingressSpec) {
        const chosenLang: SpokenLang =
          ingressSpec.defaultLang === "hi" && !audioRef.current?.hasHindiVoice()
            ? "en"
            : ingressSpec.defaultLang;

        setIngressLang(chosenLang);
        setIngressLiveText("");
        setAutoTapTarget("PHONE");
        if (!(await waitMs(token, 550))) return;

        // Animated tap on Record Voice Note + real spoken multilingual dictation!
        setIngressRecording(true);
        audioRef.current?.playCue("mic_start");
        const dictationText = ingressSpec.samples[chosenLang];
        const okDict = await speakStep(token, {
          displayText: dictationText,
          language: chosenLang,
          source: "INGRESS",
          rate: chosenLang === "hi" ? Math.max(0.84, tempo) : tempo,
          onWord: (ev) => setIngressLiveText(ev.words.slice(0, ev.activeWordIndex + 1).join(" ")),
        });
        if (!okDict) return;

        setIngressRecording(false);
        setAutoTapTarget(null);
        await applyParsedVoiceIngress(dictationText, chosenLang, targetBeat.id);
        if (token !== sequenceTokenRef.current) return;

        if (!(await waitMs(token, 450))) return;
        await speakStep(token, {
          displayText: ingressSpec.afterImpactNarration,
          language: "en",
          source: "NARRATOR",
          rate: tempo,
        });
        if (!(await waitMs(token, 650))) return;
        beatBusyRef.current = false;
        return;
      }

      // 2B. STEP 6 (Wind Stop): Auto-demonstrate Owner Watch Crane Control live in 3D!
      if (targetBeat.id === "beat-06-wind-lock") {
        setAutoTapTarget("WATCH");
        if (!(await waitMs(token, 500))) return;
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
        showToast("Watch Command → Tower Crane TC-01 locked & safety ring fired in 3D!");
        if (!(await waitMs(token, 1200))) return;
        setAutoTapTarget(null);
        beatBusyRef.current = false;
        return;
      }

      // 2C. STEP 8 (Floor 5 Holds): Auto-demonstrate QA Phone "Approve Fix in 3D" -> Building turns green & PC switches to SAFE TO PAY!
      if (targetBeat.id === "beat-08-l5-holds") {
        setAutoTapTarget("PHONE");
        if (!(await waitMs(token, 550))) return;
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
        showToast("Phone Command → Floor 5 turned GREEN & Office PC unlocked to SAFE TO PAY ✓");
        if (!(await waitMs(token, 1600))) return;
        setAutoTapTarget(null);
        beatBusyRef.current = false;
        return;
      }

      // 2D. STEP 10 (LIVE QUADMAX AI BRIEFING): Owner asks live -> Quadmax speaks grounded reply & highlights 3D!
      if (targetBeat.quadmaxSpotlight) {
        const qm = targetBeat.quadmaxSpotlight;
        setAutoTapTarget("QUADMAX");
        audioRef.current?.playCue("quadmax");
        setQuadmaxState({ phase: "ASKING", questionText: "", answerText: "" });

        const okQ = await speakStep(token, {
          displayText: qm.ownerQuestion,
          language: "en",
          source: "QUADMAX_Q",
          rate: tempo,
          onWord: (ev) =>
            setQuadmaxState((prev) => ({
              ...prev,
              phase: "ASKING",
              questionText: ev.words.slice(0, ev.activeWordIndex + 1).join(" "),
            })),
        });
        if (!okQ) return;

        if (!(await waitMs(token, 450))) return;

        // Fire 3D Quadmax highlight pulse across Floor 5 & North Gate!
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
        const okA = await speakStep(token, {
          displayText: qm.quadmaxReply,
          language: "en",
          source: "QUADMAX_A",
          rate: tempo,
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
        if (!(await waitMs(token, 850))) return;
        beatBusyRef.current = false;
        return;
      }

      // Standard beat: clean 650ms breath before next beat
      if (!(await waitMs(token, 650))) return;
      beatBusyRef.current = false;
    },
    [speakStep, tempo, waitMs, applyParsedVoiceIngress, droneBoostNonce, showToast]
  );

  // Trigger beat choreography once whenever playback enters a new beat
  useEffect(() => {
    if (!playing) return;
    if (lastStartedBeatRef.current === beat.id) return;
    lastStartedBeatRef.current = beat.id;
    void runBeatChoreography(beat);
  }, [playing, beat, runBeatChoreography]);

  // Speech-Gated 60fps Playback Loop:
  // Smoothly animates 3D construction through the current beat and HOLDS gracefully at beat.tEnd until voice finishes (ZERO CUTOFFS!)
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (!document.hidden) {
        setProgress((prev) => {
          const curBeat = getActiveStoryBeat(prev);
          const next = prev + (dtSec * tempo) / BASE_VISUAL_DURATION_SEC;

          // If voice/demo for current beat is still active, hold smoothly inside current beat so it NEVER cuts off!
          const ceiling = curBeat.tEnd - 0.0012;
          if (beatBusyRef.current && next >= ceiling) {
            return Math.min(prev, ceiling);
          }

          if (next >= 1) {
            lastStartedBeatRef.current = null;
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
  }, [playing, tempo]);

  // Manual user click on Phone "Record Voice Note" or "Or Try Your Real Mic"
  const handleManualVoiceIngress = useCallback(
    (useRealMic: boolean) => {
      const spec = VOICE_INGRESS_BY_BEAT[beat.id];
      if (!spec || !audioRef.current) return;

      const token = ++sequenceTokenRef.current;
      beatBusyRef.current = true;
      setIngressRecording(true);
      setParsedIngressSummary(null);
      setAutoTapTarget("PHONE");

      const chosenLang =
        ingressLang === "hi" && !useRealMic && !audioRef.current.hasHindiVoice()
          ? "en"
          : ingressLang;
      const sampleText = spec.samples[chosenLang];

      const runDictation = async () => {
        setIngressRealMic(false);
        audioRef.current?.playCue("mic_start");
        setIngressLiveText("");
        const ok = await speakStep(token, {
          displayText: sampleText,
          language: chosenLang,
          source: "INGRESS",
          rate: tempo,
          onWord: (ev) => setIngressLiveText(ev.words.slice(0, ev.activeWordIndex + 1).join(" ")),
        });
        if (!ok) return;
        setIngressRecording(false);
        setAutoTapTarget(null);
        await applyParsedVoiceIngress(sampleText, chosenLang, beat.id);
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
    [beat.id, ingressLang, speakStep, tempo, applyParsedVoiceIngress]
  );

  // Manual user click on any Phone / Watch site button
  const handleManualDeviceAction = useCallback(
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

  const stopEverythingCleanly = useCallback(() => {
    sequenceTokenRef.current++;
    beatBusyRef.current = false;
    clearScheduledTimers();
    audioRef.current?.stop();
    setIngressRecording(false);
    setIngressRealMic(false);
    setAutoTapTarget(null);
  }, [clearScheduledTimers]);

  const jumpToChapter = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(SIMPLE_CHAPTER_BUTTONS.length - 1, idx));
      const target = SIMPLE_CHAPTER_BUTTONS[clamped];
      stopEverythingCleanly();
      lastStartedBeatRef.current = null;
      setProgress(target.tFocus);
      setPlaying(true);
      engineRef.current?.setAutoCamera(true);
      setAutoCamera(true);
    },
    [stopEverythingCleanly]
  );

  const handleTogglePlay = () => {
    if (playing) {
      stopEverythingCleanly();
      setPlaying(false);
    } else {
      lastStartedBeatRef.current = null;
      setPlaying(true);
    }
  };

  const cycleTempo = () => {
    setTempo((prev) => (prev === 0.85 ? 1 : prev === 1 ? 1.2 : 0.85));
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
        handleTogglePlay();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen, toggleFullscreen, jumpToChapter, beat.chapterIndex, playing]);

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
      {/* ZONE 1: Clean Header Bar + Calm Audio Controls */}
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
            <span>{playing ? "Pause" : "Play"}</span>
          </button>

          <button
            type="button"
            onClick={cycleTempo}
            title="Change voice & playback speed"
            className="h-8 px-2.5 rounded-lg text-[11px] font-mono font-semibold cursor-pointer"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
              color: isLight ? "#334155" : "#e4e4e7",
            }}
          >
            {tempo === 0.85 ? "Calm" : `${tempo}x`}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !narratorEnabled;
              setNarratorEnabled(next);
              if (next && volumeLevel === 0) setVolumeLevel(1);
              if (!next) audioRef.current?.stop();
            }}
            title="Toggle Narrator Audio"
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
            title="Cycle Volume (100% / 50% / Mute)"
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

          {/* Live Synchronized Word-by-Word Transcription Box */}
          <div
            className="rounded-xl p-3 sm:p-3.5 space-y-2"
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
                    LIVE VOICE DICTATION ({liveTranscript.language.toUpperCase()})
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
                    stopEverythingCleanly();
                    lastStartedBeatRef.current = beat.id;
                    void runBeatChoreography(beat);
                  }}
                  className="text-[10px] font-mono underline cursor-pointer"
                  style={{ color: "#0284c7" }}
                >
                  Replay Step
                </button>
                <span className="text-[10px] font-mono" style={{ color: "#64748b" }}>
                  {liveTranscript?.speaking ? "● Speaking Live" : "Synced Captions"}
                </span>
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

      {/* ZONE 3: Timeline Scrubber + 7 Clean Steps + 3-Part Story Strip */}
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
