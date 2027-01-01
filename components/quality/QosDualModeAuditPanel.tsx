"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import { downloadBcf3Package } from "@/lib/v2/bcfExportClient";
import type { BcfTopicInput } from "@/lib/v2/bcf3Engine";
import type {
  QosAuditReport,
  QosCaptureMode,
  QosFrequencyBucket,
} from "@/lib/v2/qosDefectFrequencyEngine";

const LIDAR_PLACEHOLDER =
  "globalId,elementTag,elementType,contractor,zone,deltaMm,defectType\n2O2Fr$t4X7Zf8NOew3FLOH,SLAB-L2-B4,SLAB,Apex Civil,Tower A L2,9.4,SURFACE_FLATNESS";

const SLIC3R_PLACEHOLDER =
  "globalId,layerTag,contractor,zone,nozzleDriftMm,interlayerGapSec,defectType\n3DCP-W1-L042,WALL-NORTH-L42,Tvasta Gantry Crew,Print Bay 1,4.2,265,INTERLAYER_COLD_JOINT";

function FrequencyTable({
  title,
  buckets,
}: {
  title: string;
  buckets: QosFrequencyBucket[];
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-950/75 p-4 space-y-2.5">
      <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
        {title} ({buckets.length})
      </div>
      {buckets.length === 0 ? (
        <div className="text-xs text-zinc-500">No buckets recorded.</div>
      ) : (
        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          {buckets.map((b) => (
            <div
              key={b.key}
              className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-zinc-100 truncate">{b.key}</div>
                <div className="text-[10.5px] font-mono text-zinc-400">
                  {b.totalInspected} pts · {b.warningCount} warn · max {b.maxDeltaMm} mm
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-mono font-semibold ${
                    b.ncrHoldCount > 0
                      ? "bg-red-500/15 border border-red-500/40 text-red-300"
                      : "bg-emerald-500/15 border border-emerald-500/35 text-emerald-300"
                  }`}
                >
                  {b.ncrHoldCount} holds
                </span>
                {b.repeatOffenderEscalation && (
                  <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[9.5px] font-mono font-bold text-white">
                    REPEAT OFFENDER
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function QosDualModeAuditPanel() {
  const { askQuadmax } = useQuadmaxDrawer();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<QosCaptureMode>("LIDAR_RCC");
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<QosAuditReport | null>(null);
  const [bcfBusy, setBcfBusy] = useState(false);
  const [bcfNotice, setBcfNotice] = useState<string | null>(null);

  const handleFilePicked = async (file: File) => {
    setError(null);
    const text = await file.text();
    setFileName(file.name);
    setCsvText(text);
  };

  const runAudit = async () => {
    if (!csvText.trim()) {
      setError("Upload a real Drone LiDAR / 3DCP Slic3r CSV file or paste site CSV rows first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/qos-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, csvText }),
      });
      const json = (await res.json().catch(() => null)) as
        | ({ ok?: boolean; error?: string } & Partial<QosAuditReport>)
        | null;
      if (res.status === 401 || res.status === 403) {
        setError(
          json?.error ||
            "Sign in with a technical project role (SEOR, Architect, MEP, QS, Contractor) to run QOS audits."
        );
        return;
      }
      if (!res.ok || !json?.ok) {
        setError(json?.error || "QOS capture audit failed.");
        return;
      }
      setReport(json as QosAuditReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error invoking QOS audit engine.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-qos-dual-mode-workbench="true"
      className="rounded-3xl border border-white/10 bg-zinc-900/85 p-5 sm:p-6 space-y-5 text-zinc-100"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFilePicked(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
            Dual-Mode AI QOS Engine • IS 456 Table 20 + 3DCP Slic3r Tolerance Gate
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Site Deviation CSV Audit + Repeat-Offender Frequency Matrix
          </h2>
          <p className="text-xs text-zinc-400 max-w-3xl">
            Ingest Drone LiDAR point-cloud CSV deviations or 3D Concrete Printing Slic3r nozzle-drift / interlayer gap logs, compute contractor and zone recurrence frequencies, and jump directly to NCR holds by IFC GlobalId.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/10 bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => setMode("LIDAR_RCC")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              mode === "LIDAR_RCC"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            Drone LiDAR (RCC)
          </button>
          <button
            type="button"
            onClick={() => setMode("SLIC3R_3DCP")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              mode === "SLIC3R_3DCP"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            3DCP Slic3r Log
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
          <span>
            {fileName
              ? `Loaded file: ${fileName}`
              : mode === "LIDAR_RCC"
                ? "Schema: globalId,elementTag,elementType,contractor,zone,deltaMm,defectType"
                : "Schema: globalId,layerTag,contractor,zone,nozzleDriftMm,interlayerGapSec,defectType"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] text-zinc-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Upload CSV
            </button>
            <button
              type="button"
              disabled={busy || !csvText.trim()}
              onClick={() => void runAudit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              Run QOS Frequency Audit
            </button>
          </div>
        </div>

        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={mode === "LIDAR_RCC" ? LIDAR_PLACEHOLDER : SLIC3R_PLACEHOLDER}
          className="w-full rounded-2xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/60"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {report && (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
              <div className="text-[10.5px] font-mono text-zinc-400">Compliance</div>
              <div className="text-lg font-semibold text-emerald-400 mt-0.5">
                {report.compliancePct}%
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
              <div className="text-[10.5px] font-mono text-zinc-400">Points Audited</div>
              <div className="text-lg font-semibold text-white mt-0.5">
                {report.totalPointsInspected}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
              <div className="text-[10.5px] font-mono text-zinc-400">Open NCR Holds</div>
              <div className="text-lg font-semibold text-red-400 mt-0.5">
                {report.ncrHoldCount}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
              <div className="text-[10.5px] font-mono text-zinc-400">Recommended Lien</div>
              <div className="text-lg font-semibold text-amber-300 mt-0.5">
                ₹{Number(report.totalRecommendedLienInr || 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
              <div className="text-[10.5px] font-mono text-zinc-400">Report SHA-256</div>
              <div className="text-xs font-mono text-sky-300 mt-1.5 truncate">
                {report.reportSha256.slice(0, 16)}…
              </div>
            </div>
          </div>

          {report.defectsSample.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs">
              <span className="text-sky-100">
                {bcfNotice || `${report.defectsSample.length} QOS tolerance finding${report.defectsSample.length === 1 ? "" : "s"} ready for Revit / Navisworks BCF 3.0 handoff.`}
              </span>
              <button
                type="button"
                disabled={bcfBusy}
                onClick={async () => {
                  setBcfBusy(true);
                  setBcfNotice(null);
                  try {
                    const topics: BcfTopicInput[] = report.defectsSample.slice(0, 100).map((d) => ({
                      title: `${d.elementTag}: ${d.defectType} (${d.measuredDeltaMm}mm / ${d.toleranceMm}mm)`,
                      description: `QOS ${report.mode} audit finding | Zone: ${d.zone} | Contractor: ${d.contractor} | Rec. Lien: INR ${d.recommendedLienInr} | Report SHA-256: ${report.reportSha256}`,
                      topicType: d.severity === "NCR_HOLD" ? "Error" : "Warning",
                      topicStatus: "Open",
                      priority: d.severity === "NCR_HOLD" ? "Critical" : "High",
                      assignedTo: d.contractor,
                      labels: [report.mode, d.zone, d.defectType],
                      ifcGlobalIds: [d.globalId],
                      highlightHex: d.severity === "NCR_HOLD" ? "EF4444" : "F59E0B",
                    }));
                    const res = await downloadBcf3Package(topics);
                    setBcfNotice(
                      res.ok
                        ? `Exported ${res.topicCount} QOS viewpoints to ${res.fileName} (BCF ${res.bcfVersion}${res.sha256 ? ` · SHA ${res.sha256.slice(0, 12)}` : ""})`
                        : res.error
                    );
                  } finally {
                    setBcfBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer transition shrink-0"
              >
                {bcfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Export QOS .BCFZIP
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <FrequencyTable title="By Contractor" buckets={report.byContractor} />
            <FrequencyTable title="By Site Zone" buckets={report.byZone} />
            <FrequencyTable title="By Defect Type" buckets={report.byDefectType} />
          </div>

          {report.defectsSample.length > 0 ? (
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10.5px] font-mono uppercase text-zinc-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Element / GlobalId</th>
                    <th className="px-3.5 py-2.5">Contractor / Zone</th>
                    <th className="px-3.5 py-2.5">Defect</th>
                    <th className="px-3.5 py-2.5">Delta / Limit</th>
                    <th className="px-3.5 py-2.5">Rec. Lien</th>
                    <th className="px-3.5 py-2.5 text-right">Closed-Loop Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {report.defectsSample.map((d) => (
                    <tr key={`${d.rowIndex}-${d.globalId}`} className="hover:bg-white/[0.02]">
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-zinc-100">{d.elementTag}</div>
                        <div className="text-[10.5px] font-mono text-zinc-500">{d.globalId}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="text-zinc-200">{d.contractor}</div>
                        <div className="text-[10.5px] text-zinc-500">{d.zone}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-300">
                        {d.defectType}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono">
                        <span
                          className={
                            d.severity === "NCR_HOLD" ? "text-red-400 font-semibold" : "text-amber-300"
                          }
                        >
                          {d.measuredDeltaMm} mm
                        </span>{" "}
                        <span className="text-zinc-500">/ {d.toleranceMm} mm</span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-amber-300">
                        {d.recommendedLienInr > 0
                          ? `₹${d.recommendedLienInr.toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/quality/ncr?globalId=${encodeURIComponent(d.globalId)}&element=${encodeURIComponent(d.elementTag)}`}
                            className="rounded-lg border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 px-2.5 py-1 text-[11px] font-semibold text-red-200 transition"
                          >
                            Raise NCR
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              askQuadmax(
                                `QOS ${report.mode} audit flagged ${d.elementTag} (IFC GlobalId ${d.globalId}, contractor ${d.contractor}, zone ${d.zone}) with ${d.defectType} of ${d.measuredDeltaMm}mm vs ${d.toleranceMm}mm limit. Recommend corrective method statement and contractual withholding.`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer transition"
                          >
                            <Sparkles className="w-3 h-3" /> QuadMax
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All audited points are within permissible tolerance limits.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
