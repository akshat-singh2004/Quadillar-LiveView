"use client";

import React, { useEffect } from "react";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import Link from "next/link";
import { ArrowLeft, FileText, Receipt, TrendingUp } from "lucide-react";
import { XlsxRaBillImporter } from "@/components/finance/XlsxRaBillImporter";
import { TallyPrimeSyncPanel } from "@/components/finance/TallyPrimeSyncPanel";

export default function ZeroGhostRaBillsPage() {
  const { publishScreenContext } = useQuadmaxDrawer();

  useEffect(() => {
    publishScreenContext({
      moduleLabel: "RA Bills & Escrow Certification",
      summary: "Zero-Ghost CPWD GCC / IS 1200 Excel RA Bill audit & BSA-63 certification hub.",
      signals: ["CPWD GCC", "IS 1200 e-MB", "Clause 10CA/10CC"],
    });
    return () => publishScreenContext(null);
  }, [publishScreenContext]);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Zero-Ghost Commercial Billing Hub • CPWD GCC / IS 1200
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Receipt className="w-5 h-5 text-emerald-400" />
            Running Account (RA) Bills & Escrow Certification
          </h1>
          <p className="text-xs text-zinc-400">
            Audit existing Tier-1 Excel RA Bills directly or certify live IS 1200 measurements into BSA-63 hashed payment certificates.
          </p>
        </div>
        <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 shrink-0">
          <ArrowLeft className="w-3.5 h-3.5" /> Console
        </Link>
      </div>

      <XlsxRaBillImporter />

      <TallyPrimeSyncPanel />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link href="/finance/measurement-book" className="rounded-3xl bg-zinc-900/75 hover:bg-zinc-900 border border-white/10 p-5 space-y-2 transition">
          <div className="text-sm font-semibold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-400" /> Open IS 1200 e-MB & RA Bill Certifier
          </div>
          <p className="text-xs text-zinc-400">
            Measure L × B × D quantities, apply previous bill deductions, GST, Retention, Sec. 393(1) / 194C TDS, BOCW Cess, and NCR escrow withholding liens.
          </p>
        </Link>

        <Link href="/finance/price-escalation" className="rounded-3xl bg-zinc-900/75 hover:bg-zinc-900 border border-white/10 p-5 space-y-2 transition">
          <div className="text-sm font-semibold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" /> Open CPWD Clause 10CA / 10CC Escalation
          </div>
          <p className="text-xs text-zinc-400">
            Calculate WPI-indexed cement/steel Clause 10CA and 0.85-weighted Material, Labour, and POL Clause 10CC escalations before rolling into an RA Bill.
          </p>
        </Link>
      </div>
    </div>
  );
}
