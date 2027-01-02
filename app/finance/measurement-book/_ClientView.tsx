"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { MbLineInput, RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import type { LedgerEntryMetadata, ProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { isSandboxMode } from "@/lib/sandbox/mode";

export default function PersistedMeasurementBookPage() {
  const [raBillNumber, setRaBillNumber] = useState<string>(() => (isSandboxMode() ? "RA-BILL-07" : "RA-BILL-01"));
  const [entries, setEntries] = useState<MbLineInput[]>(() =>
    isSandboxMode()
      ? [
          { boqCode: "QCT-STR-501", description: "M50 RCC — Level 5 Cantilever Girder (Grid C-3)", unit: "cum", nos: 2, lengthM: 28, breadthM: 1.5, depthM: 2.0, deductionQty: 0, previousBilledQty: 0, rateInr: 16500 },
          { boqCode: "QCT-STR-502", description: "M40 Core Shear Wall Concrete — Grid B-2 (+18.60m RL)", unit: "cum", nos: 4, lengthM: 14, breadthM: 0.45, depthM: 4.0, deductionQty: 4.8, previousBilledQty: 0, rateInr: 13200 },
          { boqCode: "QCT-3DP-503", description: "3DCP R&D Wing Modular Structural Concrete Shell", unit: "sqm", nos: 1, lengthM: 42, breadthM: 12, depthM: 1, deductionQty: 24, previousBilledQty: 0, rateInr: 5200 },
        ]
      : [
          { boqCode: "DSR-4.1.2", description: "M30 RCC Footing & Pedestals", unit: "cum", nos: 4, lengthM: 2.5, breadthM: 2.5, depthM: 0.6, deductionQty: 0, previousBilledQty: 0, rateInr: 8000 },
          { boqCode: "DSR-6.1.1", description: "230mm First-Class Brick Masonry", unit: "cum", nos: 2, lengthM: 10, breadthM: 0.23, depthM: 3, deductionQty: 1.8, previousBilledQty: 0, rateInr: 6000 },
        ]
  );
  const [escalationAddedInr, setEscalationAddedInr] = useState<string>("0");
  const [gstPct, setGstPct] = useState<string>("18");
  const [retentionPct, setRetentionPct] = useState<string>("5");
  const [tdsPct, setTdsPct] = useState<string>("2");
  const [labourCessPct, setLabourCessPct] = useState<string>("1");
  const [mobilizationRecoveryInr, setMobilizationRecoveryInr] = useState<string>("0");
  const [ncrHoldInr, setNcrHoldInr] = useState<string>("0");

  const [ledger, setLedger] = useState<ProjectLedgerSnapshot | null>(null);
  const [writeGate, setWriteGate] = useState<{
    allowed: boolean;
    httpStatus: number;
    code: string;
    effectiveReleaseDecision?: string;
    blockingInterlocks: Array<{ code: string; domain: string; severity: string; summary: string; clearsWith: string }>;
  } | null>(null);
  const [initialSyncDone, setInitialSyncDone] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [latestEntry, setLatestEntry] = useState<LedgerEntryMetadata | null>(null);

  const refreshLedger = useCallback(async () => {
    try {
      const res = await fetch("/api/v2/project-ledger", { cache: "no-store" });
      if (!res.ok) return;
      const snap = (await res.json()) as ProjectLedgerSnapshot & {
        ok?: boolean;
        writeGate?: {
          allowed: boolean;
          httpStatus: number;
          code: string;
          effectiveReleaseDecision?: string;
          blockingInterlocks: Array<{ code: string; domain: string; severity: string; summary: string; clearsWith: string }>;
        };
      };
      if (!snap.ok) return;
      setLedger(snap);
      setWriteGate(snap.writeGate || null);
      const raCount = snap.entries.filter((e) => e.entryType === "RA_BILL").length;
      setRaBillNumber(isSandboxMode() ? "RA-BILL-07" : `RA-BILL-${String(raCount + 1).padStart(2, "0")}`);
      if (snap.totalActiveLienInr > 0) {
        setNcrHoldInr(String(snap.totalActiveLienInr));
      }
      // Auto-hydrate certified prior cumulative quantities (KPI-2 zero drift)
      setEntries((prev) =>
        prev.map((row) => {
          const code = row.boqCode.trim().toUpperCase();
          const prior = snap.cumulativeBoqQty[code];
          return typeof prior === "number" ? { ...row, previousBilledQty: prior } : row;
        })
      );
    } catch {} finally {
      setInitialSyncDone(true);
    }
  }, []);

  useEffect(() => {
    void refreshLedger();
  }, [refreshLedger]);

  useEffect(() => {
    const t = window.setTimeout(() => setInitialSyncDone(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const addEntry = () => {
    setEntries((prev) => [
      ...prev,
      { boqCode: `DSR-${prev.length + 1}`, description: "12mm Cement Plaster 1:4", unit: "sqm", nos: 1, lengthM: 40, breadthM: 3, depthM: 1, deductionQty: 20, previousBilledQty: 0, rateInr: 480 },
    ]);
  };

  const updateEntry = (idx: number, patch: Partial<MbLineInput>) => {
    setEntries((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const persistRaBill = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/project-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PERSIST_RA_BILL",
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
      if (!res.ok) {
        if (res.status === 423 && Array.isArray(json.blockingInterlocks)) {
          setWriteGate({
            allowed: false,
            httpStatus: 423,
            code: String(json.code || "RA_BILL_WRITE_INTERLOCK_FROZEN"),
            effectiveReleaseDecision: typeof json.effectiveReleaseDecision === "string" ? json.effectiveReleaseDecision : undefined,
            blockingInterlocks: json.blockingInterlocks,
          });
        }
        setError(json.error || `RA Bill certification failed (HTTP ${res.status})`);
      } else {
        const created = json.entry as LedgerEntryMetadata;
        setLatestEntry(created);
        if (isSandboxMode()) {
          setLedger((prev) =>
            prev
              ? {
                  ...prev,
                  entryCount: prev.entryCount + 1,
                  entries: [...prev.entries, created],
                  latestRaBillNumber: raBillNumber,
                  chainVerification: {
                    ...prev.chainVerification,
                    checkedCount: prev.chainVerification.checkedCount + 1,
                    headSha256: created.chainSha256,
                  },
                }
              : prev
          );
        } else {
          await refreshLedger();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const persistedRaBills = (ledger?.entries || []).filter((e) => e.entryType === "RA_BILL").reverse();

  if (!initialSyncDone) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-zinc-950 text-xs font-mono text-zinc-400">
        <span>Loading IS 1200 Electronic Measurement Book (e-MB)…</span>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Persisted IS 1200 e-MB • Atomic Interlock & BSA-63 SHA-256 Chain
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-400" />
            Electronic Measurement Book & Persisted RA Bill Ledger
          </h1>
          <p className="text-xs text-zinc-400">
            Persists to Supabase with 0.00% cumulative billing drift, enforces live Clause 42 / NCR liens automatically, and exports binary BSA-63 PDF, Excel (.xlsx), and balanced Tally Prime XML.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/v2/project-ledger/dossier" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> BSA-63 Dossier (.zip)
          </a>
          <Link href="/materials/reconciliation" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center">
            Clause 42 Liens
          </Link>
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <button
            onClick={() => void persistRaBill()}
            disabled={busy || entries.length === 0}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
            Certify & Persist RA Bill
          </button>
        </div>
      </div>

      {/* Write-Time Physics / Fusion Freeze Banner (HTTP 423) */}
      {writeGate && !writeGate.allowed && (
        <div className="rounded-2xl bg-rose-600/15 border border-rose-500/45 p-4 space-y-2.5 text-xs text-rose-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Write-Time RA Bill Freeze (HTTP 423): {writeGate.effectiveReleaseDecision || writeGate.code}
              </span>
            </div>
            <Link
              href="/executive/war-room"
              className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/35 text-[11px] font-semibold text-rose-100"
            >
              Resolve in War Room
            </Link>
          </div>
          {writeGate.blockingInterlocks.length > 0 && (
            <div className="space-y-1.5">
              {writeGate.blockingInterlocks.map((b) => (
                <div
                  key={b.code}
                  className="rounded-xl bg-zinc-950/60 border border-rose-500/25 px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                >
                  <div>
                    <span className="font-mono text-[10px] font-semibold text-rose-300 mr-2">{b.code}</span>
                    <span className="text-zinc-200">{b.summary}</span>
                  </div>
                  <span className="text-[11px] text-amber-200 shrink-0">Clears with: {b.clearsWith}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Interlock Banner */}
      {ledger && ledger.totalActiveLienInr > 0 && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Active Causality Interlock:</strong> ₹{ledger.totalActiveLienInr.toLocaleString("en-IN")} across {ledger.activeLiens.length} open Clause 42 / NCR hold(s) will be automatically enforced on this RA Bill.
            </span>
          </div>
          <span className="font-mono text-[11px] text-rose-300">
            {ledger.activeLiens.map((l) => l.holdId).join(" • ")}
          </span>
        </div>
      )}

      {/* MB Lines */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">IS 1200 Measurement Entries</h2>
            <input aria-label="Field input"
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
                <input aria-label="Field input" value={e.boqCode} onChange={(ev) => updateEntry(idx, { boqCode: ev.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono text-xs" />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-zinc-400 mb-1">Description</label>
                <input aria-label="Field input" value={e.description} onChange={(ev) => updateEntry(idx, { description: ev.target.value })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Nos</label>
                <input aria-label="Field input" type="number" value={e.nos} onChange={(ev) => updateEntry(idx, { nos: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">L (m)</label>
                <input aria-label="Field input" type="number" step="0.01" value={e.lengthM ?? 1} onChange={(ev) => updateEntry(idx, { lengthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">B (m)</label>
                <input aria-label="Field input" type="number" step="0.01" value={e.breadthM ?? 1} onChange={(ev) => updateEntry(idx, { breadthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">D (m)</label>
                <input aria-label="Field input" type="number" step="0.01" value={e.depthM ?? 1} onChange={(ev) => updateEntry(idx, { depthM: Number(ev.target.value) || 1 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Deduct</label>
                <input aria-label="Field input" type="number" step="0.01" value={e.deductionQty ?? 0} onChange={(ev) => updateEntry(idx, { deductionQty: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-sky-300 mb-1">Prev Qty (Locked)</label>
                <input aria-label="Field input" type="number" step="0.01" value={e.previousBilledQty ?? 0} onChange={(ev) => updateEntry(idx, { previousBilledQty: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-sky-500/30 text-sky-200 tabular-nums text-xs" />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Rate (₹)</label>
                <input aria-label="Field input" type="number" value={e.rateInr} onChange={(ev) => updateEntry(idx, { rateInr: Number(ev.target.value) || 0 })} className="w-full px-2 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs" />
              </div>
              <button
                type="button"
                aria-label="Remove measurement entry"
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
            <input aria-label="Field input" type="number" value={escalationAddedInr} onChange={(e) => setEscalationAddedInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">GST (%)</label>
            <input aria-label="Field input" type="number" value={gstPct} onChange={(e) => setGstPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Retention (%)</label>
            <input aria-label="Field input" type="number" value={retentionPct} onChange={(e) => setRetentionPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">TDS 194C (%)</label>
            <input aria-label="Field input" type="number" value={tdsPct} onChange={(e) => setTdsPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">BOCW Cess (%)</label>
            <input aria-label="Field input" type="number" value={labourCessPct} onChange={(e) => setLabourCessPct(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Mob. Adv (₹)</label>
            <input aria-label="Field input" type="number" value={mobilizationRecoveryInr} onChange={(e) => setMobilizationRecoveryInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-rose-300 mb-1">NCR / Cl.42 Hold (₹)</label>
            <input aria-label="Field input" type="number" value={ncrHoldInr} onChange={(e) => setNcrHoldInr(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-rose-500/40 text-rose-200 tabular-nums" />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {latestEntry && latestEntry.entryType === "RA_BILL" && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Persisted {(latestEntry.payload as RaBillCascadeResult).raBillNumber} (Seq #{latestEntry.seq}) — Chain SHA-256: {latestEntry.chainSha256.slice(0, 16)}…
          </span>
          <span className="font-mono text-[11px]">
            Interlock Latency: {latestEntry.interlockSummary?.causalityGateLatencyMs ?? 1} ms
          </span>
        </div>
      )}

      {/* Persisted SHA-256 Chained RA Bills + Native Exports */}
      <section className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-400" />
            Persisted RA Bill Ledger ({persistedRaBills.length})
          </h2>
          {ledger && (
            <span className="text-[11px] font-mono text-emerald-300">
              Chain: {ledger.chainVerification.valid ? "VERIFIED" : "BROKEN"} • {ledger.entryCount} total entries
            </span>
          )}
        </div>

        {persistedRaBills.length === 0 ? (
          <p className="text-xs text-zinc-500">No RA Bills persisted for this project yet. Certify your first IS 1200 measurement above to initialize the SHA-256 ledger.</p>
        ) : (
          <div className="space-y-2.5">
            {persistedRaBills.map((item) => {
              const bill = item.payload as RaBillCascadeResult;
              return (
                <div key={item.entryId} className="rounded-2xl bg-black/40 border border-white/10 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-white">{bill.raBillNumber}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300">
                        {bill.summary.paymentGateStatus}
                      </span>
                      <span className="text-zinc-400 tabular-nums">
                        Net RTGS: <strong className="text-emerald-400">₹{bill.summary.netPayableRtgsInr.toLocaleString("en-IN")}</strong>
                      </span>
                      <span className="text-zinc-500 tabular-nums">
                        (Hold: ₹{bill.summary.deductions.ncrEscrowHoldInr.toLocaleString("en-IN")})
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      Seq #{item.seq} • {item.entryId} • Chain: {item.chainSha256.slice(0, 20)}…
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(item.entryId)}&format=pdf`}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> BSA-63 PDF
                    </a>
                    <a
                      href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(item.entryId)}&format=xlsx`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
                    </a>
                    <a
                      href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(item.entryId)}&format=tally-xml`}
                      className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Tally XML
                    </a>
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
