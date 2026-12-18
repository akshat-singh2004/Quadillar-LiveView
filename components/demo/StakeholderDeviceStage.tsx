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
  forcedDevice: "AUTO" | "DESKTOP" | "PHONE" | "WATCH";
}

function chipClass(tone: "info" | "warn" | "hold" | "ok", darkSurface: boolean): string {
  switch (tone) {
    case "hold":
      return darkSurface
        ? "bg-red-500/20 text-red-300 border-red-500/40"
        : "bg-red-50 text-red-700 border-red-200";
    case "warn":
      return darkSurface
        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
        : "bg-amber-50 text-amber-800 border-amber-200";
    case "ok":
      return darkSurface
        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
        : "bg-emerald-50 text-emerald-700 border-emerald-200";
    default:
      return darkSurface
        ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
        : "bg-sky-50 text-sky-700 border-sky-200";
  }
}

function valColor(tone: "ok" | "warn" | "hold" | "neutral" | undefined, darkSurface: boolean): string {
  switch (tone) {
    case "hold":
      return darkSurface ? "text-red-300 font-semibold" : "text-red-700 font-semibold";
    case "warn":
      return darkSurface ? "text-amber-300 font-semibold" : "text-amber-700 font-semibold";
    case "ok":
      return darkSurface ? "text-emerald-300 font-semibold" : "text-emerald-700 font-semibold";
    default:
      return darkSurface ? "text-zinc-200" : "text-zinc-800";
  }
}

