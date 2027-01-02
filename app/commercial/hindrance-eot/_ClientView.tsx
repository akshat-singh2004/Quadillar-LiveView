"use client";

import React, { useEffect, useState } from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Clock, Loader2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import type { EotCalculationResult, HindranceAttribution, HindranceEventInput } from "@/lib/v2/clause42EotEngine";

export default function ZeroGhostHindranceEotPage() {
  const [contractValueInr, setContractValueInr] = useState<string>(() => (isSandboxMode() ? "1284000000" : "10000000"));
  const [originalDurationDays, setOriginalDurationDays] = useState<string>(() => (isSandboxMode() ? "455" : "180"));
  const [actualOrForecastDurationDays, setActualOrForecastDurationDays] = useState<string>(() => (isSandboxMode() ? "475" : "215"));
  const [ldRatePerDayPct, setLdRatePerDayPct] = useState<string>("0.05");
  const [prolongationCostPerDayInr, setProlongationCostPerDayInr] = useState<string>(() => (isSandboxMode() ? "85000" : "15000"));
  const [hindrances, setHindrances] = useState<HindranceEventInput[]>(() =>
    isSandboxMode()
      ? [
          { id: "HQ-H01", title: "LMC Trunk Utility Diversion at Gomti Nagar Ext. Gate", startDay: 18, endDay: 29, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true, weightageFactor: 1 },
          { id: "HQ-H02", title: "Monsoon Dewatering Hold at Basement B2 Raft", startDay: 62, endDay: 71, attribution: "FORCE_MAJEURE_EXCUSABLE", onCriticalPath: true, weightageFactor: 1 },
          { id: "HQ-H03", title: "Core Shear Wall Grid B-2 M40 Cube Remediation Hold", startDay: 235, endDay: 242, attribution: "CONTRACTOR_CULPABLE", onCriticalPath: true, weightageFactor: 1 },
        ]
      : [
          { id: "H-01", title: "GFC Structural Drawing Delay", startDay: 11, endDay: 20, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true, weightageFactor: 1 },
          { id: "H-02", title: "Monsoon Flooding Force Majeure", startDay: 16, endDay: 25, attribution: "FORCE_MAJEURE_EXCUSABLE", onCriticalPath: true, weightageFactor: 1 },
          { id: "H-03", title: "Contractor Shuttering Crew Shortage", startDay: 21, endDay: 25, attribution: "CONTRACTOR_CULPABLE", onCriticalPath: true, weightageFactor: 1 },
        ]
  );

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EotCalculationResult | null>(null);

  const addHindrance = () => {
    setHindrances((prev) => [
      ...prev,
      { id: `H-0${prev.length + 1}`, title: "Site Access Hindrance", startDay: 40, endDay: 45, attribution: "EMPLOYER_COMPENSABLE", onCriticalPath: true, weightageFactor: 1 },
    ]);
  };

  const updateH = (idx: number, patch: Partial<HindranceEventInput>) => {
    setHindrances((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const runEot = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/clause42-eot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "HINDRANCE_EOT",
          contractValueInr: Number(contractValueInr) || 0,
          originalDurationDays: Number(originalDurationDays) || 180,
          actualOrForecastDurationDays: Number(actualOrForecastDurationDays) || 180,
          ldRatePerDayPct: Number(ldRatePerDayPct) || 0.05,
          maxLdPct: 10,
          prolongationCostPerDayInr: Number(prolongationCostPerDayInr) || 0,
          hindrances,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `EOT analysis failed (HTTP ${res.status})`);
      else setResult(json as EotCalculationResult);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (isSandboxMode()) {
      void runEot();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-400">
            SCL Delay & Disruption Protocol (2nd Ed.) • CPWD Clause 2 & Clause 5
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-violet-400" />
            Hindrance Register, EOT & Liquidated Damages Engine
          </h1>
          <p className="text-xs text-zinc-400">
            Resolves overlapping critical-path hindrances day-by-day (Employer Compensable, Force Majeure, Concurrent Time-Only, Contractor Culpable) into certified EOT & LD exposure.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/materials/reconciliation" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center">
            Clause 42 Audit
          </Link>
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runEot()}
            disabled={busy}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Compute SCL EOT & LD
          </button>
        </div>
      </div>

      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Contract Value (₹)</label>
            <input aria-label="Field input" type="number" value={contractValueInr} onChange={(e) => setContractValueInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Original Duration (d)</label>
            <input aria-label="Field input" type="number" value={originalDurationDays} onChange={(e) => setOriginalDurationDays(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Actual/Forecast (d)</label>
            <input aria-label="Field input" type="number" value={actualOrForecastDurationDays} onChange={(e) => setActualOrForecastDurationDays(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">LD Rate (%/day)</label>
            <input aria-label="Field input" type="number" step="0.01" value={ldRatePerDayPct} onChange={(e) => setLdRatePerDayPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Prolongation (₹/day)</label>
            <input aria-label="Field input" type="number" value={prolongationCostPerDayInr} onChange={(e) => setProlongationCostPerDayInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <h2 className="text-sm font-semibold text-white">Hindrance Register Events</h2>
          <button type="button" onClick={addHindrance} className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Hindrance
          </button>
        </div>

        <div className="space-y-2">
          {hindrances.map((h, idx) => (
            <div key={idx} className="rounded-2xl bg-black/35 border border-white/10 p-3 grid grid-cols-2 lg:grid-cols-8 gap-2 items-end text-xs">
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">ID</label>
                <input aria-label="Field input" value={h.id} onChange={(e) => updateH(idx, { id: e.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono text-xs" />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-zinc-400 mb-1">Event Title</label>
                <input aria-label="Field input" value={h.title} onChange={(e) => updateH(idx, { title: e.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Start Day</label>
                <input aria-label="Field input" type="number" value={h.startDay} onChange={(e) => updateH(idx, { startDay: Number(e.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">End Day</label>
                <input aria-label="Field input" type="number" value={h.endDay} onChange={(e) => updateH(idx, { endDay: Number(e.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Attribution</label>
                <select aria-label="Select option" value={h.attribution} onChange={(e) => updateH(idx, { attribution: e.target.value as HindranceAttribution })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs">
                  <option value="EMPLOYER_COMPENSABLE">Employer (Time+₹)</option>
                  <option value="FORCE_MAJEURE_EXCUSABLE">Force Majeure (Time)</option>
                  <option value="CONTRACTOR_CULPABLE">Contractor Culpable</option>
                </select>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-200 pb-2 cursor-pointer">
                <input aria-label="Field input" type="checkbox" checked={h.onCriticalPath} onChange={(e) => updateH(idx, { onCriticalPath: e.target.checked })} />
                Critical Path
              </label>
              <button type="button" aria-label="Remove hindrance record" onClick={() => setHindrances((prev) => prev.filter((_, i) => i !== idx))} className="min-h-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer">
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
        <section className="rounded-3xl bg-zinc-900/80 border border-violet-500/30 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-violet-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Verdict: {result.gateVerdict}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">
              BSA-63 SHA-256: {result.certificateSha256}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Justified EOT</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">{result.justifiedEotDays} days</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Concurrent (Time Only)</div>
              <div className="text-lg font-semibold text-amber-400 mt-1">{result.concurrencyBreakdown.concurrentDelayDays} days</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Net Culpable Overrun</div>
              <div className="text-lg font-semibold text-rose-400 mt-1">{result.netCulpableOverrunDays} days</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-rose-500/30 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">CPWD Clause 2 LD</div>
              <div className="text-lg font-semibold text-rose-400 mt-1">₹{result.commercialImpact.applicableLdInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Prolongation Claim</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">₹{result.commercialImpact.prolongationClaimInr.toLocaleString("en-IN")}</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
