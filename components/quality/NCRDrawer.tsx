"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  Lock,
  RefreshCw,
  ShieldAlert,
  Unlock,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

export interface NCRDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  projectId?: string;
  prefilledIfcGuid?: string;
  prefilledGrid?: string;
  onSuccess?: () => void;
}

interface RawNcrRow {
  id?: string;
  project_id?: string;
  ncr_number?: string;
  title?: string;
  severity?: string;
  issue_description?: string;
  grid_location?: string;
  clause_reference?: string;
  withholding_amount_inr?: number | string | null;
  status?: string;
  issued_by?: string;
  evidence_url?: string | null;
  created_at?: string;
}

interface RawGateRow {
  ncr_id?: string;
  project_id?: string;
  bim_zone_id?: string;
  structural_element?: string;
  is_code_clause?: string;
  gate_status?: string;
  withholding_lien_inr?: number | string | null;
  blocking_reason?: string;
  evidence_url?: string | null;
  remediation_65b_hash?: string | null;
  updated_at?: string;
}

interface UnifiedNcrEntry {
  id: string;
  ncrNumber: string;
  projectId: string;
  title: string;
  description: string;
  severity: string;
  gridLocation: string;
  clauseReference: string;
  withholdingInr: number;
  status: string;
  gateStatus: "LOCKED" | "CLEARED" | "UNKNOWN";
  issuedBy: string;
  evidenceUrl: string | null;
  timestampIso: string;
}

function extractEvidenceUrl(explicitUrl?: string | null, text?: string | null): string | null {
  if (explicitUrl && explicitUrl.trim()) {
    return explicitUrl.trim();
  }
  if (!text) return null;
  const match = text.match(/Evidence:\s*(https?:\/\/\S+|data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)/i);
  return match ? match[1] : null;
}

function stripEvidenceTag(text: string): string {
  return text
    .replace(/\s*Evidence:\s*(https?:\/\/\S+|data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)/gi, "")
    .trim();
}

