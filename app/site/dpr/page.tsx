"use client";

import { isSandboxMode } from "@/lib/sandbox/mode";
import { LedgerReversalModal } from "@/components/v2/LedgerReversalModal";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { OfflineCaptureType } from "@/lib/v2/projectLedger";
import {
  enqueueOfflineCapture,
  flushOfflineOutboxToServer,
  listOfflineCaptures,
  type QueuedOfflineCapture,
} from "@/lib/v2/offlineFieldQueue";

export default function OfflineFirstFieldDprPage() {
  const [browserOnline, setBrowserOnline] = useState<boolean>(true);
  const [simulateBasementOffline, setSimulateBasementOffline] = useState<boolean>(false);
  const [swReady, setSwReady] = useState<boolean>(false);

  const [captureType, setCaptureType] = useState<OfflineCaptureType>("DPR_SHIFT");
  const [zoneRef, setZoneRef] = useState<string>("BASEMENT-B2-SLAB");
  const [summary, setSummary] = useState<string>("Shift reinforcement binding completed; 18 fixers active, cover blocks verified.");
  const [workforceCount, setWorkforceCount] = useState<string>("18");
  const [withholdingLienInr, setWithholdingLienInr] = useState<string>("0");

  const [outbox, setOutbox] = useState<QueuedOfflineCapture[]>([]);
  const [serverSyncedCount, setServerSyncedCount] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [hinglishText, setHinglishText] = useState<string>("Basement B2 Column C14 mein honeycombing mila hai, 95000 hold lagao");
  const [hinglishBusy, setHinglishBusy] = useState<boolean>(false);
  const [dprReversalTarget, setDprReversalTarget] = useState<{ entryId: string; entryType: string } | null>(null);
  const [lastIntake, setLastIntake] = useState<{
    detectedLanguage?: string;
    captureType?: string;
    zoneRef?: string;
    withholdingLienInr?: number;
    scopeClassification?: string;
    rippleTargets?: string[];
    overcomeStrategy?: string | null;
    ingressMode?: string;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveOnline = browserOnline && !simulateBasementOffline;

  const loadLocalAndRemote = useCallback(async () => {
    const local = await listOfflineCaptures();
    setOutbox(local);
    if (!isSandboxMode() && typeof navigator !== "undefined" && navigator.onLine && !simulateBasementOffline) {
      try {
        const res = await fetch("/api/v2/offline-sync", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setServerSyncedCount(Number(json.syncedCount || 0));
        }
      } catch {}
    }
  }, [simulateBasementOffline]);

  const syncNow = useCallback(async () => {
    if (!effectiveOnline) {
      setStatusMsg("Device is offline — captures remain safely sealed in IndexedDB until signal returns.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const outcome = await flushOfflineOutboxToServer();
      setStatusMsg(
        outcome.attempted === 0
          ? "Outbox clean — 0 pending offline captures."
          : `Synced ${outcome.acceptedCount} new capture(s), ${outcome.duplicateCount} duplicate(s) ignored${
              outcome.newLiensCreatedInr > 0 ? ` • ₹${outcome.newLiensCreatedInr.toLocaleString("en-IN")} NCR lien auto-attached to RA Bills` : ""
            }.`
      );
      await loadLocalAndRemote();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Offline sync failed.");
    } finally {
      setBusy(false);
    }
  }, [effectiveOnline, loadLocalAndRemote]);

  useEffect(() => {
    setBrowserOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    void loadLocalAndRemote();

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => setSwReady(true))
        .catch(() => {});
    }

    const onOnline = () => {
      setBrowserOnline(true);
      if (!simulateBasementOffline) void syncNow();
    };
    const onOffline = () => setBrowserOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadLocalAndRemote, simulateBasementOffline, syncNow]);

  const submitHinglish = async () => {
    if (!hinglishText.trim()) return;
    setHinglishBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v2/vernacular-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: hinglishText, channel: "DPR-HINGLISH-BAR", commitToLedger: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Vernacular intake failed (HTTP ${res.status})`);
      else {
        setLastIntake({
          detectedLanguage: json.parsed?.detectedLanguage,
          captureType: json.parsed?.captureType,
          zoneRef: json.parsed?.zoneRef,
          withholdingLienInr: Number(json.parsed?.withholdingLienInr || 0),
          scopeClassification: json.parsed?.scopeClassification || "IN_SCOPE",
          rippleTargets: Array.isArray(json.parsed?.rippleTargets) ? json.parsed.rippleTargets : [],
          overcomeStrategy: json.parsed?.overcomeStrategy || null,
          ingressMode: json.ingressMode || json.parsed?.ingressMode || "DETERMINISTIC_OFFLINE",
        });
        setStatusMsg(
          `Parsed [${json.parsed?.detectedLanguage} • ${json.parsed?.captureType} • ${json.parsed?.zoneRef}] & sealed to Supabase${
            json.parsed?.withholdingLienInr > 0 ? ` (₹${json.parsed.withholdingLienInr.toLocaleString("en-IN")} RA Bill lien active)` : ""
          }.`
        );
        await loadLocalAndRemote();
      }
    } finally {
      setHinglishBusy(false);
    }
  };

  const recordCapture = async () => {
    setError(null);
    setStatusMsg(null);
    const saved = await enqueueOfflineCapture({
      captureType,
      zoneRef,
      summary,
      metrics: { workforceCount: Number(workforceCount) || 0 },
      withholdingLienInr: captureType === "NCR_DEFECT" ? Number(withholdingLienInr) || 0 : 0,
    });
    await loadLocalAndRemote();
    if (effectiveOnline) {
      await syncNow();
    } else {
      setStatusMsg(`Sealed offline in IndexedDB (${saved.clientEventId} • SHA-256 ${saved.clientPayloadSha256?.slice(0, 12)}…). Will auto-sync on signal.`);
    }
  };

  const pendingCount = outbox.filter((o) => o.status === "QUEUED").length;

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            KPI-5 Offline-First Field PWA • 72h–168h IndexedDB Outbox & SHA-256 Deduplication
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            {effectiveOnline ? <Wifi className="w-5 h-5 text-emerald-400" /> : <WifiOff className="w-5 h-5 text-amber-400" />}
            Offline Field DPR, e-MB & Basement NCR Capture
          </h1>
          <p className="text-xs text-zinc-400">
            Captures are cryptographically hashed in IndexedDB with zero signal, survive 72h+ outages, sync idempotently on reconnect, and immediately enforce NCR liens on RA Bills.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateBasementOffline((v) => !v)}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
              simulateBasementOffline
                ? "bg-amber-500/20 border-amber-500/40 text-amber-200"
                : "bg-white/10 border-white/10 text-zinc-200 hover:bg-white/15"
            }`}
          >
            <CloudOff className="w-3.5 h-3.5" />
            {simulateBasementOffline ? "Basement Mode: ON" : "Simulate Dead 4G"}
          </button>
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={busy || !effectiveOnline}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sync Outbox ({pendingCount})
          </button>
          <Link href="/console" className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
          <div className="text-[10px] text-zinc-400 uppercase">Connectivity</div>
          <div className={`text-sm font-semibold mt-1 ${effectiveOnline ? "text-emerald-400" : "text-amber-400"}`}>
            {effectiveOnline ? "ONLINE (Auto-Sync)" : "OFFLINE (IndexedDB Mode)"}
          </div>
        </div>
        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
          <div className="text-[10px] text-zinc-400 uppercase">Local Outbox Pending</div>
          <div className="text-sm font-semibold text-white mt-1">{pendingCount} queued</div>
        </div>
        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
          <div className="text-[10px] text-zinc-400 uppercase">Synced To Supabase</div>
          <div className="text-sm font-semibold text-sky-400 mt-1">{serverSyncedCount} chained</div>
        </div>
        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-3.5">
          <div className="text-[10px] text-zinc-400 uppercase">PWA Service Worker</div>
          <div className="text-sm font-semibold text-emerald-300 mt-1 whitespace-nowrap truncate">{swReady ? "ACTIVE (168h)" : "READY"}</div>
        </div>
      </div>

      {/* Zero-Friction Hinglish / WhatsApp Quick-Intake Bar */}
      <section className="rounded-3xl bg-zinc-900/80 border border-sky-500/25 p-4 sm:p-5 space-y-3 text-xs">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
          Zero-Friction Hindi / Hinglish Field-to-Escrow Intake (WhatsApp-Style)
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input aria-label="Field input"
            value={hinglishText}
            onChange={(e) => setHinglishText(e.target.value)}
            placeholder="e.g. Basement B2 Column C14 mein honeycombing mila, 95000 hold lagao"
            className="flex-1 px-3 py-2.5 rounded-xl bg-zinc-950 border border-white/10 text-white text-xs"
          />
          <button
            type="button"
            disabled={hinglishBusy || !effectiveOnline}
            onClick={() => void submitHinglish()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold shrink-0 cursor-pointer"
          >
            {hinglishBusy ? "Sealing…" : "Parse & Seal Hinglish"}
          </button>
        </div>
        {lastIntake && (
          <div className="ql-stage-in rounded-xl bg-[#111113] border border-white/[0.07] p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-zinc-200">
                {lastIntake.ingressMode === "SEMANTIC_GEMINI" ? "Semantic NLU" : "Offline Kernel"}
              </span>
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  lastIntake.scopeClassification && lastIntake.scopeClassification !== "IN_SCOPE"
                    ? "bg-amber-500/15 border-amber-500/35 text-amber-200"
                    : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                }`}
              >
                {lastIntake.scopeClassification === "TEMPORARY_WORKS"
                  ? "Out-of-Scope • Temp Works"
                  : lastIntake.scopeClassification === "OUT_OF_SCOPE_RFI"
                  ? "Out-of-Scope • Field RFI"
                  : lastIntake.scopeClassification === "SPECIAL_STAKEHOLDER_REQUEST"
                  ? "Out-of-Scope • Stakeholder Request"
                  : "In-Scope"}
              </span>
              {lastIntake.zoneRef && (
                <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.07] text-zinc-300">
                  {lastIntake.zoneRef}
                </span>
              )}
              {(lastIntake.withholdingLienInr || 0) > 0 && (
                <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-200 tabular-nums">
                  Lien ₹{(lastIntake.withholdingLienInr || 0).toLocaleString("en-IN")}
                </span>
              )}
            </div>
            {(lastIntake.rippleTargets?.length || 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-zinc-400">Ripples →</span>
                {lastIntake.rippleTargets?.map((t) => (
                  <span key={t} className="px-1.5 py-0.5 rounded bg-zinc-900 border border-white/[0.07] font-mono text-[10px] text-zinc-300">
                    {t}
                  </span>
                ))}
              </div>
            )}
            {lastIntake.overcomeStrategy && (
              <p className="text-[11px] text-zinc-300 leading-snug">{lastIntake.overcomeStrategy}</p>
            )}
          </div>
        )}
      </section>

      {/* Capture Composer */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4 text-xs">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-400" /> Log Site Capture (Works Online or Offline)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Capture Type</label>
            <select aria-label="Select option"
              value={captureType}
              onChange={(e) => setCaptureType(e.target.value as OfflineCaptureType)}
              className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white"
            >
              <option value="DPR_SHIFT">Daily Progress Report (DPR)</option>
              <option value="MB_MEASUREMENT">Field e-MB Measurement</option>
              <option value="NCR_DEFECT">NCR Defect (Auto-Lien on RA Bill)</option>
              <option value="SAFETY_OBSERVATION">HSE Safety Observation</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Zone / Element Ref</label>
            <input aria-label="Field input" value={zoneRef} onChange={(e) => setZoneRef(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono" />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Active Crew Count</label>
            <input aria-label="Field input" type="number" value={workforceCount} onChange={(e) => setWorkforceCount(e.target.value)} className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums" />
          </div>
          <div>
            <label className="block text-[10px] text-rose-300 mb-1">NCR Escrow Lien (₹ — NCR Only)</label>
            <input aria-label="Field input"
              type="number"
              disabled={captureType !== "NCR_DEFECT"}
              value={withholdingLienInr}
              onChange={(e) => setWithholdingLienInr(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-rose-500/35 disabled:opacity-40 text-rose-200 tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block text-[10px] text-zinc-400 mb-1">Field Observation / Progress Summary</label>
          <textarea
            aria-label="Field observation and progress summary"
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-white text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => void recordCapture()}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          {effectiveOnline ? <CloudUpload className="w-4 h-4" /> : <Database className="w-4 h-4" />}
          {effectiveOnline ? "Seal & Sync Capture Now" : "Queue Offline in IndexedDB"}
        </button>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Local IndexedDB Outbox Log */}
      <section className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 space-y-3">
        <h2 className="text-sm font-semibold text-white">Local IndexedDB Outbox ({outbox.length})</h2>
        {outbox.length === 0 ? (
          <p className="text-xs text-zinc-500">No captures recorded on this device yet. Toggle “Simulate Dead 4G” to test zero-signal basement queueing.</p>
        ) : (
          <div className="space-y-2">
            {outbox.map((item) => (
              <div key={item.clientEventId} className="rounded-2xl bg-black/40 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-white">{item.clientEventId}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-zinc-200">{item.captureType}</span>
                    <span className="text-zinc-400">{item.zoneRef}</span>
                  </div>
                  <p className="text-zinc-300">{item.summary}</p>
                  <div className="text-[10px] font-mono text-zinc-500">
                    SHA-256: {item.clientPayloadSha256?.slice(0, 20)}… {item.ledgerEntryId ? `• Ledger: ${item.ledgerEntryId}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                      item.status === "SYNCED" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {item.status}
                  </span>
                  {item.status === "SYNCED" && item.ledgerEntryId && (
                    <button
                      type="button"
                      onClick={() => setDprReversalTarget({ entryId: item.ledgerEntryId as string, entryType: "FIELD_OFFLINE_CAPTURE" })}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10px] text-zinc-200 cursor-pointer"
                    >
                      Request Reversal
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {dprReversalTarget && (
        <LedgerReversalModal
          targetEntryId={dprReversalTarget.entryId}
          targetEntryType={dprReversalTarget.entryType}
          onClose={() => setDprReversalTarget(null)}
          onSubmitted={() => {
            setDprReversalTarget(null);
            setStatusMsg("Reversal request queued for Maker-Checker co-sign in Executive War Room.");
          }}
        />
      )}
    </div>
  );
}
