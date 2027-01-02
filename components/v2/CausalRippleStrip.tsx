"use client";

import React, { useEffect, useState } from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import Link from "next/link";
import { Activity, ArrowRight, CheckCircle2, Lock, RotateCcw, ShieldAlert } from "lucide-react";

export interface LiveCausalEdge {
  edgeId: string;
  hop: 1 | 2 | 3 | 4;
  sourceDomain: string;
  targetDomain: string;
  severity: "CRITICAL" | "HIGH" | "ADVISORY";
  code: string;
  summary: string;
  financialImpactInr?: number;
  scheduleImpactDays?: number;
}

export interface LiveRippleInterventions {
  craneAndHeightPtwLocked: boolean;
  craneLockoutCauses?: string[];
  strippingPtwLocked: boolean;
  strippingLockoutCauses?: string[];
  maturityHoldCount?: number;
  excavationPtwLocked?: boolean;
  excavationLockoutCauses?: string[];
  geotechHoldCount?: number;
  deduplicatedFieldEvents?: number;
  unresolvedFusionConflicts?: number;
  reverseRippleEdgesCount?: number;
  effectiveReleaseDecision?: string;
  rtgsReleaseBlocked?: boolean;
  commercialBlockingInterlocksCount?: number;
  hopsExecuted?: number;
  cascadeSha256?: string;
}

type SandboxScenarioKey =
  | "MULTI_CAUSE_CYCLONE"
  | "DAY2_SHORT_POUR_THEFT"
  | "SEOR_CERT_REVERSAL"
  | "GEOTECH_BEARING_HOLD"
  | "POST_REMEDIATION_CLEAR";

const SANDBOX_SCENARIOS: Array<{ id: SandboxScenarioKey; label: string }> = [
  { id: "MULTI_CAUSE_CYCLONE", label: "Cyclone + Maturity" },
  { id: "DAY2_SHORT_POUR_THEFT", label: "Day-2 Short Pour" },
  { id: "SEOR_CERT_REVERSAL", label: "SEOR Cert Reversal" },
  { id: "GEOTECH_BEARING_HOLD", label: "Geotech SBC Hold" },
  { id: "POST_REMEDIATION_CLEAR", label: "All Clear" },
];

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

