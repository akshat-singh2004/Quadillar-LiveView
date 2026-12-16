"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { loadFieldRegister, subscribeFieldRegister, syncDeleteFieldRecord, syncUpsertFieldRecord } from "@/lib/v2/fieldLogClient";
import { SANDBOX_NCR_RECORDS } from "@/lib/sandbox/referenceProject";
import { AlertTriangle, CheckCircle2, Plus, ShieldCheck, Trash2 } from "lucide-react";

type NcrSeverity = "MINOR" | "MAJOR" | "CRITICAL";
type NcrStatus = "OPEN" | "REMEDIATED" | "VERIFIED_CLOSED";

interface SiteNcrRecord {
  id: string;
  ncrNo: string;
  zoneOrElement: string;
  severity: NcrSeverity;
  status: NcrStatus;
  summary: string;
  contractorRep: string;
  withholdingInr: number;
  upvKmPerSec: number | null;
  createdAt: string;
  sha256: string | null;
}

async function sha256Hex(payload: string): Promise<string> {
  const buf = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function gradeUpv(v: number | null): { label: string; tone: string } | null {
  if (v === null || !Number.isFinite(v) || v <= 0) return null;
  if (v >= 4.5) return { label: "Excellent (IS 13311)", tone: "text-emerald-300" };
  if (v >= 3.5) return { label: "Good (IS 13311)", tone: "text-sky-300" };
  if (v >= 3.0) return { label: "Medium (IS 13311)", tone: "text-amber-300" };
  return { label: "Doubtful — Core Test Required", tone: "text-red-300" };
}

export default function NcrRegisterClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [records, setRecords] = useState<SiteNcrRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [sealing, setSealing] = useState(false);

  const [zoneOrElement, setZoneOrElement] = useState("");
  const [severity, setSeverity] = useState<NcrSeverity>("MAJOR");
  const [summary, setSummary] = useState("");
  const [contractorRep, setContractorRep] = useState("");
  const [withholdingInr, setWithholdingInr] = useState("0");
  const [upvInput, setUpvInput] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<SiteNcrRecord>("NCR", projectId, SANDBOX_NCR_RECORDS).then((res) => {
      if (!active) return;
      setRecords(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      if (res.source === "SUPABASE_CLOUD") {
        setSyncNotice("Supabase Live Sync • Escrow Gate Wired");
      }
    });
    const unsubscribe = subscribeFieldRegister<SiteNcrRecord>("NCR", projectId, (nextRecords) => {
      if (!active) return;
      setRecords(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setSyncNotice(`Supabase Live Sync • Escrow Gate Wired • ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SiteNcrRecord, next: SiteNcrRecord[]) => {
    setRecords(next);
    const res = await syncUpsertFieldRecord("NCR", projectId, item, next);
    if (!res.ok && res.error) {
      setSyncNotice(res.error);
    } else if (res.escrowSynced) {
      setSyncNotice(
        res.escrowGateStatus === "LOCKED"
          ? `Synced to Supabase • Escrow Gate LOCKED (${item.ncrNo})`
          : `Synced to Supabase • Escrow Gate RELEASED (${item.ncrNo})`
      );
    } else if (!isSandboxMode()) {
      setSyncNotice("Synced to Supabase");
    }
  };

  const persistDelete = async (id: string, next: SiteNcrRecord[]) => {
    setRecords(next);
    const res = await syncDeleteFieldRecord("NCR", projectId, id, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Removed from Supabase & Escrow Gate Released");
  };

  const selected = useMemo(
    () => records.find((r) => r.id === selectedId) || records[0] || null,
    [records, selectedId]
  );

  const openCount = useMemo(() => records.filter((r) => r.status === "OPEN").length, [records]);
  const activeLienInr = useMemo(
    () => records.filter((r) => r.status === "OPEN").reduce((sum, r) => sum + r.withholdingInr, 0),
    [records]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneOrElement.trim() || !summary.trim()) return;
    const seq = String(records.length + 1).padStart(3, "0");
    const upvNum = upvInput.trim() ? Number(upvInput) : null;
    const item: SiteNcrRecord = {
      id: `ncr_${Date.now().toString(36)}`,
      ncrNo: `NCR-${new Date().getFullYear()}-${seq}`,
      zoneOrElement: zoneOrElement.trim(),
      severity,
      status: "OPEN",
      summary: summary.trim(),
      contractorRep: contractorRep.trim() || "Unassigned",
      withholdingInr: Math.max(0, Number(withholdingInr) || 0),
      upvKmPerSec: upvNum !== null && Number.isFinite(upvNum) && upvNum > 0 ? upvNum : null,
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...records];
    void persistUpsert(item, next);
    setSelectedId(item.id);
    setZoneOrElement("");
    setSummary("");
    setContractorRep("");
    setWithholdingInr("0");
    setUpvInput("");
    setShowForm(false);
  };

  const updateStatus = (id: string, status: NcrStatus) => {
    const target = records.find((r) => r.id === id);
    if (!target) return;
    const updated: SiteNcrRecord = { ...target, status };
    const next = records.map((r) => (r.id === id ? updated : r));
    void persistUpsert(updated, next);
  };

  const removeRecord = (id: string) => {
    const next = records.filter((r) => r.id !== id);
    void persistDelete(id, next);
    setSelectedId(next[0]?.id ?? null);
  };

  const sealSelected = async () => {
    if (!selected || sealing) return;
    setSealing(true);
    try {
      const payload = JSON.stringify({
        projectId,
        ncrNo: selected.ncrNo,
        zoneOrElement: selected.zoneOrElement,
        severity: selected.severity,
        status: selected.status,
        withholdingInr: selected.withholdingInr,
        upvKmPerSec: selected.upvKmPerSec,
        sealedAt: new Date().toISOString(),
      });
      const hash = await sha256Hex(payload);
      const sealed: SiteNcrRecord = { ...selected, sha256: hash };
      await persistUpsert(sealed, records.map((r) => (r.id === selected.id ? sealed : r)));
    } finally {
      setSealing(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-zinc-950 text-zinc-100 p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            {projectName} {projectId ? `• ${projectId}` : ""} {syncNotice ? `• ${syncNotice}` : ""}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mt-0.5">
            Non-Conformance Reports (NCR) & Quality Holds
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Close Form" : "Raise New NCR"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-[11px] font-mono uppercase text-zinc-400">Logged NCRs</div>
          <div className="mt-1 text-2xl font-semibold font-mono">{records.length}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-[11px] font-mono uppercase text-zinc-400">Open Holds</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-amber-300">{openCount}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-[11px] font-mono uppercase text-zinc-400">Active Withholding</div>
          <div className="mt-1 text-2xl font-semibold font-mono">
            ₹{activeLienInr.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4"
        >
          <div className="text-sm font-medium">Log Site Non-Conformance</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              required
              value={zoneOrElement}
              onChange={(e) => setZoneOrElement(e.target.value)}
              placeholder="Location / Structural Element (e.g. Slab Grid B-2)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as NcrSeverity)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            >
              <option value="MINOR">Minor</option>
              <option value="MAJOR">Major</option>
              <option value="CRITICAL">Critical</option>
            </select>
            <input
              value={contractorRep}
              onChange={(e) => setContractorRep(e.target.value)}
              placeholder="Responsible Agency / Site Engineer"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <input
              type="number"
              min="0"
              value={withholdingInr}
              onChange={(e) => setWithholdingInr(e.target.value)}
              placeholder="Withholding Amount (INR)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              value={upvInput}
              onChange={(e) => setUpvInput(e.target.value)}
              placeholder="Optional UPV Reading (km/s)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <input
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Observed defect & IS code deviation"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
            >
              Save NCR to Project Register
            </button>
          </div>
        </form>
      )}

      {records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="text-sm font-medium text-zinc-200">No NCRs logged for {projectName}</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Zero placeholder defects are shown. Click “Raise New NCR” to record a verified site inspection finding.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2">
            {records.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  selected?.id === r.id
                    ? "border-zinc-500 bg-zinc-900"
                    : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-100">{r.ncrNo}</span>
                  <span className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-mono text-zinc-300">
                    {r.status}
                  </span>
                </div>
                <div className="text-xs text-zinc-300 mt-1 truncate">{r.zoneOrElement}</div>
                <div className="text-[11px] text-zinc-500 mt-1 flex items-center justify-between">
                  <span>{r.severity}</span>
                  <span className="font-mono">₹{r.withholdingInr.toLocaleString("en-IN")}</span>
                </div>
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-zinc-400">{selected.ncrNo}</div>
                  <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">{selected.zoneOrElement}</h2>
                  <p className="text-xs text-zinc-400 mt-1">Agency: {selected.contractorRep}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeRecord(selected.id)}
                  className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                  title="Delete entry"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <p className="text-sm text-zinc-200 leading-relaxed rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                {selected.summary}
              </p>

              {(() => {
                const upv = gradeUpv(selected.upvKmPerSec);
                if (!upv) return null;
                return (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 flex items-center justify-between text-xs font-mono">
                    <span className="text-zinc-400">UPV: {selected.upvKmPerSec} km/s</span>
                    <span className={upv.tone}>{upv.label}</span>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center gap-2">
                {(["OPEN", "REMEDIATED", "VERIFIED_CLOSED"] as NcrStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateStatus(selected.id, st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-mono border cursor-pointer transition ${
                      selected.status === st
                        ? "border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold"
                        : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void sealSelected()}
                  disabled={sealing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-mono text-zinc-100 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  {sealing ? "Hashing…" : "Compute SHA-256 Digest"}
                </button>
                {selected.sha256 ? (
                  <span className="text-[11px] font-mono text-emerald-300 truncate max-w-full">
                    SHA-256: {selected.sha256.slice(0, 24)}…
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                    <AlertTriangle className="h-3.5 w-3.5" /> Unsealed draft
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
