"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, Loader2, RefreshCw, ShieldAlert, TrendingUp, Upload } from "lucide-react";
import type { CpmScheduleResult, EvmPeriodPoint } from "@/lib/v2/deterministicCpmEngine";

interface ScheduleResponse extends CpmScheduleResult {
  ok: boolean;
  project?: {
    project_id: string;
    project_name: string;
    scale_tier: string;
    contract_value_inr: number;
  };
}

function formatInr(n: number): string {
  return `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
}

export default function LiveEvmScurvePage() {
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadLiveEvm = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/schedule-cpm", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Failed to load EVM baseline (HTTP ${res.status})`);
      else setData(json as ScheduleResponse);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveEvm();
  }, [loadLiveEvm]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v2/schedule-cpm", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Schedule parse error (HTTP ${res.status})`);
      else setData((prev) => ({ ...(prev || {}), ...json }));
    } finally {
      setUploading(false);
    }
  };

  const series: EvmPeriodPoint[] = data?.scurve || [];
  const maxVal = Math.max(
    1,
    data?.evm?.bacInr || 0,
    ...series.map((p) => Math.max(p.pvInr, p.evInr, p.acInr))
  );

  const plotW = 620;
  const plotH = 220;
  const padL = 56;
  const padT = 20;

  const toCoords = (idx: number, val: number): [number, number] => {
    const x = padL + (idx / Math.max(1, series.length - 1)) * plotW;
    const y = padT + plotH - (Math.min(val, maxVal) / maxVal) * plotH;
    return [x, y];
  };

  const polyline = (sel: (p: EvmPeriodPoint) => number) =>
    series.map((pt, idx) => toCoords(idx, sel(pt)).join(",")).join(" ");

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      {/* Header */}
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            ISO 21508 Earned Value Management • S-Curve
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white truncate">
            {data?.project?.project_name || "Executive EVM S-Curve"}
          </h1>
          <p className="text-xs text-zinc-400">
            Cumulative Planned Value (PV), Earned Value (EV), and Actual Cost (AC) computed deterministically from your active project — zero hardcoded fixtures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/console"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <Link
            href="/schedule/gantt"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/30 text-xs font-semibold text-sky-200 flex items-center gap-1.5"
          >
            <CalendarClock className="w-3.5 h-3.5" /> CPM Gantt
          </Link>
          <label className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Load P6 .XER / .CSV
            <input aria-label="Field input"
              type="file"
              accept=".xer,.csv,text/csv,text/plain"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
              className="hidden"
            />
          </label>
          <button
            type="button"
            aria-label="Refresh EVM S-curve"
            onClick={() => void loadLiveEvm()}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <>
          {/* EVM KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              { label: "BAC (Budget)", val: formatInr(data.evm.bacInr), sub: `${data.evm.percentCompleteWeighted}% earned`, color: "text-white" },
              { label: "PV (Planned)", val: formatInr(data.evm.pvInr), sub: "Baseline to date", color: "text-zinc-200" },
              { label: "EV (Earned)", val: formatInr(data.evm.evInr), sub: `SV: ${formatInr(data.evm.svInr)}`, color: "text-sky-400" },
              { label: "AC (Actual)", val: formatInr(data.evm.acInr), sub: `CV: ${formatInr(data.evm.cvInr)}`, color: "text-emerald-400" },
              { label: "CPI / SPI", val: `${data.evm.cpi.toFixed(2)} / ${data.evm.spi.toFixed(2)}`, sub: `TCPI ${data.evm.tcpi.toFixed(2)}`, color: "text-amber-300" },
              { label: "EAC Forecast", val: formatInr(data.evm.eacInr), sub: `VAC: ${formatInr(data.evm.vacInr)}`, color: "text-white" },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
                <div className="text-[10px] text-zinc-400 uppercase">{k.label}</div>
                <div className={`text-lg font-semibold tabular-nums mt-1 truncate ${k.color}`}>{k.val}</div>
                <div className="text-[11px] text-zinc-500 truncate">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Responsive Cumulative S-Curve SVG */}
          <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Cumulative Financial S-Curve ({data.sourceFormat})
              </h2>
              <div className="flex items-center gap-4 text-[11px] text-zinc-300">
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-zinc-400" /> PV</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-sky-400" /> EV</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-emerald-400" /> AC</span>
              </div>
            </div>

            {series.length < 2 || data.evm.bacInr === 0 ? (
              <div className="rounded-2xl bg-black/35 border border-white/5 p-8 text-center text-xs text-zinc-400">
                Stage escrow budgets are currently ₹0. Allocate stage budgets in the Universal OS or upload a cost-loaded P6 <span className="font-mono">.xer</span> / <span className="font-mono">.csv</span> above to plot the live S-Curve.
              </div>
            ) : (
              <div tabIndex={0} role="region" aria-label="Earned value S-curve chart" className="w-full overflow-x-auto">
                <svg viewBox="0 0 700 280" className="w-full min-w-[540px] h-auto">
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = padT + plotH - frac * plotH;
                    return (
                      <g key={frac}>
                        <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                        <text x={padL - 8} y={y + 4} textAnchor="end" fill="#a1a1aa" fontSize="10" fontFamily="monospace">
                          {Math.round(frac * 100)}%
                        </text>
                      </g>
                    );
                  })}

                  <polyline fill="none" stroke="#a1a1aa" strokeWidth="2" strokeDasharray="5 4" points={polyline((p) => p.pvInr)} />
                  <polyline fill="none" stroke="#38bdf8" strokeWidth="3" points={polyline((p) => p.evInr)} />
                  <polyline fill="none" stroke="#34d399" strokeWidth="2.5" points={polyline((p) => p.acInr)} />

                  {series.map((pt, idx) => {
                    const [x] = toCoords(idx, 0);
                    return (
                      <text key={pt.periodIndex} x={x} y={padT + plotH + 22} textAnchor="middle" fill="#a1a1aa" fontSize="10" fontFamily="monospace">
                        {pt.label}
                      </text>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
