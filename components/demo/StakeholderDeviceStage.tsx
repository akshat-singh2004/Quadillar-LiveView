"use client";

import React, { useState } from "react";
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
import type { StoryDialogueBeat } from "@/lib/demo/cinemaStoryBeats";

interface StakeholderDeviceStageProps {
  beat: StoryDialogueBeat;
  day: number;
  dateLabel: string;
  isLight: boolean;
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

export function StakeholderDeviceStage({
  beat,
  day,
  dateLabel,
  isLight,
}: StakeholderDeviceStageProps) {
  const [watchAckKey, setWatchAckKey] = useState<string | null>(null);
  const acked = watchAckKey === beat.id;

  const d = beat.desktopScreen;
  const p = beat.phoneScreen;
  const w = beat.watchScreen;

  const desktopActive = beat.primaryDevice === "DESKTOP";
  const phoneActive = beat.primaryDevice === "PHONE";
  const watchActive = beat.primaryDevice === "WATCH";

  const isOffline = p.statusChip.includes("OFFLINE");
  const ringRadius = 33;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - w.ringPct / 100);

  return (
    <div className="flex-1 flex flex-col justify-between gap-3">
      {/* FIXED TOP SLOT: Desktop Command Screen (Never moves or disappears) */}
      <div
        className="rounded-xl overflow-hidden transition-all duration-300"
        style={{
          backgroundColor: isLight ? "#ffffff" : "#11141a",
          color: isLight ? "#0f172a" : "#f4f4f5",
          border: desktopActive
            ? `2px solid ${accentHex(d.tone)}`
            : `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
          boxShadow: desktopActive
            ? "0 8px 24px rgba(15,23,42,0.09)"
            : "0 1px 3px rgba(15,23,42,0.04)",
        }}
      >
        {/* Slim Window Bar */}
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
              PC • {d.roleTitle} ({d.routeBadge})
            </span>
          </div>
          <span
            className="text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full shrink-0"
            style={{
              backgroundColor: softBgHex(d.tone),
              color: accentHex(d.tone),
              border: `1px solid ${accentHex(d.tone)}33`,
            }}
          >
            {desktopActive ? `LIVE • ${d.statusChip}` : d.statusChip}
          </span>
        </div>

        {/* Desktop Body */}
        <div className="p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {d.tone === "hold" ? (
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "#dc2626" }} />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" style={{ color: accentHex(d.tone) }} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-snug">{d.headline}</div>
                <div
                  className="text-[10px] font-mono mt-0.5"
                  style={{ color: isLight ? "#64748b" : "#94a3b8" }}
                >
                  {d.barLabel}: <strong style={{ color: accentHex(d.tone) }}>{d.barValueText}</strong>
                </div>
              </div>
            </div>
            <Link
              href={d.href}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-mono font-semibold shrink-0 transition"
              style={{
                backgroundColor: isLight ? "#0f172a" : "#f4f4f5",
                color: isLight ? "#ffffff" : "#09090b",
              }}
            >
              Open <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {/* Compact Progress Bar */}
          <div
            className="h-1.5 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: isLight ? "#e2e8f0" : "#27272a" }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${d.barPct}%`, backgroundColor: accentHex(d.tone) }}
            />
          </div>

          {/* 3 Clean Inline Metric Chips */}
          <div className="grid grid-cols-3 gap-1.5">
            {d.rows.map((r) => (
              <div
                key={r.k}
                className="rounded-lg px-2 py-1.5 min-w-0"
                style={{
                  backgroundColor: isLight ? "#f8fafc" : "#181c24",
                  border: `1px solid ${isLight ? "#e2e8f0" : "#27272a"}`,
                }}
              >
                <div className="text-[9px] truncate" style={{ color: isLight ? "#64748b" : "#94a3b8" }}>
                  {r.k}
                </div>
                <div
                  className="text-[10px] font-mono font-semibold truncate mt-0.5"
                  style={{ color: isLight ? valueHex(r.tone) : "#f4f4f5" }}
                >
                  {r.v}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FIXED BOTTOM ROW: Phone ALWAYS Left, Smartwatch ALWAYS Right (Never swaps or jumps!) */}
      <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_0.85fr] gap-3 items-center">
        {/* FIXED BOTTOM-LEFT: Authentic Smartphone Frame (Light-Mode-Proof Dark Bezel + Crisp White App UI) */}
        <div
          className="rounded-[1.6rem] p-1.5 transition-all duration-300"
          style={{
            backgroundColor: "#111318",
            border: phoneActive ? `2px solid ${accentHex(p.tone)}` : "2px solid #27272a",
            boxShadow: phoneActive
              ? "0 10px 26px rgba(15,23,42,0.18)"
              : "0 4px 14px rgba(15,23,42,0.10)",
          }}
        >
          <div
            className="rounded-[1.25rem] overflow-hidden flex flex-col"
            style={{ backgroundColor: "#ffffff", color: "#0f172a" }}
          >
            {/* Phone Status Bar + True Black Dynamic Island */}
            <div
              className="px-3 pt-1.5 pb-1 flex items-center justify-between text-[9px] font-mono"
              style={{ backgroundColor: "#f8fafc", color: "#475569" }}
            >
              <span>09:41</span>
              <div
                className="h-2.5 w-12 rounded-full"
                style={{ backgroundColor: "#09090b" }}
              />
              <span className="inline-flex items-center gap-1">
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
              className="px-3 py-1.5 flex items-center justify-between gap-2"
              style={{ borderBottom: "1px solid #e2e8f0", backgroundColor: "#ffffff" }}
            >
              <div className="min-w-0">
                <div className="text-[9px] font-mono font-semibold uppercase truncate" style={{ color: "#0284c7" }}>
                  {p.roleTitle}
                </div>
                <div className="text-[11px] font-bold truncate" style={{ color: "#0f172a" }}>
                  {p.appTitle}
                </div>
              </div>
              <span
                className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                style={{
                  backgroundColor: softBgHex(p.tone),
                  color: accentHex(p.tone),
                  border: `1px solid ${accentHex(p.tone)}33`,
                }}
              >
                {phoneActive ? `LIVE` : p.statusChip}
              </span>
            </div>

            {/* Clean Phone Screen Content (Zero Cramped Collisions) */}
            <div className="p-2.5 space-y-2">
              <div className="text-[11px] font-semibold leading-snug" style={{ color: "#0f172a" }}>
                {p.headline}
              </div>

              {/* Contextual Live Visual Inside Phone */}
              <div
                className="rounded-lg p-2 space-y-1"
                style={{
                  backgroundColor: p.visualType === "DRONE_SCAN" ? "#0f172a" : "#f8fafc",
                  border: `1px solid ${p.visualType === "DRONE_SCAN" ? "#dc2626" : "#e2e8f0"}`,
                }}
              >
                <div className="flex items-center justify-between text-[9px] font-mono">
                  <span
                    className="inline-flex items-center gap-1"
                    style={{ color: p.visualType === "DRONE_SCAN" ? "#f87171" : "#64748b" }}
                  >
                    {p.visualType === "VOICE_WAVE" ? (
                      <Mic className="h-3 w-3" style={{ color: "#d97706" }} />
                    ) : p.visualType === "DRONE_SCAN" ? (
                      <Camera className="h-3 w-3" style={{ color: "#f87171" }} />
                    ) : p.visualType === "GATE_SLIP" ? (
                      <Truck className="h-3 w-3" style={{ color: "#d97706" }} />
                    ) : (
                      <Sparkles className="h-3 w-3" style={{ color: "#0284c7" }} />
                    )}
                    <span>{p.visualType === "DRONE_SCAN" ? "DRONE 4K" : "SITE FEED"}</span>
                  </span>
                  <span
                    className="font-bold"
                    style={{
                      color:
                        p.visualType === "DRONE_SCAN"
                          ? "#fca5a5"
                          : accentHex(p.tone),
                    }}
                  >
                    {p.visualMetric}
                  </span>
                </div>

                {p.visualType === "VOICE_WAVE" && (
                  <div className="flex items-end gap-0.5 h-5 pt-0.5">
                    {[38, 72, 96, 52, 86, 68, 92, 44, 78, 88, 58, 42, 74, 62, 80, 48].map((h, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full"
                        style={{ height: `${h}%`, backgroundColor: "#d97706" }}
                      />
                    ))}
                  </div>
                )}

                <div
                  className="text-[10px] leading-tight"
                  style={{ color: p.visualType === "DRONE_SCAN" ? "#e2e8f0" : "#475569" }}
                >
                  {p.visualCaption}
                </div>
              </div>

              {/* Clean Stacked Two-Column Mini Pills (Zero Mid-Screen Overlap) */}
              <div className="grid grid-cols-2 gap-1.5">
                {p.rows.map((r) => (
                  <div
                    key={r.k}
                    className="rounded-md px-2 py-1 min-w-0"
                    style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                  >
                    <div className="text-[8px] font-mono uppercase truncate" style={{ color: "#64748b" }}>
                      {r.k}
                    </div>
                    <div
                      className="text-[10px] font-mono font-semibold truncate"
                      style={{ color: valueHex(r.tone) }}
                    >
                      {r.v}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Home Indicator Bar */}
            <div className="pb-1.5 pt-0.5 flex justify-center">
              <div className="h-1 w-16 rounded-full" style={{ backgroundColor: "#cbd5e1" }} />
            </div>
          </div>
        </div>

        {/* FIXED BOTTOM-RIGHT: Authentic Smartwatch Frame (True Dark OLED Face Immune to Light Mode CSS) */}
        <div className="flex flex-col items-center justify-center">
          {/* Top Strap */}
          <div
            className="w-16 h-2.5 rounded-t-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderBottom: "none" }}
          />
          <div className="relative flex items-center">
            <div
              className="w-[172px] rounded-[2rem] p-3 flex flex-col items-center text-center gap-1.5 transition-all duration-300"
              style={{
                backgroundColor: "#09090b",
                color: "#f8fafc",
                border: watchActive ? `3px solid ${accentHex(w.tone)}` : "3px solid #3f3f46",
                boxShadow: watchActive
                  ? "0 12px 28px rgba(15,23,42,0.28)"
                  : "0 6px 16px rgba(15,23,42,0.16)",
              }}
            >
              <div className="w-full flex items-center justify-between text-[8px] font-mono" style={{ color: "#a1a1aa" }}>
                <span className="truncate">{w.roleTitle}</span>
                <span>{dateLabel.slice(0, 6)}</span>
              </div>

              {/* Crisp OLED Radial Ring */}
              <div className="relative flex items-center justify-center">
                <svg width={82} height={82} viewBox="0 0 84 84">
                  <circle cx="42" cy="42" r={ringRadius} fill="none" stroke="#27272a" strokeWidth="6" />
                  <circle
                    cx="42"
                    cy="42"
                    r={ringRadius}
                    fill="none"
                    stroke={accentHex(w.tone)}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 42 42)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
                  <span className="text-xs font-mono font-bold leading-none" style={{ color: "#ffffff" }}>
                    {w.bigMetric}
                  </span>
                  <span className="text-[7px] font-mono mt-0.5 truncate max-w-[60px]" style={{ color: "#a1a1aa" }}>
                    {w.title}
                  </span>
                </div>
              </div>

              <div className="text-[10px] leading-tight truncate w-full" style={{ color: "#e4e4e7" }}>
                {w.subMetric}
              </div>

              <button
                type="button"
                onClick={() => setWatchAckKey(beat.id)}
                className="w-full rounded-full py-1 text-[10px] font-mono font-bold cursor-pointer transition"
                style={{
                  backgroundColor: acked ? "#10b981" : "#ffffff",
                  color: acked ? "#ffffff" : "#09090b",
                }}
              >
                {acked ? `✓ Day ${day}` : w.actionLabel}
              </button>
            </div>
            {/* Digital Crown */}
            <div
              className="w-1.5 h-7 -ml-0.5 rounded-r"
              style={{ backgroundColor: "#52525b", border: "1px solid #71717a", borderLeft: "none" }}
            />
          </div>
          {/* Bottom Strap */}
          <div
            className="w-16 h-2.5 rounded-b-md"
            style={{ backgroundColor: "#334155", border: "1px solid #475569", borderTop: "none" }}
          />
        </div>
      </div>
    </div>
  );
}
