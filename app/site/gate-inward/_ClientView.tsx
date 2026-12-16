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
import { SANDBOX_WEIGHBRIDGE_ENTRIES } from "@/lib/sandbox/referenceProject";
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

interface WeighbridgeEntry {
  id: string;
  ticketNo: string;
  vehicleNo: string;
  material: string;
  supplier: string;
  challanNo: string;
  targetZone: string;
  grossKg: number;
  tareKg: number;
  challanKg: number;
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

function calcWeight(t: Pick<WeighbridgeEntry, "grossKg" | "tareKg" | "challanKg">) {
  const netKg = Math.max(0, (Number(t.grossKg) || 0) - (Number(t.tareKg) || 0));
  const varianceKg = netKg - (Number(t.challanKg) || 0);
  const variancePct = t.challanKg > 0 ? Number(((varianceKg / t.challanKg) * 100).toFixed(2)) : 0;
  const shortage = variancePct < -2;
  return { netKg, varianceKg, variancePct, shortage };
}

export default function GateInwardClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";

  const [tickets, setTickets] = useState<WeighbridgeEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [liveSynced, setLiveSynced] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: Tone } | null>(null);

  const [vehicleNo, setVehicleNo] = useState("");
  const [material, setMaterial] = useState("TMT Reinforcement Steel");
  const [supplier, setSupplier] = useState("");
  const [challanNo, setChallanNo] = useState("");
  const [targetZone, setTargetZone] = useState("");
  const [grossKg, setGrossKg] = useState("");
  const [tareKg, setTareKg] = useState("");
  const [challanKg, setChallanKg] = useState("");

  useEffect(() => {
    let active = true;
    void loadFieldRegister<WeighbridgeEntry>("WEIGHBRIDGE", projectId, SANDBOX_WEIGHBRIDGE_ENTRIES).then((res) => {
      if (!active) return;
      setTickets(res.records);
      setSelectedId(res.records[0]?.id ?? null);
      setLiveSynced(res.source === "SUPABASE_CLOUD");
    });
    const unsubscribe = subscribeFieldRegister<WeighbridgeEntry>("WEIGHBRIDGE", projectId, (nextRecords) => {
      if (!active) return;
      setTickets(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setLiveSynced(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: WeighbridgeEntry, next: WeighbridgeEntry[]) => {
    setTickets(next);
    const res = await syncUpsertFieldRecord("WEIGHBRIDGE", projectId, item, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else if (!isSandboxMode()) setToast({ msg: `${item.ticketNo} synced to Supabase`, tone: "good" });
    else setToast({ msg: `${item.ticketNo} saved in sandbox`, tone: "neutral" });
  };

  const persistDelete = async (id: string, next: WeighbridgeEntry[]) => {
    setTickets(next);
    const res = await syncDeleteFieldRecord("WEIGHBRIDGE", projectId, id, next);
    if (!res.ok && res.error) setToast({ msg: res.error, tone: "danger" });
    else setToast({ msg: "Weighbridge slip removed", tone: "neutral" });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketNo.toLowerCase().includes(q) ||
        t.vehicleNo.toLowerCase().includes(q) ||
        t.material.toLowerCase().includes(q) ||
        t.supplier.toLowerCase().includes(q)
    );
  }, [tickets, search]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const totalNetMt = tickets.reduce((s, t) => s + calcWeight(t).netKg, 0) / 1000;
  const shortageCount = tickets.filter((t) => calcWeight(t).shortage).length;
  const sealedCount = tickets.filter((t) => Boolean(t.sha256)).length;

  const previewWeight = useMemo(() => {
    const g = Number(grossKg) || 0;
    const t = Number(tareKg) || 0;
    const c = Number(challanKg) || 0;
    if (g > 0 && t > 0) return calcWeight({ grossKg: g, tareKg: t, challanKg: c });
    return null;
  }, [grossKg, tareKg, challanKg]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleNo.trim() || !grossKg) return;
    const ticketNo = `WB-${new Date().getFullYear()}-${String(tickets.length + 1).padStart(3, "0")}`;
    const item: WeighbridgeEntry = {
      id: `wb_${Date.now().toString(36)}`,
      ticketNo,
      vehicleNo: vehicleNo.trim().toUpperCase(),
      material: material.trim() || "Construction Material",
      supplier: supplier.trim() || "Approved Vendor",
      challanNo: challanNo.trim() || "CH-PENDING",
      targetZone: targetZone.trim() || "Main Laydown Yard",
      grossKg: Number(grossKg) || 0,
      tareKg: Number(tareKg) || 0,
      challanKg: Number(challanKg) || 0,
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...tickets];
    setSelectedId(item.id);
    setVehicleNo("");
    setSupplier("");
    setChallanNo("");
    setTargetZone("");
    setGrossKg("");
    setTareKg("");
    setChallanKg("");
    setShowForm(false);
    void persistUpsert(item, next);
  };

  const handleSeal = async () => {
    if (!selected) return;
    const hash = await sha256Hex(JSON.stringify({ projectId, ...selected, sha256: undefined }));
    const sealed: WeighbridgeEntry = { ...selected, sha256: hash };
    await persistUpsert(
      sealed,
      tickets.map((t) => (t.id === selected.id ? sealed : t))
    );
  };

  const removeTicket = (id: string) => {
    const next = tickets.filter((t) => t.id !== id);
    setSelectedId(next[0]?.id ?? null);
    void persistDelete(id, next);
  };

  const selectedCalc = selected ? calcWeight(selected) : null;

  return (
    <PageShell
      showFieldTabs
      title="Gate Inward & Weighbridge"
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
          New Weigh Slip
        </button>
      }
    >
      <StatStrip
        items={[
          { label: "Total slips", value: String(tickets.length), hint: "Gate inward entries" },
          { label: "Net received", value: `${totalNetMt.toFixed(2)} MT`, hint: "Gross minus tare" },
          {
            label: "Shortage alerts",
            value: String(shortageCount),
            tone: shortageCount > 0 ? "danger" : "good",
            hint: "Variance beyond -2%",
          },
          { label: "SHA-256 sealed", value: `${sealedCount}/${tickets.length}`, hint: "Audit trail" },
        ]}
      />

      <SplitRegister
        count={filtered.length}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search ticket, vehicle no., material…"
        emptyState={
          <div className="space-y-2">
            <p className="text-sm font-medium text-zinc-300">No weighbridge slips</p>
            <p className="text-xs text-zinc-500">Log vehicle gross/tare weights to detect delivery shortages against supplier challans.</p>
          </div>
        }
        list={filtered.map((t) => {
          const w = calcWeight(t);
          const active = selected?.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                active ? "bg-zinc-900/90" : "hover:bg-zinc-900/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-100">{t.ticketNo}</span>
                <StatusDot
                  label={w.shortage ? `Short ${w.variancePct}%` : "Verified"}
                  tone={w.shortage ? "danger" : "good"}
                  mono={w.shortage}
                />
              </div>
              <div className="mt-1 text-xs font-medium text-zinc-200 truncate">{t.material}</div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>{t.vehicleNo}</span>
                <span>{(w.netKg / 1000).toFixed(2)} MT</span>
              </div>
            </button>
          );
        })}
        detail={
          selected && selectedCalc ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold text-zinc-100">{selected.ticketNo}</span>
                    <StatusDot
                      label={selectedCalc.shortage ? "Shortage Flagged" : "Within Tolerance"}
                      tone={selectedCalc.shortage ? "danger" : "good"}
                    />
                  </div>
                  <h2 className="text-base font-semibold text-zinc-100">{selected.material}</h2>
                  <p className="text-xs text-zinc-400">
                    {selected.supplier} · Vehicle {selected.vehicleNo}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeTicket(selected.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-red-500/40 hover:text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>

              <div>
                <DetailRow label="Gross Weight" value={`${selected.grossKg.toLocaleString("en-IN")} kg`} mono />
                <DetailRow label="Tare Weight" value={`${selected.tareKg.toLocaleString("en-IN")} kg`} mono />
                <DetailRow label="Net Weight Received" value={`${selectedCalc.netKg.toLocaleString("en-IN")} kg`} mono />
                <DetailRow label="Challan Billed Weight" value={`${selected.challanKg.toLocaleString("en-IN")} kg`} mono />
                <DetailRow
                  label="Variance"
                  value={`${selectedCalc.varianceKg >= 0 ? "+" : ""}${selectedCalc.varianceKg.toLocaleString("en-IN")} kg (${selectedCalc.variancePct}%)`}
                  mono
                />
                <DetailRow label="Challan Ref / Target Zone" value={`${selected.challanNo} · ${selected.targetZone}`} />
                <DetailRow
                  label="SHA-256 Evidence Hash"
                  value={selected.sha256 ? `${selected.sha256.slice(0, 24)}…` : "Unsealed"}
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
                  {selected.sha256 ? "Re-seal SHA-256" : "Seal SHA-256"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              Select a weighbridge slip to inspect weights and variance.
            </div>
          )
        }
      />

      <SlideOverForm
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Log Gate Weighbridge Slip"
        subtitle="Net weight and challan shortage variance are calculated automatically."
        onSubmit={handleCreate}
        submitLabel="Save Weigh Slip"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Vehicle No.</label>
            <input required className={inputClass} placeholder="UP32 KN 4412" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Challan No.</label>
            <input className={inputClass} placeholder="CH-8841" value={challanNo} onChange={(e) => setChallanNo(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={labelClass}>Material</label>
          <input required className={inputClass} value={material} onChange={(e) => setMaterial(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Supplier</label>
            <input className={inputClass} placeholder="Vendor name" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Unload Zone</label>
            <input className={inputClass} placeholder="Steel Yard" value={targetZone} onChange={(e) => setTargetZone(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className={labelClass}>Gross (kg)</label>
            <input required type="number" className={inputClass} value={grossKg} onChange={(e) => setGrossKg(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Tare (kg)</label>
            <input required type="number" className={inputClass} value={tareKg} onChange={(e) => setTareKg(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Challan (kg)</label>
            <input type="number" className={inputClass} value={challanKg} onChange={(e) => setChallanKg(e.target.value)} />
          </div>
        </div>
        {previewWeight && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 flex items-center justify-between text-xs font-mono">
            <span className="text-zinc-300">Net {previewWeight.netKg.toLocaleString("en-IN")} kg</span>
            <StatusDot
              label={previewWeight.shortage ? `Short ${previewWeight.variancePct}%` : `Var ${previewWeight.variancePct}%`}
              tone={previewWeight.shortage ? "danger" : "good"}
            />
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