export default function NCRDrawer({
  isOpen,
  onClose,
  projectId = "ACTIVE-PROJECT",
}: NCRDrawerProps) {
  const [ncrs, setNcrs] = useState<RawNcrRow[]>([]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);
  const [gates, setGates] = useState<RawGateRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"ACTIVE" | "ALL">("ACTIVE");

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/physical-twin/ingest?project_id=${encodeURIComponent(projectId)}&include_default=true`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to load NCR register.");
        return;
      }
      setNcrs(Array.isArray(data.ncrs) ? data.ncrs : []);
      setGates(Array.isArray(data.gates) ? data.gates : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Network error loading NCR holds.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!isOpen) return;
    void loadRecords();

    const channel = supabase
      .channel(`ncr-drawer-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ncr_escrow_gates" },
        () => {
          void loadRecords();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "quality_ncr_register" },
        () => {
          void loadRecords();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isOpen, projectId, loadRecords]);

  const unifiedEntries = useMemo<UnifiedNcrEntry[]>(() => {
    const gateByNcr = new Map<string, RawGateRow>();
    for (const g of gates) {
      if (g.ncr_id) {
        gateByNcr.set(g.ncr_id, g);
      }
    }

    const seen = new Set<string>();
    const items: UnifiedNcrEntry[] = [];

    for (const row of ncrs) {
      const ncrNum = String(row.ncr_number || row.id || "").trim();
      if (!ncrNum) continue;
      seen.add(ncrNum);
      const matchingGate = gateByNcr.get(ncrNum);
      const rawDesc = String(row.issue_description || matchingGate?.blocking_reason || "");
      const evidenceUrl = extractEvidenceUrl(
        row.evidence_url ?? matchingGate?.evidence_url,
        rawDesc
      );
      const gateStatusRaw = String(matchingGate?.gate_status || "").toUpperCase();
      const gateStatus: UnifiedNcrEntry["gateStatus"] =
        gateStatusRaw === "LOCKED"
          ? "LOCKED"
          : gateStatusRaw === "CLEARED"
          ? "CLEARED"
          : "UNKNOWN";

      items.push({
        id: String(row.id || ncrNum),
        ncrNumber: ncrNum,
        projectId: String(row.project_id || projectId),
        title: String(row.title || matchingGate?.structural_element || "Non-Conformance Record"),
        description: stripEvidenceTag(rawDesc) || "Deviation logged in structural ledger.",
        severity: String(row.severity || "CRITICAL"),
        gridLocation: String(row.grid_location || matchingGate?.bim_zone_id || "Site Axis"),
        clauseReference: String(
          row.clause_reference || matchingGate?.is_code_clause || "IS 456:2000"
        ),
        withholdingInr: Number(
          matchingGate?.withholding_lien_inr ?? row.withholding_amount_inr ?? 0
        ),
        status: String(row.status || "OPEN_STRUCTURAL_HOLD"),
        gateStatus,
        issuedBy: String(row.issued_by || "ARGUS Governance Engine"),
        evidenceUrl,
        timestampIso: String(row.created_at || matchingGate?.updated_at || new Date().toISOString()),
      });
    }

    for (const g of gates) {
      const ncrNum = String(g.ncr_id || "").trim();
      if (!ncrNum || seen.has(ncrNum)) continue;
      const rawDesc = String(g.blocking_reason || "");
      const gateStatusRaw = String(g.gate_status || "").toUpperCase();
      items.push({
        id: ncrNum,
        ncrNumber: ncrNum,
        projectId: String(g.project_id || projectId),
        title: String(g.structural_element || "Escrow Gate Hold"),
        description: stripEvidenceTag(rawDesc) || "Escrow gate hold active.",
        severity: gateStatusRaw === "LOCKED" ? "CRITICAL" : "RESOLVED",
        gridLocation: String(g.bim_zone_id || "Site Axis"),
        clauseReference: String(g.is_code_clause || "IS 456:2000"),
        withholdingInr: Number(g.withholding_lien_inr ?? 0),
        status: gateStatusRaw === "LOCKED" ? "OPEN_STRUCTURAL_HOLD" : "CLOSED",
        gateStatus: gateStatusRaw === "LOCKED" ? "LOCKED" : "CLEARED",
        issuedBy: "Midas Escrow Gate",
        evidenceUrl: extractEvidenceUrl(g.evidence_url, rawDesc),
        timestampIso: String(g.updated_at || new Date().toISOString()),
      });
    }

    return items.sort(
      (a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime()
    );
  }, [ncrs, gates, projectId]);

  const visibleEntries = useMemo(() => {
    if (filterMode === "ALL") return unifiedEntries;
    return unifiedEntries.filter(
      (item) => item.status !== "CLOSED" && item.gateStatus !== "CLEARED"
    );
  }, [unifiedEntries, filterMode]);

  const totalFrozenInr = useMemo(() => {
    return unifiedEntries.reduce((sum, item) => {
      if (item.status === "CLOSED" || item.gateStatus === "CLEARED") return sum;
      return sum + (Number.isFinite(item.withholdingInr) ? item.withholdingInr : 0);
    }, 0);
  }, [unifiedEntries]);

  if (!isOpen) return null;

  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm font-mono text-zinc-100">
      <div className="w-full max-w-xl bg-zinc-950 border-l border-zinc-800 h-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="h-16 px-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <AlertOctagon className="w-5 h-5 text-rose-500" />
            <div>
              <h2 className="text-sm font-bold tracking-tight text-zinc-100">
                NCR &amp; ESCROW GATE REGISTER
              </h2>
              <p className="text-[10px] text-zinc-400">
                LIVE PHYSICAL-TWIN ARUCO &amp; AEGIS STRUCTURAL HOLDS ({projectId})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadRecords()}
              disabled={loading}
              className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition cursor-pointer"
              title="Refresh live NCRs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition cursor-pointer"
              aria-label="Close NCR Drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary & Filter Strip */}
        <div className="px-5 py-3 border-b border-zinc-800 bg-zinc-900/30 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-rose-400 font-bold">
              <IndianRupee className="w-3.5 h-3.5" />
              {totalFrozenInr.toLocaleString("en-IN")} HELD
            </span>
            <span className="text-[10px] text-zinc-500">
              {unifiedEntries.filter((e) => e.status !== "CLOSED" && e.gateStatus !== "CLEARED").length} ACTIVE HOLD(S)
            </span>
          </div>

          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setFilterMode("ACTIVE")}
              className={`px-2.5 py-1 rounded font-bold transition cursor-pointer ${
                filterMode === "ACTIVE"
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Active Holds
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`px-2.5 py-1 rounded font-bold transition cursor-pointer ${
                filterMode === "ALL"
                  ? "bg-zinc-800 text-zinc-100 border border-zinc-700"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              All ({unifiedEntries.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
          {error && (
            <div className="p-3 bg-rose-950/70 border border-rose-800 text-rose-300 rounded-xl flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {!loading && visibleEntries.length === 0 && !error && (
            <div className="p-6 border border-zinc-800 bg-zinc-900/40 rounded-xl text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <div className="font-bold text-zinc-200">
                No {filterMode === "ACTIVE" ? "active NCR escrow holds" : "NCR records"} found
              </div>
              <p className="text-[11px] text-zinc-500">
                Edge deviations pushed from the Python ArUco scanner to /api/physical-twin/ingest will appear here automatically.
              </p>
            </div>
          )}

          {visibleEntries.map((entry) => {
            const isLocked = entry.status !== "CLOSED" && entry.gateStatus !== "CLEARED";

            return (
              <div
                key={entry.id}
                className={`p-4 rounded-xl border space-y-2.5 transition ${
                  isLocked
                    ? "bg-rose-950/15 border-rose-500/40"
                    : "bg-zinc-900/50 border-zinc-800"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-zinc-100">
                        {entry.ncrNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isLocked
                            ? "bg-rose-500/15 border-rose-500/40 text-rose-400"
                            : "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3 h-3" /> ESCROW HELD
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" /> CLEARED
                          </>
                        )}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-[10px] text-zinc-400 border border-zinc-800">
                        {entry.projectId}
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-white leading-snug">{entry.title}</h3>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-bold tabular-nums ${
                        isLocked ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      ₹{entry.withholdingInr.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {new Date(entry.timestampIso).toLocaleString("en-IN")}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-300 leading-relaxed bg-zinc-950/80 border border-zinc-800/80 rounded-lg p-2.5">
                  {entry.description}
                </p>

                {entry.evidenceUrl && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span className="inline-flex items-center gap-1 font-semibold text-zinc-300">
                        <Camera className="w-3 h-3 text-cyan-400" />
                        ArUco Edge Audit Snapshot
                      </span>
                      {/^https?:\/\//i.test(entry.evidenceUrl) && (
                        <a
                          href={entry.evidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={entry.evidenceUrl}
                      alt={`Evidence snapshot for ${entry.ncrNumber}`}
                      className="w-full max-h-44 object-contain rounded border border-zinc-800 bg-black"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/70 text-[10px] text-zinc-500">
                  <span>
                    Grid/Zone: <strong className="text-zinc-300">{entry.gridLocation}</strong>
                  </span>
                  <span>{entry.clauseReference}</span>
                  <span>{entry.issuedBy}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="h-14 px-5 border-t border-zinc-800 bg-zinc-900/60 flex items-center justify-between text-[10px] text-zinc-400 shrink-0">
          <span>Synced to quality_ncr_register &amp; ncr_escrow_gates</span>
          <Link onClick={onClose}
            href="/quality/ncr"
            className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold transition"
          >
            Full NCR Ledger →
          </Link>
        </div>
      </div>
    </div>
  );
}
