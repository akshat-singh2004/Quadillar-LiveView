"use client";

import { isSandboxMode } from "@/lib/sandbox/mode";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { CommercialDefenseGateResult } from "@/lib/v2/dossierBundleEngine";
import type { ActiveLienItem, LedgerEntryMetadata } from "@/lib/v2/projectLedger";
import type { CrossProjectRippleEvent } from "@/lib/v2/portfolioRippleEngine";
import { CausalRippleStrip, type LiveCausalEdge, type LiveRippleInterventions } from "@/components/v2/CausalRippleStrip";
import { LedgerReversalModal, type ReversalQueueItem } from "@/components/v2/LedgerReversalModal";
import { useProjectLiveSync } from "@/hooks/useProjectLiveSync";
import { SignalFusionPanel } from "@/components/v2/SignalFusionPanel";

interface DefenseGateApiResponse {
  ok: boolean;
  viewerRole: string;
  dbQueryLatencyMs: number;
  defense: CommercialDefenseGateResult;
  activeLiens: ActiveLienItem[];
  recentEntries: LedgerEntryMetadata[];
  crossSiteRipples?: CrossProjectRippleEvent[];
  causalEdges?: LiveCausalEdge[];
  interventions?: LiveRippleInterventions | null;
  reversedEntryIds?: string[];
  pendingCreditAdjustmentsInr?: number;
  reversalChurnAlert?: boolean;
  pulseTopic?: string;
  portfolioContext?: {
    projectCount: number;
    totalActiveLiensInr: number;
    totalCertifiedSpendInr: number;
  } | null;
}

