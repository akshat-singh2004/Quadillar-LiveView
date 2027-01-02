"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Loader2, Plus, ShieldAlert, Thermometer, Trash2 } from "lucide-react";
import type { ConcreteMaturityResult, MaturityIntervalInput } from "@/lib/v2/sitePhysicsEngine";

export default function ZeroGhostConcreteMaturityPage() {
  const [elementRef, setElementRef] = useState<string>("SLAB-POUR-L1");
  const [targetGradeMpa, setTargetGradeMpa] = useState<string>("40");
  const [datumTempC, setDatumTempC] = useState<string>("0");
  const [strippingThresholdPct, setStrippingThresholdPct] = useState<string>("70");
  const [intervals, setIntervals] = useState<MaturityIntervalInput[]>([
    { tempC: 30, durationHours: 70 },
    { tempC: 25, durationHours: 80 },
  ]);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConcreteMaturityResult | null>(null);

  const runCompute = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/site-physics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONCRETE_MATURITY",
          elementRef,
          targetGradeMpa: Number(targetGradeMpa) || 40,
          datumTempC: Number(datumTempC) || 0,
          strippingThresholdPct: Number(strippingThresholdPct) || 70,
          intervals,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Maturity computation failed (HTTP ${res.status})`);
      else setResult(json as ConcreteMaturityResult);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
            ASTM C1074 Nurse-Saul / Carino-Tank • IS 456 Cl. 11.3 Stripping Gate
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Thermometer className="w-5 h-5 text-orange-400" />
            Concrete Maturity & Formwork Deshuttering Gate
          </h1>
          <p className="text-xs text-zinc-400">
            Computes cumulative curing maturity (°C·hrs), early-age compressive strength, peak core thermal cracking risk, and certified deshuttering release.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runCompute()}
            disabled={busy || intervals.length === 0}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Evaluate ASTM C1074
          </button>
        </div>
      </div>

      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4 text-xs">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Element Ref</label>
            <input aria-label="Field input" value={elementRef} onChange={(e) => setElementRef(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Design Grade fck (MPa)</label>
            <input aria-label="Field input" type="number" value={targetGradeMpa} onChange={(e) => setTargetGradeMpa(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Datum Temp T₀ (°C)</label>
            <input aria-label="Field input" type="number" value={datumTempC} onChange={(e) => setDatumTempC(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Stripping Target (% fck)</label>
            <input aria-label="Field input" type="number" value={strippingThresholdPct} onChange={(e) => setStrippingThresholdPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <h2 className="text-sm font-semibold text-white">Curing Sensor Intervals</h2>
          <button
            type="button"
            onClick={() => setIntervals((p) => [...p, { tempC: 24, durationHours: 24 }])}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Interval
          </button>
        </div>

        <div className="space-y-2">
          {intervals.map((row, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end rounded-2xl bg-black/35 border border-white/10 p-3">
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Mean Concrete Temp (°C)</label>
                <input aria-label="Field input"
                  type="number"
                  value={row.tempC}
                  onChange={(e) => setIntervals((p) => p.map((r, i) => (i === idx ? { ...r, tempC: Number(e.target.value) || 0 } : r)))}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Duration (Hours)</label>
                <input aria-label="Field input"
                  type="number"
                  value={row.durationHours}
                  onChange={(e) => setIntervals((p) => p.map((r, i) => (i === idx ? { ...r, durationHours: Number(e.target.value) || 0 } : r)))}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums"
                />
              </div>
              <button
                type="button"
                aria-label="Remove maturity interval"
                onClick={() => setIntervals((p) => p.filter((_, i) => i !== idx))}
                className="min-h-[36px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <section className="rounded-3xl bg-zinc-900/80 border border-emerald-500/30 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Verdict: {result.gateVerdict}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">BSA-63 SHA-256: {result.certificateSha256}</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Maturity Index</div>
              <div className="text-lg font-semibold text-white mt-1">{result.maturityIndexCdegHr} °C·hr</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Estimated Strength</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">{result.estimatedStrengthMpa} MPa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Stripping Threshold</div>
              <div className="text-lg font-semibold text-sky-400 mt-1">{result.requiredStrippingMpa} MPa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Peak Core Temp</div>
              <div className={`text-lg font-semibold mt-1 ${result.thermalCrackRisk ? "text-rose-400" : "text-white"}`}>{result.peakTempC} °C</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
