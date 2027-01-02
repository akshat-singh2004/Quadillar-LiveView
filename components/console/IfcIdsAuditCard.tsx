"use client";

import React, { useState } from "react";
import { CheckCircle2, Download, FileCheck2, GitCompare, Loader2, ShieldAlert } from "lucide-react";
import type { IfcIdsAuditResult } from "@/lib/v2/ifcIdsEngine";

export default function IfcIdsAuditCard() {
  const [ifcFile, setIfcFile] = useState<File | null>(null);
  const [prevFile, setPrevFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IfcIdsAuditResult | null>(null);
  const [exportingBcf, setExportingBcf] = useState<boolean>(false);

  const downloadViolationsAsBcf = async () => {
    if (!result || result.idsAudit.violationsSample.length === 0) return;
    setExportingBcf(true);
    setError(null);
    try {
      const topics = result.idsAudit.violationsSample.slice(0, 25).map((v) => ({
        title: `[${v.ruleId}] ${v.entityType} ${v.elementName}`,
        description: `buildingSMART IDS 1.0 Violation: ${v.requirement} (IFC Schema: ${result.schema}, Audit SHA-256: ${result.reportSha256.slice(0, 16)})`,
        topicType: "Error",
        priority: v.severity === "CRITICAL" ? "Critical" : "Normal",
        labels: ["IDS-1.0", v.ruleId, v.entityType],
        ifcGlobalIds: [v.globalId],
      }));
      const res = await fetch("/api/v2/bcf-export?format=binary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topics, format: "binary" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || `BCF export failed (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `quadillar-ids-violations-${Date.now()}.bcf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingBcf(false);
    }
  };

  const runAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ifcFile) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", ifcFile);
      if (prevFile) form.append("prevFile", prevFile);
      const res = await fetch("/api/v2/ifc-ids-audit", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `IFC IDS audit failed (HTTP ${res.status})`);
      else setResult(json as IfcIdsAuditResult);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-violet-400 shrink-0" />
              buildingSMART IDS 1.0 Gate & IFC Revision Diff (Zero-AWS Native Engine)
            </h2>
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
              LIVE • ISO 16739 / IS 456
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Validates GFC <span className="font-mono">.ifc</span> models directly on Vercel before Stage 0 Freeze: checks unique GlobalIds, naming, RCC ConcreteGrade properties, wall fire/load-bearing tags, and GlobalId revision diffs.
          </p>
        </div>
      </div>

      <form onSubmit={runAudit} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Current GFC Model (.ifc)
          </label>
          <input aria-label="Field input"
            required
            type="file"
            accept=".ifc"
            onChange={(e) => setIfcFile(e.target.files?.[0] || null)}
            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Previous Revision (.ifc — Optional Diff)
          </label>
          <input aria-label="Field input"
            type="file"
            accept=".ifc"
            onChange={(e) => setPrevFile(e.target.files?.[0] || null)}
            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !ifcFile}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
          Run IDS 1.0 Audit & Diff
        </button>
      </form>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-2xl bg-black/40 border border-white/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-violet-400" />
              {result.schema} • {result.totalTrackedElements} Tracked Elements • Compliance {result.idsAudit.compliancePct}%
            </span>
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                result.idsAudit.gateVerdict === "GFC_READY"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {result.idsAudit.gateVerdict}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
            {result.idsAudit.rules.map((r) => (
              <div key={r.ruleId} className="rounded-xl bg-zinc-950 border border-white/10 p-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-1 font-mono">
                  <span className="text-zinc-300 truncate">{r.ruleId}</span>
                  <span
                    className={
                      r.status === "PASS"
                        ? "text-emerald-400 font-bold"
                        : r.status === "FAIL"
                        ? "text-rose-400 font-bold"
                        : "text-zinc-500"
                    }
                  >
                    {r.status}
                  </span>
                </div>
                <div className="text-zinc-400 mt-1 truncate">{r.title}</div>
                <div className="text-zinc-500 tabular-nums mt-0.5">
                  {r.passedCount}/{r.applicableCount} passed
                </div>
              </div>
            ))}
          </div>

          {result.revisionDiff && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2 text-xs text-sky-200 tabular-nums">
              GFC Revision Diff: +{result.revisionDiff.addedCount} added • -{result.revisionDiff.removedCount} removed • {result.revisionDiff.renamedCount} renamed
            </div>
          )}

          {result.idsAudit.violationsSample.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-rose-300">
                  {result.idsAudit.violationsSample.length} IDS Violations Ready for Revit / Navisworks Round-Trip
                </span>
                <button
                  type="button"
                  disabled={exportingBcf}
                  onClick={() => void downloadViolationsAsBcf()}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {exportingBcf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Export BCF 3.0 (.bcf)
                </button>
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
              {result.idsAudit.violationsSample.map((v, idx) => (
                <div key={idx} className="text-[11px] font-mono bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-1.5 text-rose-200">
                  [{v.ruleId}] {v.entityType} {v.elementName} ({v.globalId}) — {v.requirement}
                </div>
              ))}
              </div>
            </div>
          )}

          <div className="text-[10px] font-mono text-zinc-500 truncate">
            BSA-63 Audit SHA-256: {result.reportSha256}
          </div>
        </div>
      )}
    </section>
  );
}
