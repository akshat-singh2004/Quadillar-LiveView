"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import type {
  SelectiveReplanResult,
  SingleDiscrepancyQuestion,
  ZoneConfidenceTier,
  ZoneFusionAssessment,
} from "@/lib/v2/signalFusionEngine";

interface SandboxProbeResult {
  probeType: string;
  label: string;
  category: string;
  deviceId: string;
  httpStatus: number;
  interlockTripped: boolean;
  coldPathEscalated: boolean;
  routingTarget: string;
  summary: string;
  probeDigestSha256: string;
}

const SANDBOX_QUICK_PROBES = [
  { probeType: "HOIST_NOMINAL_TRIPS", label: "Hoist Nominal (14 Trips)", severity: "NOMINAL" as const },
  { probeType: "HOIST_OVERLOAD_LOCKOUT", label: "Hoist Overload (2,100 kg)", severity: "CRITICAL" as const },
  { probeType: "POWER_CLAMP_OVERLOAD", label: "Mixer Clamp Overload (82A)", severity: "CRITICAL" as const },
  { probeType: "CRANE_GUST_22MS", label: "Crane Cyclone Gust (22.5 m/s)", severity: "CRITICAL" as const },
  { probeType: "CURING_THERMAL_SPIKE_74C", label: "Curing Thermal Spike (74.5°C)", severity: "CRITICAL" as const },
  { probeType: "GEOTECH_BEARING_FAILURE", label: "IS 6403 Geotech SBC Fail", severity: "CRITICAL" as const },
];

interface SignalFusionResponse {
  ok: boolean;
  sandbox?: boolean;
  projectId?: string;
  signalCount?: number;
  evaluatedAtIso?: string;
  zones?: ZoneFusionAssessment[];
  openQuestions?: SingleDiscrepancyQuestion[];
  replan?: SelectiveReplanResult | null;
  fusionDigestSha256?: string;
  error?: string;
}

const TIER_STYLES: Record<
  ZoneConfidenceTier,
  { label: string; badgeClass: string; barClass: string }
> = {
  ENGINEER_CERTIFIED: {
    label: "Engineer Certified",
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    barClass: "bg-emerald-400",
  },
  CORROBORATED: {
    label: "Corroborated (Payment Locked)",
    badgeClass: "border-sky-500/35 bg-sky-500/10 text-sky-300",
    barClass: "bg-sky-400",
  },
  ACTIVITY_SENSED: {
    label: "Activity Sensed Only",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    barClass: "bg-amber-400",
  },
  CONFLICT_PENDING_QUESTION: {
    label: "Conflict • Awaiting Answer",
    badgeClass: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    barClass: "bg-rose-400",
  },
  NO_SIGNAL: {
    label: "No Signal",
    badgeClass: "border-zinc-700 bg-zinc-900 text-zinc-400",
    barClass: "bg-zinc-600",
  },
};

