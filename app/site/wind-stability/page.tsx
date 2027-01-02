"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Loader2, ShieldAlert, Wind } from "lucide-react";
import type { WindCraneResult } from "@/lib/v2/sitePhysicsEngine";

export default function ZeroGhostWindStabilityPage() {
  const [siteLabel, setSiteLabel] = useState<string>("Active High-Rise Site");
  const [basicWindSpeedMs, setBasicWindSpeedMs] = useState<string>("47");
  const [k1, setK1] = useState<string>("1.0");
  const [k2, setK2] = useState<string>("1.05");
  const [k3, setK3] = useState<string>("1.0");
  const [k4, setK4] = useState<string>("1.0");
  const [siteGustSpeedMs, setSiteGustSpeedMs] = useState<string>("16.5");
  const [craneExposedAreaM2, setCraneExposedAreaM2] = useState<string>("40");
  const [mastHeightM, setMastHeightM] = useState<string>("35");
  const [restoringMomentKnm, setRestoringMomentKnm] = useState<string>("8000");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WindCraneResult | null>(null);

  const runCompute = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/site-physics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "WIND_CRANE",
          siteLabel,
          basicWindSpeedMs: Number(basicWindSpeedMs) || 47,
          k1: Number(k1) || 1,
          k2: Number(k2) || 1,
          k3: Number(k3) || 1,
          k4: Number(k4) || 1,
          kd: 0.9,
          ka: 0.9,
          kc: 0.9,
          siteGustSpeedMs: Number(siteGustSpeedMs) || 0,
          craneExposedAreaM2: Number(craneExposedAreaM2) || undefined,
          forceCoefficientCf: 1.6,
          mastHeightM: Number(mastHeightM) || undefined,
          restoringMomentKnm: Number(restoringMomentKnm) || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Wind stability audit failed (HTTP ${res.status})`);
      else setResult(json as WindCraneResult);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            IS 875 (Part 3):2015 • IS 4573 Tower Crane Lockout Interlock
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Wind className="w-5 h-5 text-sky-400" />
            Design Wind Load & Tower Crane Stability Gate
          </h1>
          <p className="text-xs text-zinc-400">
            Evaluates Vz, design wind pressure pz/pd, mast overturning safety factor, and automated 15 m/s tower-crane lockout interlocks with BSA-63 sealing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runCompute()}
            disabled={busy}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Evaluate IS 875 Wind Gate
          </button>
        </div>
      </div>

      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="col-span-2">
          <label className="block text-[10px] text-zinc-400 mb-1">Site Label</label>
          <input aria-label="Site Label" value={siteLabel} onChange={(e) => setSiteLabel(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Basic Wind Vb (m/s)</label>
          <input aria-label="Basic Wind Speed Vb (m/s)" type="number" value={basicWindSpeedMs} onChange={(e) => setBasicWindSpeedMs(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">k1 / k2</label>
          <div className="grid grid-cols-2 gap-1">
            <input aria-label="Probability factor k1" type="number" step="0.05" value={k1} onChange={(e) => setK1(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
            <input aria-label="Terrain and height factor k2" type="number" step="0.05" value={k2} onChange={(e) => setK2(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">k3 / k4</label>
          <div className="grid grid-cols-2 gap-1">
            <input aria-label="Topography factor k3" type="number" step="0.05" value={k3} onChange={(e) => setK3(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
            <input aria-label="Cyclonic importance factor k4" type="number" step="0.05" value={k4} onChange={(e) => setK4(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
        </div>
        <div>
          <label className="block text-[10px] text-rose-300 mb-1">Live Site Gust (m/s)</label>
          <input aria-label="Live Site Gust (m/s)" type="number" step="0.5" value={siteGustSpeedMs} onChange={(e) => setSiteGustSpeedMs(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-rose-500/40 text-rose-200 tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Crane Area Ae (m²)</label>
          <input aria-label="Crane Exposed Area Ae (m2)" type="number" value={craneExposedAreaM2} onChange={(e) => setCraneExposedAreaM2(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Mast Height (m)</label>
          <input aria-label="Mast Height (m)" type="number" value={mastHeightM} onChange={(e) => setMastHeightM(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div className="col-span-2">
          <label className="block text-[10px] text-zinc-400 mb-1">Restoring Moment Mr (kN·m)</label>
          <input aria-label="Restoring Moment Mr (kN.m)" type="number" value={restoringMomentKnm} onChange={(e) => setRestoringMomentKnm(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <section className="rounded-3xl bg-zinc-900/80 border border-sky-500/30 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-sky-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Crane Gate: {result.craneGateStatus}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">BSA-63 SHA-256: {result.certificateSha256}</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Design Wind Vz</div>
              <div className="text-lg font-semibold text-white mt-1">{result.designWindSpeedMs} m/s</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Design Pressure pz</div>
              <div className="text-lg font-semibold text-sky-400 mt-1">{result.designWindPressurePa} Pa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Factored Pressure pd</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">{result.factoredDesignPressurePa} Pa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Overturning FOS</div>
              <div className="text-lg font-semibold text-white mt-1">
                {result.craneStability ? `${result.craneStability.overturningSafetyFactor}×` : "—"}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
