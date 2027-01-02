"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import Link from "next/link";
import { ArrowLeft, FileText, Receipt, ShieldCheck, TrendingUp } from "lucide-react";
import { XlsxRaBillImporter } from "@/components/finance/XlsxRaBillImporter";
import { TallyPrimeSyncPanel } from "@/components/finance/TallyPrimeSyncPanel";

interface RaLedgerRow {
  entryType?: string;
  payload?: {
    summary?: {
      grossClaimInr?: number;
      netPayableRtgsInr?: number;
      ncrWithholdingInr?: number;
      deductionsInr?: number;
    };
    bill?: {
      summary?: {
        grossClaimInr?: number;
        netPayableRtgsInr?: number;
        ncrWithholdingInr?: number;
        deductionsInr?: number;
      };
    };
  };
}

function formatInrCompact(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "₹0";
  if (val >= 1e7) return `₹${(val / 1e7).toFixed(2)} Cr`;
  if (val >= 1e5) return `₹${(val / 1e5).toFixed(2)} L`;
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

export default function ZeroGhostRaBillsPage() {
  const { publishScreenContext } = useQuadmaxDrawer();
  const [raRows, setRaRows] = useState<RaLedgerRow[]>([]);

  useEffect(() => {
    publishScreenContext({
      moduleLabel: "RA Bills & Escrow Certification",
      summary: "Zero-Ghost CPWD GCC / IS 1200 Excel RA Bill audit & BSA-63 certification hub.",
      signals: ["CPWD GCC", "IS 1200 e-MB", "Clause 10CA/10CC"],
    });
    return () => publishScreenContext(null);
  }, [publishScreenContext]);

  useEffect(() => {
    let active = true;
    fetch("/api/v2/project-ledger", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.ok || !Array.isArray(json.entries)) return;
        const bills = (json.entries as RaLedgerRow[]).filter((e) => e.entryType === "RA_BILL");
        setRaRows(bills);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    let netTotal = 0;
    let holdTotal = 0;
    let grossTotal = 0;
    for (const row of raRows) {
      const s = row.payload?.summary || row.payload?.bill?.summary;
      if (!s) continue;
      const net = Number(s.netPayableRtgsInr || 0);
      const hold = Number(s.ncrWithholdingInr || s.deductionsInr || 0);
      const gross = Number(s.grossClaimInr || net + hold);
      netTotal += Math.max(0, net);
      holdTotal += Math.max(0, hold);
      grossTotal += Math.max(0, gross);
    }
    const denom = Math.max(1, grossTotal);
    const releasedPct = grossTotal > 0 ? Math.min(100, Math.round((netTotal / denom) * 100)) : 0;
    const heldPct = grossTotal > 0 ? Math.min(100 - releasedPct, Math.round((holdTotal / denom) * 100)) : 0;
    return { count: raRows.length, netTotal, holdTotal, grossTotal, releasedPct, heldPct };
  }, [raRows]);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-5 pb-12">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Commercial Billing Hub • CPWD GCC / IS 1200
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2.5">
              <Receipt className="w-5 h-5 text-emerald-400 shrink-0" />
              Running Account (RA) Bills & Escrow Certification
            </h1>
            <p className="text-[13px] leading-relaxed text-zinc-300 max-w-2xl">
              Audit Tier-1 Excel RA Bills, verify live IS 1200 measurements, and seal BSA-63 payment certificates with escrow holds enforced automatically.
            </p>
          </div>
          <Link
            href="/console"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-[13px] font-medium text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" /> Console
          </Link>
        </div>

        {/* Visual Certification & Escrow Progress Strip */}
        <div
          data-ra-progress-strip="true"
          className="rounded-2xl border border-zinc-800/90 bg-zinc-950/75 p-4 space-y-3"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {stats.count > 0
                  ? `${stats.count} Certified RA Bill${stats.count === 1 ? "" : "s"} in Project Ledger`
                  : "Escrow Certification Track Ready"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
              <span className="text-emerald-300">Net Release: {formatInrCompact(stats.netTotal)}</span>
              <span className="text-amber-300">Holds / Deductions: {formatInrCompact(stats.holdTotal)}</span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800/90 flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${stats.releasedPct}%` }}
              title={`Certified Net Release (${stats.releasedPct}%)`}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${stats.heldPct}%` }}
              title={`Escrow Holds & Deductions (${stats.heldPct}%)`}
            />
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-1">
            <span className="text-xs text-zinc-400 min-w-0 flex-1 truncate">
              {stats.count > 0
                ? `${stats.releasedPct}% cleared for RTGS · ${stats.heldPct}% protected under NCR/Clause 42 hold`
                : "Import an Excel RA Bill below or certify live IS 1200 measurements to populate escrow progress."}
            </span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/finance/measurement-book"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                Open IS 1200 e-MB Certifier
              </Link>
              <Link
                href="/finance/price-escalation"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition whitespace-nowrap"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Clause 10CA / 10CC Escalation
              </Link>
            </div>
          </div>
        </div>
      </div>

      <XlsxRaBillImporter />

      <div className="min-h-[260px]"><TallyPrimeSyncPanel /></div>
    </div>
  );
}
