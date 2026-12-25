"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MessageSquare,
  Mic,
  Radio,
  ShieldAlert,
  Sparkles,
  Truck,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  VOICE_INGRESS_BY_BEAT,
  type StoryDialogueBeat,
} from "@/lib/demo/cinemaStoryBeats";
import type { SpokenLang } from "@/lib/demo/cinemaAudioDirector";

export interface ActiveSiteEffectState {
  craneLocked: boolean | null;
  defectCleared: boolean | null;
  gateFlagged: boolean | null;
  b1VoiceHold: boolean | null;
  droneBoostActive?: boolean;
}

export interface VoiceIngressLiveState {
  recording: boolean;
  listeningRealMic: boolean;
  language: SpokenLang;
  liveText: string;
  completedBeatIds: string[];
  parsedSummary: {
    location: string;
    issue: string;
    impact: string;
  } | null;
}

export interface QuadmaxLiveDemoState {
  phase: "IDLE" | "ASKING" | "ANSWERING" | "DONE";
  questionText: string;
  answerText: string;
}

interface StakeholderDeviceStageProps {
  beat: StoryDialogueBeat;
  dateLabel: string;
  isLight: boolean;
  fullscreen: boolean;
  siteEffects: ActiveSiteEffectState;
  autoTapTarget: "PHONE" | "WATCH" | "QUADMAX" | null;
  voiceIngressState: VoiceIngressLiveState;
  quadmaxState: QuadmaxLiveDemoState;
}

function accentHex(tone: "info" | "warn" | "hold" | "ok"): string {
  switch (tone) {
    case "hold":
      return "#ef4444";
    case "warn":
      return "#f59e0b";
    case "ok":
      return "#10b981";
    default:
      return "#38bdf8";
  }
}

function accentTextHex(tone: "info" | "warn" | "hold" | "ok", isLight: boolean): string {
  if (!isLight) return accentHex(tone);
  switch (tone) {
    case "hold":
      return "#b91c1c";
    case "warn":
      return "#b45309";
    case "ok":
      return "#047857";
    default:
      return "#0369a1";
  }
}

function softBgHex(tone: "info" | "warn" | "hold" | "ok", isLight: boolean): string {
  if (!isLight) {
    switch (tone) {
      case "hold":
        return "rgba(239, 68, 68, 0.14)";
      case "warn":
        return "rgba(245, 158, 11, 0.14)";
      case "ok":
        return "rgba(16, 185, 129, 0.14)";
      default:
        return "rgba(56, 189, 248, 0.14)";
    }
  }
  switch (tone) {
    case "hold":
      return "#fef2f2";
    case "warn":
      return "#fffbeb";
    case "ok":
      return "#ecfdf5";
    default:
      return "#f0f9ff";
  }
}

function rowValColor(tone: "ok" | "warn" | "hold" | "neutral" | undefined, isLight: boolean): string {
  switch (tone) {
    case "hold":
      return isLight ? "#b91c1c" : "#fca5a5";
    case "warn":
      return isLight ? "#b45309" : "#fcd34d";
    case "ok":
      return isLight ? "#047857" : "#6ee7b7";
    default:
      return isLight ? "#0f172a" : "#f4f4f5";
  }
}

const WAVE_HEIGHTS = [32, 68, 92, 50, 86, 62, 98, 44, 78, 90, 56, 40, 74, 58];