function formatCauseCode(code: string): string {
  return String(code || "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function CausalRippleStrip({
  edges,
  interventions,
  compact = false,
  autoFetch = false,
  refreshKey = 0,
}: {
  edges?: LiveCausalEdge[];
  interventions?: LiveRippleInterventions | null;
  compact?: boolean;
  autoFetch?: boolean;
  refreshKey?: number;
}) {
  const [liveEdges, setLiveEdges] = useState<LiveCausalEdge[] | null>(null);
  const [liveInterventions, setLiveInterventions] = useState<LiveRippleInterventions | null>(null);
  const [isSandboxTrace, setIsSandboxTrace] = useState(() => isSandboxMode());
  const [activeScenario, setActiveScenario] = useState<SandboxScenarioKey>("MULTI_CAUSE_CYCLONE");
  const [userPickedScenario, setUserPickedScenario] = useState(false);

  useEffect(() => {
    if (!autoFetch) return;
    let active = true;
    const url = userPickedScenario
      ? `/api/v2/ripple-cascade?scenario=${encodeURIComponent(activeScenario)}`
      : "/api/v2/ripple-cascade";
    fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!active || !payload?.ok || !payload.cascade) return;
        const c = payload.cascade;
        setIsSandboxTrace(Boolean(payload.sandbox));
        if (typeof payload.scenario === "string") {
          setActiveScenario(payload.scenario as SandboxScenarioKey);
        }
        if (Array.isArray(c.edges)) setLiveEdges(c.edges as LiveCausalEdge[]);
        if (c.autoInterventions) {
          setLiveInterventions({
            craneAndHeightPtwLocked: Boolean(c.autoInterventions.craneAndHeightPtwLocked),
            craneLockoutCauses: Array.isArray(c.autoInterventions.craneLockoutCauses)
              ? c.autoInterventions.craneLockoutCauses
              : [],
            strippingPtwLocked: Boolean(c.autoInterventions.strippingPtwLocked),
            strippingLockoutCauses: Array.isArray(c.autoInterventions.strippingLockoutCauses)
              ? c.autoInterventions.strippingLockoutCauses
              : [],
            maturityHoldCount: Number(c.autoInterventions.maturityHoldCount || 0),
            excavationPtwLocked: Boolean(c.autoInterventions.excavationPtwLocked),
            excavationLockoutCauses: Array.isArray(c.autoInterventions.excavationLockoutCauses)
              ? c.autoInterventions.excavationLockoutCauses
              : [],
            geotechHoldCount: Number(c.autoInterventions.geotechHoldCount || 0),
            deduplicatedFieldEvents: Number(c.autoInterventions.deduplicatedFieldEvents || 0),
            unresolvedFusionConflicts: Number(c.autoInterventions.unresolvedFusionConflicts || 0),
            reverseRippleEdgesCount: Number(c.autoInterventions.reverseRippleEdgesCount || 0),
            effectiveReleaseDecision: typeof c.autoInterventions.effectiveReleaseDecision === "string"
              ? c.autoInterventions.effectiveReleaseDecision
              : undefined,
            rtgsReleaseBlocked: Boolean(c.autoInterventions.rtgsReleaseBlocked),
            commercialBlockingInterlocksCount: Array.isArray(c.autoInterventions.commercialBlockingInterlocks)
              ? c.autoInterventions.commercialBlockingInterlocks.length
              : 0,
            hopsExecuted: Number(c.hopsExecuted || 0),
            cascadeSha256: typeof c.cascadeSha256 === "string" ? c.cascadeSha256 : undefined,
          });
        }
      })
      .catch(() => {
        // Silent fail-open for unauthorized or offline preview states
      });
    return () => {
      active = false;
    };
  }, [autoFetch, refreshKey, activeScenario, userPickedScenario]);

  const effectiveEdges =
    userPickedScenario && liveEdges !== null
      ? liveEdges
      : edges && edges.length > 0
      ? edges
      : liveEdges && liveEdges.length > 0
      ? liveEdges
      : [];
  const effectiveInterventions =
    userPickedScenario && liveInterventions !== null
      ? liveInterventions
      : interventions ?? liveInterventions;

  const craneCauses = effectiveInterventions?.craneLockoutCauses || [];
  const strippingCauses = effectiveInterventions?.strippingLockoutCauses || [];
  const excavationCauses = effectiveInterventions?.excavationLockoutCauses || [];
  const hasLockoutBanner =
    Boolean(effectiveInterventions?.craneAndHeightPtwLocked) ||
    Boolean(effectiveInterventions?.strippingPtwLocked) ||
    Boolean(effectiveInterventions?.excavationPtwLocked) ||
    Number(effectiveInterventions?.unresolvedFusionConflicts || 0) > 0 ||
    Number(effectiveInterventions?.reverseRippleEdgesCount || 0) > 0 ||
    Boolean(effectiveInterventions?.rtgsReleaseBlocked);

  if (effectiveEdges.length === 0 && !hasLockoutBanner && !isSandboxTrace) return null;

  const visible = compact ? effectiveEdges.slice(0, 3) : effectiveEdges.slice(0, 8);
  const criticalCount = effectiveEdges.filter((e) => e.severity === "CRITICAL").length;
  const hopCounts = [1, 2, 3, 4].map((h) => ({
    hop: h,
    count: effectiveEdges.filter((e) => e.hop === h).length,
  }));

  return (
    <section
      aria-label="Live 4-Hop Causal Ripple Trace"
      className="ql-stage-in rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-100">
          {criticalCount > 0 || hasLockoutBanner ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>Causal Ripple Trace</span>
          <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.07] font-mono text-[10px] text-zinc-300 tabular-nums">
            {effectiveEdges.length} active edge{effectiveEdges.length === 1 ? "" : "s"}
          </span>
          <div className="hidden sm:flex items-center gap-1">
            {hopCounts.map((item) => (
              <span
                key={item.hop}
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums border ${
                  item.count > 0
                    ? "bg-white/[0.06] text-zinc-200 border-white/[0.12]"
                    : "bg-transparent text-zinc-500 border-white/[0.05]"
                }`}
              >
                H{item.hop}:{item.count}
              </span>
            ))}
          </div>
        </div>
        {compact && (
          <Link
            href="/executive/war-room"
            className="text-[11px] font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1"
          >
            Inspect full trace <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {isSandboxTrace && !compact && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mr-1">
            Sandbox Shock:
          </span>
          {SANDBOX_SCENARIOS.map((sc) => {
            const active = activeScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setUserPickedScenario(true);
                  setActiveScenario(sc.id);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-zinc-950 border-white font-semibold"
                    : "bg-white/[0.03] text-zinc-300 border-white/[0.08] hover:bg-white/[0.08]"
                }`}
              >
                {sc.label}
              </button>
            );
          })}
        </div>
      )}

      {hasLockoutBanner && effectiveInterventions && (
        <div className="flex flex-wrap items-center gap-2">
          {effectiveInterventions.rtgsReleaseBlocked && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-500/45 text-[10px] font-mono font-semibold text-rose-100">
              <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" />
              <span>
                RTGS Payout Frozen ({effectiveInterventions.commercialBlockingInterlocksCount || 1} interlock
                {effectiveInterventions.commercialBlockingInterlocksCount === 1 ? "" : "s"})
              </span>
            </span>
          )}
          {effectiveInterventions.craneAndHeightPtwLocked && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono text-rose-200">
              <Lock className="w-3 h-3 text-rose-400 shrink-0" />
              <span>
                Crane PTW Locked ({craneCauses.length || 1} cause{craneCauses.length === 1 ? "" : "s"}
                {craneCauses.length > 0 ? `: ${craneCauses.map(formatCauseCode).join(" + ")}` : ""})
              </span>
            </span>
          )}
          {effectiveInterventions.strippingPtwLocked && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono text-rose-200">
              <Lock className="w-3 h-3 text-rose-400 shrink-0" />
              <span>
                Stripping PTW Locked ({strippingCauses.length || 1} cause{strippingCauses.length === 1 ? "" : "s"}
                {strippingCauses.length > 0 ? `: ${strippingCauses.map(formatCauseCode).join(" + ")}` : ""})
              </span>
            </span>
          )}
          {effectiveInterventions.excavationPtwLocked && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono text-rose-200">
              <Lock className="w-3 h-3 text-rose-400 shrink-0" />
              <span>
                Excavation / Footing PTW Locked ({excavationCauses.length || 1} cause{excavationCauses.length === 1 ? "" : "s"}
                {excavationCauses.length > 0 ? `: ${excavationCauses.map(formatCauseCode).join(" + ")}` : ""})
              </span>
            </span>
          )}
          {Number(effectiveInterventions.reverseRippleEdgesCount || 0) > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/15 border border-violet-500/30 text-[10px] font-mono text-violet-200 tabular-nums">
              <RotateCcw className="w-3 h-3 text-violet-300 shrink-0" />
              <span>
                {effectiveInterventions.reverseRippleEdgesCount} Reverse-Ripple
                {effectiveInterventions.reverseRippleEdgesCount === 1 ? "" : "s"}
              </span>
            </span>
          )}
          {Number(effectiveInterventions.unresolvedFusionConflicts || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[10px] font-mono text-amber-200 tabular-nums">
              {effectiveInterventions.unresolvedFusionConflicts} Signal Fusion conflict
              {effectiveInterventions.unresolvedFusionConflicts === 1 ? "" : "s"}
            </span>
          )}
          {Number(effectiveInterventions.deduplicatedFieldEvents || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono text-zinc-300 tabular-nums">
              {effectiveInterventions.deduplicatedFieldEvents} replay deduped
            </span>
          )}
        </div>
      )}

      {visible.length === 0 && isSandboxTrace && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-[11px] font-mono text-emerald-200 flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Zero active causal locks — IS 875 wind nominal, ASTM C1074 maturity & IS 6403 geotech SBC cleared, SEOR+NABL certified.</span>
        </div>
      )}

      {visible.length > 0 && (
        <div className={compact ? "space-y-1.5" : "grid grid-cols-1 md:grid-cols-2 gap-2"}>
          {visible.map((edge) => {
            const badgeTone =
              edge.severity === "CRITICAL"
                ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                : edge.severity === "HIGH"
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
            return (
              <div
                key={edge.edgeId}
                className="rounded-xl bg-[#18181b]/90 border border-white/[0.07] px-3 py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badgeTone}`}>
                      HOP {edge.hop}
                    </span>
                    <span className="text-zinc-300">
                      {DOMAIN_LABEL[edge.sourceDomain] || edge.sourceDomain}
                    </span>
                    <span>→</span>
                    <span className="text-zinc-200">
                      {DOMAIN_LABEL[edge.targetDomain] || edge.targetDomain}
                    </span>
                    <span className="text-zinc-500">• {edge.code}</span>
                  </div>
                  <p className="text-[11px] text-zinc-200 leading-snug">{edge.summary}</p>
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0 font-mono text-[11px] font-semibold tabular-nums">
                  {typeof edge.financialImpactInr === "number" && edge.financialImpactInr > 0 && (
                    <span className="text-zinc-100">
                      ₹{edge.financialImpactInr.toLocaleString("en-IN")}
                    </span>
                  )}
                  {typeof edge.scheduleImpactDays === "number" && edge.scheduleImpactDays > 0 && (
                    <span className="text-amber-300 text-[10px]">+{edge.scheduleImpactDays}d</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
