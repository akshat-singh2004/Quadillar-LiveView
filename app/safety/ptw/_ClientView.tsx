"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { loadFieldRegister, subscribeFieldRegister, syncDeleteFieldRecord, syncUpsertFieldRecord } from "@/lib/v2/fieldLogClient";
import { SANDBOX_PTW_RECORDS } from "@/lib/sandbox/referenceProject";
import { HardHat, Plus, ShieldCheck, Trash2 } from "lucide-react";

type PtwCategory = "WORK_AT_HEIGHT" | "HEAVY_CRANE_LIFT" | "CONFINED_SPACE" | "HOT_WORK_WELDING";
type PtwStatus = "ACTIVE" | "SUSPENDED" | "CLOSED";

interface SitePtwRecord {
  id: string;
  permitNumber: string;
  title: string;
  category: PtwCategory;
  locationZone: string;
  contractor: string;
  supervisor: string;
  windThresholdMs: number;
  status: PtwStatus;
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

export default function PtwClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [permits, setPermits] = useState<SitePtwRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [windSpeedMs, setWindSpeedMs] = useState<string>("0");
  const [o2Pct, setO2Pct] = useState<string>("20.9");
  const [lelPct, setLelPct] = useState<string>("0");

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PtwCategory>("WORK_AT_HEIGHT");
  const [locationZone, setLocationZone] = useState("");
  const [contractor, setContractor] = useState("");
  const [supervisor, setSupervisor] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<SitePtwRecord>("PTW", projectId, SANDBOX_PTW_RECORDS).then((res) => {
      if (!active) return;
      setPermits(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      if (res.source === "SUPABASE_CLOUD") setSyncNotice("Supabase Live Sync");
    });
    const unsubscribe = subscribeFieldRegister<SitePtwRecord>("PTW", projectId, (nextRecords) => {
      if (!active) return;
      setPermits(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setSyncNotice(`Supabase Live Sync • ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SitePtwRecord, next: SitePtwRecord[]) => {
    setPermits(next);
    const res = await syncUpsertFieldRecord("PTW", projectId, item, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Synced to Supabase");
  };

  const persistDelete = async (id: string, next: SitePtwRecord[]) => {
    setPermits(next);
    const res = await syncDeleteFieldRecord("PTW", projectId, id, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Removed from Supabase");
  };

  const activePermit = useMemo(
    () => permits.find((p) => p.id === selectedId) || permits[0] || null,
    [permits, selectedId]
  );

  const liveWind = Number(windSpeedMs) || 0;
  const liveO2 = Number(o2Pct) || 0;
  const liveLel = Number(lelPct) || 0;

  const windLockout =
    activePermit !== null &&
    (activePermit.category === "HEAVY_CRANE_LIFT" || activePermit.category === "WORK_AT_HEIGHT") &&
    liveWind >= activePermit.windThresholdMs;

  const gasLockout =
    activePermit !== null &&
    activePermit.category === "CONFINED_SPACE" &&
    (liveO2 < 19.5 || liveO2 > 23.5 || liveLel >= 10);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locationZone.trim()) return;
    const seq = String(permits.length + 1).padStart(3, "0");
    const item: SitePtwRecord = {
      id: `ptw_${Date.now().toString(36)}`,
      permitNumber: `PTW-${new Date().getFullYear()}-${seq}`,
      title: title.trim(),
      category,
      locationZone: locationZone.trim(),
      contractor: contractor.trim() || "Unassigned",
      supervisor: supervisor.trim() || "Unassigned",
      windThresholdMs: category === "HEAVY_CRANE_LIFT" ? 15.0 : 12.5,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...permits];
    void persistUpsert(item, next);
    setSelectedId(item.id);
    setTitle("");
    setLocationZone("");
    setContractor("");
    setSupervisor("");
    setShowForm(false);
  };

  const updateStatus = (id: string, status: PtwStatus) => {
    const target = permits.find((p) => p.id === id);
    if (!target) return;
    const updated: SitePtwRecord = { ...target, status };
    void persistUpsert(updated, permits.map((p) => (p.id === id ? updated : p)));
  };

  const removePermit = (id: string) => {
    const next = permits.filter((p) => p.id !== id);
    void persistDelete(id, next);
    setSelectedId(next[0]?.id ?? null);
  };

  const sealPermit = async () => {
    if (!activePermit) return;
    const hash = await sha256Hex(
      JSON.stringify({
        projectId,
        permitNumber: activePermit.permitNumber,
        category: activePermit.category,
        status: activePermit.status,
        liveWind,
        windLockout,
        gasLockout,
        sealedAt: new Date().toISOString(),
      })
    );
    const sealed: SitePtwRecord = { ...activePermit, sha256: hash };
    await persistUpsert(sealed, permits.map((p) => (p.id === activePermit.id ? sealed : p)));
  };

  return (
    <div className="min-h-[75vh] bg-zinc-950 text-zinc-100 p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            {projectName} {projectId ? `• ${projectId}` : ""} {syncNotice ? `• ${syncNotice}` : ""}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mt-0.5">
            Permit to Work (PTW) & Site Safety Interlocks
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Close Form" : "Issue New Permit"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
          <div className="text-sm font-medium">Create Permit to Work</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Activity Title (e.g. Facade Scaffolding Erection)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PtwCategory)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            >
              <option value="WORK_AT_HEIGHT">Work at Height</option>
              <option value="HEAVY_CRANE_LIFT">Heavy Crane Lift</option>
              <option value="CONFINED_SPACE">Confined Space</option>
              <option value="HOT_WORK_WELDING">Hot Work / Welding</option>
            </select>
            <input
              required
              value={locationZone}
              onChange={(e) => setLocationZone(e.target.value)}
              placeholder="Work Zone / Level"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={contractor}
              onChange={(e) => setContractor(e.target.value)}
              placeholder="Executing Agency"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={supervisor}
              onChange={(e) => setSupervisor(e.target.value)}
              placeholder="Responsible Safety Supervisor"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
            >
              Issue Permit
            </button>
          </div>
        </form>
      )}

      {permits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-2">
          <HardHat className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="text-sm font-medium text-zinc-200">No active permits for {projectName}</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Issue a Permit to Work before starting height, crane, confined space, or hot-work operations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            {permits.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  activePermit?.id === p.id
                    ? "border-zinc-500 bg-zinc-900"
                    : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-semibold text-zinc-100">{p.permitNumber}</span>
                  <span className="text-zinc-400">{p.status}</span>
                </div>
                <div className="text-xs text-zinc-300 mt-1 truncate">{p.title}</div>
                <div className="text-[11px] text-zinc-500 mt-1">{p.locationZone}</div>
              </button>
            ))}
          </div>

          {activePermit && (
            <div className="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-zinc-400">
                    {activePermit.permitNumber} • {activePermit.category}
                  </div>
                  <h2 className="text-lg font-semibold mt-0.5">{activePermit.title}</h2>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Zone: {activePermit.locationZone} • Agency: {activePermit.contractor} • Lead: {activePermit.supervisor}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removePermit(activePermit.id)}
                  className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 space-y-1 block">
                  <span className="text-[11px] font-mono text-zinc-400">Measured Wind (m/s)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={windSpeedMs}
                    onChange={(e) => setWindSpeedMs(e.target.value)}
                    className="w-full bg-transparent text-base font-mono font-semibold text-zinc-100 focus:outline-none"
                  />
                </label>
                <label className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 space-y-1 block">
                  <span className="text-[11px] font-mono text-zinc-400">Confined O₂ (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={o2Pct}
                    onChange={(e) => setO2Pct(e.target.value)}
                    className="w-full bg-transparent text-base font-mono font-semibold text-zinc-100 focus:outline-none"
                  />
                </label>
                <label className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 space-y-1 block">
                  <span className="text-[11px] font-mono text-zinc-400">LEL Gas (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={lelPct}
                    onChange={(e) => setLelPct(e.target.value)}
                    className="w-full bg-transparent text-base font-mono font-semibold text-zinc-100 focus:outline-none"
                  />
                </label>
              </div>

              <div
                className={`rounded-xl border p-3.5 text-xs font-mono ${
                  windLockout || gasLockout
                    ? "border-red-500/40 bg-red-500/10 text-red-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {windLockout
                  ? `HOLD: Measured wind (${liveWind} m/s) reached permit lockout threshold (${activePermit.windThresholdMs} m/s, IS 875 reference). Suspend lifting/height work.`
                  : gasLockout
                  ? "HOLD: Confined-space atmosphere outside safe band (O₂ 19.5–23.5%, LEL < 10%). Evacuate & ventilate."
                  : "CLEAR: Entered field readings are within permit safety thresholds."}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(["ACTIVE", "SUSPENDED", "CLOSED"] as PtwStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateStatus(activePermit.id, st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                      activePermit.status === st
                        ? "border-zinc-300 bg-zinc-100 text-zinc-950 font-semibold"
                        : "border-zinc-700 bg-zinc-950 text-zinc-300"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void sealPermit()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-mono text-zinc-100 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Compute SHA-256 Digest
                </button>
                {activePermit.sha256 && (
                  <span className="text-[11px] font-mono text-emerald-300">
                    SHA-256: {activePermit.sha256.slice(0, 24)}…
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
