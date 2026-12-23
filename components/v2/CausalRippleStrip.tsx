"use client";

import React from "react";
import Link from "next/link";
import { Activity, ArrowRight, ShieldAlert } from "lucide-react";

export interface LiveCausalEdge {
  edgeId: string;
  hop: 1 | 2 | 3 | 4;
  sourceDomain: string;
  targetDomain: string;
  severity: "CRITICAL" | "HIGH" | "ADVISORY";
  code: string;
  summary: string;
  financialImpactInr?: number;
}

const DOMAIN_LABEL: Record<string, string> = {
  FIELD_INGRESS: "Site Ingress",
  SAFETY_PHYSICS: "Safety / Physics",
  QUALITY_NCR: "Quality / NCR",
  MATERIAL_CLAUSE42: "Clause 42",
  BIM_BCF_RFI: "BCF / RFI",
  SCHEDULE_EOT: "Schedule / EOT",
  COMMERCIAL_BILLING: "RA Billing",
  DEFENSE_GATE: "Defense Gate",
  PORTFOLIO_CONTAGION: "Portfolio",
};

export function CausalRippleStrip({ edges, compact = false }: { edges?: LiveCausalEdge[]; compact?: boolean }) {
  if (!edges || edges.length === 0) return null;
  const visible = compact ? edges.slice(0, 3) : edges.slice(0, 8);
  const criticalCount = edges.filter((e) => e.severity === "CRITICAL").length;

  return (
    <section aria-label="Live 4-Hop Causal Ripple Trace" className="ql-stage-in rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
          {criticalCount > 0 ? <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" /> : <Activity className="w-4 h-4 text-amber-400 shrink-0" />}
          <span>Causal Ripple Trace</span>
          <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.07] font-mono text-[10px] text-zinc-300 tabular-nums">
            {edges.length} active edge{edges.length === 1 ? "" : "s"}
          </span>
        </div>
        {compact && (
          <Link href="/executive/war-room" className="text-[11px] font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1">
            Inspect full trace <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>
      <div className={compact ? "space-y-1.5" : "grid grid-cols-1 md:grid-cols-2 gap-2"}>
        {visible.map((edge) => {
          const badgeTone =
            edge.severity === "CRITICAL"
              ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
              : edge.severity === "HIGH"
              ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
              : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
          return (
            <div key={edge.edgeId} className="rounded-xl bg-[#18181b]/90 border border-white/[0.07] px-3 py-2.5 flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                  <span className={`px-1.5 py-0.5 rounded border text-[9px] font-semibold ${badgeTone}`}>HOP {edge.hop}</span>
                  <span className="text-zinc-300">{DOMAIN_LABEL[edge.sourceDomain] || edge.sourceDomain}</span>
                  <span>→</span>
                  <span className="text-zinc-200">{DOMAIN_LABEL[edge.targetDomain] || edge.targetDomain}</span>
                  <span className="text-zinc-500">• {edge.code}</span>
                </div>
                <p className="text-[11px] text-zinc-200 leading-snug">{edge.summary}</p>
              </div>
              {typeof edge.financialImpactInr === "number" && edge.financialImpactInr > 0 && (
                <div className="font-mono text-[11px] font-semibold text-zinc-100 shrink-0 tabular-nums">
                  ₹{edge.financialImpactInr.toLocaleString("en-IN")}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
