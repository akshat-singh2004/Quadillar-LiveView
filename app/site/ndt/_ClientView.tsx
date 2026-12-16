"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { loadFieldRegister, subscribeFieldRegister, syncDeleteFieldRecord, syncUpsertFieldRecord } from "@/lib/v2/fieldLogClient";
import { SANDBOX_NDT_READINGS } from "@/lib/sandbox/referenceProject";
import { Activity, Plus, ShieldCheck, Trash2 } from "lucide-react";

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
  // Standard combined SonReb empirical reference model: f_c = 1.2 * 10^-9 * R^1.4 * (V_m_s)^2.6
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
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [readings, setReadings] = useState<NdtReading[]>([]);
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
      if (res.source === "SUPABASE_CLOUD") setSyncNotice("Supabase Live Sync");
    });
    const unsubscribe = subscribeFieldRegister<NdtReading>("NDT", projectId, (nextRecords) => {
      if (!active) return;
      setReadings(nextRecords);
      setSyncNotice(`Supabase Live Sync • ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: NdtReading, next: NdtReading[]) => {
    setReadings(next);
    const res = await syncUpsertFieldRecord("NDT", projectId, item, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Synced to Supabase");
  };

  const persistDelete = async (id: string, next: NdtReading[]) => {
    setReadings(next);
    const res = await syncDeleteFieldRecord("NDT", projectId, id, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Removed from Supabase");
  };

  const preview = useMemo(() => {
    const p = Number(pathLengthMm) || 0;
    const t = Number(transitTimeUs) || 0;
    const r = Number(reboundIndex) || 0;
    const f = Number(designFck) || 0;
    if (p <= 0 || t <= 0 || r <= 0) return null;
    return computeSonReb(p, t, r, f);
  }, [pathLengthMm, transitTimeUs, reboundIndex, designFck]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elementRef.trim() || !preview) return;
    const createdAt = new Date().toISOString();
    const sha256 = await sha256Hex(
      JSON.stringify({
        projectId,
        elementRef: elementRef.trim(),
        ...preview,
        createdAt,
      })
    );
    const entry: NdtReading = {
      id: `ndt_${Date.now().toString(36)}`,
      elementRef: elementRef.trim(),
      designFck: Number(designFck) || 0,
      pathLengthMm: Number(pathLengthMm) || 0,
      transitTimeUs: Number(transitTimeUs) || 0,
      reboundIndex: Number(reboundIndex) || 0,
      ...preview,
      createdAt,
      sha256,
    };
    void persistUpsert(entry, [entry, ...readings]);
    setElementRef("");
    setTransitTimeUs("");
    setReboundIndex("");
  };

  const removeReading = (id: string) => {
    void persistDelete(id, readings.filter((r) => r.id !== id));
  };

  return (
    <div className="min-h-[75vh] bg-zinc-950 text-zinc-100 p-4 sm:p-6 space-y-6">
      <div className="border-b border-zinc-800/80 pb-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
          {projectName} {projectId ? `• ${projectId}` : ""} {syncNotice ? `• ${syncNotice}` : ""}
        </div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mt-0.5">
          Non-Destructive Testing (IS 13311 UPV & SonReb)
        </h1>
      </div>

      <form onSubmit={(e) => void handleLog(e)} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
        <div className="text-sm font-medium">Enter Field UPV & Rebound Hammer Measurements</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            required
            value={elementRef}
            onChange={(e) => setElementRef(e.target.value)}
            placeholder="Structural Member (e.g. Col C4 L1)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            type="number"
            min="15"
            value={designFck}
            onChange={(e) => setDesignFck(e.target.value)}
            placeholder="Design fck (MPa)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            type="number"
            min="50"
            value={pathLengthMm}
            onChange={(e) => setPathLengthMm(e.target.value)}
            placeholder="Path Length (mm)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            required
            type="number"
            step="0.1"
            min="1"
            value={transitTimeUs}
            onChange={(e) => setTransitTimeUs(e.target.value)}
            placeholder="Transit Time (µs)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
          />
          <input
            required
            type="number"
            step="0.5"
            min="10"
            max="80"
            value={reboundIndex}
            onChange={(e) => setReboundIndex(e.target.value)}
            placeholder="Rebound Index (R)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
          />
        </div>

        {preview && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
              <div className="text-[11px] font-mono text-zinc-500">UPV Velocity</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{preview.upvKmPerSec} km/s</div>
              <div className="text-[11px] text-zinc-400">{preview.gradeLabel}</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
              <div className="text-[11px] font-mono text-zinc-500">Estimated SonReb Strength</div>
              <div className="text-lg font-mono font-semibold mt-0.5">{preview.sonrebMpa} MPa</div>
              <div className="text-[11px] text-zinc-400">Advisory IS 13311 reference</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 flex flex-col justify-between">
              <div className="text-[11px] font-mono text-zinc-500">Screening Verdict</div>
              <div className={`text-sm font-mono font-semibold ${preview.passed ? "text-emerald-300" : "text-amber-300"}`}>
                {preview.passed ? "MEETS 0.85 fck & UPV ≥ 3.5" : "HOLD — CORE / SEOR REVIEW"}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!preview}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Log & Seal NDT Reading
          </button>
        </div>
      </form>

      {readings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-2">
          <Activity className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="text-sm font-medium text-zinc-200">No NDT test readings logged for {projectName}</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Enter actual UPV transit time and Schmidt rebound index readings above to populate this project's NDT register.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {readings.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-zinc-100">
                  {r.elementRef} <span className="font-mono text-xs text-zinc-400">• M{r.designFck}</span>
                </div>
                <div className="text-xs font-mono text-zinc-400">
                  UPV {r.upvKmPerSec} km/s • SonReb {r.sonrebMpa} MPa • {r.gradeLabel}
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> SHA-256: {r.sha256.slice(0, 24)}…
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeReading(r.id)}
                className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
