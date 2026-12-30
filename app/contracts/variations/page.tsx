import React from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveProjectServer } from "@/lib/server/activeProject";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import { FileDiff, Plus, AlertTriangle, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

interface UnifiedVariationRow {
  id: string;
  voNumber: string;
  title: string;
  description: string;
  costImpactInr: number;
  eotDays: number;
  status: string;
  sourceTag: "FORM_11_DB" | "LEDGER_EXTRA_ITEM" | "LEDGER_BOQ_OVERRUN";
  isPendingOrBlocked: boolean;
}

export default async function VariationsPage() {
  const supabase = await createClient();
  const activeProject = await resolveActiveProjectServer();

  const projectId = activeProject.projectId || "";
  const projectName = activeProject.projectName || (projectId ? `Project ${projectId}` : "Active Governed Project");

  // 1. Load explicit Form 11 variation records from Supabase
  const { data: rawVariations } = projectId
    ? await supabase.from("contract_variations").select("*").eq("project_id", projectId)
    : { data: [] };

  const voList: UnifiedVariationRow[] = ((Array.isArray(rawVariations) ? rawVariations : []) as Array<Record<string, unknown>>).map(
    (item, idx) => {
      const status = String(item.status || "APPROVED");
      return {
        id: String(item.id || `db-vo-${idx}`),
        voNumber: String(item.vo_number || item.variation_number || `VO-${String(idx + 1).padStart(2, "0")}`),
        title: String(item.title || item.scope_description || "Scope Adjustment"),
        description: String(item.description || item.scope_description || "Contractual scope adjustment recorded."),
        costImpactInr: Number(item.cost_impact_inr || item.amount || 0),
        eotDays: Number(item.schedule_impact_days || item.time_impact_days || 0),
        status,
        sourceTag: "FORM_11_DB",
        isPendingOrBlocked: /pending|awaiting|rejected/i.test(status),
      };
    }
  );

  // 2. Ripple live Extra Items & BOQ Quantity Overruns (>100%) from the latest sealed RA_BILL in SHA-256 Project Ledger
  let latestRaBillNumber: string | null = null;
  let excludedExtraItemsInr = 0;
  let boqOverrunCount = 0;

  if (projectId) {
    try {
      const { snapshot } = await loadProjectLedgerSnapshot(projectId);
      const raEntries = snapshot.entries.filter((e) => e.entryType === "RA_BILL");
      const latestRa = raEntries.length > 0 ? (raEntries[raEntries.length - 1].payload as RaBillCascadeResult) : null;

      if (latestRa) {
        latestRaBillNumber = latestRa.raBillNumber;
        excludedExtraItemsInr = Number(latestRa.summary?.excludedExtraItemsInr || 0);

        for (const ei of latestRa.extraItems || []) {
          const isApproved = String(ei.status || "").toUpperCase() === "APPROVED";
          const amount = isApproved
            ? Number(ei.cumulativeAmountInr || ei.currentAmountInr || 0)
            : Number(ei.excludedAmountInr || ei.currentAmountInr || 0);
          voList.push({
            id: `ledger-ei-${ei.code}`,
            voNumber: ei.code || "EI",
            title: `${ei.description} (${latestRa.raBillNumber})`,
            description: isApproved
              ? `Approved Extra Item • TS Ref: ${ei.tsRef || "Sanctioned"} • Qty ${ei.cumulativeQty} ${ei.unit} @ ₹${ei.rateInr.toLocaleString("en-IN")}`
              : `Auto-Excluded from ${latestRa.raBillNumber} payable total pending Technical Sanction (${ei.tsRef || "NO TS REF"}) • Qty ${ei.currentQty} ${ei.unit}`,
            costImpactInr: amount,
            eotDays: 0,
            status: String(ei.status || "PENDING_TS"),
            sourceTag: "LEDGER_EXTRA_ITEM",
            isPendingOrBlocked: !isApproved,
          });
        }

        for (const line of latestRa.entries || []) {
          if (!line.isBoqOverrun) continue;
          boqOverrunCount += 1;
          const excessQty = Math.max(0, Number(line.netCumulativeQty || 0) - Number(line.contractQty || 0));
          const excessVal = Math.round(excessQty * Number(line.effectiveRateInr || line.rateInr || 0) * 100) / 100;
          voList.push({
            id: `ledger-overrun-${line.boqCode}`,
            voNumber: `DEV-${line.boqCode}`,
            title: `BOQ Overrun (>100%): ${line.boqCode} — ${line.description}`,
            description: `Certified ${line.netCumulativeQty} ${line.unit} vs Contract ${line.contractQty} ${line.unit} (${line.boqUtilizationPct ?? 0}% utilization on ${latestRa.raBillNumber}). Requires CPWD Cl. 12 deviation sanction.`,
            costImpactInr: excessVal,
            eotDays: 0,
            status: "DEVIATION_PENDING_TS",
            sourceTag: "LEDGER_BOQ_OVERRUN",
            isPendingOrBlocked: true,
          });
        }
      }
    } catch {
      // Non-fatal if ledger snapshot cannot be hydrated in offline/unconfigured environments
    }
  }

  const sanctionedVoBudget = voList
    .filter((v) => !v.isPendingOrBlocked)
    .reduce((sum, v) => sum + v.costImpactInr, 0);
  const totalEotDays = voList.reduce((sum, v) => sum + v.eotDays, 0);
  const pendingCount = voList.filter((v) => v.isPendingOrBlocked).length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-6 font-mono text-xs select-none space-y-6">
      <header className="border-b border-zinc-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[10px] text-cyan-400 uppercase tracking-widest font-bold">
            <FileDiff className="w-3.5 h-3.5" />
            <span>
              CONTRACT ADMINISTRATION • CPWD GCC CL. 12 / FIDIC CL. 13 • {projectId || "UNSCOPED"}
            </span>
          </div>
          <h1 className="text-xl font-bold text-white uppercase mt-0.5">
            Contract Variations & Rate Derivation Ledger (VO)
          </h1>
          <p className="text-[11px] text-zinc-400 font-sans mt-0.5">
            {projectName} • Live ripple from {latestRaBillNumber ? `sealed ${latestRaBillNumber} SHA-256 ledger` : "Form 11 register"}, extra items & BOQ deviation limits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/executive/war-room"
            className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold uppercase rounded text-xs transition flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>War Room</span>
          </Link>
          <Link
            href="/finance/ra-bills"
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase rounded text-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Certify / Inspect RA Bills</span>
          </Link>
        </div>
      </header>

      {/* 4 SUMMARY TILES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 font-mono">
        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <span className="text-[10px] text-zinc-500 uppercase block font-bold">Sanctioned VO & Extra Items</span>
          <div className="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
            ₹{sanctionedVoBudget.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[10px] text-zinc-500 block mt-0.5">Approved with Technical Sanction</span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <span className="text-[10px] text-zinc-500 uppercase block font-bold">Pending TS / Overrun Holds</span>
          <div className="text-xl font-bold text-amber-400 mt-1 tabular-nums">{pendingCount} Items</div>
          <span className="text-[10px] text-zinc-500 block mt-0.5">
            {boqOverrunCount} BOQ overrun(s) • ₹{excludedExtraItemsInr.toLocaleString("en-IN")} excluded
          </span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <span className="text-[10px] text-zinc-500 uppercase block font-bold">Sanctioned EOT Schedule</span>
          <div className="text-xl font-bold text-cyan-400 mt-1 tabular-nums">+{totalEotDays} Days</div>
          <span className="text-[10px] text-zinc-500 block mt-0.5">Authorized critical extension</span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <span className="text-[10px] text-zinc-500 uppercase block font-bold">Total Variation & Ripple Records</span>
          <div className="text-xl font-bold text-white mt-1 tabular-nums">{voList.length} Orders</div>
          <span className="text-[10px] text-zinc-500 block mt-0.5">CPWD Form 11 + Live RA Ledger</span>
        </div>
      </div>

      {/* VARIATIONS LIST OR ZERO STATE */}
      {voList.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <FileDiff className="w-10 h-10 text-zinc-500 mx-auto" />
          <h3 className="text-sm font-bold text-white uppercase">No Variation Orders or BOQ Deviations Logged</h3>
          <p className="text-zinc-500 font-sans text-xs max-w-md mx-auto">
            Scope is executing cleanly within the original tender BOQ envelope for [{projectId || "active project"}].
          </p>
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-zinc-800 flex justify-between items-center">
            <span className="font-bold text-white uppercase text-xs">
              Unified Variation Orders & Sealed RA Ripples ({voList.length})
            </span>
            <span className="text-[10px] text-zinc-500">CPWD Form 11 • SHA-256 Ledger Linked</span>
          </div>

          <div className="divide-y divide-zinc-800">
            {voList.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:bg-zinc-800/50 transition"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 font-bold text-[10px]">
                      {item.voNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        item.sourceTag === "LEDGER_BOQ_OVERRUN"
                          ? "bg-rose-950/70 border-rose-700 text-rose-300"
                          : item.sourceTag === "LEDGER_EXTRA_ITEM"
                          ? "bg-amber-950/70 border-amber-700 text-amber-300"
                          : "bg-zinc-800 border-zinc-700 text-zinc-300"
                      }`}
                    >
                      {item.sourceTag === "LEDGER_BOQ_OVERRUN"
                        ? "BOQ Overrun Ripple"
                        : item.sourceTag === "LEDGER_EXTRA_ITEM"
                        ? "RA Extra Item"
                        : "Form 11 VO"}
                    </span>
                    <span className="text-white font-bold text-sm flex items-center gap-1.5">
                      {item.isPendingOrBlocked && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      {item.title}
                    </span>
                  </div>
                  <p className="text-zinc-400 font-sans text-xs">{item.description}</p>
                </div>

                <div className="flex items-center gap-4 text-right shrink-0">
                  <div>
                    <div className={`font-bold text-sm tabular-nums ${item.isPendingOrBlocked ? "text-amber-400" : "text-emerald-400"}`}>
                      ₹{item.costImpactInr.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-zinc-500">+{item.eotDays} Days EOT</div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded border font-bold text-[10px] uppercase ${
                      item.isPendingOrBlocked
                        ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                        : "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
