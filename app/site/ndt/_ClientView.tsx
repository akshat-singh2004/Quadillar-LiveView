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
import { SANDBOX_NDT_READINGS } from "@/lib/sandbox/referenceProject";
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
import { Plus, Trash2 } from "lucide-react";

interface NdtReading {
  id: string;
  elementRef: string;
  designFck: number;
  pathLengthMm: number;
  transitTimeUs: number;
  reboundIndex: number;
  upvKmPerSec: number;
  sonrebMpa: number;
  gradeLabel: string;
  passed: boolean;
  createdAt: string;
  sha256: string;
}

async function sha256Hex(payload: string): Promise<string> {
  const buf = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function computeSonReb(pathMm: number, transitUs: number, rebound: number, fck: number) {
  const upvKmPerSec = transitUs > 0 ? Number((pathMm / transitUs).toFixed(2)) : 0;
  const vMs = upvKmPerSec * 1000;
  const sonrebMpa =
    vMs > 0 && rebound > 0
      ? Number((1.2e-9 * Math.pow(rebound, 1.4) * Math.pow(vMs, 2.6)).toFixed(2))
      : 0;
  let gradeLabel = "Doubtful (< 3.0 km/s)";
  if (upvKmPerSec >= 4.5) gradeLabel = "Excellent (≥ 4.5 km/s)";
  else if (upvKmPerSec >= 3.5) gradeLabel = "Good (3.5 – 4.5 km/s)";
  else if (upvKmPerSec >= 3.0) gradeLabel = "Medium (3.0 – 3.5 km/s)";
  const passed = upvKmPerSec >= 3.5 && sonrebMpa >= fck * 0.85;
  return { upvKmPerSec, sonrebMpa, gradeLabel, passed };
}

export default function NdtClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";

  const [readings, setReadings] = useState<NdtReading[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [liveSynced, setLiveSynced] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: Tone } | null>(null);

  const [elementRef, setElementRef] = useState("");
  const [designFck, setDesignFck] = useState("30");
  const [pathLengthMm, setPathLengthMm] = useState("300");
  const [transitTimeUs, setTransitTimeUs] = useState("");
  const [reboundIndex, setReboundIndex] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<NdtReading>("NDT", projectId, SANDBOX_NDT_READINGS).then((res) => {
      if (!active) return;
      setReadings(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      setLiveSynced(res.source === "SUPABASE_CLOUD");
    });
    const unsubscribe = subscribeFieldRegister<NdtReading>("NDT", projectId, (nextRecords) => {
      if (!active) return;
      setReadings(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setLiveSynced(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: NdtReading, next: NdtReading[]) => {
    setReadings(next);
    const res = await syncUpsertFieldRecord("NDT", projectId, item, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else if (!isSandboxMode()) setToast({ msg: `${item.elementRef} synced to Supabase`, tone: "good" });
    else setToast({ msg: `${item.elementRef} saved in sandbox`, tone: "neutral" });
  };

  const persistDelete = async (id: string, next: NdtReading[]) => {
    setReadings(next);
    const res = await syncDeleteFieldRecord("NDT", projectId, id, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else setToast({ msg: "NDT reading removed", tone: "neutral" });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return readings;
    return readings.filter(
      (r) => r.elementRef.toLowerCase().includes(q) || r.gradeLabel.toLowerCase().includes(q)
    );
  }, [readings, search]);

  const selected = useMemo(
    () => filtered.find((r) => r.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const preview = useMemo(() => {
    const p = Number(pathLengthMm) || 0;
    const t = Number(transitTimeUs) || 0;
    const r = Number(reboundIndex) || 0;
    const f = Number(designFck) || 30;
    if (p > 0 && t > 0 && r > 0) return computeSonReb(p, t, r, f);
    return null;
  }, [pathLengthMm, transitTimeUs, reboundIndex, designFck]);

  const passCount = readings.filter((r) => r.passed).length;
  const avgUpv = readings.length
    ? (readings.reduce((s, r) => s + r.upvKmPerSec, 0) / readings.length).toFixed(2)
    : "—";
  const avgMpa = readings.length
    ? (readings.reduce((s, r) => s + r.sonrebMpa, 0) / readings.length).toFixed(1)
    : "—";

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = Number(pathLengthMm) || 0;
    const t = Number(transitTimeUs) || 0;
    const r = Number(reboundIndex) || 0;
    const f = Number(designFck) || 30;
    if (!elementRef.trim() || p <= 0 || t <= 0 || r <= 0) return;
    const calc = computeSonReb(p, t, r, f);
    const createdAt = new Date().toISOString();
    const sha256 = await sha256Hex(
      JSON.stringify({ projectId, elementRef: elementRef.trim(), p, t, r, f, ...calc, createdAt })
    );
    const entry: NdtReading = {
      id: `ndt_${Date.now().toString(36)}`,
      elementRef: elementRef.trim(),
      designFck: f,
      pathLengthMm: p,
      transitTimeUs: t,
      reboundIndex: r,
      ...calc,
      createdAt,
      sha256,
    };
    const next = [entry, ...readings];
    setSelectedId(entry.id);
    setElementRef("");
    setTransitTimeUs("");
    setReboundIndex("");
    setShowForm(false);
    void persistUpsert(entry, next);
  };

  const removeReading = (id: string) => {
    const next = readings.filter((r) => r.id !== id);
    setSelectedId(next[0]?.id ?? null);
    void persistDelete(id, next);
  };

  return (
    <PageShell
      showFieldTabs
      title="NDT Testing (IS 13311 & SonReb)"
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
          Log Reading
        </button>
      }
    >
      <StatStrip
        items={[
          { label: "Total readings", value: String(readings.length), hint: "Auto-sealed SHA-256" },
          {
            label: "Compliant",
            value: `${passCount}/${readings.length}`,
            tone: readings.length && passCount === readings.length ? "good" : "warn",
            hint: "UPV ≥ 3.5 & ≥ 85% fck",
          },
          { label: "Mean UPV", value: avgUpv === "—" ? "—" : `${avgUpv} km/s`, hint: "IS 13311 Part 1" },
          { label: "Mean SonReb", value: avgMpa === "—" ? "—" : `${avgMpa} MPa`, hint: "Combined estimate" },
        ]}
      />

      <SplitRegister
        count={filtered.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search element or concrete grade…"
        emptyState={
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">No NDT readings</p>
            <p className="text-xs text-zinc-500">Enter UPV path length, transit time, and rebound number to compute SonReb strength.</p>
          </div>
        }
        list={filtered.map((r) => {
          const active = selected?.id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                active ? "bg-zinc-900/90" : "hover:bg-zinc-900/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-100 truncate">{r.elementRef}</span>
                <StatusDot label={r.passed ? "Pass" : "Core Test"} tone={r.passed ? "good" : "danger"} />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>{r.upvKmPerSec.toFixed(2)} km/s · R={r.reboundIndex}</span>
                <span className="text-zinc-300">{r.sonrebMpa} MPa</span>
              </div>
            </button>
          );
        })}
        detail={
          selected ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-semibold text-zinc-100">{selected.elementRef}</h2>
                    <StatusDot
                      label={selected.passed ? "IS 13311 Pass" : "Core Test Required"}
                      tone={selected.passed ? "good" : "danger"}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">{selected.gradeLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeReading(selected.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>

              <div>
                <DetailRow label="Design Characteristic Strength" value={`M${selected.designFck} (${selected.designFck} MPa)`} mono />
                <DetailRow label="UPV Velocity" value={`${selected.upvKmPerSec.toFixed(2)} km/s`} mono />
                <DetailRow label="Path Length / Transit Time" value={`${selected.pathLengthMm} mm / ${selected.transitTimeUs} µs`} mono />
                <DetailRow label="Rebound Hammer Index (R)" value={String(selected.reboundIndex)} mono />
                <DetailRow label="SonReb Estimated Strength" value={`${selected.sonrebMpa} MPa`} mono />
                <DetailRow
                  label="Recorded"
                  value={new Date(selected.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                />
                <DetailRow label="SHA-256 Evidence Hash" value={`${selected.sha256.slice(0, 24)}…`} mono />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              Select an NDT reading to inspect IS 13311 UPV and SonReb calculations.
            </div>
          )
        }
      />

      <SlideOverForm
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Log IS 13311 UPV & Rebound Reading"
        subtitle="Automatically computes pulse velocity, SonReb MPa, and SHA-256 seal."
        onSubmit={(e) => void handleCreate(e)}
        submitLabel="Seal & Save Reading"
      >
        <div>
          <label className={labelClass}>Structural Element</label>
          <input
            required
            className={inputClass}
            placeholder="e.g. Column C-12 · Basement 1"
            value={elementRef}
            onChange={(e) => setElementRef(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Design Grade fck (MPa)</label>
            <input required type="number" className={inputClass} value={designFck} onChange={(e) => setDesignFck(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Path Length (mm)</label>
            <input required type="number" className={inputClass} value={pathLengthMm} onChange={(e) => setPathLengthMm(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Transit Time (µs)</label>
            <input required type="number" step="0.1" className={inputClass} placeholder="e.g. 72.5" value={transitTimeUs} onChange={(e) => setTransitTimeUs(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Rebound Index (R)</label>
            <input required type="number" step="0.5" className={inputClass} placeholder="e.g. 38" value={reboundIndex} onChange={(e) => setReboundIndex(e.target.value)} />
          </div>
        </div>
        {preview && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 space-y-1 text-xs font-mono">
            <div className="flex items-center justify-between">
              <span className="text-zinc-300">{preview.upvKmPerSec} km/s · {preview.sonrebMpa} MPa</span>
              <StatusDot label={preview.passed ? "Pass" : "Fail"} tone={preview.passed ? "good" : "danger"} />
            </div>
            <div className="text-[11px] text-zinc-500">{preview.gradeLabel}</div>
          </div>
        )}
      </SlideOverForm>

      <ToastNotice
        message={toast?.msg || null}
        tone={toast?.tone || "neutral"}
        onDismiss={() => setToast(null)}
      />
    </PageShell>
  );
}
