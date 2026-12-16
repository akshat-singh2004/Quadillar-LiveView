"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import {
  loadFieldRegister,
  subscribeFieldRegister,
  syncDeleteFieldRecord,
  syncUpsertFieldRecord,
} from "@/lib/v2/fieldLogClient";
import { SANDBOX_PTW_RECORDS } from "@/lib/sandbox/referenceProject";
import {
  DetailRow,
  PageShell,
  SlideOverForm,
  SplitRegister,
  StatStrip,
  StatusDot,
  ToastNotice,
  inputClass,
  labelClass,
  type Tone,
} from "@/components/ui/primitives";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";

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

const CATEGORY_LABELS: Record<PtwCategory, string> = {
  WORK_AT_HEIGHT: "Work at Height",
  HEAVY_CRANE_LIFT: "Heavy Crane Lift",
  CONFINED_SPACE: "Confined Space",
  HOT_WORK_WELDING: "Hot Work / Welding",
};

async function sha256Hex(payload: string): Promise<string> {
  const buf = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function ptwTone(s: PtwStatus): Tone {
  if (s === "ACTIVE") return "good";
  if (s === "SUSPENDED") return "danger";
  return "neutral";
}

export default function PtwClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";

  const [permits, setPermits] = useState<SitePtwRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [liveSynced, setLiveSynced] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: Tone } | null>(null);

  const [windSpeedMs, setWindSpeedMs] = useState("6");
  const [o2Pct, setO2Pct] = useState("20.9");
  const [lelPct, setLelPct] = useState("0");

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PtwCategory>("WORK_AT_HEIGHT");
  const [locationZone, setLocationZone] = useState("");
  const [contractor, setContractor] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [windThresholdMs, setWindThresholdMs] = useState("10");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<SitePtwRecord>("PTW", projectId, SANDBOX_PTW_RECORDS).then((res) => {
      if (!active) return;
      setPermits(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      setLiveSynced(res.source === "SUPABASE_CLOUD");
    });
    const unsubscribe = subscribeFieldRegister<SitePtwRecord>("PTW", projectId, (nextRecords) => {
      if (!active) return;
      setPermits(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setLiveSynced(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SitePtwRecord, next: SitePtwRecord[]) => {
    setPermits(next);
    const res = await syncUpsertFieldRecord("PTW", projectId, item, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else if (!isSandboxMode()) setToast({ msg: `${item.permitNumber} synced to Supabase`, tone: "good" });
    else setToast({ msg: `${item.permitNumber} saved in sandbox`, tone: "neutral" });
  };

  const persistDelete = async (id: string, next: SitePtwRecord[]) => {
    setPermits(next);
    const res = await syncDeleteFieldRecord("PTW", projectId, id, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else setToast({ msg: "Permit removed", tone: "neutral" });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return permits;
    return permits.filter(
      (p) =>
        p.permitNumber.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.locationZone.toLowerCase().includes(q)
    );
  }, [permits, search]);

  const activePermit = useMemo(
    () => filtered.find((p) => p.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const windNum = Number(windSpeedMs) || 0;
  const o2Num = Number(o2Pct) || 20.9;
  const lelNum = Number(lelPct) || 0;
  const gasUnsafe = o2Num < 19.5 || o2Num > 23.5 || lelNum >= 10;

  const isPermitBreached = (p: SitePtwRecord) => {
    if (p.status !== "ACTIVE") return false;
    if ((p.category === "WORK_AT_HEIGHT" || p.category === "HEAVY_CRANE_LIFT") && windNum > p.windThresholdMs) {
      return true;
    }
    if ((p.category === "CONFINED_SPACE" || p.category === "HOT_WORK_WELDING") && gasUnsafe) {
      return true;
    }
    return false;
  };

  const activeCount = permits.filter((p) => p.status === "ACTIVE").length;
  const breachedCount = permits.filter(isPermitBreached).length;
  const sealedCount = permits.filter((p) => Boolean(p.sha256)).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locationZone.trim()) return;
    const permitNumber = `PTW-${new Date().getFullYear()}-${String(permits.length + 1).padStart(3, "0")}`;
    const item: SitePtwRecord = {
      id: `ptw_${Date.now().toString(36)}`,
      permitNumber,
      title: title.trim(),
      category,
      locationZone: locationZone.trim(),
      contractor: contractor.trim() || "Assigned Contractor",
      supervisor: supervisor.trim() || "Site Safety Officer",
      windThresholdMs: Math.max(1, Number(windThresholdMs) || 10),
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...permits];
    setSelectedId(item.id);
    setTitle("");
    setLocationZone("");
    setContractor("");
    setSupervisor("");
    setShowForm(false);
    void persistUpsert(item, next);
  };

  const updateStatus = (id: string, status: PtwStatus) => {
    const target = permits.find((p) => p.id === id);
    if (!target) return;
    const updated: SitePtwRecord = { ...target, status };
    void persistUpsert(
      updated,
      permits.map((p) => (p.id === id ? updated : p))
    );
  };

  const removePermit = (id: string) => {
    const next = permits.filter((p) => p.id !== id);
    setSelectedId(next[0]?.id ?? null);
    void persistDelete(id, next);
  };

  const handleSeal = async () => {
    if (!activePermit) return;
    const hash = await sha256Hex(JSON.stringify({ projectId, ...activePermit, sha256: undefined }));
    const sealed: SitePtwRecord = { ...activePermit, sha256: hash };
    await persistUpsert(
      sealed,
      permits.map((p) => (p.id === activePermit.id ? sealed : p))
    );
  };

  return (
    <PageShell
      showFieldTabs
      title="Permit to Work"
      subtitle={`${projectName}${projectId ? ` · ${projectId}` : ""}`}
      status={
        liveSynced ? (
          <StatusDot label="Live sync" tone="good" />
        ) : isSandboxMode() ? (
          <StatusDot label="Sandbox local" tone="warn" />
        ) : undefined
      }
      action={
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Issue Permit
        </button>
      }
    >
      <StatStrip
        items={[
          { label: "Total permits", value: String(permits.length), hint: "High-risk work log" },
          { label: "Active", value: String(activeCount), tone: "good", hint: "Authorized on site" },
          {
            label: "Interlock alerts",
            value: String(breachedCount),
            tone: breachedCount > 0 ? "danger" : "good",
            hint: breachedCount > 0 ? "Threshold exceeded" : "Within safe envelope",
          },
          { label: "SHA-256 sealed", value: `${sealedCount}/${permits.length}`, hint: "Audit trail" },
        ]}
      />

      {/* Quiet Environmental Interlock Check Bar */}
      <div className="rounded-xl border border-zinc-800/80 bg-[#0D0D10] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-zinc-400">
          Site safety check — enter live wind and gas readings to evaluate active permits
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-zinc-400">
            <span>Wind (m/s)</span>
            <input
              type="number"
              step="0.5"
              value={windSpeedMs}
              onChange={(e) => setWindSpeedMs(e.target.value)}
              className="w-16 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
            />
          </label>
          <label className="flex items-center gap-1.5 text-zinc-400">
            <span>O₂ (%)</span>
            <input
              type="number"
              step="0.1"
              value={o2Pct}
              onChange={(e) => setO2Pct(e.target.value)}
              className="w-16 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
            />
          </label>
          <label className="flex items-center gap-1.5 text-zinc-400">
            <span>LEL (%)</span>
            <input
              type="number"
              step="0.5"
              value={lelPct}
              onChange={(e) => setLelPct(e.target.value)}
              className="w-16 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
            />
          </label>
        </div>
      </div>

      <SplitRegister
        count={filtered.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search permit no., scope, zone…"
        emptyState={
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">No permits issued</p>
            <p className="text-xs text-zinc-500">Issue high-risk work permits with wind and confined-space interlocks.</p>
          </div>
        }
        list={filtered.map((p) => {
          const breached = isPermitBreached(p);
          const active = activePermit?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                active ? "bg-zinc-900/90" : "hover:bg-zinc-900/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-100">{p.permitNumber}</span>
                <StatusDot
                  label={breached ? "Interlock Breach" : p.status}
                  tone={breached ? "danger" : ptwTone(p.status)}
                />
              </div>
              <div className="mt-1 text-xs font-medium text-zinc-200 truncate">{p.title}</div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                <span className="truncate">{p.locationZone}</span>
                <span className="shrink-0">{CATEGORY_LABELS[p.category]}</span>
              </div>
            </button>
          );
        })}
        detail={
          activePermit ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-zinc-100">{activePermit.permitNumber}</span>
                    <StatusDot
                      label={isPermitBreached(activePermit) ? "Interlock Breach — Suspend" : activePermit.status}
                      tone={isPermitBreached(activePermit) ? "danger" : ptwTone(activePermit.status)}
                    />
                  </div>
                  <h2 className="text-base font-semibold text-zinc-100">{activePermit.title}</h2>
                  <p className="text-xs text-zinc-400">
                    {CATEGORY_LABELS[activePermit.category]} · {activePermit.locationZone}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => removePermit(activePermit.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>

              <div>
                <DetailRow label="Contractor" value={activePermit.contractor} />
                <DetailRow label="Safety Supervisor" value={activePermit.supervisor} />
                <DetailRow label="Max Wind Threshold" value={`${activePermit.windThresholdMs} m/s`} mono />
                <DetailRow
                  label="Current Site Reading"
                  value={`Wind ${windNum} m/s · O₂ ${o2Num}% · LEL ${lelNum}%`}
                  mono
                />
                <DetailRow
                  label="Issued"
                  value={new Date(activePermit.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                />
                <DetailRow
                  label="SHA-256 Evidence Hash"
                  value={activePermit.sha256 ? `${activePermit.sha256.slice(0, 24)}…` : "Unsealed"}
                  mono
                />
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(["ACTIVE", "SUSPENDED", "CLOSED"] as PtwStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateStatus(activePermit.id, st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        activePermit.status === st
                          ? "bg-zinc-100 text-zinc-950"
                          : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSeal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {activePermit.sha256 ? "Re-seal SHA-256" : "Seal SHA-256"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              Select a permit to review interlock thresholds or change status.
            </div>
          )
        }
      />

      <SlideOverForm
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Issue Permit to Work"
        subtitle="Set category and wind limits for high-risk site activities."
        onSubmit={handleCreate}
        submitLabel="Issue Permit"
      >
        <div>
          <label className={labelClass}>Work Scope Title</label>
          <input
            required
            className={inputClass}
            placeholder="e.g. Tower Crane Steel Girder Erection"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Hazard Category</label>
            <select
              className={inputClass}
              value={category}
              onChange={(e) => setCategory(e.target.value as PtwCategory)}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Wind Cutoff (m/s)</label>
            <input
              type="number"
              step="0.5"
              className={inputClass}
              value={windThresholdMs}
              onChange={(e) => setWindThresholdMs(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Location / Zone</label>
          <input
            required
            className={inputClass}
            placeholder="e.g. Block B Roof Edge"
            value={locationZone}
            onChange={(e) => setLocationZone(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Contractor</label>
            <input className={inputClass} value={contractor} onChange={(e) => setContractor(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Safety Supervisor</label>
            <input className={inputClass} value={supervisor} onChange={(e) => setSupervisor(e.target.value)} />
          </div>
        </div>
      </SlideOverForm>

      <ToastNotice
        message={toast?.msg || null}
        tone={toast?.tone || "neutral"}
        onDismiss={() => setToast(null)}
      />
    </PageShell>
  );
}