export function StakeholderDeviceStage({
  beat,
  day,
  dateLabel,
  isLight,
  forcedDevice,
}: StakeholderDeviceStageProps) {
  const [watchAckKey, setWatchAckKey] = useState<string | null>(null);
  const acked = watchAckKey === beat.id;

  const showPrimary = forcedDevice === "AUTO" ? beat.primaryDevice : forcedDevice;
  const showPairedWatch = forcedDevice === "AUTO" && beat.secondaryDevice === "WATCH" && showPrimary !== "WATCH";
  const showPairedPhone = forcedDevice === "AUTO" && beat.secondaryDevice === "PHONE" && showPrimary !== "PHONE";

  // Realistic iPhone Frame with Live Visual Screen Data
  const renderPhone = (compact = false) => {
    const p = beat.phoneScreen;
    const isOffline = p.statusChip.includes("OFFLINE");
    return (
      <div
        className={`relative mx-auto rounded-[2rem] border-[5px] shadow-xl overflow-hidden flex flex-col ${
          isLight
            ? "border-zinc-900 bg-white text-zinc-900"
            : "border-zinc-700 bg-zinc-950 text-zinc-100"
        } ${compact ? "w-full max-w-[235px]" : "w-full max-w-[275px]"}`}
      >
        {/* Top Hardware Status Bar + Dynamic Island */}
        <div
          className={`px-4 pt-2 pb-1.5 flex items-center justify-between text-[9px] font-mono ${
            isLight ? "bg-slate-50 text-zinc-600" : "bg-zinc-900 text-zinc-400"
          }`}
        >
          <span>09:41</span>
          <div className="h-3 w-14 rounded-full bg-zinc-900" />
          <span className="inline-flex items-center gap-1">
            {isOffline ? <WifiOff className="h-2.5 w-2.5 text-amber-500" /> : <Wifi className="h-2.5 w-2.5 text-emerald-500" />}
            <span>5G</span>
          </span>
        </div>

        {/* App Header */}
        <div
          className={`px-3.5 py-2 border-b flex items-center justify-between gap-1.5 ${
            isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-950"
          }`}
        >
          <div className="min-w-0">
            <div className="text-[9px] font-mono uppercase tracking-wider text-sky-600 font-semibold truncate">
              {p.roleTitle}
            </div>
            <div className="text-xs font-semibold truncate">{p.appTitle}</div>
          </div>
          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${chipClass(p.tone, !isLight)}`}>
            {p.statusChip}
          </span>
        </div>

        {/* Screen Body */}
        <div className="p-3 space-y-2.5 flex-1">
          <div className="text-[11px] font-semibold leading-snug">{p.headline}</div>

          {/* Live Rich Visual Data Card Inside Phone */}
          <div
            className={`rounded-xl border p-2.5 space-y-1.5 ${
              isLight ? "border-zinc-200 bg-slate-50" : "border-zinc-800 bg-zinc-900/90"
            }`}
          >
            <div className="flex items-center justify-between text-[9px] font-mono">
              <span className="inline-flex items-center gap-1 text-zinc-500">
                {p.visualType === "VOICE_WAVE" ? (
                  <Mic className="h-3 w-3 text-amber-500" />
                ) : p.visualType === "DRONE_SCAN" ? (
                  <Camera className="h-3 w-3 text-red-500" />
                ) : p.visualType === "GATE_SLIP" ? (
                  <Truck className="h-3 w-3 text-amber-500" />
                ) : (
                  <Sparkles className="h-3 w-3 text-sky-500" />
                )}
                <span>LIVE FEED</span>
              </span>
              <span className={`font-semibold ${valColor(p.tone === "info" ? "neutral" : p.tone, !isLight)}`}>
                {p.visualMetric}
              </span>
            </div>

            {p.visualType === "VOICE_WAVE" ? (
              <div className="flex items-end gap-1 h-7 px-1">
                {[35, 70, 95, 50, 85, 65, 92, 42, 76, 88, 55, 40, 72, 60].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 rounded-full bg-amber-500/80"
                  />
                ))}
              </div>
            ) : p.visualType === "DRONE_SCAN" ? (
              <div className="rounded-lg bg-zinc-900 text-zinc-100 px-2.5 py-2 flex items-center justify-between text-[10px] font-mono border border-red-500/40">
                <div>
                  <div className="text-red-400 font-semibold">SOFFIT VOID DETECTED</div>
                  <div className="text-[9px] text-zinc-400">380×140mm • Grid C-3</div>
                </div>
                <span className="h-6 w-6 rounded border border-red-400/70 bg-red-500/20 flex items-center justify-center text-[9px] text-red-300">
                  4K
                </span>
              </div>
            ) : p.visualType === "GATE_SLIP" ? (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 px-2.5 py-1.5 text-[10px] font-mono flex items-center justify-between">
                <span className="text-amber-700 dark:text-amber-300 font-semibold">WB-0608</span>
                <span className="text-red-600 dark:text-red-300 font-semibold">-560 kg (-2.84%)</span>
              </div>
            ) : (
              <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div className="h-full w-4/5 rounded-full bg-emerald-500" />
              </div>
            )}

            <div className="text-[10px] text-zinc-500 leading-tight">{p.visualCaption}</div>
          </div>

          {/* Data Rows */}
          <div className="space-y-1">
            {p.rows.map((r) => (
              <div
                key={r.k}
                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] ${
                  isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/60"
                }`}
              >
                <span className="text-zinc-500">{r.k}</span>
                <span className={`font-mono ${valColor(r.tone, !isLight)}`}>{r.v}</span>
              </div>
            ))}
          </div>

          <Link
            href={p.href}
            className={`w-full inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition ${
              isLight ? "bg-zinc-900 text-white hover:bg-zinc-800" : "bg-zinc-100 text-zinc-950 hover:bg-white"
            }`}
          >
            {p.cta} <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Bottom Home Bar */}
        <div className="pb-2 pt-0.5 flex justify-center">
          <div className={`h-1 w-20 rounded-full ${isLight ? "bg-zinc-300" : "bg-zinc-700"}`} />
        </div>
      </div>
    );
  };

  // Realistic Smartwatch Frame with Hardware Casing, Digital Crown & Radial Metric Ring
  const renderWatch = (compact = false) => {
    const w = beat.watchScreen;
    const ringColor =
      w.tone === "hold"
        ? "#ef4444"
        : w.tone === "warn"
          ? "#f59e0b"
          : w.tone === "ok"
            ? "#10b981"
            : "#0ea5e9";
    const radius = 34;
    const circ = 2 * Math.PI * radius;
    const dashOffset = circ * (1 - w.ringPct / 100);

    return (
      <div className="flex flex-col items-center">
        {/* Top Watch Strap Stub */}
        <div className={`${compact ? "w-16 h-3" : "w-20 h-4"} rounded-t-lg bg-zinc-700/80 border-x border-t border-zinc-600`} />

        {/* Watch Case + Side Digital Crown */}
        <div className="relative flex items-center">
          <div
            className={`rounded-[2.1rem] border-[5px] border-zinc-600 bg-zinc-950 text-zinc-100 shadow-2xl flex flex-col items-center justify-between text-center ${
              compact ? "w-[168px] p-3 gap-1.5" : "w-[210px] p-4 gap-2.5"
            }`}
          >
            <div className="w-full flex items-center justify-between text-[9px] font-mono text-zinc-400">
              <span className="truncate">{w.roleTitle}</span>
              <span>{dateLabel.slice(0, 6)}</span>
            </div>

            {/* Radial Gauge Ring + Big Metric */}
            <div className="relative flex items-center justify-center">
              <svg width={compact ? 76 : 92} height={compact ? 76 : 92} viewBox="0 0 84 84">
                <circle cx="42" cy="42" r={radius} fill="none" stroke="#27272a" strokeWidth="6" />
                <circle
                  cx="42"
                  cy="42"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 42 42)"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`${compact ? "text-xs" : "text-sm"} font-mono font-bold text-white leading-none`}>
                  {w.bigMetric}
                </span>
                <span className="text-[8px] font-mono text-zinc-400 mt-0.5">{w.title.slice(0, 14)}</span>
              </div>
            </div>

            <div className="text-[10px] text-zinc-300 leading-tight">{w.subMetric}</div>

            <button
              type="button"
              onClick={() => setWatchAckKey(beat.id)}
              className="w-full rounded-full bg-white hover:bg-zinc-200 text-zinc-950 py-1.5 text-[10px] font-mono font-bold cursor-pointer transition"
            >
              {acked ? `✓ Day ${day}` : w.actionLabel}
            </button>
          </div>

          {/* Digital Crown */}
          <div className="w-2 h-8 -ml-0.5 rounded-r-md bg-zinc-500 border-y border-r border-zinc-400" />
        </div>

        {/* Bottom Watch Strap Stub */}
        <div className={`${compact ? "w-16 h-3" : "w-20 h-4"} rounded-b-lg bg-zinc-700/80 border-x border-b border-zinc-600`} />
      </div>
    );
  };

  // Realistic Desktop / Laptop Control Window
  const renderDesktop = () => {
    const d = beat.desktopScreen;
    const barFill =
      d.tone === "hold"
        ? "bg-red-500"
        : d.tone === "warn"
          ? "bg-amber-500"
          : d.tone === "ok"
            ? "bg-emerald-500"
            : "bg-sky-500";
    return (
      <div
        className={`w-full rounded-2xl border shadow-lg overflow-hidden ${
          isLight ? "border-zinc-300 bg-white text-zinc-900" : "border-zinc-700 bg-zinc-950 text-zinc-100"
        }`}
      >
        {/* macOS-style Window Bar */}
        <div
          className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
            isLight ? "border-zinc-200 bg-slate-50" : "border-zinc-800 bg-zinc-900"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span className="ml-1.5 text-[10px] font-mono text-zinc-500 truncate">
              {d.roleTitle} • {d.routeBadge}
            </span>
          </div>
          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${chipClass(d.tone, !isLight)}`}>
            {d.statusChip}
          </span>
        </div>

        {/* Desktop Content */}
        <div className="p-3.5 space-y-3">
          <div className="flex items-start gap-2">
            {d.tone === "hold" ? (
              <ShieldAlert className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-[10px] font-mono uppercase text-zinc-500">{d.windowTitle}</div>
              <div className="text-xs sm:text-sm font-semibold leading-snug">{d.headline}</div>
            </div>
          </div>

          {/* Live Telemetry Gauge Bar */}
          <div
            className={`rounded-xl border p-2.5 space-y-1.5 ${
              isLight ? "border-zinc-200 bg-slate-50" : "border-zinc-800 bg-zinc-900/70"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-zinc-500">{d.barLabel}</span>
              <span className="font-semibold">{d.barValueText}</span>
            </div>
            <div className={`h-2 rounded-full overflow-hidden ${isLight ? "bg-zinc-200" : "bg-zinc-800"}`}>
              <div className={`h-full rounded-full transition-all duration-500 ${barFill}`} style={{ width: `${d.barPct}%` }} />
            </div>
          </div>

          {/* Data Ledger Rows */}
          <div className="space-y-1.5">
            {d.rows.map((r) => (
              <div
                key={r.k}
                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                  isLight ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/50"
                }`}
              >
                <span className="text-zinc-500">{r.k}</span>
                <span className={`font-mono ${valColor(r.tone, !isLight)}`}>{r.v}</span>
              </div>
            ))}
          </div>

          <Link
            href={d.href}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              isLight ? "bg-zinc-900 text-white hover:bg-zinc-800" : "bg-zinc-100 text-zinc-950 hover:bg-white"
            }`}
          >
            {d.cta} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col justify-center gap-3">
      {showPrimary === "PHONE" && showPairedWatch ? (
        <div className="grid grid-cols-1 sm:grid-cols-[1.15fr_0.85fr] items-center gap-3">
          {renderPhone(true)}
          {renderWatch(true)}
        </div>
      ) : showPrimary === "WATCH" ? (
        <div className="grid grid-cols-1 sm:grid-cols-[0.85fr_1.15fr] items-center gap-3">
          {renderWatch(true)}
          {beat.secondaryDevice === "PHONE" ? renderPhone(true) : renderDesktop()}
        </div>
      ) : showPrimary === "DESKTOP" && showPairedPhone ? (
        <div className="space-y-2.5">
          {renderDesktop()}
          <div
            className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-[11px] ${
              isLight ? "border-zinc-200 bg-white text-zinc-700" : "border-zinc-800 bg-zinc-900/70 text-zinc-300"
            }`}
          >
            <span className="truncate">
              <span className="font-mono text-[10px] text-sky-600 font-semibold mr-1.5">
                {beat.phoneScreen.roleTitle}:
              </span>
              {beat.phoneScreen.headline}
            </span>
            <span className="font-mono text-[10px] font-semibold shrink-0">{beat.phoneScreen.visualMetric}</span>
          </div>
        </div>
      ) : showPrimary === "PHONE" ? (
        renderPhone(false)
      ) : (
        renderDesktop()
      )}
    </div>
  );
}
