"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Laptop,
  MessageSquare,
  Mic,
  Radio,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Truck,
  Watch,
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
    (beat.id === "stage-06-l5-hold" || beat.id === "stage-02-b1-voice");
  const userLockedCraneHere = siteEffects.craneLocked === true;
  const userResumedCraneHere =
    siteEffects.craneLocked === false && beat.id === "stage-04-wind";

  const voiceB1LockedHere =
    beat.id === "stage-02-b1-voice" && (siteEffects.b1VoiceHold === true || ingressCompletedHere);
  const voiceGateLockedHere =
    beat.id === "stage-05-steel" && (siteEffects.gateFlagged === true || ingressCompletedHere);

  const tappingPhone = autoTapTarget === "PHONE";
  const tappingWatch = autoTapTarget === "WATCH";
  const tappingQuadmax = autoTapTarget === "QUADMAX";

  // Single-Focus Apple Keynote Spotlight: displays the ONE device that owns this moment
  const activeDevice: "DESKTOP" | "PHONE" | "WATCH" =
    tappingPhone || voiceIngressState.recording
      ? "PHONE"
      : tappingWatch
        ? "WATCH"
        : tappingQuadmax || quadmaxState.phase === "ASKING" || quadmaxState.phase === "ANSWERING"
          ? "DESKTOP"
          : beat.primaryDevice;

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

  const isOffline = p.statusChip.includes("OFFLINE");

  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringPct = userClearedHoldHere ? 100 : w.ringPct;
  const ringOffset = ringCirc * (1 - ringPct / 100);

  const busActive = tappingPhone || tappingWatch || tappingQuadmax || voiceIngressState.recording;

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

  const devicePills = [
    { id: "DESKTOP" as const, label: "Mac", icon: Laptop },
    { id: "PHONE" as const, label: "iPhone", icon: Smartphone },
    { id: "WATCH" as const, label: "Watch", icon: Watch },
  ];

  return (
    <div className="flex-1 flex flex-col justify-between gap-3 min-w-0">
      {/* QUIET KEYNOTE DEVICE INDICATOR (Non-interactive, shows which hardware owns this stage) */}
      <div className="flex items-center justify-between gap-2 select-none">
        <div
          className="inline-flex items-center gap-1.5 text-[9.5px] font-mono font-semibold uppercase tracking-wider"
          style={{ color: busActive ? (isLight ? "#0369a1" : "#38bdf8") : phoneMuted }}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${busActive ? "animate-ping" : ""}`}
            style={{ backgroundColor: busActive ? "#38bdf8" : "#10b981" }}
          />
          <span>AUTONOMOUS HARDWARE SYNC</span>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-full p-0.5"
          style={{
            backgroundColor: isLight ? "#eef2f6" : "rgba(255,255,255,0.04)",
            border: `1px solid ${phoneBorder}`,
          }}
        >
          {devicePills.map((item) => {
            const Icon = item.icon;
            const active = activeDevice === item.id;
            return (
              <span
                key={item.id}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-mono font-semibold transition-all duration-300"
                style={{
                  backgroundColor: active ? (isLight ? "#0f172a" : "#f4f4f5") : "transparent",
                  color: active ? (isLight ? "#ffffff" : "#09090b") : phoneMuted,
                }}
              >
                <Icon className="h-2.5 w-2.5" />
                <span>{item.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* SINGLE-FOCUS HERO HARDWARE STAGE (Zero clutter, zero overlap, generous Keynote proportions) */}
      <div className="flex-1 flex items-center justify-center min-h-[340px] lg:min-h-[430px] py-1">
        {activeDevice === "DESKTOP" && (
          <div key={`stage-desk-${beat.id}-${showQuadmaxPanel ? "qm" : "std"}`} className="ql-cinema-beat-in w-full space-y-3">
            {showQuadmaxPanel && beat.quadmaxSpotlight ? (
              <div
                className="ql-cinema-oled-shield rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-300"
                style={{
                  backgroundColor: "#0a0e17",
                  color: "#f8fafc",
                  border:
                    tappingQuadmax || quadmaxState.phase !== "IDLE"
                      ? "1.5px solid rgba(56, 189, 248, 0.85)"
                      : "1px solid rgba(56, 189, 248, 0.35)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 18px 40px rgba(2, 132, 199, 0.22)",
                }}
              >
                <div
                  className="px-3.5 py-2 flex items-center justify-between gap-2"
                  style={{ backgroundColor: "#111827", borderBottom: "1px solid rgba(255,255,255,0.1)" }}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold tracking-tight" style={{ color: "#38bdf8" }}>
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>QUADMAX AI • LEDGER BRIEF</span>
                  </div>
                  <span
                    className="tabular-nums text-[9px] font-mono font-bold px-2 py-0.5 rounded-full"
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

                <div className="p-3.5 space-y-3">
                  <div
                    className="rounded-xl px-3 py-2 text-xs flex items-start gap-2"
                    style={{ backgroundColor: "#151c2c", border: "1px solid rgba(255,255,255,0.09)" }}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: "#38bdf8" }} />
                    <div className="font-medium leading-relaxed" style={{ color: "#ffffff" }}>
                      “{quadmaxState.questionText || beat.quadmaxSpotlight.ownerQuestion}”
                    </div>
                  </div>

                  <div
                    className="rounded-xl px-3 py-2.5 text-xs leading-relaxed"
                    style={{ backgroundColor: "#0e1a2b", border: "1px solid rgba(56, 189, 248, 0.28)", color: "#e2e8f0" }}
                  >
                    {quadmaxState.answerText || beat.quadmaxSpotlight.quadmaxReply}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {beat.quadmaxSpotlight.bullets.map((b) => (
                      <div
                        key={b.label}
                        className="rounded-xl px-2.5 py-2 min-w-0"
                        style={{ backgroundColor: "#151c2c", border: "1px solid rgba(255,255,255,0.09)" }}
                      >
                        <div className="text-[8.5px] font-mono uppercase truncate" style={{ color: "#94a3b8" }}>
                          {b.label}
                        </div>
                        <div
                          className="tabular-nums text-[11px] font-mono font-bold truncate mt-0.5"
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
                className="rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-300"
                style={{
                  backgroundColor: isLight ? "#ffffff" : "#0e1117",
                  color: isLight ? "#0f172a" : "#f4f4f5",
                  border: `1.5px solid ${accentHex(effectiveDesktopTone)}66`,
                  boxShadow: isLight
                    ? "0 12px 32px rgba(15,23,42,0.08)"
                    : "inset 0 1px 0 rgba(255,255,255,0.06), 0 18px 40px rgba(0,0,0,0.34)",
                }}
              >
                {/* macOS Window Titlebar */}
                <div
                  className="px-3.5 py-2 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: isLight ? "#f8fafc" : "rgba(255,255,255,0.03)",
                    borderBottom: `1px solid ${isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.07)"}`,
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#ff5f57" }} />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#febc2e" }} />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#28c840" }} />
                    <span className="ml-1.5 text-[10px] font-mono truncate" style={{ color: phoneMuted }}>
                      {d.roleTitle} • {d.routeBadge}
                    </span>
                  </div>
                  <span
                    className="tabular-nums text-[9px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: softBgHex(effectiveDesktopTone, isLight),
                      color: accentTextHex(effectiveDesktopTone, isLight),
                      border: `1px solid ${accentHex(effectiveDesktopTone)}44`,
                    }}
                  >
                    {effectiveDesktopChip}
                  </span>
                </div>

                <div className="p-4 space-y-4">
                  <div className="flex items-start gap-2.5">
                    {effectiveDesktopTone === "hold" ? (
                      <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "#ef4444" }} />
                    ) : (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 mt-0.5"
                        style={{ color: accentTextHex(effectiveDesktopTone, isLight) }}
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: phoneMuted }}>
                        {d.windowTitle}
                      </div>
                      <div className="text-sm font-semibold leading-snug">{effectiveDesktopHeadline}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: phoneMuted }}>
                      <span>{d.barLabel}</span>
                      <span className="tabular-nums font-semibold" style={{ color: accentTextHex(effectiveDesktopTone, isLight) }}>
                        {d.barValueText}
                      </span>
                    </div>
                    <div
                      className="h-2 w-full rounded-full overflow-hidden"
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
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {d.rows.map((r) => (
                      <div
                        key={r.k}
                        className="rounded-xl px-2.5 py-2 min-w-0"
                        style={{
                          backgroundColor: isLight ? "#f8fafc" : "rgba(255,255,255,0.035)",
                          border: `1px solid ${phoneBorder}`,
                        }}
                      >
                        <div className="text-[8.5px] font-mono uppercase truncate" style={{ color: phoneMuted }}>
                          {r.k}
                        </div>
                        <div
                          className="tabular-nums text-[11px] font-mono font-bold truncate mt-0.5"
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

            {/* Single quiet deep-link to inspect the live sandbox module */}
            <div className="flex items-center justify-between px-1 text-[10.5px] font-mono" style={{ color: phoneMuted }}>
              <span className="truncate">{beat.signalFlow.updated}</span>
              <Link
                href={d.href}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-semibold shrink-0 transition hover:opacity-85"
                style={{
                  backgroundColor: isLight ? "#0f172a" : "#f4f4f5",
                  color: isLight ? "#ffffff" : "#09090b",
                }}
              >
                {d.cta} <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        )}

        {activeDevice === "PHONE" && (
          <div
            key={`stage-phone-${beat.id}`}
            aria-label="Synchronized field smartphone simulation display"
            className="ql-cinema-beat-in pointer-events-none select-none flex items-center justify-center"
          >
            {/* Left titanium side buttons */}
            <div className="flex flex-col gap-2 -mr-[2px] z-0">
              <span className="block w-[2.5px] h-4 rounded-l" style={{ backgroundColor: "#71717a" }} />
              <span className="block w-[2.5px] h-8 rounded-l" style={{ backgroundColor: "#71717a" }} />
              <span className="block w-[2.5px] h-8 rounded-l" style={{ backgroundColor: "#71717a" }} />
            </div>

            {/* Brushed-Titanium iPhone Pro (True 1:1.91 Pro Max Hero Proportions) */}
            <div
              className={`ql-titanium-phone relative z-10 rounded-[2.6rem] p-[6px] transition-all duration-500 ${
                fullscreen ? "w-[236px] h-[448px]" : "w-[224px] h-[428px]"
              }`}
              style={{
                boxShadow:
                  tappingPhone || voiceIngressState.recording
                    ? "0 0 0 2px rgba(56, 189, 248, 0.78), 0 24px 48px rgba(2, 132, 199, 0.3)"
                    : `0 0 0 1.5px ${accentHex(phoneTone)}77, 0 22px 46px rgba(0, 0, 0, 0.36)`,
              }}
            >
              <div
                className="h-full w-full rounded-[2.2rem] overflow-hidden flex flex-col justify-between"
                style={{
                  backgroundColor: phoneSurfaceBg,
                  color: phoneInk,
                  border: "1px solid rgba(0, 0, 0, 0.55)",
                }}
              >
                <div>
                  {/* Status Bar + Shielded Pitch-Black Dynamic Island */}
                  <div
                    className="px-4 pt-2.5 pb-1.5 flex items-center justify-between text-[9px] font-mono tabular-nums"
                    style={{ color: phoneMuted }}
                  >
                    <span className="font-semibold" style={{ color: phoneInk }}>
                      09:41
                    </span>
                    <div
                      className={`ql-cinema-oled-shield h-[16px] rounded-full flex items-center justify-center gap-1 transition-all duration-300 ${
                        voiceIngressState.recording ? "w-[78px] px-2" : "w-[58px]"
                      }`}
                      style={{ backgroundColor: "#000000" }}
                    >
                      {voiceIngressState.recording && (
                        <>
                          <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ backgroundColor: "#ef4444" }} />
                          <span className="text-[7.5px] font-mono font-bold" style={{ color: "#38bdf8" }}>
                            MIC
                          </span>
                        </>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-0.5">
                      {isOffline ? (
                        <WifiOff className="h-3 w-3" style={{ color: "#f59e0b" }} />
                      ) : (
                        <Wifi className="h-3 w-3" style={{ color: "#10b981" }} />
                      )}
                      <span>{isOffline ? "OFF" : "5G"}</span>
                    </span>
                  </div>

                  {/* App Header */}
                  <div
                    className="px-3.5 py-2 flex items-center justify-between gap-2"
                    style={{ borderBottom: `1px solid ${phoneBorder}` }}
                  >
                    <div className="min-w-0">
                      <div className="text-[8px] font-mono font-semibold uppercase tracking-wider truncate" style={{ color: "#0284c7" }}>
                        {ingressSpec ? `Voice Ingress #${ingressSpec.ingressNumber}` : p.roleTitle}
                      </div>
                      <div className="text-xs font-semibold tracking-tight truncate">
                        {ingressSpec ? "Field Voice Capture" : p.appTitle}
                      </div>
                    </div>
                    <span
                      className="text-[8px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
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

                  {/* Body */}
                  <div className="p-3 space-y-2.5">
                    {ingressSpec ? (
                      <>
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
                                className="rounded-lg py-1 text-center text-[8.5px] font-mono font-semibold"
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

                        <div
                          className="rounded-xl p-2.5 space-y-2"
                          style={{
                            backgroundColor: voiceIngressState.recording
                              ? "rgba(2, 132, 199, 0.14)"
                              : phoneCardBg,
                            border: `1px solid ${
                              voiceIngressState.recording ? "rgba(56, 189, 248, 0.55)" : phoneBorder
                            }`,
                          }}
                        >
                          <div className="flex items-center justify-between text-[8px] font-mono">
                            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "#0284c7" }}>
                              <Radio className="h-3 w-3" />
                              <span>{voiceIngressState.recording ? "PARSING SPEECH" : "FIELD AUDIO"}</span>
                            </span>
                            <span style={{ color: phoneMuted }}>{voiceIngressState.language.toUpperCase()}</span>
                          </div>

                          <div className="flex items-end gap-[2.5px] h-6 px-0.5">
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

                          <div className="text-[10px] leading-snug line-clamp-3 min-h-[42px]" style={{ color: phoneInk }}>
                            “{voiceIngressState.liveText || ingressSpec.samples[voiceIngressState.language]}”
                          </div>
                        </div>

                        <div
                          className="rounded-xl px-2.5 py-2 text-[9px] space-y-0.5"
                          style={{
                            backgroundColor: softBgHex(ingressCompletedHere ? "ok" : "warn", isLight),
                            border: `1px solid ${accentHex(ingressCompletedHere ? "ok" : "warn")}44`,
                            color: accentTextHex(ingressCompletedHere ? "ok" : "warn", isLight),
                          }}
                        >
                          <div className="font-mono font-bold uppercase text-[8px]">
                            {ingressCompletedHere ? "✓ Ledger & 3D Updated" : "Triggered Interlock"}
                          </div>
                          <div className="leading-snug font-medium line-clamp-2">
                            {voiceIngressState.parsedSummary?.impact || ingressSpec.impactSummary}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-[11.5px] font-semibold leading-snug line-clamp-2">
                          {userClearedHoldHere ? "SEOR + NABL verified — Hold lifted" : p.headline}
                        </div>

                        <div
                          className="rounded-xl p-2.5 space-y-1.5"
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
                          <div className="flex items-center justify-between text-[8px] font-mono">
                            <span className="inline-flex items-center gap-1" style={{ color: phoneMuted }}>
                              {p.visualType === "VOICE_WAVE" ? (
                                <Mic className="h-3 w-3" style={{ color: "#38bdf8" }} />
                              ) : p.visualType === "DRONE_SCAN" ? (
                                <Camera
                                  className="h-3 w-3"
                                  style={{ color: userClearedHoldHere ? "#10b981" : "#f87171" }}
                                />
                              ) : p.visualType === "GATE_SLIP" ? (
                                <Truck className="h-3 w-3" style={{ color: "#f59e0b" }} />
                              ) : (
                                <Sparkles className="h-3 w-3" style={{ color: "#38bdf8" }} />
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
                          <div className="text-[9.5px] leading-snug line-clamp-2" style={{ color: phoneMuted }}>
                            {p.visualCaption}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {p.rows.map((r) => (
                            <div
                              key={r.k}
                              className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                              style={{ backgroundColor: phoneCardBg, border: `1px solid ${phoneBorder}` }}
                            >
                              <span className="text-[8.5px] font-mono uppercase truncate" style={{ color: phoneMuted }}>
                                {r.k}
                              </span>
                              <span
                                className="tabular-nums text-[9.5px] font-mono font-bold truncate"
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

                {/* Bottom Autonomous Status Capsule + Choreographed Touch Ripple */}
                <div className="px-3 pb-2.5 space-y-2">
                  <div className="relative">
                    {tappingPhone && (
                      <span
                        className="ql-auto-tap-ring pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 rounded-full border-2 border-sky-400 bg-sky-400/20 z-20"
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className={`ql-cinema-oled-shield w-full rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 text-[9.5px] font-mono font-semibold transition-all duration-300 ${
                        tappingPhone ? "scale-[0.96]" : ""
                      }`}
                      style={{
                        backgroundColor: voiceIngressState.recording
                          ? "#dc2626"
                          : userClearedHoldHere || ingressCompletedHere
                            ? "#059669"
                            : tappingPhone
                              ? "#0284c7"
                              : "#18181b",
                        color: "#ffffff",
                        border: `1px solid ${tappingPhone ? "#38bdf8" : "rgba(255,255,255,0.12)"}`,
                      }}
                    >
                      {ingressSpec && <Mic className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{phoneStatusCapsule}</span>
                    </div>
                  </div>
                  <div className="flex justify-center">
                    <div
                      className="h-[3.5px] w-16 rounded-full"
                      style={{ backgroundColor: isLight ? "#cbd5e1" : "rgba(255,255,255,0.22)" }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right power button */}
            <div className="flex -ml-[2px] z-0">
              <span className="block w-[2.5px] h-11 rounded-r" style={{ backgroundColor: "#71717a" }} />
            </div>
          </div>
        )}

        {activeDevice === "WATCH" && (
          <div
            key={`stage-watch-${beat.id}`}
            aria-label="Synchronized safety smartwatch simulation display"
            className="ql-cinema-beat-in pointer-events-none select-none w-full flex flex-col items-center justify-center gap-4"
          >
            <div className="flex flex-col items-center justify-center">
              {/* Tapered Top Fluoroelastomer Band */}
              <div
                className="w-[88px] h-7 rounded-t-[16px]"
                style={{
                  background: "linear-gradient(180deg, #18181b 0%, #27272a 70%, #111114 100%)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderBottom: "none",
                }}
              />

              <div className="relative flex items-center">
                {tappingWatch && (
                  <span
                    className="ql-haptic-ring pointer-events-none absolute -inset-2.5 rounded-[2.9rem] border-2 border-sky-400/80"
                    aria-hidden="true"
                  />
                )}

                {/* Sculpted 45mm Titanium Watch Case */}
                <div
                  className="ql-titanium-watch relative z-10 w-[172px] h-[208px] rounded-[2.6rem] p-[6px] transition-all duration-500"
                  style={{
                    boxShadow: tappingWatch
                      ? "0 0 0 2px rgba(56, 189, 248, 0.85), 0 22px 44px rgba(2, 132, 199, 0.34)"
                      : `0 0 0 1.5px ${accentHex(watchTone)}88, 0 22px 44px rgba(0, 0, 0, 0.4)`,
                  }}
                >
                  {/* Shielded Pitch-Black OLED Watch Face (100% Immune to Light Mode Inversion!) */}
                  <div
                    className="ql-cinema-oled-shield h-full w-full rounded-[2.2rem] px-3 py-3 flex flex-col items-center justify-between text-center"
                    style={{ backgroundColor: "#000000", color: "#ffffff" }}
                  >
                    <div className="w-full flex items-center justify-between text-[8.5px] font-mono px-0.5" style={{ color: "#a1a1aa" }}>
                      <span className="truncate max-w-[88px]">{w.roleTitle}</span>
                      <span className="tabular-nums">{dateLabel.slice(0, 6)}</span>
                    </div>

                    <div className="relative flex items-center justify-center">
                      <svg width={94} height={94} viewBox="0 0 96 96">
                        <circle cx="48" cy="48" r={ringRadius} fill="none" stroke="#1f242d" strokeWidth="6" />
                        <circle
                          cx="48"
                          cy="48"
                          r={ringRadius}
                          fill="none"
                          stroke={accentHex(watchTone)}
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={ringOffset}
                          transform="rotate(-90 48 48)"
                          style={{
                            transition: "stroke-dashoffset 680ms var(--ql-ease-apple), stroke 320ms ease",
                          }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
                        <span className="tabular-nums text-[12px] font-mono font-bold leading-none" style={{ color: "#ffffff" }}>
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
                        <span className="text-[7.5px] font-mono mt-1 truncate max-w-[66px]" style={{ color: "#a1a1aa" }}>
                          {w.title}
                        </span>
                      </div>
                    </div>

                    <div className="relative w-full">
                      {tappingWatch && (
                        <span
                          className="ql-auto-tap-ring pointer-events-none absolute left-1/2 top-1/2 h-9 w-9 rounded-full border-2 border-sky-400 bg-sky-400/20 z-20"
                          aria-hidden="true"
                        />
                      )}
                      <div
                        className={`w-full rounded-full py-1.5 px-2.5 text-[8.5px] font-mono font-semibold truncate transition-all duration-300 ${
                          tappingWatch ? "scale-[0.95]" : ""
                        }`}
                        style={{
                          backgroundColor: userLockedCraneHere
                            ? "rgba(239, 68, 68, 0.24)"
                            : userClearedHoldHere
                              ? "rgba(16, 185, 129, 0.24)"
                              : tappingWatch
                                ? "#0284c7"
                                : "#1c1c22",
                          color: userLockedCraneHere ? "#fca5a5" : userClearedHoldHere ? "#6ee7b7" : "#ffffff",
                          border: `1px solid ${tappingWatch ? "#38bdf8" : "rgba(255,255,255,0.14)"}`,
                        }}
                      >
                        {watchStatusCapsule}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Digital Crown + Side Action Button */}
                <div className="flex flex-col gap-2 -ml-[1px] z-0">
                  <span className="block w-[4.5px] h-7 rounded-r-sm bg-gradient-to-b from-zinc-400 via-zinc-600 to-zinc-400 border border-zinc-500/70 border-l-0" />
                  <span className="block w-[3px] h-8 rounded-r-sm" style={{ backgroundColor: "#52525b" }} />
                </div>
              </div>

              {/* Tapered Bottom Fluoroelastomer Band */}
              <div
                className="w-[88px] h-7 rounded-b-[16px]"
                style={{
                  background: "linear-gradient(0deg, #18181b 0%, #27272a 70%, #111114 100%)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderTop: "none",
                }}
              />
            </div>

            {/* Compact IS 875 / Safety Context Readout Beneath Watch */}
            <div
              className="w-full rounded-xl px-3.5 py-2.5 space-y-1"
              style={{
                backgroundColor: softBgHex(watchTone, isLight),
                border: `1px solid ${accentHex(watchTone)}44`,
              }}
            >
              <div className="flex items-center justify-between text-[9.5px] font-mono font-bold" style={{ color: accentTextHex(watchTone, isLight) }}>
                <span>{d.windowTitle}</span>
                <span>{effectiveDesktopChip}</span>
              </div>
              <div className="text-[11px] leading-snug font-medium" style={{ color: phoneInk }}>
                {beat.signalFlow.updated}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
