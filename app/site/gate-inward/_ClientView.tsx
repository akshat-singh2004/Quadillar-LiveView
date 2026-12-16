"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { loadFieldRegister, subscribeFieldRegister, syncDeleteFieldRecord, syncUpsertFieldRecord } from "@/lib/v2/fieldLogClient";
import { SANDBOX_WEIGHBRIDGE_ENTRIES } from "@/lib/sandbox/referenceProject";
import { Plus, ShieldCheck, Trash2, Truck } from "lucide-react";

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

export default function GateInwardClientView() {
  const { activeProject } = useActiveProject();
  const projectId = activeProject?.projectId || "";
  const projectName = activeProject?.name || "Active Project";
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [tickets, setTickets] = useState<WeighbridgeEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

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
      if (res.source === "SUPABASE_CLOUD") setSyncNotice("Supabase Live Sync");
    });
    const unsubscribe = subscribeFieldRegister<WeighbridgeEntry>("WEIGHBRIDGE", projectId, (nextRecords) => {
      if (!active) return;
      setTickets(nextRecords);
      setSelectedId((prev) => (prev && nextRecords.some((r) => r.id === prev) ? prev : nextRecords[0]?.id ?? null));
      setSyncNotice(`Supabase Live Sync • ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [projectId]);

  const persistUpsert = async (item: WeighbridgeEntry, next: WeighbridgeEntry[]) => {
    setTickets(next);
    const res = await syncUpsertFieldRecord("WEIGHBRIDGE", projectId, item, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Synced to Supabase");
  };

  const persistDelete = async (id: string, next: WeighbridgeEntry[]) => {
    setTickets(next);
    const res = await syncDeleteFieldRecord("WEIGHBRIDGE", projectId, id, next);
    if (!res.ok && res.error) setSyncNotice(res.error);
    else if (!isSandboxMode()) setSyncNotice("Removed from Supabase");
  };

  const selected = useMemo(
    () => tickets.find((t) => t.id === selectedId) || tickets[0] || null,
    [tickets, selectedId]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleNo.trim() || !challanNo.trim()) return;
    const seq = String(tickets.length + 1).padStart(4, "0");
    const item: WeighbridgeEntry = {
      id: `wb_${Date.now().toString(36)}`,
      ticketNo: `WB-${new Date().getFullYear()}-${seq}`,
      vehicleNo: vehicleNo.trim().toUpperCase(),
      material: material.trim(),
      supplier: supplier.trim() || "Unassigned Supplier",
      challanNo: challanNo.trim(),
      targetZone: targetZone.trim() || "Main Material Yard",
      grossKg: Math.max(0, Number(grossKg) || 0),
      tareKg: Math.max(0, Number(tareKg) || 0),
      challanKg: Math.max(0, Number(challanKg) || 0),
      createdAt: new Date().toISOString(),
      sha256: null,
    };
    const next = [item, ...tickets];
    void persistUpsert(item, next);
    setSelectedId(item.id);
    setVehicleNo("");
    setSupplier("");
    setChallanNo("");
    setTargetZone("");
    setGrossKg("");
    setTareKg("");
    setChallanKg("");
    setShowForm(false);
  };

  const sealTicket = async () => {
    if (!selected) return;
    const netKg = Math.max(0, selected.grossKg - selected.tareKg);
    const varianceKg = netKg - selected.challanKg;
    const hash = await sha256Hex(
      JSON.stringify({
        projectId,
        ticketNo: selected.ticketNo,
        vehicleNo: selected.vehicleNo,
        challanNo: selected.challanNo,
        netKg,
        varianceKg,
        sealedAt: new Date().toISOString(),
      })
    );
    const sealed: WeighbridgeEntry = { ...selected, sha256: hash };
    await persistUpsert(sealed, tickets.map((t) => (t.id === selected.id ? sealed : t)));
  };

  const removeTicket = (id: string) => {
    const next = tickets.filter((t) => t.id !== id);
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
            Gate Inward & Weighbridge Reconciliation
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Close Form" : "Log Weighbridge Entry"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
          <div className="text-sm font-medium">Record Incoming Material Challan</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              placeholder="Vehicle No (e.g. UP32XX0000)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              required
              value={challanNo}
              onChange={(e) => setChallanNo(e.target.value)}
              placeholder="Supplier Challan No"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="Material Type"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Supplier / Vendor Name"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              min="0"
              value={grossKg}
              onChange={(e) => setGrossKg(e.target.value)}
              placeholder="Gross Weight (kg)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              min="0"
              value={tareKg}
              onChange={(e) => setTareKg(e.target.value)}
              placeholder="Tare Weight (kg)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              min="0"
              value={challanKg}
              onChange={(e) => setChallanKg(e.target.value)}
              placeholder="Challan Billed Qty (kg)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              value={targetZone}
              onChange={(e) => setTargetZone(e.target.value)}
              placeholder="Unloading Zone / Yard"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
            >
              Save Inward Slip
            </button>
          </div>
        </form>
      )}

      {tickets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-10 text-center space-y-2">
          <Truck className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="text-sm font-medium text-zinc-200">No weighbridge slips logged for {projectName}</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Log an actual delivery challan and gross/tare weights to reconcile site material shortages.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            {tickets.map((t) => {
              const net = Math.max(0, t.grossKg - t.tareKg);
              const diff = net - t.challanKg;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                    selected?.id === t.id
                      ? "border-zinc-500 bg-zinc-900"
                      : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-zinc-100">{t.ticketNo}</span>
                    <span className={diff < -100 ? "text-red-400" : "text-emerald-400"}>
                      {diff >= 0 ? `+${diff}` : diff} kg
                    </span>
                  </div>
                  <div className="text-xs text-zinc-300 mt-1">{t.vehicleNo} • {t.material}</div>
                  <div className="text-[11px] text-zinc-500 mt-1">Challan: {t.challanNo}</div>
                </button>
              );
            })}
          </div>

          {selected && (() => {
            const netKg = Math.max(0, selected.grossKg - selected.tareKg);
            const varianceKg = netKg - selected.challanKg;
            const variancePct =
              selected.challanKg > 0 ? Number(((varianceKg / selected.challanKg) * 100).toFixed(2)) : 0;
            const shortage = varianceKg < -100 || variancePct < -2;

            return (
              <div className="lg:col-span-8 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs text-zinc-400">
                      {selected.ticketNo} • Challan {selected.challanNo}
                    </div>
                    <h2 className="text-lg font-semibold mt-0.5">
                      {selected.vehicleNo} — {selected.material}
                    </h2>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      Supplier: {selected.supplier} • Yard: {selected.targetZone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTicket(selected.id)}
                    className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                    <div className="text-[11px] font-mono text-zinc-500">Gross</div>
                    <div className="text-base font-mono font-semibold mt-1">
                      {selected.grossKg.toLocaleString("en-IN")} kg
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                    <div className="text-[11px] font-mono text-zinc-500">Tare</div>
                    <div className="text-base font-mono font-semibold mt-1">
                      {selected.tareKg.toLocaleString("en-IN")} kg
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                    <div className="text-[11px] font-mono text-zinc-500">Net Actual</div>
                    <div className="text-base font-mono font-semibold mt-1 text-zinc-100">
                      {netKg.toLocaleString("en-IN")} kg
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                    <div className="text-[11px] font-mono text-zinc-500">Challan Qty</div>
                    <div className="text-base font-mono font-semibold mt-1 text-zinc-300">
                      {selected.challanKg.toLocaleString("en-IN")} kg
                    </div>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 text-xs font-mono ${
                    shortage
                      ? "border-red-500/40 bg-red-500/10 text-red-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  {shortage
                    ? `SHORTAGE FLAGGED: ${varianceKg} kg (${variancePct}%) below billed challan quantity.`
                    : `WITHIN TOLERANCE: Variance ${varianceKg >= 0 ? `+${varianceKg}` : varianceKg} kg (${variancePct}%).`}
                </div>

                <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void sealTicket()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-mono text-zinc-100 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Compute SHA-256 Digest
                  </button>
                  {selected.sha256 && (
                    <span className="text-[11px] font-mono text-emerald-300">
                      SHA-256: {selected.sha256.slice(0, 24)}…
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