export function SignalFusionPanel({
  refreshKey = 0,
  onResolved,
}: {
  refreshKey?: number;
  onResolved?: () => void | Promise<void>;
}) {
  const [data, setData] = useState<SignalFusionResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeQId, setActiveQId] = useState<string | null>(null);
  const [sandboxResolvedIds, setSandboxResolvedIds] = useState<string[]>([]);
  const [probeBusy, setProbeBusy] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<SandboxProbeResult | null>(null);
  const [answerText, setAnswerText] = useState<string>("");
  const [evidenceRef, setEvidenceRef] = useState<string>("");
  const [nablRef, setNablRef] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadFusion = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/signal-fusion", { cache: "no-store" });
      if (res.status === 401) {
        setData(null);
        return;
      }
      const json = (await res.json()) as SignalFusionResponse;
      if (!res.ok || !json.ok) {
        setError(json.error || "Unable to load choke-point signal fusion.");
        return;
      }
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error loading signal fusion.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFusion({ silent: refreshKey > 0 });
  }, [loadFusion, refreshKey]);

  const submitAnswer = async (q: SingleDiscrepancyQuestion) => {
    if (!answerText.trim()) return;
    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await fetch("/api/v2/signal-fusion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESOLVE_QUESTION",
          questionId: q.questionId,
          zoneRef: q.zoneRef,
          answer: answerText.trim(),
          evidenceRef: evidenceRef.trim() || "SITE_ENGINEER_ATTESTATION",
          ...(nablRef.trim() ? { nablCubeRef: nablRef.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setSubmitFeedback({
          type: "err",
          text: json.error || "Failed to seal resolution into ledger.",
        });
        return;
      }
      if (json.sandbox) {
        setSandboxResolvedIds((prev) => (prev.includes(q.questionId) ? prev : [...prev, q.questionId]));
      }
      setSubmitFeedback({
        type: "ok",
        text: `Sealed ${q.questionId} to SHA-256 ledger (${json.entry?.entryId || "committed"}).`,
      });
      setActiveQId(null);
      setAnswerText("");
      setEvidenceRef("");
      setNablRef("");
      await loadFusion({ silent: true });
      if (onResolved) await onResolved();
    } catch (e) {
      setSubmitFeedback({
        type: "err",
        text: e instanceof Error ? e.message : "Network error sealing resolution.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const fireSandboxProbe = async (probeType: string) => {
    setProbeBusy(probeType);
    try {
      const res = await fetch("/api/v2/signal-fusion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SIMULATE_PROBE", probeType }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        setProbeResult(json as SandboxProbeResult);
      }
    } finally {
      setProbeBusy(null);
    }
  };

  const zones = data?.zones || [];
  const openQuestions = (data?.openQuestions || []).filter((q) => !sandboxResolvedIds.includes(q.questionId));
  const affected = data?.replan?.affectedSubcontracts || [];

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-zinc-950/80 p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span>Choke-Point Signal Fusion & Discrepancy Router</span>
          </div>
          <p className="text-xs text-zinc-400">
            Activity sensed via hoist, power clamp, PLC, or voice never unlocks structural payments without SEOR & NABL certification.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300">
            {data?.signalCount ?? 0} signals
          </span>
          <span
            className={`rounded-md border px-2.5 py-1 ${
              openQuestions.length > 0
                ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                : "border-zinc-800 bg-zinc-900 text-zinc-400"
            }`}
          >
            {openQuestions.length} open question{openQuestions.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={() => void loadFusion()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300 hover:border-zinc-600 hover:text-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {submitFeedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
            submitFeedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          {submitFeedback.type === "ok" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{submitFeedback.text}</span>
        </div>
      )}

      {/* 0. Sandbox Choke-Point Hardware Probe Deck (Rendered Strictly in Sandbox Demo) */}
      {data?.sandbox && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
              Sandbox Choke-Point Hardware Probes (Hot-Path vs. Cold-Path Interlocks)
            </span>
            <span className="text-[10px] font-mono text-zinc-500">
              Evaluates live evaluateHardwareBridge() • Zero prod DB writes
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SANDBOX_QUICK_PROBES.map((p) => (
              <button
                key={p.probeType}
                type="button"
                disabled={probeBusy !== null}
                onClick={() => void fireSandboxProbe(p.probeType)}
                className={
                  "rounded-lg border px-3 py-1.5 text-[11px] font-mono transition cursor-pointer disabled:opacity-50 " +
                  (p.severity === "CRITICAL"
                    ? "border-rose-500/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                    : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20")
                }
              >
                {probeBusy === p.probeType ? "Firing…" : p.label}
              </button>
            ))}
          </div>
          {probeResult && (
            <div
              className={
                "rounded-lg border px-3 py-2.5 text-xs space-y-1 " +
                (probeResult.interlockTripped
                  ? "border-rose-500/35 bg-rose-500/10 text-rose-100"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-100")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                <span>
                  HTTP {probeResult.httpStatus} • {probeResult.category} • {probeResult.deviceId}
                </span>
                <span>
                  {probeResult.coldPathEscalated
                    ? "COLD-PATH LEDGER INTERLOCK ESCALATED"
                    : "HOT-PATH TELEMETRY ONLY (ZERO LEDGER BLOAT)"}
                </span>
              </div>
              <div className="text-xs leading-snug">{probeResult.summary}</div>
              <div className="font-mono text-[10px] text-zinc-400">
                Target: {probeResult.routingTarget} • SHA-256: {probeResult.probeDigestSha256.slice(0, 16)}…
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1. Single-Question Discrepancy Inbox */}
      {openQuestions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-rose-300">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Single-Question Discrepancy Inbox (1 Conflict → 1 Named Role)</span>
          </div>

          <div className="space-y-2.5">
            {openQuestions.map((q) => {
              const isOpen = activeQId === q.questionId;
              return (
                <div
                  key={q.questionId}
                  className="rounded-xl border border-rose-500/30 bg-zinc-900/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300 border border-rose-500/30">
                          {q.zoneRef}
                        </span>
                        <span className="text-zinc-400">{q.discrepancyCode}</span>
                        <span className="text-rose-300">Δ {q.variancePct}%</span>
                      </div>
                      <p className="text-xs sm:text-sm text-zinc-100 leading-relaxed">
                        {q.question}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[10px] text-zinc-400 shrink-0">
                      <div className="text-zinc-200 font-semibold">{q.targetPersonName}</div>
                      <div>{q.targetRole}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-1.5 text-zinc-300">
                      <span className="text-zinc-500 mr-1.5">Sensor:</span>
                      {q.sensorValue}
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-1.5 text-zinc-300">
                      <span className="text-zinc-500 mr-1.5">Human DPR:</span>
                      {q.humanValue}
                    </div>
                  </div>

                  {!isOpen ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-zinc-500">
                        Expected proof: {q.expectedEvidence}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveQId(q.questionId);
                          setSubmitFeedback(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition cursor-pointer"
                      >
                        Answer & Seal to Ledger
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5 border-t border-zinc-800 pt-3">
                      <textarea
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        rows={2}
                        placeholder="State verified explanation or corrected measurement..."
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={evidenceRef}
                          onChange={(e) => setEvidenceRef(e.target.value)}
                          placeholder="Challan / Photo / Slip Ref (optional)"
                          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={nablRef}
                          onChange={(e) => setNablRef(e.target.value)}
                          placeholder="NABL Cube Ref (required for structural SEOR)"
                          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveQId(null)}
                          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting || !answerText.trim()}
                          onClick={() => void submitAnswer(q)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition cursor-pointer disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          {submitting ? "Sealing…" : "Commit Resolution"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Tiered Zone Confidence Grid */}
      {zones.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 px-4 py-6 text-center space-y-1.5">
          <div className="text-xs font-medium text-zinc-300">
            No choke-point or field signals fused for this project yet.
          </div>
          <p className="text-[11px] text-zinc-500 max-w-lg mx-auto">
            Ingest hoist, power clamp, weighbridge, or batching PLC ticks via{" "}
            <span className="font-mono text-zinc-400">/api/telemetry/ingress</span> or log a field voice/DPR update to populate live zone confidence and discrepancy questions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {zones.map((z) => {
            const style = TIER_STYLES[z.tier] || TIER_STYLES.NO_SIGNAL;
            return (
              <div
                key={z.zoneRef}
                className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-zinc-100 truncate">
                      {z.zoneRef}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {z.isStructural ? "STRUCTURAL • SEOR LOCKED" : "NON-STRUCTURAL"}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-mono ${style.badgeClass}`}
                  >
                    {z.confidenceScore}%
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${style.barClass}`}
                    style={{ width: `${Math.max(4, Math.min(100, z.confidenceScore))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
                  <span className={`rounded border px-1.5 py-0.5 ${style.badgeClass}`}>
                    {style.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      z.paymentEligible ? "text-emerald-300" : "text-zinc-400"
                    }`}
                  >
                    {z.paymentEligible ? (
                      <>
                        <Unlock className="h-3 w-3" /> Payment Eligible
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" /> Payout Locked
                      </>
                    )}
                  </span>
                </div>

                {z.paymentBlockReason && (
                  <p className="text-[11px] text-zinc-400 leading-snug border-t border-zinc-800/80 pt-2">
                    {z.paymentBlockReason}
                  </p>
                )}

                {z.signalBreakdown.length > 0 && (
                  <div className="text-[10px] font-mono text-zinc-500 truncate">
                    {z.signalBreakdown.join(" • ")}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Selective Affected-Subcontract CPM Re-Plan (only shown if slips cascade) */}
      {affected.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-amber-300">
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldCheck className="h-3.5 w-3.5" /> Selective Subcontract CPM Re-Plan
            </span>
            <span>
              Project Slip: +{data?.replan?.projectSlipDays ?? 0}d • {affected.length} trade(s) shifted
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {affected.map((t) => (
              <div
                key={t.taskId}
                className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-zinc-100 truncate">
                    {t.taskName} ({t.subcontractorName})
                  </div>
                  <div className="font-mono text-[10px] text-zinc-500">
                    {t.zoneRef} • {t.cause}
                  </div>
                </div>
                <span className="font-mono text-amber-300 shrink-0">
                  +{t.deltaFinishDays}d
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {data?.fusionDigestSha256 && (
        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-600 pt-1 border-t border-zinc-900">
          <span>QUADILLAR_SIGNAL_FUSION_V1</span>
          <span>SHA-256: {data.fusionDigestSha256.slice(0, 16)}…</span>
        </div>
      )}
    </section>
  );
}
