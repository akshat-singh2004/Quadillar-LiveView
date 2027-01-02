"use client";

import React, { useEffect, useState } from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Loader2, PackageCheck, Plus, ShieldAlert, Trash2 } from "lucide-react";
import type { Clause42Category, Clause42ItemInput, Clause42ReconciliationResult } from "@/lib/v2/clause42EotEngine";

const CATEGORIES: Array<{ code: Clause42Category; label: string }> = [
  { code: "CEMENT", label: "Cement (±3%)" },
  { code: "REBAR_STEEL", label: "Rebar Steel (±2%)" },
  { code: "STRUCTURAL_STEEL", label: "Structural Steel (±2%)" },
  { code: "BITUMEN", label: "Bitumen (±2.5%)" },
  { code: "OTHER", label: "Other (±3%)" },
];

export default function ZeroGhostClause42ReconciliationPage() {
  const [items, setItems] = useState<Clause42ItemInput[]>(() =>
    isSandboxMode()
      ? [
          { material: "OPC 53 Bulk Cement (QCT-HQ-01 • WB-HQ-2026-0607)", category: "CEMENT", unit: "MT", theoreticalQty: 28.5, actualIssuedQty: 28.45, issueRateInr: 7200, permissibleVarPct: 3, penalMultiplier: 2 },
          { material: "Fe550D CRS TMT Steel (QCT-HQ-01 • WB-HQ-2026-0608)", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 19.7, actualIssuedQty: 19.14, issueRateInr: 65000, permissibleVarPct: 2, penalMultiplier: 2 },
        ]
      : [
          { material: "OPC 53 Cement", category: "CEMENT", unit: "MT", theoreticalQty: 100, actualIssuedQty: 90, issueRateInr: 7000, permissibleVarPct: 3, penalMultiplier: 2 },
          { material: "Fe-550D Rebar Steel", category: "REBAR_STEEL", unit: "MT", theoreticalQty: 50, actualIssuedQty: 55, issueRateInr: 60000, permissibleVarPct: 2, penalMultiplier: 2 },
        ]
  );
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Clause42ReconciliationResult | null>(null);

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { material: "Structural Steel", category: "STRUCTURAL_STEEL", unit: "MT", theoreticalQty: 25, actualIssuedQty: 25.3, issueRateInr: 68000, permissibleVarPct: 2, penalMultiplier: 2 },
    ]);
  };

  const updateItem = (idx: number, patch: Partial<Clause42ItemInput>) => {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const runAudit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/clause42-eot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CLAUSE42", items }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Clause 42 reconciliation failed (HTTP ${res.status})`);
      else setResult(json as Clause42ReconciliationResult);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (isSandboxMode()) {
      void runAudit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            CPWD GCC Clause 42 • Theoretical vs. Actual Consumption Gate
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-amber-400" />
            Material Reconciliation & Penal Recovery Auditor
          </h1>
          <p className="text-xs text-zinc-400">
            Detects lean-mix quality fraud (short consumption below tolerance) and pilferage (2× penal recovery above permissible wastage) with BSA-63 SHA-256 sealing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/commercial/hindrance-eot" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center">
            SCL Hindrance / EOT
          </Link>
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void runAudit()}
            disabled={busy || items.length === 0}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Run Clause 42 Audit
          </button>
        </div>
      </div>

      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Measured Theoretical vs. Issued Store Quantities</h2>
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
            <div key={idx} className="rounded-2xl bg-black/35 border border-white/10 p-3 grid grid-cols-2 lg:grid-cols-8 gap-2 items-end text-xs">
              <div className="col-span-2 lg:col-span-1">
                <label className="block text-[10px] text-zinc-400 mb-1">Material</label>
                <input aria-label="Field input" value={it.material} onChange={(e) => updateItem(idx, { material: e.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">CPWD Class</label>
                <select aria-label="Select option" value={it.category || "CEMENT"} onChange={(e) => updateItem(idx, { category: e.target.value as Clause42Category })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs">
                  {CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Unit</label>
                <input aria-label="Field input" value={it.unit} onChange={(e) => updateItem(idx, { unit: e.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Theoretical</label>
                <input aria-label="Field input" type="number" step="0.01" value={it.theoreticalQty} onChange={(e) => updateItem(idx, { theoreticalQty: Number(e.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Actual Issued</label>
                <input aria-label="Field input" type="number" step="0.01" value={it.actualIssuedQty} onChange={(e) => updateItem(idx, { actualIssuedQty: Number(e.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Issue Rate (₹)</label>
                <input aria-label="Field input" type="number" value={it.issueRateInr} onChange={(e) => updateItem(idx, { issueRateInr: Number(e.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Var % / Mult</label>
                <div className="grid grid-cols-2 gap-1">
                  <input aria-label="Field input" type="number" step="0.5" value={it.permissibleVarPct ?? 3} onChange={(e) => updateItem(idx, { permissibleVarPct: Number(e.target.value) || 0 })} className="w-full px-1.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
                  <input aria-label="Field input" type="number" step="0.5" value={it.penalMultiplier ?? 2} onChange={(e) => updateItem(idx, { penalMultiplier: Number(e.target.value) || 2 })} className="w-full px-1.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
                </div>
              </div>
              <button type="button" aria-label="Remove material item" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="min-h-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer">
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
        <section className="rounded-3xl bg-zinc-900/80 border border-amber-500/30 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Verdict: {result.totals.overallVerdict}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">
              BSA-63 SHA-256: {result.certificateSha256}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">2× Penal Recovery</div>
              <div className="text-lg font-semibold text-rose-400 mt-1">₹{result.totals.totalPenalRecoveryInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Shortage Deduction</div>
              <div className="text-lg font-semibold text-amber-400 mt-1">₹{result.totals.totalShortageDeductionInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-rose-500/30 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Total Recovery</div>
              <div className="text-lg font-semibold text-white mt-1">₹{result.totals.totalCommercialRecoveryInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">IS 456 Quality Holds</div>
              <div className="text-lg font-semibold text-rose-400 mt-1">{result.totals.qualityHoldCount}</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
