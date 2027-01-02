"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Layers, Loader2, ShieldAlert } from "lucide-react";
import type { FootingShape, GeotechSbcResult } from "@/lib/v2/sitePhysicsEngine";

export default function ZeroGhostGeotechSbcPage() {
  const [footingRef, setFootingRef] = useState<string>("FOOTING-F1");
  const [footingShape, setFootingShape] = useState<FootingShape>("SQUARE");
  const [widthM, setWidthM] = useState<string>("2");
  const [lengthM, setLengthM] = useState<string>("2");
  const [depthM, setDepthM] = useState<string>("1.5");
  const [cohesionKpa, setCohesionKpa] = useState<string>("50");
  const [frictionAngleDeg, setFrictionAngleDeg] = useState<string>("0");
  const [unitWeightKnM3, setUnitWeightKnM3] = useState<string>("18");
  const [waterTableDepthM, setWaterTableDepthM] = useState<string>("5");
  const [factorOfSafety, setFactorOfSafety] = useState<string>("2.5");
  const [appliedColumnLoadKn, setAppliedColumnLoadKn] = useState<string>("600");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeotechSbcResult | null>(null);

  const runCompute = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/site-physics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GEOTECH_SBC",
          footingRef,
          footingShape,
          widthM: Number(widthM) || 2,
          lengthM: Number(lengthM) || 2,
          depthM: Number(depthM) || 1.5,
          cohesionKpa: Number(cohesionKpa) || 0,
          frictionAngleDeg: Number(frictionAngleDeg) || 0,
          unitWeightKnM3: Number(unitWeightKnM3) || 18,
          waterTableDepthM: Number(waterTableDepthM) || 5,
          factorOfSafety: Number(factorOfSafety) || 2.5,
          appliedColumnLoadKn: Number(appliedColumnLoadKn) || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Geotechnical SBC failed (HTTP ${res.status})`);
      else setResult(json as GeotechSbcResult);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            IS 6403:1981 • Shallow Foundation Safe Bearing Capacity (SBC)
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-amber-400" />
            Geotechnical Bearing Capacity & Footing Gate
          </h1>
          <p className="text-xs text-zinc-400">
            Computes general shear bearing factors (Nc, Nq, Nγ), shape/depth/water-table corrections, net & gross SBC, and applied column load utilization.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runCompute()}
            disabled={busy}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Compute IS 6403 SBC
          </button>
        </div>
      </div>

      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Footing Ref</label>
          <input aria-label="Field input" value={footingRef} onChange={(e) => setFootingRef(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Shape</label>
          <select aria-label="Select option" value={footingShape} onChange={(e) => setFootingShape(e.target.value as FootingShape)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white">
            <option value="SQUARE">Square</option>
            <option value="RECTANGULAR">Rectangular</option>
            <option value="STRIP">Strip</option>
            <option value="CIRCULAR">Circular</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Width B (m)</label>
          <input aria-label="Field input" type="number" step="0.1" value={widthM} onChange={(e) => setWidthM(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Length L (m)</label>
          <input aria-label="Field input" type="number" step="0.1" value={lengthM} onChange={(e) => setLengthM(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Depth Df (m)</label>
          <input aria-label="Field input" type="number" step="0.1" value={depthM} onChange={(e) => setDepthM(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Cohesion c (kPa)</label>
          <input aria-label="Field input" type="number" value={cohesionKpa} onChange={(e) => setCohesionKpa(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Friction Angle φ (°)</label>
          <input aria-label="Field input" type="number" value={frictionAngleDeg} onChange={(e) => setFrictionAngleDeg(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Unit Weight γ (kN/m³)</label>
          <input aria-label="Field input" type="number" step="0.5" value={unitWeightKnM3} onChange={(e) => setUnitWeightKnM3(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Water Table Dw (m)</label>
          <input aria-label="Field input" type="number" step="0.1" value={waterTableDepthM} onChange={(e) => setWaterTableDepthM(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Factor of Safety</label>
          <input aria-label="Field input" type="number" step="0.1" value={factorOfSafety} onChange={(e) => setFactorOfSafety(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
        <div className="col-span-2">
          <label className="block text-[10px] text-zinc-400 mb-1">Applied Column Load P (kN — Optional)</label>
          <input aria-label="Field input" type="number" value={appliedColumnLoadKn} onChange={(e) => setAppliedColumnLoadKn(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <section className="rounded-3xl bg-zinc-900/80 border border-amber-500/30 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Verdict: {result.gateVerdict}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">BSA-63 SHA-256: {result.certificateSha256}</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Net Ultimate qnu</div>
              <div className="text-lg font-semibold text-white mt-1">{result.netUltimateKpa} kPa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Net Safe SBC</div>
              <div className="text-lg font-semibold text-sky-400 mt-1">{result.netSafeKpa} kPa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Gross Safe SBC</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">{result.grossSafeKpa} kPa</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Applied Pressure</div>
              <div className="text-lg font-semibold text-white mt-1">
                {result.appliedPressureKpa !== null ? `${result.appliedPressureKpa} kPa (${result.utilizationPct}%)` : "—"}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
