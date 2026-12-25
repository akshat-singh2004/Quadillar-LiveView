"use client";

import Link from "next/link";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, ShieldCheck, Upload } from "lucide-react";

interface AuditFlag {
  code: string;
  severity: "info" | "warn" | "critical";
  message: string;
  amountInr?: number;
}

interface ParsedResult {
  fileName: string;
  metadata: {
    raBillNumber: string;
    workOrderNo: string;
    employer: string;
    contractor: string;
    billingPeriod: string;
    invoiceNo: string;
    contractValueInr: number;
  };
  cascadeInput: Record<string, unknown>;
  bill: {
    raBillNumber: string;
    certificateSha256: string;
    auditFlags: AuditFlag[];
    entries: Array<{ boqCode: string; currentBillQty: number; currentAmountInr: number; isBoqOverrun: boolean; partRatePct?: number }>;
    summary: {
      grossWorkDoneInr: number;
      approvedExtraItemsInr: number;
      excludedExtraItemsInr: number;
      grossBillBeforeTaxInr: number;
      gstInr: number;
      grossBillWithGstInr: number;
      securedAdvanceNetInr: number;
      grossCreditBeforeRecoveriesInr: number;
      deductions: {
        securityDepositRetentionInr: number;
        incomeTaxTdsInr: number;
        labourCessInr: number;
        mobilizationAdvanceRecoveryInr: number;
        mobilizationInterestInr: number;
        materialPenalRecoveryInr: number;
        weighbridgeDebitNoteInr: number;
        adhocPaymentRecoveryInr: number;
        statutoryHoldNetInr: number;
        ncrEscrowHoldInr: number;
        totalDeductionsInr: number;
      };
      netPayableRtgsInr: number;
      paymentGateStatus: string;
    };
  };
}

