"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, CheckCircle2, FileSpreadsheet, Loader2, RefreshCw, ShieldAlert, Upload } from "lucide-react";
import type { CpmScheduleResult } from "@/lib/v2/deterministicCpmEngine";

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

export default function MasterCpmAndGanttPage() {
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadLiveSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/schedule-cpm", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Failed to load schedule (HTTP ${res.status})`);
      else setData(json as ScheduleResponse);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveSchedule();
  }, [loadLiveSchedule]);

  const handleScheduleUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v2/schedule-cpm", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Could not parse schedule (HTTP ${res.status})`);
      else setData((prev) => ({ ...(prev || {}), ...json }));
    } finally {
      setUploading(false);
    }
  };

  const maxDays = Math.max(1, data?.dcma?.projectDurationDays || 1);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      {/* Header */}
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-h-[22px]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              IS 15883 CPM • Primavera P6 .XER • DCMA-14
            </span>
            {data?.sourceFormat && (
              <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-200">
                SOURCE: {data.sourceFormat}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white truncate">
            {data?.project?.project_name || "Master CPM Schedule & Float Matrix"}
          </h1>
          <p className="text-xs text-zinc-400">
            Deterministic forward/backward pass critical path & DCMA-14 audit derived from live project gates or uploaded Primavera P6 (.xer) / CSV schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-h-[22px]">
          <Link
            href="/console"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <Link
            href="/executive/evm-scurve"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/30 text-xs font-semibold text-sky-200 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> EVM S-Curve
          </Link>
          <label className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Upload P6 .XER / .CSV
            <input
              type="file"
              accept=".xer,.csv,text/csv,text/plain"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleScheduleUpload(f);
              }}
              className="hidden"
            />
          </label>
          <button
            onClick={() => void loadLiveSchedule()}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 cursor-pointer"
            title="Reset to live project gates"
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

      {/* DCMA-14 & EVM Summary KPIs */}
      {!data && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5 min-h-[86px]" />
          ))}
        </div>
      )}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">Total Duration</div>
            <div className="text-lg font-semibold tabular-nums text-white mt-1">{data.dcma.projectDurationDays} days</div>
            <div className="text-[11px] text-zinc-500">{data.dcma.totalTasks} activities</div>
          </div>
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">Critical Path</div>
            <div className="text-lg font-semibold tabular-nums text-rose-400 mt-1">{data.dcma.criticalTasks} tasks</div>
            <div className="text-[11px] text-zinc-500">0-day float chain</div>
          </div>
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">DCMA-14 Health</div>
            <div className="text-lg font-semibold tabular-nums text-emerald-400 mt-1">
              {data.dcma.healthScore}/100 ({data.dcma.grade})
            </div>
            <div className="text-[11px] text-zinc-500">Missing logic: {data.dcma.missingLogicPct}%</div>
          </div>
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">BAC (Baseline)</div>
            <div className="text-lg font-semibold tabular-nums text-white mt-1 truncate">{formatInr(data.evm.bacInr)}</div>
            <div className="text-[11px] text-zinc-500">EV: {formatInr(data.evm.evInr)}</div>
          </div>
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">CPI / SPI</div>
            <div className="text-lg font-semibold tabular-nums text-sky-400 mt-1">
              {data.evm.cpi.toFixed(2)} / {data.evm.spi.toFixed(2)}
            </div>
            <div className="text-[11px] text-zinc-500">TCPI: {data.evm.tcpi.toFixed(2)}</div>
          </div>
          <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
            <div className="text-[10px] text-zinc-400 uppercase">EAC Forecast</div>
            <div className="text-lg font-semibold tabular-nums text-white mt-1 truncate">{formatInr(data.evm.eacInr)}</div>
            <div className="text-[11px] text-zinc-500">VAC: {formatInr(data.evm.vacInr)}</div>
          </div>
        </div>
      )}

      {/* Responsive Topological Gantt Matrix */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-sky-400" />
            Topological Critical Path & Float Bars
          </h2>
          <span className="text-[11px] text-zinc-400 flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Critical (TF=0)</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Non-Critical</span>
          </span>
        </div>

        {loading && !data ? (
          <div className="py-10 text-center text-xs text-zinc-400">Computing forward & backward pass…</div>
        ) : !data || data.tasks.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-400">
            No schedule activities yet. Upload a Primavera P6 <span className="font-mono">.xer</span> or <span className="font-mono">.csv</span> file above to compute CPM and DCMA-14 health.
          </div>
        ) : (
          <div className="space-y-2.5 overflow-x-auto">
            {data.tasks.map((t) => {
              const leftPct = (t.earlyStart / maxDays) * 100;
              const widthPct = Math.max(2, (t.durationDays / maxDays) * 100);
              return (
                <div
                  key={t.id}
                  className="rounded-2xl bg-black/35 border border-white/[0.07] p-3 grid grid-cols-1 lg:grid-cols-[280px_1fr_180px] gap-3 items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-zinc-300 shrink-0">
                        {t.code}
                      </span>
                      <span className="truncate">{t.name}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                      Dur: {t.durationDays}d • ES {t.earlyStart} → EF {t.earlyFinish} • TF {t.totalFloat}d
                    </div>
                  </div>

                  <div className="h-6 rounded-lg bg-zinc-950 border border-white/10 relative overflow-hidden">
                    <div
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute top-1 bottom-1 rounded-md ${
                        t.isCritical ? "bg-rose-500/85" : "bg-sky-500/80"
                      }`}
                    >
                      <div
                        style={{ width: `${t.percentComplete}%` }}
                        className="h-full bg-emerald-400/75 rounded-l-md"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-3 text-xs tabular-nums">
                    <span className="text-zinc-300">{t.percentComplete}%</span>
                    <span className="font-semibold text-white">{formatInr(t.budgetInr)}</span>
                    {t.percentComplete === 100 && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