export default function ZeroGhostExecutiveWarRoomPage() {
  const [data, setData] = useState<DefenseGateApiResponse | null>(null);
  const [busy, setBusy] = useState<boolean>(true);
  const [reversalTarget, setReversalTarget] = useState<{ entryId: string; entryType: string; actionMode?: "REVERSE" | "REINSTATE"; targetReversalEntryId?: string } | null>(null);
  const [pendingReversals, setPendingReversals] = useState<ReversalQueueItem[]>([]);
  const [cosignMsg, setCosignMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadGate = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setBusy(true);
    setError(null);
    try {
      const [res, revRes] = await Promise.all([
        fetch("/api/v2/defense-gate", { cache: "no-store" }),
        isSandboxMode()
          ? Promise.resolve(null)
          : fetch("/api/v2/ledger-reversal", { cache: "no-store" }).catch(() => null),
      ]);
      if (revRes?.ok) {
        const rj = await revRes.json().catch(() => ({}));
        setPendingReversals(Array.isArray(rj.pendingRequests) ? rj.pendingRequests : []);
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setError(json.error || `Could not load Commercial Defense Gate (HTTP ${res.status})`);
      } else {
        setData(json as DefenseGateApiResponse);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadGate();
  }, [loadGate]);

  const liveSync = useProjectLiveSync(data?.pulseTopic, () => loadGate({ silent: true }));

  const def = data?.defense;

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Executive Commercial Defense War Room • Live Supabase SHA-256 Ledger
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            5-Vector Disbursement Defense & Arbitration Command
          </h1>
          <p className="text-xs text-zinc-400">
            Real-time disbursement score backed by canonical SHA-256 chain verification, active Clause 42 / WhatsApp / Offline NCR liens, and one-click BSA-63 dossier export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/v2/project-ledger/dossier"
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Download BSA-63 Dossier (.zip)
          </a>
          <button
            type="button"
            onClick={() => void loadGate()}
            disabled={busy}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh
          </button>
          <Link href="/console" className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {def && (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className={`rounded-2xl bg-zinc-900/80 border p-4 ${def.rtgsReleaseBlocked ? "border-rose-500/40" : "border-emerald-500/30"}`}>
              <div className="text-[10px] text-zinc-400 uppercase">Defense Score</div>
              <div className={`text-2xl font-semibold mt-1 ${def.rtgsReleaseBlocked ? "text-rose-400" : "text-emerald-400"}`}>
                {def.defenseScore} / {def.maxScore}
              </div>
              <div className={`text-[10px] font-mono mt-1 ${def.rtgsReleaseBlocked ? "text-rose-300" : "text-zinc-400"}`}>
                {def.effectiveReleaseDecision || def.releaseDecision}
              </div>
            </div>
            <div className="rounded-2xl bg-zinc-900/80 border border-rose-500/25 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">Active Escrow Liens</div>
              <div className="text-2xl font-semibold text-rose-400 mt-1">
                ₹{def.totalActiveLienInr.toLocaleString("en-IN")}
              </div>
              <div className="text-[10px] text-zinc-400 mt-1">{def.activeLienCount} active hold(s)</div>
            </div>
            <div className="rounded-2xl bg-zinc-900/80 border border-white/10 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">SHA-256 Chain Status</div>
              <div className={`text-lg font-semibold mt-1 ${def.chainValid ? "text-emerald-300" : "text-rose-400"}`}>
                {def.chainValid ? "100% VERIFIED" : "INTEGRITY BREAK"}
              </div>
              <div className="text-[10px] font-mono text-zinc-500 truncate mt-1">{def.headSha256.slice(0, 18)}…</div>
            </div>
            <div className="rounded-2xl bg-zinc-900/80 border border-white/10 p-4">
              <div className="text-[10px] text-zinc-400 uppercase">Persisted Ledger Entries</div>
              <div className="text-2xl font-semibold text-white mt-1">{def.entryCount}</div>
              <div className="text-[10px] text-zinc-400 mt-1">
                {def.raBillCount} RA Bill(s) • {def.offlineCaptureCount} Field Capture(s)
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 font-mono text-[10px] text-zinc-400">
            <span className={`inline-block w-2 h-2 rounded-full ${liveSync.status === "LIVE" ? "bg-emerald-400" : liveSync.status === "CONNECTING" ? "bg-amber-400" : "bg-zinc-600"}`} />
            <span>
              {liveSync.status === "LIVE"
                ? `Live Push Active${liveSync.pulseCount > 0 ? ` • ${liveSync.pulseCount} sync(s)` : ""}`
                : liveSync.status === "CONNECTING"
                ? "Connecting Live Push…"
                : "Manual Sync Mode"}
            </span>
          </div>
          <div className="min-h-[148px]"><CausalRippleStrip edges={data?.causalEdges} interventions={data?.interventions} autoFetch refreshKey={liveSync.pulseCount} /></div>
          <div className="min-h-[120px]"><SignalFusionPanel refreshKey={liveSync.pulseCount} onResolved={() => loadGate({ silent: true })} /></div>

          {(data?.reversalChurnAlert || (data?.pendingCreditAdjustmentsInr || 0) > 0 || pendingReversals.length > 0) && (
            <section className="ql-stage-in rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-zinc-100">Compensating Reversal & Maker-Checker Queue</span>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                  {(data?.pendingCreditAdjustmentsInr || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 tabular-nums">
                      Prior-Bill Credit Carry-Forward: +₹{(data?.pendingCreditAdjustmentsInr || 0).toLocaleString("en-IN")}
                    </span>
                  )}
                  {data?.reversalChurnAlert && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200">
                      REVERSAL_CHURN_ALERT (≥3 in 7d)
                    </span>
                  )}
                </div>
              </div>
              {cosignMsg && <p className="text-[11px] text-amber-200">{cosignMsg}</p>}
              {pendingReversals.map((req) => (
                <div key={req.requestId} className="rounded-xl bg-[#18181b] border border-white/[0.07] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[10px] text-zinc-400">
                      {req.requestId} • Target {req.targetEntryId} • {req.reasonCode} • By {req.requester.role} ({req.verifiedApprovers.length} co-sign)
                    </div>
                    <div className="text-zinc-200">{req.justification}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setCosignMsg(null);
                      const r = await fetch("/api/v2/ledger-reversal", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ mode: "COSIGN", requestId: req.requestId }),
                      });
                      const j = await r.json().catch(() => ({}));
                      setCosignMsg(r.ok ? (j.status === "COMMITTED" ? `Committed ${j.entry?.entryId} — reverse ripple applied.` : "Signed — awaiting second Dual-Sign approver.") : (j.error || "Co-sign blocked by policy."));
                      if (r.ok) void loadGate();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold shrink-0 cursor-pointer"
                  >
                    Co-Sign & Execute
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* 5 Commercial Defense Vectors */}
          <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
            <h2 className="text-sm font-semibold text-white">5-Vector Commercial Defense Breakdown</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {def.vectors.map((v) => (
                <div key={v.vector} className="rounded-2xl bg-black/40 border border-white/10 p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono text-zinc-400">{v.vector}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        v.status === "PASS"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : v.status === "HOLD_DEDUCTION"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {v.pointsEarned}/{v.maxPoints}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">{v.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Commercial Drift, BOQ Overruns & Unsanctioned Extra Items */}
          {((def.boqOverrunCount || 0) > 0 || (def.excludedExtraItemsInr || 0) > 0 || (def.auditFlags?.length || 0) > 0) && (
            <section className="rounded-3xl bg-amber-500/10 border border-amber-500/30 p-4 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  Commercial Drift & Variation Ripples ({def.boqOverrunCount || 0} BOQ Overrun(s) • ₹{(def.excludedExtraItemsInr || 0).toLocaleString("en-IN")} Unsanctioned Extra Items)
                </h2>
                <Link
                  href="/contracts/variations"
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-[11px] font-semibold text-amber-100"
                >
                  Open Variations & Rate Derivation Ledger →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {(def.auditFlags || []).slice(0, 8).map((flag, idx) => (
                  <div key={`${flag.code}-${idx}`} className="rounded-2xl bg-black/40 border border-amber-500/20 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-amber-300">{flag.code}</span>
                      <span className="text-[10px] uppercase font-semibold text-zinc-400">{flag.severity}</span>
                    </div>
                    <p className="text-[11px] text-zinc-200">{flag.message}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Multi-Project Cross-Site Contagion & Portfolio Ripple */}
          {((data?.crossSiteRipples?.length || 0) > 0 || (data?.portfolioContext && data.portfolioContext.projectCount > 1)) && (
            <section className="rounded-3xl bg-zinc-900/75 border border-cyan-500/25 p-4 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  Multi-Project Cross-Site Contagion & Portfolio Ripple ({data?.portfolioContext?.projectCount || 1} Active Site(s))
                </h2>
                {data?.portfolioContext && (
                  <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    Portfolio Certified: ₹{data.portfolioContext.totalCertifiedSpendInr.toLocaleString("en-IN")} • Liens: ₹{data.portfolioContext.totalActiveLiensInr.toLocaleString("en-IN")}
                  </div>
                )}
              </div>
              {(data?.crossSiteRipples?.length || 0) === 0 ? (
                <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Zero cross-site contractor contagion or shared-actor integrity alerts across portfolio.
                </p>
              ) : (
                <div className="space-y-2">
                  {data?.crossSiteRipples?.map((r) => (
                    <div
                      key={r.rippleId}
                      className={`rounded-2xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 border ${
                        r.severity === "CRITICAL"
                          ? "bg-rose-500/15 border-rose-500/40"
                          : r.severity === "HIGH"
                          ? "bg-amber-500/10 border-amber-500/30"
                          : "bg-cyan-500/10 border-cyan-500/25"
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="font-mono text-[10px] text-zinc-300">
                          {r.code} • {r.sharedActorRole}: {r.sharedActorName} ({r.sourceProjectName} → {r.targetProjectName})
                        </div>
                        <div className="text-zinc-100">{r.summary}</div>
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-white shrink-0 tabular-nums">
                        {r.exposureInr > 0 ? `₹${r.exposureInr.toLocaleString("en-IN")}` : r.severity}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Active Liens + Recent Ledger Entries */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-400" /> Active Withholding Liens ({data?.activeLiens.length || 0})
              </h2>
              {(data?.activeLiens.length || 0) === 0 ? (
                <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Zero active Clause 42, WhatsApp, or Offline NCR withholding liens.
                </p>
              ) : (
                <div className="space-y-2">
                  {data?.activeLiens.map((l) => (
                    <div key={l.holdId} className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] text-rose-300">{l.holdId} • {l.source}</div>
                        <div className="text-zinc-200">{l.reason}</div>
                      </div>
                      <div className="font-semibold text-rose-400 tabular-nums shrink-0">
                        ₹{l.amountInr.toLocaleString("en-IN")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-3">
              <h2 className="text-sm font-semibold text-white">Recent SHA-256 Chained Ledger Entries</h2>
              {(data?.recentEntries.length || 0) === 0 ? (
                <p className="text-xs text-zinc-500">No ledger entries recorded yet for this project.</p>
              ) : (
                <div className="space-y-2">
                  {data?.recentEntries.map((e) => (
                    <div key={e.entryId} className="rounded-2xl bg-black/40 border border-white/10 p-3 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-white truncate">
                          #{e.seq} {e.entryType} • {e.entryId}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 truncate">
                          SHA-256: {e.chainSha256.slice(0, 22)}… ({e.recordedByRole})
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-zinc-400">{e.recordedAt.slice(0, 10)}</span>
                        {(data?.reversedEntryIds || []).includes(e.entryId) ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 font-mono text-[10px] text-amber-300">REVERSED</span>
                            {(() => {
                              const revRow = data?.recentEntries.find((r) => r.entryType === "REVERSAL_ENTRY" && (r.payload as { targetEntryId?: string })?.targetEntryId === e.entryId);
                              return revRow ? (
                                <button
                                  type="button"
                                  onClick={() => setReversalTarget({ entryId: e.entryId, entryType: e.entryType, actionMode: "REINSTATE", targetReversalEntryId: revRow.entryId })}
                                  className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[10px] text-cyan-200 cursor-pointer"
                                >
                                  Reinstate
                                </button>
                              ) : null;
                            })()}
                          </div>
                        ) : e.entryType !== "RA_BILL" && e.entryType !== "REVERSAL_ENTRY" && e.entryType !== "REINSTATE_ENTRY" ? (
                          <button
                            type="button"
                            onClick={() => setReversalTarget({ entryId: e.entryId, entryType: e.entryType })}
                            className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10px] text-zinc-200 cursor-pointer"
                          >
                            Reverse
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
      {reversalTarget && (
        <LedgerReversalModal
          targetEntryId={reversalTarget.entryId}
          targetEntryType={reversalTarget.entryType}
          actionMode={reversalTarget.actionMode || "REVERSE"}
          targetReversalEntryId={reversalTarget.targetReversalEntryId}
          onClose={() => setReversalTarget(null)}
          onSubmitted={() => {
            setReversalTarget(null);
            void loadGate();
          }}
        />
      )}
    </div>
  );
}
