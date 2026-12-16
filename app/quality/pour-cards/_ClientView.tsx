"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { loadFieldRegister, subscribeFieldRegister, syncDeleteFieldRecord, syncUpsertFieldRecord } from "@/lib/v2/fieldLogClient";
import { SANDBOX_POUR_CARDS } from "@/lib/sandbox/referenceProject";
import { FlaskConical, Plus, ShieldCheck, Trash2 } from "lucide-react";

interface SitePourCard {
  id: string;
  pourCardNo: string;
  structuralLocation: string;
  gradeMpa: number;
  volumeM3: number;
  mixDesignRef: string;
  supplier: string;
  slumpMm: number;
  tempC: number;
  castingDate: string;
  cubeLoadsKn: [number, number, number];
  sha256: string | null;
}

const CUBE_AREA_MM2 = 150 * 150;

function evaluateCubes(loadsKn: [number, number, number], targetMpa: number) {
  const strengths = loadsKn.map((kn) => Number(((kn * 1000) / CUBE_AREA_MM2).toFixed(2)));
  const meanMpa = Number(((strengths[0] + strengths[1] + strengths[2]) / 3).toFixed(2));
  const maxDevPct =
    meanMpa > 0
      ? Number((Math.max(...strengths.map((s) => Math.abs(s - meanMpa) / meanMpa)) * 100).toFixed(1))
      : 0;
  const rangeOk = maxDevPct <= 15;
  const strengthOk = meanMpa >= targetMpa;
  return { strengths, meanMpa, maxDevPct, rangeOk, strengthOk };
}

