"use client";

import React, { useEffect, useState } from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Loader2, Plus, ShieldAlert, Trash2, TrendingUp } from "lucide-react";
import type { Clause10CaItemInput, CpwdEscalationResult } from "@/lib/v2/cpwdBillingEngine";

export default function ZeroGhostPriceEscalationPage() {
  const [items, setItems] = useState<Clause10CaItemInput[]>([
    { material: "OPC 53 Cement", unit: "MT", quantity: 100, baseRateInr: 7000, baseIndex: 140, currentIndex: 154 },
    { material: "Fe-550D Rebar Steel", unit: "MT", quantity: 20, baseRateInr: 60000, baseIndex: 150, currentIndex: 165 },
  ]);
  const [enable10Cc, setEnable10Cc] = useState<boolean>(true);
  const [workValueInr, setWorkValueInr] = useState<string>(() => (isSandboxMode() ? "34200000" : "10000000"));
  const [materialPct, setMaterialPct] = useState<string>("40");
  const [materialBase, setMaterialBase] = useState<string>("100");
  const [materialCurr, setMaterialCurr] = useState<string>("110");
  const [labourPct, setLabourPct] = useState<string>("25");
  const [labourBase, setLabourBase] = useState<string>("200");
  const [labourCurr, setLabourCurr] = useState<string>("220");
  const [polPct, setPolPct] = useState<string>("10");
  const [polBase, setPolBase] = useState<string>("100");
  const [polCurr, setPolCurr] = useState<string>("105");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CpwdEscalationResult | null>(null);

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { material: "Structural Steel", unit: "MT", quantity: 10, baseRateInr: 68000, baseIndex: 150, currentIndex: 158 },
    ]);
  };

  const updateItem = (idx: number, patch: Partial<Clause10CaItemInput>) => {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const runCompute = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/cpwd-billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ESCALATION",
          clause10CaItems: items,
          clause10Cc: enable10Cc
            ? {
                workValueInr: Number(workValueInr) || 0,
                effectiveFactor: 0.85,
                materialPct: Number(materialPct) || 0,
                materialBaseIndex: Number(materialBase) || 100,
                materialCurrentIndex: Number(materialCurr) || 100,
                labourPct: Number(labourPct) || 0,
                labourBaseIndex: Number(labourBase) || 100,
                labourCurrentIndex: Number(labourCurr) || 100,
                polPct: Number(polPct) || 0,
                polBaseIndex: Number(polBase) || 100,
                polCurrentIndex: Number(polCurr) || 100,
              }
            : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Escalation calculation failed (HTTP ${res.status})`);
      else setResult(json as CpwdEscalationResult);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (isSandboxMode()) {
      void runCompute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            CPWD GCC Clause 10CA & 10CC • Office of Economic Adviser WPI
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            Deterministic EPC Price Escalation Engine
          </h1>
          <p className="text-xs text-zinc-400">
            Computes statutory Cement/Steel Clause 10CA variations and 0.85-weighted Material, Labour, and POL Clause 10CC escalations with BSA-63 certificate hashing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/console"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runCompute()}
            disabled={busy}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Compute 10CA + 10CC
          </button>
        </div>
      </div>

      {/* Clause 10CA Material Table */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Clause 10CA — Specified Materials (WPI Linked)</h2>
          <button
            type="button"
            onClick={addItem}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Material
          </button>
        </div>
        <div className="space-y-2">
          {items.map((it, idx) => (
            <div key={idx} className="rounded-2xl bg-black/35 border border-white/10 p-3 grid grid-cols-2 lg:grid-cols-7 gap-2 items-end text-xs">
              <div className="col-span-2 lg:col-span-1">
                <label className="block text-[10px] text-zinc-400 mb-1">Material</label>
                <input aria-label="Field input"
                  value={it.material}
                  onChange={(e) => updateItem(idx, { material: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Unit</label>
                <input aria-label="Field input"
                  value={it.unit}
                  onChange={(e) => updateItem(idx, { unit: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Quantity (Q)</label>
                <input aria-label="Field input"
                  type="number"
                  value={it.quantity}
                  onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Base Rate (₹)</label>
                <input aria-label="Field input"
                  type="number"
                  value={it.baseRateInr}
                  onChange={(e) => updateItem(idx, { baseRateInr: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Base WPI (CI₀)</label>
                <input aria-label="Field input"
                  type="number"
                  value={it.baseIndex}
                  onChange={(e) => updateItem(idx, { baseIndex: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Current WPI (CI)</label>
                <input aria-label="Field input"
                  type="number"
                  value={it.currentIndex}
                  onChange={(e) => updateItem(idx, { currentIndex: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <button
                type="button"
                aria-label="Remove price escalation item"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="min-h-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Clause 10CC Indices */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer">
          <input aria-label="Field input" type="checkbox" checked={enable10Cc} onChange={(e) => setEnable10Cc(e.target.checked)} />
          Include Clause 10CC (0.85 × W Material / Labour / POL Escalation)
        </label>
        {enable10Cc && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="col-span-2 lg:col-span-5">
              <label className="block text-[10px] text-zinc-400 mb-1">Gross Work Value W (₹)</label>
              <input aria-label="Field input"
                type="number"
                value={workValueInr}
                onChange={(e) => setWorkValueInr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Material Xm (%)</label>
              <input aria-label="Field input" type="number" value={materialPct} onChange={(e) => setMaterialPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Mat Base / Curr</label>
              <div className="grid grid-cols-2 gap-1">
                <input aria-label="Field input" type="number" value={materialBase} onChange={(e) => setMaterialBase(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
                <input aria-label="Field input" type="number" value={materialCurr} onChange={(e) => setMaterialCurr(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Labour Yl (%)</label>
              <input aria-label="Field input" type="number" value={labourPct} onChange={(e) => setLabourPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Lab Base / Curr</label>
              <div className="grid grid-cols-2 gap-1">
                <input aria-label="Field input" type="number" value={labourBase} onChange={(e) => setLabourBase(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
                <input aria-label="Field input" type="number" value={labourCurr} onChange={(e) => setLabourCurr(e.target.value)} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">POL Zp% / Base / Curr</label>
              <div className="grid grid-cols-3 gap-1">
                <input aria-label="Field input" type="number" value={polPct} onChange={(e) => setPolPct(e.target.value)} className="w-full px-1.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
                <input aria-label="Field input" type="number" value={polBase} onChange={(e) => setPolBase(e.target.value)} className="w-full px-1.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
                <input aria-label="Field input" type="number" value={polCurr} onChange={(e) => setPolCurr(e.target.value)} className="w-full px-1.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
              </div>
            </div>
          </div>
        )}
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
              <CheckCircle2 className="w-4 h-4" /> Certified CPWD Escalation Statement
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">
              BSA-63 SHA-256: {result.certificateSha256}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">Clause 10CA Total</div>
              <div className="text-xl font-semibold text-sky-400 mt-1">
                ₹{result.clause10Ca.total10CaInr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">Clause 10CC Total</div>
              <div className="text-xl font-semibold text-violet-400 mt-1">
                ₹{(result.clause10Cc?.total10CcInr ?? 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">Grand Escalation Payable</div>
              <div className="text-xl font-semibold text-emerald-400 mt-1">
                ₹{result.grandTotalEscalationInr.toLocaleString("en-IN")}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
