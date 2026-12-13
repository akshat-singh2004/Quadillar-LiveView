"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, FileText, Loader2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import type { MbLineInput, RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";

export default function ZeroGhostMeasurementBookPage() {
  const [raBillNumber, setRaBillNumber] = useState<string>("RA-BILL-01");
  const [entries, setEntries] = useState<MbLineInput[]>([
    { boqCode: "DSR-4.1.2", description: "M30 RCC Footing & Pedestals", unit: "cum", nos: 4, lengthM: 2.5, breadthM: 2.5, depthM: 0.6, deductionQty: 0, previousBilledQty: 5, rateInr: 8000 },
    { boqCode: "DSR-6.1.1", description: "230mm First-Class Brick Masonry", unit: "cum", nos: 2, lengthM: 10, breadthM: 0.23, depthM: 3, deductionQty: 1.8, previousBilledQty: 0, rateInr: 6000 },
  ]);
  const [escalationAddedInr, setEscalationAddedInr] = useState<string>("0");
  const [gstPct, setGstPct] = useState<string>("18");
  const [retentionPct, setRetentionPct] = useState<string>("5");
  const [tdsPct, setTdsPct] = useState<string>("2");
  const [labourCessPct, setLabourCessPct] = useState<string>("1");
  const [mobilizationRecoveryInr, setMobilizationRecoveryInr] = useState<string>("0");
  const [ncrHoldInr, setNcrHoldInr] = useState<string>("0");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RaBillCascadeResult | null>(null);

  const addEntry = () => {
    setEntries((prev) => [
      ...prev,
      { boqCode: `DSR-${prev.length + 1}`, description: "12mm Cement Plaster 1:4", unit: "sqm", nos: 1, lengthM: 40, breadthM: 3, depthM: 1, deductionQty: 20, previousBilledQty: 0, rateInr: 480 },
    ]);
  };

  const updateEntry = (idx: number, patch: Partial<MbLineInput>) => {
    setEntries((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const computeBill = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/cpwd-billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RA_BILL",
          raBillNumber,
          mbEntries: entries,
          escalationAddedInr: Number(escalationAddedInr) || 0,
          gstPct: Number(gstPct) || 18,
          retentionPct: Number(retentionPct) || 5,
          tdsPct: Number(tdsPct) || 2,
          labourCessPct: Number(labourCessPct) || 1,
          mobilizationRecoveryInr: Number(mobilizationRecoveryInr) || 0,
          ncrHoldInr: Number(ncrHoldInr) || 0,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Measurement Book calculation failed (HTTP ${res.status})`);
      else setResult(json as RaBillCascadeResult);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            IS 1200 Measurement Book (e-MB) • CPWD RA Bill Commercial Cascade
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-400" />
            Electronic Measurement Book & Running Account Certifier
          </h1>
          <p className="text-xs text-zinc-400">
            Computes net measured quantities, deducts prior RA bills, applies GST/Retention/Sec. 194C TDS/BOCW Cess/NCR holds, and seals the certificate with BSA-63 SHA-256.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/finance/price-escalation" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center">
            10CA / 10CC
          </Link>
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void computeBill()}
            disabled={busy || entries.length === 0}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Certify e-MB & RA Bill
          </button>
        </div>
      </div>

      {/* MB Lines */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">IS 1200 Measurement Entries</h2>
            <input
              value={raBillNumber}
              onChange={(e) => setRaBillNumber(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/10 text-xs font-mono text-sky-300"
            />
          </div>
          <button
            type="button"
            onClick={addEntry}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add MB Line
          </button>
        </div>

        <div className="space-y-2">
          {entries.map((e, idx) => (
            <div key={idx} className="rounded-2xl bg-black/35 border border-white/10 p-3 grid grid-cols-2 md:grid-cols-5 lg:grid-cols-11 gap-2 items-end text-xs">
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">BOQ</label>
                <input value={e.boqCode} onChange={(ev) => updateEntry(idx, { boqCode: ev.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono text-xs" />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-zinc-400 mb-1">Description</label>
                <input value={e.description} onChange={(ev) => updateEntry(idx, { description: ev.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Nos</label>
                <input type="number" value={e.nos} onChange={(ev) => updateEntry(idx, { nos: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">L (m)</label>
                <input type="number" step="0.01" value={e.lengthM ?? 1} onChange={(ev) => updateEntry(idx, { lengthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">B (m)</label>
                <input type="number" step="0.01" value={e.breadthM ?? 1} onChange={(ev) => updateEntry(idx, { breadthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">D (m)</label>
                <input type="number" step="0.01" value={e.depthM ?? 1} onChange={(ev) => updateEntry(idx, { depthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Deduct</label>
                <input type="number" step="0.01" value={e.deductionQty ?? 0} onChange={(ev) => updateEntry(idx, { deductionQty: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Prev Qty</label>
                <input type="number" step="0.01" value={e.previousBilledQty ?? 0} onChange={(ev) => updateEntry(idx, { previousBilledQty: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Rate (₹)</label>
                <input type="number" value={e.rateInr} onChange={(ev) => updateEntry(idx, { rateInr: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <button
                type="button"
                onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                className="min-h-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2 border-t border-white/10 text-xs">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">10CA/CC Add (₹)</label>
            <input type="number" value={escalationAddedInr} onChange={(e) => setEscalationAddedInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">GST (%)</label>
            <input type="number" value={gstPct} onChange={(e) => setGstPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Retention (%)</label>
            <input type="number" value={retentionPct} onChange={(e) => setRetentionPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">TDS 194C (%)</label>
            <input type="number" value={tdsPct} onChange={(e) => setTdsPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">BOCW Cess (%)</label>
            <input type="number" value={labourCessPct} onChange={(e) => setLabourCessPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Mob. Adv (₹)</label>
            <input type="number" value={mobilizationRecoveryInr} onChange={(e) => setMobilizationRecoveryInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-rose-300 mb-1">NCR Hold (₹)</label>
            <input type="number" value={ncrHoldInr} onChange={(e) => setNcrHoldInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-rose-500/40 text-rose-200 tabular-nums" />
          </div>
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
              <CheckCircle2 className="w-4 h-4" /> Certified {result.raBillNumber} • {result.summary.paymentGateStatus}
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">
              BSA-63 SHA-256: {result.certificateSha256}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Current Work Done</div>
              <div className="text-lg font-semibold text-white mt-1">₹{result.summary.grossWorkDoneInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Gross With GST ({result.summary.gstPct}%)</div>
              <div className="text-lg font-semibold text-sky-400 mt-1">₹{result.summary.grossBillWithGstInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-rose-500/25 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Total Deductions & Holds</div>
              <div className="text-lg font-semibold text-rose-400 mt-1">-₹{result.summary.deductions.totalDeductionsInr.toLocaleString("en-IN")}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Net Certified RTGS</div>
              <div className="text-lg font-semibold text-emerald-400 mt-1">₹{result.summary.netPayableRtgsInr.toLocaleString("en-IN")}</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