async function sha256Hex(payload: string): Promise<string> {
  const buf = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function PourCardsClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [cards, setCards] = useState<SitePourCard[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [location, setLocation] = useState("");
  const [gradeMpa, setGradeMpa] = useState("30");
  const [volumeM3, setVolumeM3] = useState("");
  const [mixDesignRef, setMixDesignRef] = useState("");
  const [supplier, setSupplier] = useState("");
  const [slumpMm, setSlumpMm] = useState("100");
  const [tempC, setTempC] = useState("28");
  const [castingDate, setCastingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [c3, setC3] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<SitePourCard>("POUR_CARD", projectId, SANDBOX_POUR_CARDS).then((res) => {
      if (!active) return;
      setCards(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      if (res.source === "SUPABASE_CLOUD") setSyncNotice("Supabase Live Sync");
    });
    const unsubscribe = subscribeFieldRegister<SitePourCard>("POUR_CARD", projectId, (nextRecords) => {
      if (!active) return;
      setCards(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setSyncNotice(`Supabase Live Sync • ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SitePourCard, next: SitePourCard[]) => {
    setCards(next);
    const res = await syncUpsertFieldRecord("POUR_CARD", projectId, item, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Synced to Supabase");
  };

  const persistDelete = async (id: string, next: SitePourCard[]) => {
    setCards(next);
    const res = await syncDeleteFieldRecord("POUR_CARD", projectId, id, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Removed from Supabase");
  };

  const activeCard = useMemo(
    () => cards.find((c) => c.id === selectedId) || cards[0] || null,
    [cards, selectedId]
  );

  const evalResult = useMemo(
    () => (activeCard ? evaluateCubes(activeCard.cubeLoadsKn, activeCard.gradeMpa) : null),
    [activeCard]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) return;
    const seq = String(cards.length + 1).padStart(3, "0");
    const item: SitePourCard = {
      id: `pc_${Date.now().toString(36)}`,
      pourCardNo: `PC-${new Date().getFullYear()}-${seq}`,
      structuralLocation: location.trim(),
      gradeMpa: Math.max(15, Number(gradeMpa) || 25),
      volumeM3: Math.max(0, Number(volumeM3) || 0),
      mixDesignRef: mixDesignRef.trim() || "Site Mix",
      supplier: supplier.trim() || "RMC / Site Batching",
      slumpMm: Math.max(0, Number(slumpMm) || 0),
      tempC: Number(tempC) || 0,
      castingDate,
      cubeLoadsKn: [
        Math.max(0, Number(c1) || 0),
        Math.max(0, Number(c2) || 0),
        Math.max(0, Number(c3) || 0),
      ],
      sha256: null,
    };
    const next = [item, ...cards];
    void persistUpsert(item, next);
    setSelectedId(item.id);
    setLocation("");
    setVolumeM3("");
    setMixDesignRef("");
    setSupplier("");
    setC1("");
    setC2("");
    setC3("");
    setShowForm(false);
  };

  const sealCard = async () => {
    if (!activeCard || !evalResult) return;
    const hash = await sha256Hex(
      JSON.stringify({
        projectId,
        pourCardNo: activeCard.pourCardNo,
        gradeMpa: activeCard.gradeMpa,
        meanMpa: evalResult.meanMpa,
        maxDevPct: evalResult.maxDevPct,
        sealedAt: new Date().toISOString(),
      })
    );
    const sealed: SitePourCard = { ...activeCard, sha256: hash };
    await persistUpsert(sealed, cards.map((c) => (c.id === activeCard.id ? sealed : c)));
  };

  const removeCard = (id: string) => {
    const next = cards.filter((c) => c.id !== id);
    void persistDelete(id, next);
    setSelectedId(next[0]?.id ?? null);
  };

  return (
    <div className="min-h-[75vh] bg-zinc-950 text-zinc-100 p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            {projectName} {projectId ? `• ${projectId}` : ""} {syncNotice ? `• ${syncNotice}` : ""}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mt-0.5">
            Digital Pour Cards & IS 516 Cube Register
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Close Form" : "Log Pour Card"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
          <div className="text-sm font-medium">New Concrete Pour & 150mm Cube Entry</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Structural Element / Pour Zone"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 sm:col-span-2"
            />
            <input
              type="number"
              min="15"
              value={gradeMpa}
              onChange={(e) => setGradeMpa(e.target.value)}
              placeholder="Grade fck (MPa)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              value={volumeM3}
              onChange={(e) => setVolumeM3(e.target.value)}
              placeholder="Volume (m³)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={mixDesignRef}
              onChange={(e) => setMixDesignRef(e.target.value)}
              placeholder="Mix Design Ref"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Batching Plant / Supplier"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              value={slumpMm}
              onChange={(e) => setSlumpMm(e.target.value)}
              placeholder="Slump (mm)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="date"
              value={castingDate}
              onChange={(e) => setCastingDate(e.target.value)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              value={c1}
              onChange={(e) => setC1(e.target.value)}
              placeholder="Cube 1 Failure Load (kN)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              value={c2}
              onChange={(e) => setC2(e.target.value)}
              placeholder="Cube 2 Failure Load (kN)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              value={c3}
              onChange={(e) => setC3(e.target.value)}
              placeholder="Cube 3 Failure Load (kN)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              value={tempC}
              onChange={(e) => setTempC(e.target.value)}
              placeholder="Fresh Temp (°C)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
            >
              Save Pour Card
            </button>
          </div>
        </form>
      )}

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-2">
          <FlaskConical className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="text-sm font-medium text-zinc-200">No pour cards logged for {projectName}</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Log an actual concrete pour and 150mm cube crushing loads to evaluate IS 516 / IS 456 compliance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            {cards.map((c) => {
              const ev = evaluateCubes(c.cubeLoadsKn, c.gradeMpa);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                    activeCard?.id === c.id
                      ? "border-zinc-500 bg-zinc-900"
                      : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-zinc-100">{c.pourCardNo}</span>
                    <span className="text-zinc-400">M{c.gradeMpa}</span>
                  </div>
                  <div className="text-xs text-zinc-300 mt-1 truncate">{c.structuralLocation}</div>
                  <div className="text-[11px] font-mono text-zinc-500 mt-1">
                    Mean: {ev.meanMpa} MPa • {c.castingDate}
                  </div>
                </button>
              );
            })}
          </div>

          {activeCard && evalResult && (
            <div className="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-zinc-400">
                    {activeCard.pourCardNo} • M{activeCard.gradeMpa} • {activeCard.volumeM3} m³
                  </div>
                  <h2 className="text-lg font-semibold mt-0.5">{activeCard.structuralLocation}</h2>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    {activeCard.mixDesignRef} • {activeCard.supplier} • Slump {activeCard.slumpMm} mm • {activeCard.tempC} °C
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeCard(activeCard.id)}
                  className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {evalResult.strengths.map((mpa, idx) => (
                  <div key={idx} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                    <div className="text-[11px] font-mono text-zinc-500">
                      Cube {idx + 1} ({activeCard.cubeLoadsKn[idx]} kN)
                    </div>
                    <div className="text-lg font-semibold font-mono mt-1">{mpa} MPa</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                  <div className="text-[11px] font-mono text-zinc-400">Mean Compressive Strength</div>
                  <div
                    className={`text-xl font-semibold font-mono mt-1 ${
                      evalResult.strengthOk ? "text-emerald-300" : "text-red-300"
                    }`}
                  >
                    {evalResult.meanMpa} MPa (Target ≥ {activeCard.gradeMpa} MPa)
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                  <div className="text-[11px] font-mono text-zinc-400">IS 456 Cl. 15.4 Variation (≤ 15%)</div>
                  <div
                    className={`text-xl font-semibold font-mono mt-1 ${
                      evalResult.rangeOk ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    ±{evalResult.maxDevPct}% ({evalResult.rangeOk ? "PASS" : "RETEST REQUIRED"})
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void sealCard()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-mono text-zinc-100 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Compute SHA-256 Digest
                </button>
                {activeCard.sha256 && (
                  <span className="text-[11px] font-mono text-emerald-300">
                    SHA-256: {activeCard.sha256.slice(0, 24)}…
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
