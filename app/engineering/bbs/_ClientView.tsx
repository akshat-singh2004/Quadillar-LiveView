"use client";

import React, { useEffect, useState } from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import Link from "next/link";
import { ArrowLeft, Calculator, CheckCircle2, Loader2, Plus, ShieldAlert, Trash2, Upload } from "lucide-react";
import type { BbsCalculationResult, BbsShapeCode, RawBbsItem } from "@/lib/v2/is2502BbsEngine";

const STANDARD_DIAS = [8, 10, 12, 16, 20, 25, 28, 32];
const SHAPES: Array<{ code: BbsShapeCode; label: string }> = [
  { code: "STRAIGHT", label: "Straight Bar (Auto 12m Lap)" },
  { code: "L_BEND", label: "90° L-Bend (-2d)" },
  { code: "U_BAR", label: "U-Bar (-4d)" },
  { code: "STIRRUP_RECT", label: "IS 13920 Stirrup (135° Hooks)" },
  { code: "CRANKED_SLAB", label: "Cranked Slab Bar (45°)" },
];

export default function ZeroGhostRebarBbsPage() {
  const [rows, setRows] = useState<RawBbsItem[]>(() =>
    isSandboxMode()
      ? [
          { barMark: "HQ-TG-01", memberRef: "L5 Cantilever Girder Grid C-3 (Main Top)", shapeCode: "STRAIGHT", diaMm: 25, count: 16, dimAMm: 14200, dimBMm: 0, dimCMm: 0, coverMm: 40 },
          { barMark: "HQ-TG-02", memberRef: "L5 Cantilever Girder Grid C-3 (Anchor Leg)", shapeCode: "L_BEND", diaMm: 20, count: 12, dimAMm: 8400, dimBMm: 1200, dimCMm: 0, coverMm: 40 },
          { barMark: "HQ-SW-03", memberRef: "Core Shear Wall Grid B-2 (IS 13920 Links)", shapeCode: "STIRRUP_RECT", diaMm: 10, count: 96, dimAMm: 450, dimBMm: 900, dimCMm: 0, coverMm: 40 },
        ]
      : [
          { barMark: "B-01", memberRef: "Beam / Column", shapeCode: "STRAIGHT", diaMm: 16, count: 6, dimAMm: 6000, dimBMm: 0, dimCMm: 0, coverMm: 40 },
        ]
  );
  const [wastagePct, setWastagePct] = useState<string>("3");
  const [ratePerMtInr, setRatePerMtInr] = useState<string>("64000");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BbsCalculationResult | null>(null);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        barMark: `B-${String(prev.length + 1).padStart(2, "0")}`,
        memberRef: "RCC Member",
        shapeCode: "STIRRUP_RECT",
        diaMm: 8,
        count: 15,
        dimAMm: 230,
        dimBMm: 450,
        dimCMm: 0,
        coverMm: 40,
      },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<RawBbsItem>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const computeBbs = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/rebar-bbs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: rows,
          wastagePct: Number(wastagePct) || 3,
          ratePerMtInr: Number(ratePerMtInr) || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `BBS computation failed (HTTP ${res.status})`);
      else setResult(json as BbsCalculationResult);
    } finally {
      setBusy(false);
    }
  };

  const handleCsvUpload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("wastagePct", wastagePct || "3");
      if (ratePerMtInr) form.append("ratePerMtInr", ratePerMtInr);
      const res = await fetch("/api/v2/rebar-bbs", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `CSV BBS import failed (HTTP ${res.status})`);
      else setResult(json as BbsCalculationResult);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (isSandboxMode()) {
      void computeBbs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 pb-24 lg:pb-10">
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            IS 2502:1963 • IS 456:2000 • IS 13920 Ductile Detailing
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
            Deterministic Rebar Bar Bending Schedule (BBS)
          </h1>
          <p className="text-xs text-zinc-400">
            Exact cut lengths, bend deductions, 12m stock 50d lap splicing, diameter-wise steel tonnage (d²/162.2), and BSA-63 SHA-256 verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/console"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Console
          </Link>
          <label className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import BBS .CSV
            <input aria-label="Field input"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleCsvUpload(f);
              }}
              className="hidden"
            />
          </label>
          <button
            onClick={() => void computeBbs()}
            disabled={busy || rows.length === 0}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
            Compute IS 2502 BBS
          </button>
        </div>
      </div>

      {/* Global Parameters & Interactive Input Grid */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Rolling / Cut Wastage (%)
            </label>
            <input aria-label="Field input"
              type="number"
              min="0"
              max="15"
              step="0.5"
              value={wastagePct}
              onChange={(e) => setWastagePct(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[16px] sm:text-xs tabular-nums text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Fe-550D Steel Rate (₹ / MT)
            </label>
            <input aria-label="Field input"
              type="number"
              min="0"
              step="500"
              value={ratePerMtInr}
              onChange={(e) => setRatePerMtInr(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[16px] sm:text-xs tabular-nums text-white"
            />
          </div>
          <button
            type="button"
            onClick={addRow}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Bar Mark Row
          </button>
        </div>

        <div className="space-y-2.5">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-black/35 border border-white/10 p-3 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-9 gap-2 items-end text-xs"
            >
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Mark</label>
                <input aria-label="Field input"
                  value={row.barMark}
                  onChange={(e) => updateRow(idx, { barMark: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Member</label>
                <input aria-label="Field input"
                  value={row.memberRef}
                  onChange={(e) => updateRow(idx, { memberRef: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs"
                />
              </div>
              <div className="col-span-2 lg:col-span-2">
                <label className="block text-[10px] text-zinc-400 mb-1">Shape Code</label>
                <select aria-label="Select option"
                  value={row.shapeCode}
                  onChange={(e) => updateRow(idx, { shapeCode: e.target.value as BbsShapeCode })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white text-xs"
                >
                  {SHAPES.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Dia (mm)</label>
                <select aria-label="Select option"
                  value={row.diaMm}
                  onChange={(e) => updateRow(idx, { diaMm: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                >
                  {STANDARD_DIAS.map((d) => (
                    <option key={d} value={d}>
                      {d} mm
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Nos</label>
                <input aria-label="Field input"
                  type="number"
                  min="1"
                  value={row.count}
                  onChange={(e) => updateRow(idx, { count: Number(e.target.value) || 1 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Dim A (mm)</label>
                <input aria-label="Field input"
                  type="number"
                  min="0"
                  value={row.dimAMm}
                  onChange={(e) => updateRow(idx, { dimAMm: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">Dim B (mm)</label>
                <input aria-label="Field input"
                  type="number"
                  min="0"
                  value={row.dimBMm || 0}
                  onChange={(e) => updateRow(idx, { dimBMm: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                />
              </div>
              <div className="flex items-end gap-1.5">
                <div className="flex-1">
                  <label className="block text-[10px] text-zinc-400 mb-1">C / Cover</label>
                  <input aria-label="Field input"
                    type="number"
                    min="0"
                    value={row.shapeCode === "STIRRUP_RECT" ? row.coverMm ?? 40 : row.dimCMm || 0}
                    onChange={(e) =>
                      row.shapeCode === "STIRRUP_RECT"
                        ? updateRow(idx, { coverMm: Number(e.target.value) || 0 })
                        : updateRow(idx, { dimCMm: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-white/10 text-white tabular-nums text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                  title="Remove row"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <section className="rounded-3xl bg-zinc-900/80 border border-emerald-500/30 p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Certified IS 2502 Steel Takeoff
            </h2>
            <span className="text-[10px] font-mono text-zinc-400 truncate">
              BSA-63 SHA-256: {result.scheduleSha256}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Total Bars</div>
              <div className="text-lg font-semibold tabular-nums text-white mt-1">{result.totals.totalBars}</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Total Length</div>
              <div className="text-lg font-semibold tabular-nums text-white mt-1">{result.totals.totalLengthM} m</div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Net Steel Weight</div>
              <div className="text-lg font-semibold tabular-nums text-sky-400 mt-1">
                {result.totals.netWeightKg} kg ({result.totals.netWeightMt} MT)
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Gross (+{result.wastagePct}%)</div>
              <div className="text-lg font-semibold tabular-nums text-emerald-400 mt-1">
                {result.totals.grossWeightKg} kg ({result.totals.grossWeightMt} MT)
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5">
              <div className="text-[10px] text-zinc-400 uppercase">Estimated Steel Cost</div>
              <div className="text-lg font-semibold tabular-nums text-white mt-1">
                {result.totals.estimatedCostInr ? `₹${result.totals.estimatedCostInr.toLocaleString("en-IN")}` : "—"}
              </div>
            </div>
          </div>

          <div tabIndex={0} role="region" aria-label="Bar bending schedule table" className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400">
                  <th className="py-2 pr-3">Mark</th>
                  <th className="py-2 pr-3">Shape</th>
                  <th className="py-2 pr-3">Dia</th>
                  <th className="py-2 pr-3">Nos</th>
                  <th className="py-2 pr-3">Cut Length</th>
                  <th className="py-2 pr-3">Total (m)</th>
                  <th className="py-2 pr-3">Weight (kg)</th>
                  <th className="py-2">IS 2502 Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 tabular-nums">
                {result.rows.map((r, i) => (
                  <tr key={i} className="text-zinc-200">
                    <td className="py-2 pr-3 font-mono font-semibold text-white">{r.barMark}</td>
                    <td className="py-2 pr-3">{r.shapeCode}</td>
                    <td className="py-2 pr-3">{r.diaMm}mm</td>
                    <td className="py-2 pr-3">{r.count}</td>
                    <td className="py-2 pr-3 text-sky-300 font-semibold">{r.cutLengthMm} mm</td>
                    <td className="py-2 pr-3">{r.totalLengthM}</td>
                    <td className="py-2 pr-3 text-emerald-300 font-semibold">{r.totalWeightKg}</td>
                    <td className="py-2 font-mono text-[11px] text-zinc-400">{r.formulaNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {result.diameterSummary.map((d) => (
              <div key={d.diaMm} className="rounded-xl bg-zinc-950 border border-white/10 p-3 text-xs tabular-nums">
                <div className="font-semibold text-white">Ø {d.diaMm} mm Bar</div>
                <div className="text-emerald-400 mt-0.5">{d.grossWeightWithWastageKg} kg gross</div>
                <div className="text-[11px] text-zinc-400">{d.standard12mBars} × 12m stock bars</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
