"use client";

import React, { useState } from "react";
import { CheckCircle2, CloudUpload, Copy, Loader2, ShieldAlert } from "lucide-react";
import {
  uploadLargeBimDirectToS3,
  type DirectS3UploadOutcome,
  type DirectS3UploadProgress,
} from "@/lib/v2/directS3Client";

export default function DirectS3BimUploader() {
  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<DirectS3UploadProgress | null>(null);
  const [outcome, setOutcome] = useState<DirectS3UploadOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    setOutcome(null);
    try {
      const res = await uploadLargeBimDirectToS3(file, (p) => setProgress(p));
      setOutcome(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Direct-to-S3 BIM upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const copyUrn = async () => {
    if (!outcome?.urn) return;
    await navigator.clipboard.writeText(outcome.urn).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="rounded-3xl bg-zinc-900/80 border border-sky-500/25 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
            KPI-3 Direct-to-S3 Signed Multipart Pipeline • Up to 2,048 MB
          </div>
          <h3 className="text-sm font-semibold text-white">
            Large Revit (.RVT) / AutoCAD (.DWG) / IFC Direct S3 Uploader
          </h3>
          <p className="text-xs text-zinc-400">
            Streams 5–10 MiB chunks straight from browser to Autodesk AWS S3 (zero Vercel body proxy), triggers SVF2 3D translation, and seals the URN in Supabase.
          </p>
        </div>

        <label className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
          {busy ? "Streaming to S3…" : "Upload Large BIM (≤ 2 GB)"}
          <input
            type="file"
            accept=".rvt,.dwg,.ifc,.nwd,.nwc,.rfa,.dxf,.zip"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
            className="hidden"
          />
        </label>
      </div>

      {progress && busy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-300 tabular-nums">
            <span>
              {progress.phase} • Part {progress.completedParts}/{progress.totalParts} ({progress.chunkSizeMb} MiB chunks)
            </span>
            <span>{progress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
            <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {outcome && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Assembled {(outcome.assembledSizeBytes / (1024 * 1024)).toFixed(2)} MiB ({outcome.totalParts} part(s)) • SVF2: {outcome.translationResult}
            </span>
            <button
              type="button"
              onClick={() => void copyUrn()}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-white flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" /> {copied ? "Copied URN" : "Copy SVF2 URN"}
            </button>
          </div>
          <div className="font-mono text-[10px] text-zinc-400 break-all">
            URN: {outcome.urn} {outcome.ledgerEntryId ? `• Ledger: ${outcome.ledgerEntryId}` : ""}
          </div>
        </div>
      )}
    </section>
  );
}