export function StakeholderDeviceStage({
  beat,
  dateLabel,
  isLight,
  fullscreen,
  siteEffects,
  autoTapTarget,
  voiceIngressState,
  quadmaxState,
}: StakeholderDeviceStageProps) {
  const d = beat.desktopScreen;
  const p = beat.phoneScreen;
  const w = beat.watchScreen;

  const ingressSpec = VOICE_INGRESS_BY_BEAT[beat.id] || null;
  const ingressCompletedHere = voiceIngressState.completedBeatIds.includes(beat.id);
  const showQuadmaxPanel = Boolean(beat.quadmaxSpotlight);

  const userClearedHoldHere =
    siteEffects.defectCleared === true &&
    (beat.id === "beat-08-l5-holds" || beat.id === "beat-03-b1-halt");
  const userLockedCraneHere = siteEffects.craneLocked === true;
  const userResumedCraneHere =
    siteEffects.craneLocked === false && beat.id === "beat-06-wind-lock";

  const voiceB1LockedHere =
    beat.id === "beat-03-b1-halt" && (siteEffects.b1VoiceHold === true || ingressCompletedHere);
  const voiceGateLockedHere =
    beat.id === "beat-09-steel-audit" && (siteEffects.gateFlagged === true || ingressCompletedHere);

  const effectiveDesktopTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : userResumedCraneHere
      ? "ok"
      : voiceB1LockedHere || voiceGateLockedHere || userLockedCraneHere
        ? "hold"
        : d.tone;

  const effectiveDesktopChip = userClearedHoldHere
    ? "RA-06 CERTIFIED ✓"
    : voiceB1LockedHere
      ? "B1 POUR HELD"
      : voiceGateLockedHere
        ? "₹72.8K CLAUSE 42"
        : userResumedCraneHere
          ? "CRANE RESUMED"
          : userLockedCraneHere
            ? "IS 875 LOCKED"
            : d.statusChip;

  const effectiveDesktopHeadline = userClearedHoldHere
    ? "SEOR + NABL Proof Verified — Floor 5 Hold Lifted & RA-06 Ready"
    : voiceB1LockedHere
      ? "Hinglish Voice Parsed → Basement B1 Pour Held Before Concrete"
      : voiceGateLockedHere
        ? "Hindi Voice Parsed → ₹72,800 Clause 42 Recovery Posted to RA-06"
        : userLockedCraneHere
          ? "IS 875 Wind Interlock Active — Tower Crane TC-01 PTW Suspended"
          : d.headline;

  const effectiveDesktopPct = userClearedHoldHere ? 100 : d.barPct;

  const tappingPhone = autoTapTarget === "PHONE";
  const tappingWatch = autoTapTarget === "WATCH";
  const tappingQuadmax = autoTapTarget === "QUADMAX";

  const phoneTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : voiceIngressState.recording
      ? "hold"
      : p.tone;

  const watchTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : userResumedCraneHere
      ? "ok"
      : voiceB1LockedHere || voiceGateLockedHere || userLockedCraneHere
        ? "hold"
        : w.tone;

  const phoneActive = beat.primaryDevice === "PHONE" || tappingPhone || Boolean(ingressSpec);
  const watchActive = beat.primaryDevice === "WATCH" || tappingWatch;
  const isOffline = p.statusChip.includes("OFFLINE");

  const ringRadius = 30;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringPct = userClearedHoldHere ? 100 : w.ringPct;
  const ringOffset = ringCirc * (1 - ringPct / 100);

  const busActive = tappingPhone || tappingWatch || tappingQuadmax || voiceIngressState.recording;
  const busLabel = tappingPhone
    ? ingressSpec
      ? `AUTO VOICE INGRESS (${voiceIngressState.language.toUpperCase()}) → LEDGER & 3D SYNC`
      : "SEOR VERIFICATION → CLEARING HOLD & UNLOCKING RA-06"
    : tappingWatch
      ? "IS 875 ANEMOMETER → CRANE PTW LOCK & HTTP 423"
      : tappingQuadmax || quadmaxState.phase === "ANSWERING"
        ? "QUADMAX AI → READING LIVE LEDGER & ACTIVE HOLDS"
        : "AUTONOMOUS HARDWARE SYNC • 3D SITE ↔ LEDGER ↔ DEVICES";

  const phoneStatusCapsule = ingressSpec
    ? voiceIngressState.recording
      ? "Listening & Parsing..."
      : ingressCompletedHere
        ? "Voice Event Sealed ✓"
        : "Standby for Field Note"
    : userClearedHoldHere
      ? "SEOR Proof Verified ✓"
      : tappingPhone
        ? "Signing Verification..."
        : beat.phoneAction.idleLabel.replace(/^Tap\s*→\s*/i, "");

  const watchStatusCapsule = userLockedCraneHere
    ? "PTW Locked • HTTP 423"
    : userClearedHoldHere
      ? "Hold Cleared ✓"
      : tappingWatch
        ? "Interlock Firing..."
        : w.subMetric;

  const phoneSurfaceBg = isLight ? "#fcfcfd" : "#0b0d12";
  const phoneCardBg = isLight ? "#f4f6f8" : "#131720";
  const phoneBorder = isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.08)";
  const phoneInk = isLight ? "#0f172a" : "#f4f4f5";
  const phoneMuted = isLight ? "#64748b" : "#94a3b8";

  return (
    <div className="flex-1 flex flex-col justify-between gap-2.5 min-w-0">
      {/* 1. FIXED-HEIGHT MAC COMMAND DISPLAY (Zero Layout Shift across all 12 beats) */}
      {showQuadmaxPanel && beat.quadmaxSpotlight ? (
        <div
          key="quadmax-panel"
          className="ql-cinema-beat-in rounded-2xl overflow-hidden h-[186px] flex flex-col justify-between transition-all duration-300"
          style={{
            backgroundColor: "#0a0e17",
            color: "#f8fafc",
            border:
              tappingQuadmax || quadmaxState.phase !== "IDLE"
                ? "1.5px solid rgba(56, 189, 248, 0.85)"
                : "1px solid rgba(56, 189, 248, 0.35)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 28px rgba(2, 132, 199, 0.2)",
          }}
        >
          <div
            className="px-3 py-1.5 flex items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: "rgba(255,255,255,0.04)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-tight text-sky-400">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>QUADMAX AI • LEDGER INTELLIGENCE</span>
            </div>
            <span
              className="tabular-nums text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: quadmaxState.phase === "ANSWERING" ? "#0284c7" : "#059669",
                color: "#ffffff",
              }}
            >
              {quadmaxState.phase === "ASKING"
                ? "LISTENING"
                : quadmaxState.phase === "ANSWERING"
                  ? "SPEAKING"
                  : "GROUNDED ✓"}
            </span>
          </div>

          <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 min-h-0">
            <div
              className="rounded-xl px-2.5 py-1.5 text-[10px] flex items-start gap-2"
              style={{ backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}
            >
              <MessageSquare className="h-3 w-3 shrink-0 mt-0.5 text-sky-400" />
              <div className="line-clamp-2 font-medium leading-snug text-white">
                “{quadmaxState.questionText || beat.quadmaxSpotlight.ownerQuestion}”
              </div>
            </div>

            <div
              className="rounded-xl px-2.5 py-1.5 text-[10px] leading-snug line-clamp-2 text-zinc-200"
              style={{ backgroundColor: "rgba(14, 165, 233, 0.08)", border: "1px solid rgba(56, 189, 248, 0.22)" }}
            >
              {quadmaxState.answerText || beat.quadmaxSpotlight.quadmaxReply}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {beat.quadmaxSpotlight.bullets.map((b) => (
                <div
                  key={b.label}
                  className="rounded-lg px-2 py-1 min-w-0"
                  style={{ backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}
                >
                  <div className="text-[8px] font-mono truncate text-zinc-400">{b.label}</div>
                  <div
                    className="tabular-nums text-[9.5px] font-mono font-bold truncate"
                    style={{
                      color: b.tone === "hold" ? "#f87171" : b.tone === "warn" ? "#fbbf24" : "#34d399",
                    }}
                  >
                    {b.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div
          key={`desk-${beat.id}`}
          className="ql-cinema-beat-in rounded-2xl overflow-hidden h-[186px] flex flex-col justify-between transition-all duration-300"
          style={{
            backgroundColor: isLight ? "#ffffff" : "#0e1117",
            color: isLight ? "#0f172a" : "#f4f4f5",
            border:
              beat.primaryDevice === "DESKTOP" || userClearedHoldHere || voiceB1LockedHere || voiceGateLockedHere
                ? `1.5px solid ${accentHex(effectiveDesktopTone)}88`
                : `1px solid ${isLight ? "rgba(15,23,42,0.09)" : "rgba(255,255,255,0.08)"}`,
            boxShadow: isLight
              ? "0 4px 16px rgba(15,23,42,0.05)"
              : "inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 24px rgba(0,0,0,0.28)",
          }}
        >
          {/* macOS Window Bar */}
          <div
            className="px-3 py-1.5 flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "rgba(255,255,255,0.03)",
              borderBottom: `1px solid ${isLight ? "rgba(15,23,42,0.07)" : "rgba(255,255,255,0.06)"}`,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-[#ff5f57]/80" />
              <span className="h-2 w-2 rounded-full bg-[#febc2e]/80" />
              <span className="h-2 w-2 rounded-full bg-[#28c840]/80" />
              <span
                className="ml-1.5 text-[10px] font-mono truncate"
                style={{ color: isLight ? "#475569" : "#a1a1aa" }}
              >
                {d.roleTitle} • {d.routeBadge}
              </span>
            </div>
            <span
              className="tabular-nums text-[9px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: softBgHex(effectiveDesktopTone, isLight),
                color: accentTextHex(effectiveDesktopTone, isLight),
                border: `1px solid ${accentHex(effectiveDesktopTone)}38`,
              }}
            >
              {effectiveDesktopChip}
            </span>
          </div>

          <div className="p-3 flex-1 flex flex-col justify-between gap-2 min-h-0">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                {effectiveDesktopTone === "hold" ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-red-500" />
                ) : (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: accentTextHex(effectiveDesktopTone, isLight) }}
                  />
                )}
                <div className="text-xs font-semibold leading-snug line-clamp-2">{effectiveDesktopHeadline}</div>
              </div>
              <Link
                href={d.href}
                className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-mono font-semibold shrink-0 transition hover:opacity-85"
                style={{
                  backgroundColor: isLight ? "#0f172a" : "#f4f4f5",
                  color: isLight ? "#ffffff" : "#09090b",
                }}
              >
                Open <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div
              className="h-1.5 w-full rounded-full overflow-hidden"
              style={{ backgroundColor: isLight ? "#e2e8f0" : "rgba(255,255,255,0.08)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${effectiveDesktopPct}%`,
                  backgroundColor: accentHex(effectiveDesktopTone),
                  transitionTimingFunction: "var(--ql-ease-apple)",
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {d.rows.map((r) => (
                <div
                  key={r.k}
                  className="rounded-xl px-2 py-1.5 min-w-0"
                  style={{
                    backgroundColor: isLight ? "#f8fafc" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${isLight ? "rgba(15,23,42,0.07)" : "rgba(255,255,255,0.06)"}`,
                  }}
                >
                  <div className="text-[8.5px] font-mono uppercase truncate" style={{ color: phoneMuted }}>
                    {r.k}
                  </div>
                  <div
                    className="tabular-nums text-[10px] font-mono font-semibold truncate mt-0.5"
                    style={{
                      color: userClearedHoldHere ? "#10b981" : rowValColor(r.tone, isLight),
                    }}
                  >
                    {userClearedHoldHere && r.tone === "hold" ? "Cleared ✓" : r.v}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. WHISPER-QUIET AUTONOMOUS SIGNAL BUS (Zero click-bait banner) */}
      <div
        className="h-7 rounded-full px-3 flex items-center justify-between gap-2 text-[9.5px] font-mono transition-all duration-300 select-none"
        style={{
          backgroundColor: busActive
            ? isLight
              ? "#0f172a"
              : "rgba(56, 189, 248, 0.12)"
            : isLight
              ? "#f1f5f9"
              : "rgba(255, 255, 255, 0.035)",
          color: busActive
            ? isLight
              ? "#ffffff"
              : "#7dd3fc"
            : phoneMuted,
          border: `1px solid ${
            busActive
              ? "rgba(56, 189, 248, 0.45)"
              : isLight
                ? "rgba(15, 23, 42, 0.08)"
                : "rgba(255, 255, 255, 0.07)"
          }`,
        }}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate font-semibold">
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${busActive ? "animate-ping" : ""}`}
            style={{ backgroundColor: busActive ? "#38bdf8" : "#10b981" }}
          />
          <span className="truncate">{busLabel}</span>
        </span>
        <span className="shrink-0 opacity-75">AUTO</span>
      </div>

      {/* 3. AUTONOMOUS HARDWARE SHOWCASE (True Titanium iPhone Pro + Sculpted 45mm Watch — Pure Display, Zero Manual Buttons) */}
      <div
        aria-label="Synchronized field phone and executive watch simulation displays"
        className="pointer-events-none select-none flex-1 flex flex-wrap sm:flex-nowrap items-center justify-center gap-3.5 sm:gap-4 py-1"
      >
        {/* TITANIUM iPHONE PRO (Exact 1:2.01 Aspect Ratio) */}
        <div className="relative shrink-0 flex items-center">
          {/* Left titanium side buttons */}
          <div className="hidden sm:flex flex-col gap-1.5 -mr-[2px] z-0">
            <span className="block w-[2px] h-4 rounded-l bg-zinc-500/80" />
            <span className="block w-[2px] h-7 rounded-l bg-zinc-500/80" />
            <span className="block w-[2px] h-7 rounded-l bg-zinc-500/80" />
          </div>

          <div
            className={`ql-titanium-phone relative z-10 rounded-[2.35rem] p-[5px] transition-all duration-500 ${
              fullscreen ? "w-[208px] h-[418px]" : "w-[196px] h-[394px]"
            }`}
            style={{
              boxShadow:
                tappingPhone || voiceIngressState.recording
                  ? "0 0 0 2px rgba(56, 189, 248, 0.7), 0 20px 44px rgba(2, 132, 199, 0.28)"
                  : phoneActive
                    ? `0 0 0 1.5px ${accentHex(phoneTone)}77, 0 20px 44px rgba(0, 0, 0, 0.34)`
                    : undefined,
            }}
          >
            {/* OLED Inner Screen */}
            <div
              className="h-full w-full rounded-[2rem] overflow-hidden flex flex-col justify-between"
              style={{
                backgroundColor: phoneSurfaceBg,
                color: phoneInk,
                border: "1px solid rgba(0, 0, 0, 0.55)",
              }}
            >
              {/* Top Section: Status Bar + Dynamic Island + App Header */}
              <div>
                <div
                  className="px-3.5 pt-2 pb-1.5 flex items-center justify-between text-[8.5px] font-mono tabular-nums"
                  style={{ color: phoneMuted }}
                >
                  <span className="font-semibold" style={{ color: phoneInk }}>
                    09:41
                  </span>
                  <div
                    className={`h-[14px] rounded-full bg-black flex items-center justify-center gap-1 transition-all duration-300 ${
                      voiceIngressState.recording ? "w-[72px] px-2" : "w-[54px]"
                    }`}
                  >
                    {voiceIngressState.recording && (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                        <span className="text-[7px] font-mono font-bold text-sky-400">MIC</span>
                      </>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-0.5">
                    {isOffline ? (
                      <WifiOff className="h-2.5 w-2.5 text-amber-500" />
                    ) : (
                      <Wifi className="h-2.5 w-2.5 text-emerald-500" />
                    )}
                    <span>{isOffline ? "OFF" : "5G"}</span>
                  </span>
                </div>

                {/* App Title Bar */}
                <div
                  className="px-3 py-1.5 flex items-center justify-between gap-1.5"
                  style={{ borderBottom: `1px solid ${phoneBorder}` }}
                >
                  <div className="min-w-0">
                    <div className="text-[7.5px] font-mono font-semibold uppercase tracking-wider text-sky-500 truncate">
                      {ingressSpec ? `Voice Ingress #${ingressSpec.ingressNumber}` : p.roleTitle}
                    </div>
                    <div className="text-[11px] font-semibold tracking-tight truncate">
                      {ingressSpec ? "Field Voice Capture" : p.appTitle}
                    </div>
                  </div>
                  <span
                    className="text-[7.5px] font-mono font-bold px-1.5 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: softBgHex(phoneTone, isLight),
                      color: accentTextHex(phoneTone, isLight),
                    }}
                  >
                    {voiceIngressState.recording
                      ? "REC ●"
                      : ingressCompletedHere
                        ? "SEALED ✓"
                        : userClearedHoldHere
                          ? "CLEARED ✓"
                          : p.statusChip}
                  </span>
                </div>

                {/* Animated Screen Body */}
                <div key={`phone-${beat.id}`} className="ql-cinema-beat-in p-2.5 space-y-2">
                  {ingressSpec ? (
                    <>
                      {/* Language Indicator Strip (Read-Only Autonomous State) */}
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: "hinglish", label: "Hinglish" },
                            { id: "hi", label: "हिन्दी" },
                            { id: "en", label: "English" },
                          ] as const
                        ).map((lg) => {
                          const active = voiceIngressState.language === lg.id;
                          return (
                            <div
                              key={lg.id}
                              className="rounded-lg py-0.5 text-center text-[8px] font-mono font-semibold"
                              style={{
                                backgroundColor: active ? "#0284c7" : phoneCardBg,
                                color: active ? "#ffffff" : phoneMuted,
                                border: `1px solid ${active ? "#0284c7" : phoneBorder}`,
                              }}
                            >
                              {lg.label}
                            </div>
                          );
                        })}
                      </div>

                      {/* Staggered Audio Equalizer & Live Transcription */}
                      <div
                        className="rounded-xl p-2 space-y-1.5"
                        style={{
                          backgroundColor: voiceIngressState.recording
                            ? "rgba(2, 132, 199, 0.14)"
                            : phoneCardBg,
                          border: `1px solid ${
                            voiceIngressState.recording ? "rgba(56, 189, 248, 0.55)" : phoneBorder
                          }`,
                        }}
                      >
                        <div className="flex items-center justify-between text-[7.5px] font-mono">
                          <span className="inline-flex items-center gap-1 font-semibold text-sky-400">
                            <Radio className="h-2.5 w-2.5" />
                            <span>{voiceIngressState.recording ? "PARSING SPEECH" : "FIELD AUDIO"}</span>
                          </span>
                          <span style={{ color: phoneMuted }}>{voiceIngressState.language.toUpperCase()}</span>
                        </div>

                        <div className="flex items-end gap-[2px] h-5 px-0.5">
                          {WAVE_HEIGHTS.map((h, i) => (
                            <span
                              key={i}
                              className={`flex-1 rounded-full ${voiceIngressState.recording ? "ql-wave-bar" : ""}`}
                              style={{
                                height: `${voiceIngressState.recording ? h : Math.round(h * 0.34)}%`,
                                backgroundColor: voiceIngressState.recording ? "#38bdf8" : "#64748b",
                                animationDelay: `${i * 55}ms`,
                              }}
                            />
                          ))}
                        </div>

                        <div
                          className="text-[9px] leading-snug line-clamp-3 min-h-[38px]"
                          style={{ color: phoneInk }}
                        >
                          “{voiceIngressState.liveText || ingressSpec.samples[voiceIngressState.language]}”
                        </div>
                      </div>

                      {/* Parsed Ledger Impact */}
                      <div
                        className="rounded-xl px-2 py-1.5 text-[8.5px] space-y-0.5"
                        style={{
                          backgroundColor: softBgHex(ingressCompletedHere ? "ok" : "warn", isLight),
                          border: `1px solid ${accentHex(ingressCompletedHere ? "ok" : "warn")}44`,
                          color: accentTextHex(ingressCompletedHere ? "ok" : "warn", isLight),
                        }}
                      >
                        <div className="font-mono font-bold uppercase text-[7.5px]">
                          {ingressCompletedHere ? "✓ Ledger & 3D Updated" : "Triggered Interlock"}
                        </div>
                        <div className="leading-tight font-medium line-clamp-2">
                          {voiceIngressState.parsedSummary?.impact || ingressSpec.impactSummary}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-[10.5px] font-semibold leading-snug line-clamp-2">
                        {userClearedHoldHere ? "SEOR + NABL verified — Hold lifted" : p.headline}
                      </div>

                      <div
                        className="rounded-xl p-2 space-y-1"
                        style={{
                          backgroundColor:
                            p.visualType === "DRONE_SCAN" && !userClearedHoldHere
                              ? "rgba(239, 68, 68, 0.1)"
                              : phoneCardBg,
                          border: `1px solid ${
                            p.visualType === "DRONE_SCAN" && !userClearedHoldHere
                              ? "rgba(239, 68, 68, 0.45)"
                              : phoneBorder
                          }`,
                        }}
                      >
                        <div className="flex items-center justify-between text-[7.5px] font-mono">
                          <span className="inline-flex items-center gap-1" style={{ color: phoneMuted }}>
                            {p.visualType === "VOICE_WAVE" ? (
                              <Mic className="h-2.5 w-2.5 text-sky-400" />
                            ) : p.visualType === "DRONE_SCAN" ? (
                              <Camera
                                className="h-2.5 w-2.5"
                                style={{ color: userClearedHoldHere ? "#10b981" : "#f87171" }}
                              />
                            ) : p.visualType === "GATE_SLIP" ? (
                              <Truck className="h-2.5 w-2.5 text-amber-400" />
                            ) : (
                              <Sparkles className="h-2.5 w-2.5 text-sky-400" />
                            )}
                            <span>{p.visualType === "DRONE_SCAN" ? "SIMULATED 3D" : "LEDGER DATA"}</span>
                          </span>
                          <span
                            className="tabular-nums font-bold"
                            style={{
                              color: userClearedHoldHere ? "#10b981" : accentTextHex(phoneTone, isLight),
                            }}
                          >
                            {userClearedHoldHere ? "ALL GREEN" : p.visualMetric}
                          </span>
                        </div>
                        <div className="text-[9px] leading-snug line-clamp-2" style={{ color: phoneMuted }}>
                          {p.visualCaption}
                        </div>
                      </div>

                      <div className="space-y-1">
                        {p.rows.map((r) => (
                          <div
                            key={r.k}
                            className="rounded-lg px-2 py-1 flex items-center justify-between gap-2"
                            style={{ backgroundColor: phoneCardBg, border: `1px solid ${phoneBorder}` }}
                          >
                            <span className="text-[8px] font-mono uppercase truncate" style={{ color: phoneMuted }}>
                              {r.k}
                            </span>
                            <span
                              className="tabular-nums text-[9px] font-mono font-bold truncate"
                              style={{ color: userClearedHoldHere ? "#10b981" : rowValColor(r.tone, isLight) }}
                            >
                              {userClearedHoldHere ? "Verified ✓" : r.v}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Bottom Autonomous Status Capsule + Choreographed Touch Ripple (Zero Manual Buttons) */}
              <div className="px-2.5 pb-2 space-y-1.5">
                <div className="relative">
                  {tappingPhone && (
                    <span
                      className="ql-auto-tap-ring pointer-events-none absolute left-1/2 top-1/2 h-9 w-9 rounded-full border-2 border-sky-400 bg-sky-400/20 z-20"
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`w-full rounded-xl py-1.5 px-2.5 flex items-center justify-center gap-1.5 text-[9px] font-mono font-semibold transition-all duration-300 ${
                      tappingPhone ? "scale-[0.96]" : ""
                    }`}
                    style={{
                      backgroundColor:
                        voiceIngressState.recording
                          ? "#dc2626"
                          : userClearedHoldHere || ingressCompletedHere
                            ? "#059669"
                            : tappingPhone
                              ? "#0284c7"
                              : isLight
                                ? "#0f172a"
                                : "rgba(255,255,255,0.08)",
                      color: "#ffffff",
                      border: `1px solid ${
                        tappingPhone ? "#38bdf8" : "rgba(255,255,255,0.1)"
                      }`,
                    }}
                  >
                    {ingressSpec && <Mic className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{phoneStatusCapsule}</span>
                  </div>
                </div>
                <div className="flex justify-center">
                  <div
                    className="h-[3px] w-14 rounded-full"
                    style={{ backgroundColor: isLight ? "#cbd5e1" : "rgba(255,255,255,0.22)" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right power button */}
          <div className="hidden sm:flex -ml-[2px] z-0">
            <span className="block w-[2px] h-10 rounded-r bg-zinc-500/80" />
          </div>
        </div>

        {/* SCULPTED 45mm APPLE WATCH (Exact Case Proportions + Tapered Lugs + OLED Face) */}
        <div className="shrink-0 flex flex-col items-center justify-center">
          {/* Tapered Top Fluoroelastomer Band */}
          <div
            className="w-[74px] h-6 rounded-t-[14px]"
            style={{
              background: "linear-gradient(180deg, #18181b 0%, #27272a 70%, #111114 100%)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderBottom: "none",
            }}
          />

          <div className="relative flex items-center">
            {tappingWatch && (
              <span
                className="ql-haptic-ring pointer-events-none absolute -inset-2 rounded-[2.6rem] border-2 border-sky-400/80"
                aria-hidden="true"
              />
            )}

            {/* Brushed Titanium Watch Case */}
            <div
              className="ql-titanium-watch relative z-10 w-[144px] h-[178px] rounded-[2.2rem] p-[5px] transition-all duration-500"
              style={{
                boxShadow: tappingWatch
                  ? "0 0 0 2px rgba(56, 189, 248, 0.8), 0 18px 36px rgba(2, 132, 199, 0.32)"
                  : watchActive
                    ? `0 0 0 1.5px ${accentHex(watchTone)}88, 0 18px 36px rgba(0, 0, 0, 0.36)`
                    : undefined,
              }}
            >
              {/* Pitch-Black OLED Watch Face */}
              <div
                key={`watch-${beat.id}`}
                className="ql-cinema-beat-in h-full w-full rounded-[1.85rem] bg-black text-white px-2.5 py-2.5 flex flex-col items-center justify-between text-center"
              >
                <div className="w-full flex items-center justify-between text-[7.5px] font-mono text-zinc-400 px-0.5">
                  <span className="truncate max-w-[72px]">{w.roleTitle}</span>
                  <span className="tabular-nums">{dateLabel.slice(0, 6)}</span>
                </div>

                {/* Animated Complication Ring */}
                <div className="relative flex items-center justify-center">
                  <svg width={76} height={76} viewBox="0 0 80 80">
                    <circle cx="40" cy="40" r={ringRadius} fill="none" stroke="#1f242d" strokeWidth="5.5" />
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke={accentHex(watchTone)}
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                      transform="rotate(-90 40 40)"
                      style={{
                        transition: "stroke-dashoffset 680ms var(--ql-ease-apple), stroke 320ms ease",
                      }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
                    <span className="tabular-nums text-[10.5px] font-mono font-bold leading-none text-white">
                      {userClearedHoldHere
                        ? "CERTIFIED"
                        : voiceB1LockedHere
                          ? "HELD"
                          : voiceGateLockedHere
                            ? "SAVED"
                            : userResumedCraneHere
                              ? "LIVE"
                              : userLockedCraneHere
                                ? "LOCKED"
                                : w.bigMetric}
                    </span>
                    <span className="text-[6.5px] font-mono mt-0.5 truncate max-w-[54px] text-zinc-400">
                      {w.title}
                    </span>
                  </div>
                </div>

                {/* Bottom Autonomous WatchOS Status Pill (Zero Manual Button) */}
                <div className="relative w-full">
                  {tappingWatch && (
                    <span
                      className="ql-auto-tap-ring pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 rounded-full border-2 border-sky-400 bg-sky-400/20 z-20"
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`w-full rounded-full py-1 px-2 text-[8px] font-mono font-semibold truncate transition-all duration-300 ${
                      tappingWatch ? "scale-[0.95]" : ""
                    }`}
                    style={{
                      backgroundColor:
                        userLockedCraneHere
                          ? "rgba(239, 68, 68, 0.2)"
                          : userClearedHoldHere
                            ? "rgba(16, 185, 129, 0.2)"
                            : tappingWatch
                              ? "#0284c7"
                              : "rgba(255, 255, 255, 0.1)",
                      color:
                        userLockedCraneHere
                          ? "#fca5a5"
                          : userClearedHoldHere
                            ? "#6ee7b7"
                            : "#ffffff",
                      border: `1px solid ${
                        tappingWatch ? "#38bdf8" : "rgba(255,255,255,0.12)"
                      }`,
                    }}
                  >
                    {watchStatusCapsule}
                  </div>
                </div>
              </div>
            </div>

            {/* Digital Crown + Side Button */}
            <div className="flex flex-col gap-1.5 -ml-[1px] z-0">
              <span className="block w-[4px] h-6 rounded-r-sm bg-gradient-to-b from-zinc-400 via-zinc-600 to-zinc-400 border border-zinc-500/70 border-l-0" />
              <span className="block w-[2.5px] h-7 rounded-r-sm bg-zinc-600/90" />
            </div>
          </div>

          {/* Tapered Bottom Fluoroelastomer Band */}
          <div
            className="w-[74px] h-6 rounded-b-[14px]"
            style={{
              background: "linear-gradient(0deg, #18181b 0%, #27272a 70%, #111114 100%)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderTop: "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}
