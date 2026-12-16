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
import { SANDBOX_POUR_CARDS } from "@/lib/sandbox/referenceProject";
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

  const [cards, setCards] = useState<SitePourCard[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [liveSynced, setLiveSynced] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: Tone } | null>(null);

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
      setLiveSynced(res.source === "SUPABASE_CLOUD");
    });
    const unsubscribe = subscribeFieldRegister<SitePourCard>("POUR_CARD", projectId, (nextRecords) => {
      if (!active) return;
      setCards(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setLiveSynced(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: SitePourCard, next: SitePourCard[]) => {
    setCards(next);
    const res = await syncUpsertFieldRecord("POUR_CARD", projectId, item, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else if (!isSandboxMode()) setToast({ msg: `${item.pourCardNo} synced to Supabase`, tone: "good" });
    else setToast({ msg: `${item.pourCardNo} saved in sandbox`, tone: "neutral" });
  };

  const persistDelete = async (id: string, next: SitePourCard[]) => {
    setCards(next);
    const res = await syncDeleteFieldRecord("POUR_CARD", projectId, id, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else setToast({ msg: "Pour card removed", tone: "neutral" });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.pourCardNo.toLowerCase().includes(q) ||
        c.structuralLocation.toLowerCase().includes(q) ||
        c.supplier.toLowerCase().includes(q)
    );
  }, [cards, search]);

  const activeCard = useMemo(
    () => filtered.find((c) => c.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const totalVolume = cards.reduce((sum, c) => sum + (Number(c.volumeM3) || 0), 0);
  const passingCount = cards.filter((c) => {
    const ev = evaluateCubes(c.cubeLoadsKn, c.gradeMpa);
    return ev.rangeOk && ev.strengthOk;
  }).length;
  const sealedCount = cards.filter((c) => Boolean(c.sha256)).length;

  const previewEval = useMemo(() => {
    const loads: [number, number, number] = [Number(c1) || 0, Number(c2) || 0, Number(c3) || 0];
    if (loads.every((x) => x > 0)) return evaluateCubes(loads, Number(gradeMpa) || 30);
    return null;
  }, [c1, c2, c3, gradeMpa]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) return;
    const pourCardNo = `PC-${new Date().getFullYear()}-${String(cards.length + 1).padStart(3, "0")}`;
    const item: SitePourCard = {
      id: `pc_${Date.now().toString(36)}`,
      pourCardNo,
      structuralLocation: location.trim(),
      gradeMpa: Number(gradeMpa) || 30,
      volumeM3: Number(volumeM3) || 0,
      mixDesignRef: mixDesignRef.trim() || `M${gradeMpa}-STD`,
      supplier: supplier.trim() || "Site Batching Plant",
      slumpMm: Number(slumpMm) || 100,
      tempC: Number(tempC) || 28,
      castingDate,
      cubeLoadsKn: [Number(c1) || 0, Number(c2) || 0, Number(c3) || 0],
      sha256: null,
    };
    const next = [item, ...cards];
    setSelectedId(item.id);
    setLocation("");
    setVolumeM3("");
    setMixDesignRef("");
    setSupplier("");
    setC1("");
    setC2("");
    setC3("");
    setShowForm(false);
    void persistUpsert(item, next);
  };

  const handleSeal = async () => {
    if (!activeCard) return;
    const hash = await sha256Hex(JSON.stringify({ projectId, ...activeCard, sha256: undefined }));
    const sealed: SitePourCard = { ...activeCard, sha256: hash };
    await persistUpsert(
      sealed,
      cards.map((c) => (c.id === activeCard.id ? sealed : c))
    );
  };

  const removeCard = (id: string) => {
    const next = cards.filter((c) => c.id !== id);
    setSelectedId(next[0]?.id ?? null);
    void persistDelete(id, next);
  };

  const activeEval = activeCard ? evaluateCubes(activeCard.cubeLoadsKn, activeCard.gradeMpa) : null;

  return (
    <PageShell
      showFieldTabs
      title="Pour Cards & IS 516 Cubes"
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
          New Pour Card
        </button>
      }
    >
      <StatStrip
        items={[
          { label: "Total pours", value: String(cards.length), hint: "Recorded casts" },
          { label: "Concrete placed", value: `${totalVolume.toFixed(1)} m³`, hint: "Cumulative volume" },
          {
            label: "IS 516 pass rate",
            value: cards.length ? `${Math.round((passingCount / cards.length) * 100)}%` : "—",
            tone: cards.length && passingCount === cards.length ? "good" : "warn",
            hint: `${passingCount} of ${cards.length} compliant`,
          },
          { label: "SHA-256 sealed", value: `${sealedCount}/${cards.length}`, hint: "SHA-256 sealed archive" },
        ]}
      />

      <SplitRegister
        count={filtered.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search pour card, element, RMC supplier…"
        emptyState={
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">No pour cards logged</p>
            <p className="text-xs text-zinc-500">Log concrete placement, slump, temperature, and 28-day IS 516 cube loads.</p>
          </div>
        }
        list={filtered.map((card) => {
          const ev = evaluateCubes(card.cubeLoadsKn, card.gradeMpa);
          const hasCubes = card.cubeLoadsKn.some((k) => k > 0);
          const ok = ev.rangeOk && ev.strengthOk;
          const active = activeCard?.id === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setSelectedId(card.id)}
              className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                active ? "bg-zinc-900/90" : "hover:bg-zinc-900/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-100">{card.pourCardNo}</span>
                <StatusDot
                  label={!hasCubes ? "Pending test" : ok ? "IS 516 Pass" : "Review"}
                  tone={!hasCubes ? "neutral" : ok ? "good" : "danger"}
                />
              </div>
              <div className="mt-1 text-xs font-medium text-zinc-200 truncate">{card.structuralLocation}</div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>M{card.gradeMpa} · {card.volumeM3} m³</span>
                <span>{hasCubes ? `${ev.meanMpa} MPa` : card.castingDate}</span>
              </div>
            </button>
          );
        })}
        detail={
          activeCard && activeEval ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-zinc-100">{activeCard.pourCardNo}</span>
                    <StatusDot
                      label={
                        !activeCard.cubeLoadsKn.some((k) => k > 0)
                          ? "Awaiting 28d cubes"
                          : activeEval.rangeOk && activeEval.strengthOk
                          ? "IS 516 Compliant"
                          : "Non-Compliant"
                      }
                      tone={
                        !activeCard.cubeLoadsKn.some((k) => k > 0)
                          ? "neutral"
                          : activeEval.rangeOk && activeEval.strengthOk
                          ? "good"
                          : "danger"
                      }
                    />
                  </div>
                  <h2 className="text-base font-semibold text-zinc-100">{activeCard.structuralLocation}</h2>
                  <p className="text-xs text-zinc-400">
                    {activeCard.supplier} · Mix {activeCard.mixDesignRef}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeCard(activeCard.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {activeEval.strengths.map((mpa, idx) => (
                  <div key={idx} className="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
                    <div className="text-[11px] text-zinc-500">Cube {idx + 1}</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-zinc-100 tabular-nums">
                      {mpa > 0 ? `${mpa} MPa` : "—"}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {activeCard.cubeLoadsKn[idx] || 0} kN
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <DetailRow label="Design Grade" value={`M${activeCard.gradeMpa} (${activeCard.gradeMpa} MPa)`} mono />
                <DetailRow label="Mean Cube Strength" value={`${activeEval.meanMpa} MPa`} mono />
                <DetailRow
                  label="Max Deviation (IS 456 ≤ 15%)"
                  value={`${activeEval.maxDevPct}%`}
                  mono
                />
                <DetailRow label="Volume Placed" value={`${activeCard.volumeM3} m³`} mono />
                <DetailRow label="Slump / Concrete Temp" value={`${activeCard.slumpMm} mm · ${activeCard.tempC} °C`} mono />
                <DetailRow label="Casting Date" value={activeCard.castingDate} mono />
                <DetailRow
                  label="SHA-256 Evidence Hash"
                  value={activeCard.sha256 ? `${activeCard.sha256.slice(0, 24)}…` : "Unsealed"}
                  mono
                />
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSeal()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {activeCard.sha256 ? "Re-seal SHA-256" : "Seal SHA-256"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              Select a pour card to inspect IS 516 cube strengths.
            </div>
          )
        }
      />

      <SlideOverForm
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Log Concrete Pour Card"
        subtitle="150×150 mm cube crushing loads are automatically converted to MPa."
        onSubmit={handleCreate}
        submitLabel="Save Pour Card"
      >
        <div>
          <label className={labelClass}>Structural Element / Location</label>
          <input
            required
            className={inputClass}
            placeholder="e.g. Level 3 Slab · Grid A1–C4"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Grade (MPa)</label>
            <input type="number" className={inputClass} value={gradeMpa} onChange={(e) => setGradeMpa(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Volume (m³)</label>
            <input type="number" step="0.1" className={inputClass} value={volumeM3} onChange={(e) => setVolumeM3(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>RMC Supplier</label>
            <input className={inputClass} placeholder="Batching plant / vendor" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Mix Design Ref</label>
            <input className={inputClass} placeholder="e.g. M30-OPC53-04" value={mixDesignRef} onChange={(e) => setMixDesignRef(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>Slump (mm)</label>
            <input type="number" className={inputClass} value={slumpMm} onChange={(e) => setSlumpMm(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Temp (°C)</label>
            <input type="number" className={inputClass} value={tempC} onChange={(e) => setTempC(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Cast Date</label>
            <input type="date" className={inputClass} value={castingDate} onChange={(e) => setCastingDate(e.target.value)} />
          </div>
        </div>
        <div className="pt-2 border-t border-zinc-800/80 space-y-2">
          <label className={labelClass}>28-Day Cube Crushing Loads (kN — Optional)</label>
          <div className="grid grid-cols-3 gap-2.5">
            <input type="number" step="0.1" placeholder="Cube 1" className={inputClass} value={c1} onChange={(e) => setC1(e.target.value)} />
            <input type="number" step="0.1" placeholder="Cube 2" className={inputClass} value={c2} onChange={(e) => setC2(e.target.value)} />
            <input type="number" step="0.1" placeholder="Cube 3" className={inputClass} value={c3} onChange={(e) => setC3(e.target.value)} />
          </div>
          {previewEval && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-300">Mean {previewEval.meanMpa} MPa · Dev {previewEval.maxDevPct}%</span>
              <StatusDot
                label={previewEval.rangeOk && previewEval.strengthOk ? "Pass" : "Fail"}
                tone={previewEval.rangeOk && previewEval.strengthOk ? "good" : "danger"}
              />
            </div>
          )}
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
