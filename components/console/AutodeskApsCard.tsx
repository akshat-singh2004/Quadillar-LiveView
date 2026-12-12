"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Boxes, CheckCircle2, FileUp, Loader2, RefreshCw, Search, ShieldAlert } from "lucide-react";

export default function AutodeskApsCard() {
  const [status, setStatus] = useState<string>("CHECKING");
  const [probing, setProbing] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [file, setFile] = useState<File | null>(null);
  const [urn, setUrn] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Record<string, any> | null>(null);

  const probeAps = useCallback(async (liveCheck = false) => {
    if (liveCheck) setProbing(true);
    setError(null);
    try {
      const res = await fetch(`/api/v2/autodesk-aps${liveCheck ? "?probe=1" : ""}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      setStatus(json.status || (res.ok ? "LIVE" : "ERROR"));
      if (liveCheck && res.ok) setOutput(json);
      if (liveCheck && !res.ok) setError(json.error || `APS probe returned HTTP ${res.status}`);
    } finally {
      if (liveCheck) setProbing(false);
    }
  }, []);

  useEffect(() => {
    void probeAps(false);
  }, [probeAps]);

  const handleUploadTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setOutput(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v2/autodesk-aps", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || `APS upload failed (HTTP ${res.status})`);
      } else {
        setOutput(json);
        if (json.urn) setUrn(json.urn);
      }
    } finally {
      setBusy(false);
    }
  };

  const queryUrn = async (action: "MANIFEST_STATUS" | "EXTRACT_PROPERTIES") => {
    if (!urn.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/autodesk-aps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, urn: urn.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `APS query returned HTTP ${res.status}`);
      else setOutput(json);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <Boxes className="w-4 h-4 text-emerald-400 shrink-0" />
              Autodesk Platform Services (APS) — Native .RVT / .DWG Translator
            </h2>
            <span
              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                status === "LIVE"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : status === "STANDBY"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {status} • FREE TIER
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Translates native Revit (.rvt), AutoCAD (.dwg), and IFC files into SVF2 2D/3D derivatives and deterministic BIM property trees via 24h transient OSS buckets.
          </p>
        </div>

        <button
          onClick={() => void probeAps(true)}
          disabled={probing}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probing ? "animate-spin" : ""}`} />
          {probing ? "Verifying OAuth2…" : "Verify APS OAuth2"}
        </button>
      </div>

      <form onSubmit={handleUploadTranslate} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Upload Native CAD / BIM (.rvt, .dwg, .ifc, .nwd — up to 4 MB direct)
          </label>
          <input
            required
            type="file"
            accept=".rvt,.dwg,.ifc,.nwd,.dxf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !file}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
          Translate via APS SVF2
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-2.5 items-center pt-2 border-t border-white/10">
        <input
          type="text"
          value={urn}
          onChange={(e) => setUrn(e.target.value)}
          placeholder="Paste APS Model URN to inspect translation progress or BIM properties…"
          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[16px] sm:text-xs font-mono text-zinc-100 focus:outline-none"
        />
        <button
          type="button"
          disabled={busy || !urn.trim()}
          onClick={() => void queryUrn("MANIFEST_STATUS")}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-zinc-100 cursor-pointer"
        >
          Check Manifest
        </button>
        <button
          type="button"
          disabled={busy || !urn.trim()}
          onClick={() => void queryUrn("EXTRACT_PROPERTIES")}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" /> Extract BIM Properties
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {output && (
        <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-4 space-y-2">
          <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Autodesk APS Live Response
          </div>
          <pre className="text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-64 p-3 rounded-xl bg-zinc-950 border border-white/10">
            {JSON.stringify(output, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
}
