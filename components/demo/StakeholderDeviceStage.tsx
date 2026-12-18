"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Mic,
  ShieldAlert,
  Sparkles,
  Truck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { DeviceSiteAction, StoryDialogueBeat } from "@/lib/demo/cinemaStoryBeats";

export interface ActiveSiteEffectState {
  craneLocked: boolean | null;
  defectCleared: boolean | null;
  gateFlagged: boolean | null;
  droneBoostActive: boolean;
}

interface StakeholderDeviceStageProps {
  beat: StoryDialogueBeat;
  dateLabel: string;
  isLight: boolean;
  siteEffects: ActiveSiteEffectState;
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
  siteEffects,
  onTriggerAction,
}: StakeholderDeviceStageProps) {
  const d = beat.desktopScreen;
  const p = beat.phoneScreen;
  const w = beat.watchScreen;

  // Live reaction on Desktop & Watch when user clicks "Approve Fix" or "Lock Crane"!
  const userClearedHoldHere =
    siteEffects.defectCleared === true && (beat.id === "beat-08-l5-holds" || beat.id === "beat-03-b1-halt");
  const userLockedCraneHere = siteEffects.craneLocked === true;
  const userResumedCraneHere = siteEffects.craneLocked === false && beat.id === "beat-06-wind-lock";

  const effectiveDesktopTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : userResumedCraneHere
      ? "ok"
      : userLockedCraneHere
        ? "hold"
        : d.tone;

  const effectiveDesktopChip = userClearedHoldHere
    ? "SAFE TO PAY ✓"
    : userResumedCraneHere
      ? "CRANE RESUMED"
      : userLockedCraneHere
        ? "CRANE LOCKED"
        : d.statusChip;

  const effectiveDesktopHeadline = userClearedHoldHere
    ? "Repairs Verified by Phone — Hold Lifted & Safe to Pay!"
    : userLockedCraneHere && beat.id !== "beat-06-wind-lock"
      ? "Crane TC-01 Frozen Immediately From Owner Watch"
      : d.headline;

  const effectiveDesktopPct = userClearedHoldHere ? 100 : d.barPct;

  const phoneActionActive = isActionActive(beat.phoneAction, siteEffects);
  const watchActionActive = isActionActive(beat.watchAction, siteEffects);

  const desktopActive = beat.primaryDevice === "DESKTOP";
  const phoneActive = beat.primaryDevice === "PHONE";
  const watchActive = beat.primaryDevice === "WATCH";

  const isOffline = p.statusChip.includes("OFFLINE");
  const ringRadius = 32;
  const ringCirc = 2 * Math.PI * ringRadius;
  const watchTone: "info" | "warn" | "hold" | "ok" = userClearedHoldHere
    ? "ok"
    : userLockedCraneHere
      ? "hold"
      : w.tone;
  const ringOffset = ringCirc * (1 - (userClearedHoldHere ? 100 : w.ringPct) / 100);

  return (
    <div className="flex-1 flex flex-col justify-between gap-3">
      {/* FIXED TOP: Office / Owner Desktop Screen */}
      <div
        className="rounded-xl overflow-hidden transition-all duration-300"
        style={{
          backgroundColor: isLight ? "#ffffff" : "#11141a",
          color: isLight ? "#0f172a" : "#f4f4f5",
          border: desktopActive || userClearedHoldHere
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
            <span className="ml-1 text-[10px] font-mono truncate" style={{ color: isLight ? "#475569" : "#a1a1aa" }}>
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
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" style={{ color: accentHex(effectiveDesktopTone) }} />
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
                  style={{ color: userClearedHoldHere ? "#059669" : isLight ? valueHex(r.tone) : "#f4f4f5" }}
                >
                  {userClearedHoldHere && r.tone === "hold" ? "Cleared ✓" : r.v}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FIXED BOTTOM ROW: STRICT PORTRAIT PHONE (228px) LEFT + STRICT WATCH (172px) RIGHT — NEVER STRETCHES IN FULLSCREEN! */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-3.5 py-0.5">
        {/* PORTRAIT SMARTPHONE (Locked 228px width so it ALWAYS stays vertical portrait!) */}
        <div
          className="w-[228px] shrink-0 rounded-[1.85rem] p-1.5 transition-all duration-300"
          style={{
            backgroundColor: "#111318",
            border: phoneActive || phoneActionActive ? `2px solid ${accentHex(userClearedHoldHere ? "ok" : p.tone)}` : "2px solid #27272a",
            boxShadow: "0 10px 24px rgba(15,23,42,0.16)",
          }}
        >
          <div
            className="rounded-[1.45rem] overflow-hidden flex flex-col min-h-[296px] justify-between"
            style={{ backgroundColor: "#ffffff", color: "#0f172a" }}
          >
            <div>
              {/* Status Bar + True Black Dynamic Island */}
              <div
                className="px-3 pt-1.5 pb-1 flex items-center justify-between text-[9px] font-mono"
                style={{ backgroundColor: "#f8fafc", color: "#475569" }}
              >
                <span>09:41</span>
                <div className="h-2.5 w-12 rounded-full" style={{ backgroundColor: "#09090b" }} />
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
                    {p.roleTitle}
                  </div>
                  <div className="text-[11px] font-bold truncate" style={{ color: "#0f172a" }}>
                    {p.appTitle}
                  </div>
                </div>
                <span
                  className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: softBgHex(userClearedHoldHere ? "ok" : p.tone),
                    color: accentHex(userClearedHoldHere ? "ok" : p.tone),
                  }}
                >
                  {userClearedHoldHere ? "FIXED ✓" : p.statusChip}
                </span>
              </div>

              {/* Phone Content */}
              <div className="p-2.5 space-y-2">
                <div className="text-[11px] font-semibold leading-snug" style={{ color: "#0f172a" }}>
                  {userClearedHoldHere ? "Repair verified — Hold lifted on 3D site!" : p.headline}
                </div>

                {/* Live Visual Feed Card */}
                <div
                  className="rounded-lg p-2 space-y-1"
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
                        <Mic className="h-2.5 w-2.5" style={{ color: "#d97706" }} />
                      ) : p.visualType === "DRONE_SCAN" ? (
                        <Camera className="h-2.5 w-2.5" style={{ color: userClearedHoldHere ? "#059669" : "#f87171" }} />
                      ) : p.visualType === "GATE_SLIP" ? (
                        <Truck className="h-2.5 w-2.5" style={{ color: "#d97706" }} />
                      ) : (
                        <Sparkles className="h-2.5 w-2.5" style={{ color: "#0284c7" }} />
                      )}
                      <span>LIVE DATA</span>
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

                  {p.visualType === "VOICE_WAVE" && (
                    <div className="flex items-end gap-0.5 h-5 pt-0.5">
                      {[35, 70, 95, 50, 86, 65, 92, 42, 78, 88, 56, 40, 74, 62].map((h, i) => (
                        <span
                          key={i}
                          className="flex-1 rounded-full"
                          style={{ height: `${h}%`, backgroundColor: userClearedHoldHere ? "#059669" : "#d97706" }}
                        />
                      ))}
                    </div>
                  )}

                  <div
                    className="text-[9px] leading-tight"
                    style={{ color: p.visualType === "DRONE_SCAN" && !userClearedHoldHere ? "#e2e8f0" : "#475569" }}
                  >
                    {p.visualCaption}
                  </div>
                </div>

                {/* 2 Stacked Mini Data Pills */}
                <div className="grid grid-cols-2 gap-1.5">
                  {p.rows.map((r) => (
                    <div
                      key={r.k}
                      className="rounded-md px-1.5 py-1 min-w-0"
                      style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                    >
                      <div className="text-[8px] font-mono uppercase truncate" style={{ color: "#64748b" }}>
                        {r.k}
                      </div>
                      <div
                        className="text-[9px] font-mono font-bold truncate"
                        style={{ color: userClearedHoldHere ? "#059669" : valueHex(r.tone) }}
                      >
                        {userClearedHoldHere ? "Fixed ✓" : r.v}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive Phone -> 3D Site Control Button */}
            <div className="px-2.5 pb-2 space-y-1.5">
              <button
                type="button"
                onClick={() => onTriggerAction("PHONE", beat.phoneAction)}
                className="w-full rounded-xl py-2 px-2 text-[10px] font-mono font-bold cursor-pointer transition shadow-sm"
                style={{
                  backgroundColor: phoneActionActive ? "#059669" : "#0284c7",
                  color: "#ffffff",
                }}
              >
                {phoneActionActive ? beat.phoneAction.activeLabel : `Tap → ${beat.phoneAction.idleLabel}`}
              </button>
              <div className="flex justify-center">
                <div className="h-1 w-14 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
              </div>
            </div>
          </div>
        </div>

        {/* SMARTWATCH (Locked 172px width, crisp OLED screen, live 3D site button!) */}
        <div className="w-[172px] shrink-0 flex flex-col items-center justify-center">
          <div
            className="w-16 h-3 rounded-t-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderBottom: "none" }}
          />
          <div className="relative flex items-center">
            <div
              className="w-[164px] rounded-[2rem] p-3 flex flex-col items-center text-center gap-1.5 transition-all duration-300"
              style={{
                backgroundColor: "#09090b",
                color: "#f8fafc",
                border: watchActive || watchActionActive ? `3px solid ${accentHex(watchTone)}` : "3px solid #3f3f46",
                boxShadow: "0 10px 24px rgba(15,23,42,0.22)",
              }}
            >
              <div className="w-full flex items-center justify-between text-[8px] font-mono" style={{ color: "#a1a1aa" }}>
                <span className="truncate">{w.roleTitle}</span>
                <span>{dateLabel.slice(0, 6)}</span>
              </div>

              <div className="relative flex items-center justify-center">
                <svg width={80} height={80} viewBox="0 0 84 84">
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
                    {userClearedHoldHere ? "PAID" : userLockedCraneHere ? "LOCKED" : w.bigMetric}
                  </span>
                  <span className="text-[7px] font-mono mt-0.5 truncate max-w-[58px]" style={{ color: "#a1a1aa" }}>
                    {w.title}
                  </span>
                </div>
              </div>

              <div className="text-[9px] leading-tight truncate w-full" style={{ color: "#e4e4e7" }}>
                {userClearedHoldHere ? "All Holds Cleared" : w.subMetric}
              </div>

              {/* Interactive Watch -> 3D Site Control Button */}
              <button
                type="button"
                onClick={() => onTriggerAction("WATCH", beat.watchAction)}
                className="w-full rounded-full py-1.5 px-2 text-[9px] font-mono font-bold cursor-pointer transition"
                style={{
                  backgroundColor: watchActionActive ? "#10b981" : "#ffffff",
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
            className="w-16 h-3 rounded-b-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderTop: "none" }}
          />
        </div>
      </div>
    </div>
  );
}
