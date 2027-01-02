"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Loader2,
  RefreshCw,
  Send,
  Terminal,
} from "lucide-react";

interface LedgerRaEntry {
  entryId: string;
  createdAt: string;
  actorName?: string;
  payload?: {
    raBillNumber?: string;
    summary?: { netPayableRtgsInr?: number };
    bill?: {
      raBillNumber?: string;
      summary?: { netPayableRtgsInr?: number };
    };
  };
}

export function TallyPrimeSyncPanel() {
  const [entries, setEntries] = useState<LedgerRaEntry[]>([]);
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [gatewayUrl, setGatewayUrl] = useState("http://127.0.0.1:9000");
  const [companyName, setCompanyName] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const [ledgers, setLedgers] = useState<string[]>([]);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/v2/project-ledger", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.ok || !Array.isArray(json.entries)) return;
        const raBills = (json.entries as Array<{ entryType?: string } & LedgerRaEntry>).filter(
          (e) => e.entryType === "RA_BILL"
        );
        setEntries(raBills);
        if (raBills.length > 0) setSelectedEntryId(raBills[0].entryId);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const callTallyApi = async (action: "verify-xml" | "pull-ledgers" | "push-voucher") => {
    setBusyAction(action);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/v2/tally-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          entryId: selectedEntryId,
          gatewayUrl,
          companyName,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setStatusBanner({
          tone: "warn",
          text: json.error || "Sign in with a QS/Commercial project session to invoke live TallyPrime API postings.",
        });
        return;
      }
      if (!res.ok || !json.ok) {
        setStatusBanner({
          tone: "err",
          text: json.error || "TallyPrime gateway did not accept the request. Verify port 9000 XML Server is enabled.",
        });
        return;
      }
      if (action === "pull-ledgers") {
        const list = Array.isArray(json.ledgers) ? (json.ledgers as string[]) : [];
        setLedgers(list);
        setStatusBanner({
          tone: "ok",
          text: `Connected to TallyPrime (${gatewayUrl}). Pulled ${list.length} active ledger masters.`,
        });
      } else if (action === "verify-xml") {
        const b = json.balance || {};
        setStatusBanner({
          tone: "ok",
          text: `Double-entry verified: Dr ₹${Number(b.debitTotalInr || 0).toLocaleString("en-IN")} === Cr ₹${Number(b.creditTotalInr || 0).toLocaleString("en-IN")} (₹${b.netDriftInr ?? 0} drift).`,
        });
      } else if (action === "push-voucher") {
        const r = json.receipt || {};
        setStatusBanner({
          tone: "ok",
          text: `Posted to TallyPrime successfully (Created: ${r.created ?? 1}, Altered: ${r.altered ?? 0}, Errors: ${r.errors ?? 0}).`,
        });
      }
    } catch (err) {
      setStatusBanner({
        tone: "err",
        text: err instanceof Error ? err.message : "Network error invoking TallyPrime bridge.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const bridgeCmd = `node scripts/edge/tally-prime-bridge.mjs --mode push-file --file ./RA-Bill-TallyPrime.xml --tally ${gatewayUrl}${companyName ? ` --company "${companyName}"` : ""}`;

  return (
    <section
      data-tally-prime-sync-panel="true"
      className="rounded-3xl bg-zinc-900/80 border border-white/10 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Bi-Directional ERP Sync • TallyPrime XML-over-HTTP (Port 9000)
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-400" />
            Live TallyPrime Voucher Push & Ledger Master Bridge
          </h2>
          <p className="text-xs text-zinc-400">
            Verify Dr === Cr double-entry parity on certified RA Bills, pull active Tally Ledger Masters, or post directly to TallyPrime port 9000 via the workstation bridge.
          </p>
        </div>
        <div className="shrink-0 min-h-[34px] flex items-center">
          {selectedEntryId ? (
            <a
              href={`/api/v2/project-ledger/export?entryId=${encodeURIComponent(selectedEntryId)}&format=tally-xml`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-100 whitespace-nowrap transition"
            >
              <Download className="w-3.5 h-3.5" /> Download Balanced XML
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 whitespace-nowrap">
              <Download className="w-3.5 h-3.5" /> Select Bill for XML
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-zinc-400">Certified RA Bill Ledger Entry</span>
          <select
            value={selectedEntryId}
            onChange={(e) => setSelectedEntryId(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-sky-500/60"
          >
            {entries.length === 0 ? (
              <option value="">No certified RA_BILL entries in active ledger</option>
            ) : (
              entries.map((e) => (
                <option key={e.entryId} value={e.entryId}>
                  {e.payload?.raBillNumber || e.payload?.bill?.raBillNumber || e.entryId} — ₹
                  {Number(e.payload?.summary?.netPayableRtgsInr ?? e.payload?.bill?.summary?.netPayableRtgsInr ?? 0).toLocaleString("en-IN")}
                </option>
              ))
            )}
          </select>
        </label>

        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-zinc-400">TallyPrime XML Gateway URL</span>
          <input
            type="url"
            value={gatewayUrl}
            onChange={(e) => setGatewayUrl(e.target.value)}
            placeholder="http://127.0.0.1:9000"
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-sky-500/60"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-zinc-400">Tally Company Name (Optional)</span>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Matches open Tally company"
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-sky-500/60"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!selectedEntryId || busyAction !== null}
          onClick={() => void callTallyApi("verify-xml")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer transition"
        >
          {busyAction === "verify-xml" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
          Verify Dr === Cr Parity
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void callTallyApi("pull-ledgers")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-sky-200 cursor-pointer transition"
        >
          {busyAction === "pull-ledgers" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Pull Tally Ledger Masters
        </button>

        <button
          type="button"
          disabled={!selectedEntryId || busyAction !== null}
          onClick={() => void callTallyApi("push-voucher")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer transition"
        >
          {busyAction === "push-voucher" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Post Voucher to TallyPrime
        </button>
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
            statusBanner.tone === "ok"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
              : statusBanner.tone === "warn"
                ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                : "border-red-500/35 bg-red-500/10 text-red-200"
          }`}
        >
          {statusBanner.tone === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {ledgers.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3 space-y-1.5">
          <div className="text-[10.5px] font-mono uppercase text-zinc-400">
            Active TallyPrime Ledger Masters ({ledgers.length})
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {ledgers.slice(0, 40).map((name) => (
              <span key={name} className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200">
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-sky-400" />
            On-Premises Windows Accounting Desk Relay (Behind Office Firewall)
          </span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(bridgeCmd);
              setCopiedCmd(true);
              setTimeout(() => setCopiedCmd(false), 1800);
            }}
            className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            <Copy className="w-3 h-3" /> {copiedCmd ? "Copied" : "Copy"}
          </button>
        </div>
        <code className="block text-[11px] font-mono text-zinc-300 break-all">{bridgeCmd}</code>
      </div>
    </section>
  );
}
