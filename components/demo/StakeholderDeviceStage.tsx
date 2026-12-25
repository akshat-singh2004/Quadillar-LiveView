"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Camera,
  CheckCircle2,
  Hand,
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
  type DeviceSiteAction,
  type StoryDialogueBeat,
} from "@/lib/demo/cinemaStoryBeats";
import type { SpokenLang } from "@/lib/demo/cinemaAudioDirector";

export interface ActiveSiteEffectState {
  craneLocked: boolean | null;
  defectCleared: boolean | null;
  gateFlagged: boolean | null;
  b1VoiceHold: boolean | null;
  droneBoostActive: boolean;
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
  onSelectIngressLang: (lang: SpokenLang) => void;
  onTriggerVoiceIngress: (useRealMic: boolean) => void;
  onTriggerAction: (source: "PHONE" | "WATCH", action: DeviceSiteAction) => void;
}

function accentHex(tone: "info" | "warn" | "hold" | "ok"): string {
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

function softBgHex(tone: "info" | "warn" | "hold" | "ok"): string {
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

function valueHex(tone: "ok" | "warn" | "hold" | "neutral" | undefined): string {
  switch (tone) {
    case "hold":
      return "#b91c1c";
    case "warn":
      return "#b45309";
    case "ok":
      return "#047857";
    default:
      return "#18181b";
  }
}

function isActionActive(action: DeviceSiteAction, effects: ActiveSiteEffectState): boolean {
  if (action.kind === "TOGGLE_CRANE_LOCK") return effects.craneLocked === true;
  if (action.kind === "TOGGLE_DEFECT_CLEAR") return effects.defectCleared === true;
  if (action.kind === "FLAG_GATE") return effects.gateFlagged === true;
  return effects.droneBoostActive;
}

export function StakeholderDeviceStage({
  beat,
  dateLabel,
  isLight,
  fullscreen,
  siteEffects,
  autoTapTarget,
  voiceIngressState,
  quadmaxState,
  onSelectIngressLang,
  onTriggerVoiceIngress,
  onTriggerAction,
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
    ? "SAFE TO PAY ✓"
    : voiceB1LockedHere
      ? "POUR LOCKED BY VOICE"
      : voiceGateLockedHere
        ? "₹72.8K CUT BY VOICE"
        : userResumedCraneHere
          ? "CRANE RESUMED"
          : userLockedCraneHere
            ? "CRANE LOCKED"
            : d.statusChip;

  const effectiveDesktopHeadline = userClearedHoldHere
    ? "Repairs Verified by Phone — Hold Lifted & Safe to Pay!"
    : voiceB1LockedHere
      ? "Hinglish Voice Parsed → Basement B1 Pour Locked in 3D!"
      : voiceGateLockedHere
        ? "Hindi Voice Parsed → ₹72,800 Deducted & Truck Held!"
        : userLockedCraneHere && beat.id !== "beat-06-wind-lock"
          ? "Crane TC-01 Frozen Immediately From Owner Watch"
          : d.headline;

  const effectiveDesktopPct = userClearedHoldHere ? 100 : d.barPct;

  const phoneActionActive = isActionActive(beat.phoneAction, siteEffects);
  const watchActionActive = isActionActive(beat.watchAction, siteEffects);

  const tappingPhone = autoTapTarget === "PHONE";
  const tappingWatch = autoTapTarget === "WATCH";
  const tappingQuadmax = autoTapTarget === "QUADMAX";

  const desktopActive = beat.primaryDevice === "DESKTOP" || showQuadmaxPanel;
  const phoneActive = beat.primaryDevice === "PHONE" || tappingPhone || Boolean(ingressSpec);
  const watchActive = beat.primaryDevice === "WATCH" || tappingWatch;

  const isOffline = p.statusChip.includes("OFFLINE");
  const ringRadius = 32;
  const ringCirc = 2 * Math.PI * ringRadius;
  const watchTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : userResumedCraneHere
      ? "ok"
      : voiceB1LockedHere || voiceGateLockedHere || userLockedCraneHere
        ? "hold"
        : w.tone;
  const ringOffset = ringCirc * (1 - (userClearedHoldHere ? 100 : w.ringPct) / 100);

  return (
    <div className="flex-1 flex flex-col justify-start gap-3">
      {/* FIXED TOP: Office / Owner Desktop Screen — Switches smoothly into Live Quadmax AI Panel on Step 10! */}
      {showQuadmaxPanel && beat.quadmaxSpotlight ? (
        <div
          className="rounded-xl overflow-hidden transition-all duration-300"
          style={{
            backgroundColor: "#0f172a",
            color: "#f8fafc",
            border: tappingQuadmax || quadmaxState.phase !== "IDLE" ? "2px solid #38bdf8" : "2px solid #0284c7",
            boxShadow: "0 10px 28px rgba(2,132,199,0.25)",
          }}
        >
          <div
            className="px-3 py-1.5 flex items-center justify-between gap-2"
            style={{ backgroundColor: "#1e293b", borderBottom: "1px solid #334155" }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold" style={{ color: "#38bdf8" }}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>QUADMAX AI • LIVE PROJECT ASSISTANT</span>
            </div>
            <span
              className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: quadmaxState.phase === "ANSWERING" ? "#0284c7" : "#059669",
                color: "#ffffff",
              }}
            >
              {quadmaxState.phase === "ASKING"
                ? "LISTENING..."
                : quadmaxState.phase === "ANSWERING"
                  ? "SPEAKING LIVE"
                  : "GROUNDED ✓"}
            </span>
          </div>

          <div className="p-3 space-y-2">
            {/* Owner Voice Question Bubble */}
            <div
              className="rounded-lg px-2.5 py-1.5 text-[10.5px] flex items-start gap-2"
              style={{ backgroundColor: "#1e293b", border: "1px solid #334155" }}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: "#38bdf8" }} />
              <div>
                <div className="text-[8px] font-mono uppercase" style={{ color: "#94a3b8" }}>
                  Owner Voice Prompt
                </div>
                <div className="font-medium leading-snug" style={{ color: "#ffffff" }}>
                  “{quadmaxState.questionText || beat.quadmaxSpotlight.ownerQuestion}”
                </div>
              </div>
            </div>

            {/* Quadmax Grounded Live Answer */}
            <div
              className="rounded-lg px-2.5 py-2 text-[10.5px] leading-snug space-y-1.5"
              style={{ backgroundColor: "#0b1120", border: "1px solid #0284c766" }}
            >
              <div className="flex items-center justify-between text-[8px] font-mono" style={{ color: "#38bdf8" }}>
                <span>QUADMAX AI RESPONSE (VERIFIED LEDGER + 3D TWIN)</span>
                <span>Ctrl+J</span>
              </div>
              <div style={{ color: "#e2e8f0" }}>
                {quadmaxState.answerText || beat.quadmaxSpotlight.quadmaxReply}
              </div>
            </div>

            {/* 3 Verified Proof Chips */}
            <div className="grid grid-cols-3 gap-1.5">
              {beat.quadmaxSpotlight.bullets.map((b) => (
                <div
                  key={b.label}
                  className="rounded-lg px-2 py-1 min-w-0"
                  style={{ backgroundColor: "#1e293b", border: "1px solid #334155" }}
                >
                  <div className="text-[8px] font-mono truncate" style={{ color: "#94a3b8" }}>
                    {b.label}
                  </div>
                  <div
                    className="text-[9.5px] font-mono font-bold truncate"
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
          className="rounded-xl overflow-hidden transition-all duration-300"
          style={{
            backgroundColor: isLight ? "#ffffff" : "#11141a",
            color: isLight ? "#0f172a" : "#f4f4f5",
            border:
              desktopActive || userClearedHoldHere || voiceB1LockedHere || voiceGateLockedHere
                ? `2px solid ${accentHex(effectiveDesktopTone)}`
                : `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            boxShadow: "0 2px 10px rgba(15,23,42,0.06)",
          }}
        >
          <div
            className="px-3 py-1.5 flex items-center justify-between gap-2"
            style={{
              backgroundColor: isLight ? "#f8fafc" : "#181c24",
              borderBottom: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
              <span
                className="ml-1 text-[10px] font-mono truncate"
                style={{ color: isLight ? "#475569" : "#a1a1aa" }}
              >
                {d.roleTitle}
              </span>
            </div>
            <span
              className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: softBgHex(effectiveDesktopTone),
                color: accentHex(effectiveDesktopTone),
                border: `1px solid ${accentHex(effectiveDesktopTone)}33`,
              }}
            >
              {effectiveDesktopChip}
            </span>
          </div>

          <div className="p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0">
                {effectiveDesktopTone === "hold" ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "#dc2626" }} />
                ) : (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: accentHex(effectiveDesktopTone) }}
                  />
                )}
                <div className="text-xs font-semibold leading-snug">{effectiveDesktopHeadline}</div>
              </div>
              <Link
                href={d.href}
                className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[10px] font-mono font-semibold shrink-0"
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
              style={{ backgroundColor: isLight ? "#e2e8f0" : "#27272a" }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${effectiveDesktopPct}%`, backgroundColor: accentHex(effectiveDesktopTone) }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {d.rows.map((r) => (
                <div
                  key={r.k}
                  className="rounded-lg px-2 py-1 min-w-0"
                  style={{
                    backgroundColor: isLight ? "#f8fafc" : "#181c24",
                    border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
                  }}
                >
                  <div className="text-[9px] truncate" style={{ color: isLight ? "#64748b" : "#94a3b8" }}>
                    {r.k}
                  </div>
                  <div
                    className="text-[10px] font-mono font-semibold truncate"
                    style={{
                      color: userClearedHoldHere ? "#059669" : isLight ? valueHex(r.tone) : "#f4f4f5",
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

      {/* DIRECTLY ABOVE PHONE & WATCH: Clear Auto-Demo Status OR Interactive Click Hint */}
      {tappingPhone || tappingWatch ? (
        <div
          className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono font-bold shadow-sm"
          style={{
            backgroundColor: "#0f172a",
            color: "#ffffff",
            border: "2px solid #38bdf8",
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Hand className="h-3.5 w-3.5 animate-bounce" style={{ color: "#38bdf8" }} />
            <span>
              {tappingPhone
                ? ingressSpec
                  ? `Tapping Phone Mic → Dictating in ${voiceIngressState.language === "hi" ? "Hindi" : "Hinglish"}...`
                  : "Tapping Phone Screen → Applying live fix on 3D site..."
                : "Tapping Owner Watch → Controlling Tower Crane in 3D..."}
            </span>
          </span>
          <ArrowDown className="h-3.5 w-3.5 shrink-0" style={{ color: "#38bdf8" }} />
        </div>
      ) : (
        <div
          className="rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[10.5px]"
          style={{
            backgroundColor: isLight ? "#e0f2fe" : "#172554",
            color: isLight ? "#0369a1" : "#bae6fd",
            border: `1px solid ${isLight ? "#7dd3fc" : "#1d4ed8"}`,
          }}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Hand className="h-3.5 w-3.5 shrink-0" />
            <span>Hands-free demo active — or click any Phone / Watch button yourself anytime</span>
          </span>
          <ArrowDown className="h-3.5 w-3.5 shrink-0" />
        </div>
      )}

      {/* FIXED BOTTOM ROW: TRUE TALL PORTRAIT PHONE (Left) + CRISP OLED WATCH (Right) */}
      <div className="flex-1 flex flex-wrap sm:flex-nowrap items-center justify-center gap-4 py-0.5">
        {/* TALL PORTRAIT SMARTPHONE */}
        <div
          className={`shrink-0 rounded-[2rem] p-1.5 transition-all duration-300 ${
            fullscreen ? "w-[242px]" : "w-[228px]"
          }`}
          style={{
            backgroundColor: "#111318",
            border:
              tappingPhone || voiceIngressState.recording
                ? "3px solid #38bdf8"
                : phoneActive || phoneActionActive
                  ? `2px solid ${accentHex(userClearedHoldHere ? "ok" : p.tone)}`
                  : "2px solid #27272a",
            boxShadow:
              tappingPhone || voiceIngressState.recording
                ? "0 0 0 4px rgba(56,189,248,0.32), 0 14px 30px rgba(15,23,42,0.22)"
                : "0 10px 24px rgba(15,23,42,0.16)",
          }}
        >
          <div
            className={`rounded-[1.6rem] overflow-hidden flex flex-col justify-between ${
              fullscreen ? "min-h-[382px]" : "min-h-[342px]"
            }`}
            style={{ backgroundColor: "#ffffff", color: "#0f172a" }}
          >
            <div>
              {/* Status Bar + True Black Dynamic Island */}
              <div
                className="px-3.5 pt-2 pb-1.5 flex items-center justify-between text-[9px] font-mono"
                style={{ backgroundColor: "#f8fafc", color: "#475569" }}
              >
                <span>09:41</span>
                <div className="h-3 w-14 rounded-full" style={{ backgroundColor: "#09090b" }} />
                <span className="inline-flex items-center gap-0.5">
                  {isOffline ? (
                    <WifiOff className="h-2.5 w-2.5" style={{ color: "#d97706" }} />
                  ) : (
                    <Wifi className="h-2.5 w-2.5" style={{ color: "#059669" }} />
                  )}
                  <span>{isOffline ? "OFF" : "5G"}</span>
                </span>
              </div>

              {/* App Header */}
              <div
                className="px-3 py-1.5 flex items-center justify-between gap-1.5"
                style={{ borderBottom: "1px solid #e2e8f0", backgroundColor: "#ffffff" }}
              >
                <div className="min-w-0">
                  <div className="text-[8px] font-mono font-bold uppercase truncate" style={{ color: "#0284c7" }}>
                    {ingressSpec ? `Voice Ingress #${ingressSpec.ingressNumber}` : p.roleTitle}
                  </div>
                  <div className="text-xs font-bold truncate" style={{ color: "#0f172a" }}>
                    {ingressSpec ? "Audio Field Capture" : p.appTitle}
                  </div>
                </div>
                <span
                  className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: voiceIngressState.recording
                      ? "#fef2f2"
                      : softBgHex(userClearedHoldHere ? "ok" : p.tone),
                    color: voiceIngressState.recording
                      ? "#dc2626"
                      : accentHex(userClearedHoldHere ? "ok" : p.tone),
                  }}
                >
                  {voiceIngressState.recording
                    ? "REC ●"
                    : ingressCompletedHere
                      ? "LOGGED ✓"
                      : userClearedHoldHere
                        ? "FIXED ✓"
                        : p.statusChip}
                </span>
              </div>

              {/* Phone Body */}
              {ingressSpec ? (
                <div className="p-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "hinglish", label: "Hinglish" },
                        { id: "hi", label: "हिन्दी" },
                        { id: "en", label: "English" },
                      ] as const
                    ).map((lg) => {
                      const sel = voiceIngressState.language === lg.id;
                      return (
                        <button
                          key={lg.id}
                          type="button"
                          onClick={() => onSelectIngressLang(lg.id)}
                          className="rounded-lg py-1 text-[9px] font-mono font-bold cursor-pointer transition"
                          style={{
                            backgroundColor: sel ? "#0f172a" : "#f1f5f9",
                            color: sel ? "#ffffff" : "#475569",
                            border: `1px solid ${sel ? "#0f172a" : "#cbd5e1"}`,
                          }}
                        >
                          {lg.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="rounded-xl p-2 space-y-1.5"
                    style={{
                      backgroundColor: voiceIngressState.recording ? "#0f172a" : "#f8fafc",
                      border: `1px solid ${voiceIngressState.recording ? "#38bdf8" : "#cbd5e1"}`,
                    }}
                  >
                    <div className="flex items-center justify-between text-[8px] font-mono">
                      <span
                        className="inline-flex items-center gap-1 font-bold"
                        style={{ color: voiceIngressState.recording ? "#38bdf8" : "#64748b" }}
                      >
                        <Radio className={`h-2.5 w-2.5 ${voiceIngressState.recording ? "animate-pulse" : ""}`} />
                        <span>
                          {voiceIngressState.listeningRealMic
                            ? "LISTENING MIC..."
                            : voiceIngressState.recording
                              ? "SPEAKING & LOGGING..."
                              : "VOICE READY"}
                        </span>
                      </span>
                      <span style={{ color: voiceIngressState.recording ? "#f8fafc" : "#0284c7" }}>
                        {voiceIngressState.language.toUpperCase()}
                      </span>
                    </div>

                    <div className="flex items-end gap-0.5 h-5">
                      {[34, 72, 94, 52, 88, 66, 96, 44, 78, 90, 58, 42, 76, 60].map((h, i) => (
                        <span
                          key={i}
                          className={`flex-1 rounded-full transition-all ${
                            voiceIngressState.recording ? "animate-pulse" : ""
                          }`}
                          style={{
                            height: `${voiceIngressState.recording ? h : Math.round(h * 0.35)}%`,
                            backgroundColor: voiceIngressState.recording ? "#38bdf8" : "#94a3b8",
                          }}
                        />
                      ))}
                    </div>

                    <div
                      className="text-[9.5px] leading-snug min-h-[52px]"
                      style={{ color: voiceIngressState.recording ? "#f8fafc" : "#334155" }}
                    >
                      “{voiceIngressState.liveText || ingressSpec.samples[voiceIngressState.language]}”
                    </div>
                  </div>

                  <div
                    className="rounded-lg px-2 py-1.5 text-[9px] space-y-0.5"
                    style={{
                      backgroundColor: ingressCompletedHere ? "#ecfdf5" : "#fffbeb",
                      border: `1px solid ${ingressCompletedHere ? "#10b981" : "#f59e0b55"}`,
                      color: ingressCompletedHere ? "#047857" : "#92400e",
                    }}
                  >
                    <div className="font-mono font-bold uppercase text-[8px]">
                      {ingressCompletedHere ? "✓ Live 3D & Bill Updated" : "Impact on Site"}
                    </div>
                    <div className="leading-tight font-medium">
                      {voiceIngressState.parsedSummary?.impact || ingressSpec.impactSummary}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 space-y-2.5">
                  <div className="text-[11px] font-semibold leading-snug" style={{ color: "#0f172a" }}>
                    {userClearedHoldHere ? "Repair verified — Hold lifted on 3D site!" : p.headline}
                  </div>

                  <div
                    className="rounded-xl p-2.5 space-y-1.5"
                    style={{
                      backgroundColor: p.visualType === "DRONE_SCAN" && !userClearedHoldHere ? "#0f172a" : "#f8fafc",
                      border: `1px solid ${p.visualType === "DRONE_SCAN" && !userClearedHoldHere ? "#dc2626" : "#e2e8f0"}`,
                    }}
                  >
                    <div className="flex items-center justify-between text-[8px] font-mono">
                      <span
                        className="inline-flex items-center gap-1"
                        style={{ color: p.visualType === "DRONE_SCAN" && !userClearedHoldHere ? "#f87171" : "#64748b" }}
                      >
                        {p.visualType === "VOICE_WAVE" ? (
                          <Mic className="h-3 w-3" style={{ color: "#0284c7" }} />
                        ) : p.visualType === "DRONE_SCAN" ? (
                          <Camera className="h-3 w-3" style={{ color: userClearedHoldHere ? "#059669" : "#f87171" }} />
                        ) : p.visualType === "GATE_SLIP" ? (
                          <Truck className="h-3 w-3" style={{ color: "#d97706" }} />
                        ) : (
                          <Sparkles className="h-3 w-3" style={{ color: "#0284c7" }} />
                        )}
                        <span>{p.visualType === "DRONE_SCAN" ? "SIMULATED 3D" : "LEDGER DATA"}</span>
                      </span>
                      <span
                        className="font-bold"
                        style={{
                          color: userClearedHoldHere
                            ? "#059669"
                            : p.visualType === "DRONE_SCAN"
                              ? "#fca5a5"
                              : accentHex(p.tone),
                        }}
                      >
                        {userClearedHoldHere ? "ALL GREEN" : p.visualMetric}
                      </span>
                    </div>

                    <div
                      className="text-[10px] leading-snug"
                      style={{ color: p.visualType === "DRONE_SCAN" && !userClearedHoldHere ? "#e2e8f0" : "#475569" }}
                    >
                      {p.visualCaption}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {p.rows.map((r) => (
                      <div
                        key={r.k}
                        className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                        style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                      >
                        <span className="text-[9px] font-mono uppercase" style={{ color: "#64748b" }}>
                          {r.k}
                        </span>
                        <span
                          className="text-[10px] font-mono font-bold"
                          style={{ color: userClearedHoldHere ? "#059669" : valueHex(r.tone) }}
                        >
                          {userClearedHoldHere ? "Fixed ✓" : r.v}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Phone Controls with Live Auto-Tap Ripple */}
            <div className="px-2.5 pb-2 space-y-1.5">
              {ingressSpec ? (
                <div className="space-y-1">
                  <button
                    type="button"
                    disabled={voiceIngressState.recording}
                    onClick={() => onTriggerVoiceIngress(false)}
                    className={`w-full rounded-xl py-2 px-2 inline-flex items-center justify-center gap-1.5 text-[10px] font-mono font-bold cursor-pointer transition shadow-sm disabled:opacity-75 ${
                      tappingPhone ? "scale-95 ring-4 ring-sky-400" : ""
                    }`}
                    style={{
                      backgroundColor: voiceIngressState.recording
                        ? "#dc2626"
                        : ingressCompletedHere
                          ? "#059669"
                          : "#0284c7",
                      color: "#ffffff",
                    }}
                  >
                    <Mic className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {voiceIngressState.recording
                        ? "Dictating Live..."
                        : ingressCompletedHere
                          ? "Replay Voice Note"
                          : "Record Voice Note"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={voiceIngressState.recording}
                    onClick={() => onTriggerVoiceIngress(true)}
                    className="w-full rounded-lg py-1 text-[9px] font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                    style={{
                      backgroundColor: "#f1f5f9",
                      color: "#334155",
                      border: "1px solid #cbd5e1",
                    }}
                  >
                    Or Try Your Real Mic
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onTriggerAction("PHONE", beat.phoneAction)}
                  className={`w-full rounded-xl py-2.5 px-2 text-[10px] font-mono font-bold cursor-pointer transition shadow-sm ${
                    tappingPhone ? "scale-95 ring-4 ring-sky-400" : ""
                  }`}
                  style={{
                    backgroundColor: phoneActionActive ? "#059669" : tappingPhone ? "#0284c7" : "#0f172a",
                    color: "#ffffff",
                  }}
                >
                  {phoneActionActive ? beat.phoneAction.activeLabel : `Tap → ${beat.phoneAction.idleLabel}`}
                </button>
              )}
              <div className="flex justify-center">
                <div className="h-1 w-16 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
              </div>
            </div>
          </div>
        </div>

        {/* SMARTWATCH (Crisp OLED Frame + Auto-Tap Ripple) */}
        <div className="w-[170px] shrink-0 flex flex-col items-center justify-center">
          <div
            className="w-16 h-3.5 rounded-t-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderBottom: "none" }}
          />
          <div className="relative flex items-center">
            <div
              className="w-[164px] rounded-[2.1rem] p-3 flex flex-col items-center text-center gap-2 transition-all duration-300"
              style={{
                backgroundColor: "#09090b",
                color: "#f8fafc",
                border: tappingWatch
                  ? "3px solid #38bdf8"
                  : watchActive || watchActionActive
                    ? `3px solid ${accentHex(watchTone)}`
                    : "3px solid #3f3f46",
                boxShadow: tappingWatch
                  ? "0 0 0 4px rgba(56,189,248,0.32), 0 14px 30px rgba(15,23,42,0.3)"
                  : "0 10px 24px rgba(15,23,42,0.22)",
              }}
            >
              <div className="w-full flex items-center justify-between text-[8px] font-mono" style={{ color: "#a1a1aa" }}>
                <span className="truncate">{w.roleTitle}</span>
                <span>{dateLabel.slice(0, 6)}</span>
              </div>

              <div className="relative flex items-center justify-center">
                <svg width={82} height={82} viewBox="0 0 84 84">
                  <circle cx="42" cy="42" r={ringRadius} fill="none" stroke="#27272a" strokeWidth="6" />
                  <circle
                    cx="42"
                    cy="42"
                    r={ringRadius}
                    fill="none"
                    stroke={accentHex(watchTone)}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 42 42)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
                  <span className="text-xs font-mono font-bold leading-none" style={{ color: "#ffffff" }}>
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
                  <span className="text-[7px] font-mono mt-0.5 truncate max-w-[58px]" style={{ color: "#a1a1aa" }}>
                    {w.title}
                  </span>
                </div>
              </div>

              <div className="text-[9px] leading-tight truncate w-full" style={{ color: "#e4e4e7" }}>
                {userClearedHoldHere
                  ? "All Holds Cleared"
                  : voiceB1LockedHere
                    ? "B1 Pour Held"
                    : voiceGateLockedHere
                      ? "₹72.8K Deducted"
                      : userResumedCraneHere
                        ? "Crane Resumed"
                        : w.subMetric}
              </div>

              <button
                type="button"
                onClick={() => onTriggerAction("WATCH", beat.watchAction)}
                className={`w-full rounded-full py-1.5 px-2 text-[9px] font-mono font-bold cursor-pointer transition ${
                  tappingWatch ? "scale-95 ring-4 ring-sky-400" : ""
                }`}
                style={{
                  backgroundColor: watchActionActive ? "#10b981" : tappingWatch ? "#38bdf8" : "#ffffff",
                  color: watchActionActive ? "#ffffff" : "#09090b",
                }}
              >
                {watchActionActive ? beat.watchAction.activeLabel : beat.watchAction.idleLabel}
              </button>
            </div>
            <div
              className="w-1.5 h-7 -ml-0.5 rounded-r"
              style={{ backgroundColor: "#52525b", border: "1px solid #71717a", borderLeft: "none" }}
            />
          </div>
          <div
            className="w-16 h-3.5 rounded-b-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderTop: "none" }}
          />
        </div>
      </div>
    </div>
  );
}