const inr = (v: number) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function XlsxRaBillImporter() {
  const [busy, setBusy] = useState(false);
  const [persisting, setPersisting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockingInterlocks, setBlockingInterlocks] = useState<
    Array<{ code: string; summary: string; clearsWith: string }>
  >([]);
  const [result, setResult] = useState<ParsedResult | null>(null);
  const [persistedId, setPersistedId] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setPersistedId(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v2/cpwd-billing", {
        method: "POST",
        credentials: "include",
        body: form,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setResult(json as ParsedResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to audit Excel RA Bill.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handlePersist() {
    if (!result) return;
    setPersisting(true);
    setError(null);
    setBlockingInterlocks([]);
    try {
      const res = await fetch("/api/v2/project-ledger", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PERSIST_RA_BILL",
          ...result.cascadeInput,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 423 && Array.isArray(json.blockingInterlocks)) {
          setBlockingInterlocks(json.blockingInterlocks);
        }
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setPersistedId(json.entry?.entryId || "SEALED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to persist RA Bill to ledger.");
    } finally {
      setPersisting(false);
    }
  }

  return (
    <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Day-1 Excel Audit Engine • Zero BIM/ERP Friction
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-sky-400" />
            Import & Independently Recompute Tier-1 RA Bill (.xlsx)
          </h2>
          <p className="text-xs text-zinc-400">
            Recomputes every IS 1200 measurement, part-rate differential, post-GST secured advance, material wastage penalty, weighbridge debit, and SEOR NCR hold directly from raw cells.
          </p>
        </div>

        <label className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-xs font-semibold text-sky-200 flex items-center gap-2 cursor-pointer shrink-0 transition">
          <Upload className="w-3.5 h-3.5" />
          {busy ? "Auditing Workbook..." : "Upload RA Bill (.xlsx)"}
          <input type="file" accept=".xlsx" className="hidden" disabled={busy} onChange={handleFileChange} />
        </label>
      </div>

      {blockingInterlocks.length > 0 && (
        <div className="rounded-xl bg-rose-600/15 border border-rose-500/40 p-3.5 space-y-2 text-xs text-rose-100">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              Certification Locked by Active Physics / Fusion Interlocks (HTTP 423)
            </span>
            <Link
              href="/executive/war-room"
              className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/35 text-[11px] font-semibold text-rose-100"
            >
              Inspect in War Room
            </Link>
          </div>
          {blockingInterlocks.map((b) => (
            <div key={b.code} className="rounded-lg bg-zinc-950/60 border border-rose-500/20 px-3 py-2 space-y-0.5">
              <div className="font-mono text-[10px] font-semibold text-rose-300">{b.code}</div>
              <div className="text-zinc-200">{b.summary}</div>
              <div className="text-[11px] text-amber-200">Clears with: {b.clearsWith}</div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-zinc-300">
              <span className="font-semibold text-white">{result.bill.raBillNumber}</span> • {result.metadata.billingPeriod || result.fileName} • {result.bill.entries.length} BOQ items audited
            </div>
            <div className="text-[11px] font-mono text-zinc-400">
              SHA-256: {result.bill.certificateSha256.slice(0, 16)}…
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-zinc-950/70 border border-white/10 p-3.5">
              <div className="text-[11px] text-zinc-400">Taxable Work + Approved EI</div>
              <div className="text-sm font-semibold text-white mt-1">{inr(result.bill.summary.grossBillBeforeTaxInr)}</div>
            </div>
            <div className="rounded-2xl bg-zinc-950/70 border border-white/10 p-3.5">
              <div className="text-[11px] text-zinc-400">GST (18%) + Sec. Adv (Non-GST)</div>
              <div className="text-sm font-semibold text-white mt-1">
                {inr(result.bill.summary.gstInr)} / {inr(result.bill.summary.securedAdvanceNetInr)}
              </div>
            </div>
            <div className="rounded-2xl bg-zinc-950/70 border border-white/10 p-3.5">
              <div className="text-[11px] text-zinc-400">Total Deductions & Holds</div>
              <div className="text-sm font-semibold text-amber-300 mt-1">{inr(result.bill.summary.deductions.totalDeductionsInr)}</div>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5">
              <div className="text-[11px] text-emerald-300">Net Certified Payable (RTGS)</div>
              <div className="text-sm font-bold text-emerald-200 mt-1">{inr(result.bill.summary.netPayableRtgsInr)}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] text-zinc-300 bg-zinc-950/60 border border-white/10 rounded-2xl p-3">
            <div>Retention: <span className="font-mono text-white">{inr(result.bill.summary.deductions.securityDepositRetentionInr)}</span></div>
            <div>IT TDS + Cess: <span className="font-mono text-white">{inr(result.bill.summary.deductions.incomeTaxTdsInr + result.bill.summary.deductions.labourCessInr)}</span></div>
            <div>Mob Princ + Int: <span className="font-mono text-white">{inr(result.bill.summary.deductions.mobilizationAdvanceRecoveryInr + result.bill.summary.deductions.mobilizationInterestInr)}</span></div>
            <div>Mat Penal + WB: <span className="font-mono text-white">{inr(result.bill.summary.deductions.materialPenalRecoveryInr + result.bill.summary.deductions.weighbridgeDebitNoteInr)}</span></div>
            <div>Adhoc + Holds: <span className="font-mono text-white">{inr(result.bill.summary.deductions.adhocPaymentRecoveryInr + result.bill.summary.deductions.statutoryHoldNetInr + result.bill.summary.deductions.ncrEscrowHoldInr)}</span></div>
          </div>

          {result.bill.auditFlags.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Governance & Audit Findings ({result.bill.auditFlags.length})
              </div>
              {result.bill.auditFlags.map((flag, i) => (
                <div
                  key={`${flag.code}-${i}`}
                  className={`rounded-xl px-3.5 py-2 text-xs flex items-start gap-2 border ${
                    flag.severity === "critical"
                      ? "bg-red-500/10 border-red-500/30 text-red-200"
                      : flag.severity === "warn"
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                      : "bg-sky-500/10 border-sky-500/25 text-sky-200"
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold">{flag.code}:</strong> {flag.message}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handlePersist}
              disabled={persisting || Boolean(persistedId)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 border border-emerald-400/30 text-xs font-semibold text-emerald-200 flex items-center gap-2 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {persisting ? "Sealing to Ledger..." : persistedId ? `Sealed (${persistedId.slice(0, 12)})` : "Certify & Persist to Supabase Ledger"}
            </button>

            {persistedId && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <a
                  href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(persistedId)}&format=pdf`}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-100"
                >
                  PDF Cert
                </a>
                <a
                  href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(persistedId)}&format=xlsx`}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-100"
                >
                  Excel (.xlsx)
                </a>
                <a
                  href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(persistedId)}&format=tally-xml`}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-100"
                >
                  Tally XML
                </a>
                <a
                  href="/api/v2/project-ledger/dossier"
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 font-semibold"
                >
                  BSA-63 Dossier (.zip)
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
