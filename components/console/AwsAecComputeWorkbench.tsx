"use client";
import { isSandboxMode } from "@/lib/sandbox/mode";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  CheckCircle2,
  CloudUpload,
  Cpu,
  FileSpreadsheet,
  GitCompare,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldAlert,
} from "lucide-react";

type WorkbenchTab = "IFC_AUDIT" | "SCAN_DEVIATION" | "TEXTRACT_PARSE" | "S3_PRESIGN_UPLOAD";

interface BridgeStatus {
  status: "LIVE" | "STANDBY" | "DEGRADED";
  configured: boolean;
  region: string;
  detail?: string;
  health?: Record<string, unknown>;
}

export default function AwsAecComputeWorkbench() {
  const [tab, setTab] = useState<WorkbenchTab>("IFC_AUDIT");
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [probing, setProbing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, any> | null>(null);

  // Inputs
  const [ifcFile, setIfcFile] = useState<File | null>(null);
  const [prevIfcFile, setPrevIfcFile] = useState<File | null>(null);
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [toleranceMm, setToleranceMm] = useState<string>("10");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [s3File, setS3File] = useState<File | null>(null);

  const loadBridgeStatus = useCallback(async (probe = false) => {
    if (isSandboxMode() && !probe) {
      setBridge({
        status: "STANDBY",
        configured: false,
        region: "ap-south-1",
        detail: "Isolated sandbox mode — AWS AEC compute bridge runs on authenticated production workspaces.",
      });
      return;
    }
    if (probe) setProbing(true);
    try {
      const res = await fetch(`/api/v2/aec-compute${probe ? "?probe=1" : ""}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (json) {
        setBridge({
          status: json.status || (json.configured ? "LIVE" : "STANDBY"),
          configured: Boolean(json.configured),
          region: json.region || "ap-south-1",
          detail: json.detail,
          health: json.health,
        });
      }
    } finally {
      if (probe) setProbing(false);
    }
  }, []);

  useEffect(() => {
    void loadBridgeStatus(false);
  }, [loadBridgeStatus]);

  const submitFormTask = async (form: FormData) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/v2/aec-compute", { method: "POST", body: form });
      const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok) {
        setError(json.error || `Request returned HTTP ${res.status}`);
      } else {
        setResult(json);
      }
    } finally {
      setBusy(false);
    }
  };

  const runIfcAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ifcFile) return;
    const form = new FormData();
    form.append("task", "IFC_AUDIT");
    form.append("file", ifcFile);
    if (prevIfcFile) form.append("prevFile", prevIfcFile);
    await submitFormTask(form);
  };

  const runScanDeviation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanFile || !refFile) return;
    const form = new FormData();
    form.append("task", "SCAN_DEVIATION");
    form.append("scanFile", scanFile);
    form.append("referenceFile", refFile);
    form.append("toleranceMm", toleranceMm || "10");
    await submitFormTask(form);
  };

  const runTextract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    const form = new FormData();
    form.append("task", "TEXTRACT_PARSE");
    form.append("document", docFile);
    await submitFormTask(form);
  };

  const runS3DirectUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s3File) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const presignRes = await fetch("/api/v2/aec-compute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "S3_PRESIGN_UPLOAD",
          fileName: s3File.name,
          contentType: s3File.type || "application/octet-stream",
        }),
      });
      const presign = await presignRes.json().catch(() => ({}));
      if (!presignRes.ok || !presign.putUrl) {
        setError(presign.error || "Could not mint S3 presigned URL.");
        return;
      }

      const putRes = await fetch(presign.putUrl, {
        method: "PUT",
        headers: { "Content-Type": s3File.type || "application/octet-stream" },
        body: s3File,
      });
      if (!putRes.ok) {
        setError(`Direct Mumbai S3 upload failed (HTTP ${putRes.status}). Check S3 CORS configuration.`);
        return;
      }

      setResult({
        ok: true,
        engine: "AWS_S3_DIRECT_VAULT",
        bucket: presign.bucket,
        key: presign.key,
        fileName: s3File.name,
        sizeBytes: s3File.size,
      });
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
              <Cpu className="w-4 h-4 text-sky-400 shrink-0" />
              AWS Deterministic AEC Compute Sidecar
            </h2>
            <span
              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                bridge?.status === "LIVE"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {bridge?.status || "CHECKING"} • {bridge?.region || "ap-south-1"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Scale-to-zero Lambda container running IfcOpenShell, SciPy KDTree millimeter deviation, AWS Textract & private Mumbai S3 Vault.
          </p>
        </div>

        <button
          onClick={() => void loadBridgeStatus(true)}
          disabled={probing}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probing ? "animate-spin" : ""}`} />
          {probing ? "Probing…" : "Probe Sidecar"}
        </button>
      </div>

      {bridge && !bridge.configured && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Bridge Pre-Wired in Standby (Zero Mock Data)</div>
            <div className="opacity-85 mt-0.5">
              Once AWS finishes account verification and you run <span className="font-mono">aws-aec-worker</span> in Mumbai CloudShell, add{" "}
              <span className="font-mono">AWS_AEC_SIDECAR_URL</span> and <span className="font-mono">AWS_AEC_SIDECAR_SECRET</span> to Vercel — this workbench activates automatically.
            </div>
          </div>
        </div>
      )}

      {/* Adaptive 2x2 / 4-col Tab Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {(
          [
            { id: "IFC_AUDIT", label: "IFC & GFC Diff", icon: <GitCompare className="w-3.5 h-3.5" /> },
            { id: "SCAN_DEVIATION", label: "Scan-vs-BIM (mm)", icon: <ScanLine className="w-3.5 h-3.5" /> },
            { id: "TEXTRACT_PARSE", label: "Textract NABL / BOQ", icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
            { id: "S3_PRESIGN_UPLOAD", label: "S3 Heavy Vault", icon: <CloudUpload className="w-3.5 h-3.5" /> },
          ] as Array<{ id: WorkbenchTab; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setError(null);
              setResult(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
              tab === item.id
                ? "bg-white text-zinc-950 border-white"
                : "bg-black/30 text-zinc-300 border-white/10 hover:bg-white/10"
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: IFC Quantity & Revision Diff */}
      {tab === "IFC_AUDIT" && (
        <form onSubmit={runIfcAudit} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Current GFC IFC File (.ifc)
            </label>
            <input
              required
              type="file"
              accept=".ifc"
              onChange={(e) => setIfcFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Previous Rev IFC (Optional Diff)
            </label>
            <input
              type="file"
              accept=".ifc"
              onChange={(e) => setPrevIfcFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !ifcFile}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Box className="w-4 h-4" />}
            Run IfcOpenShell Audit
          </button>
        </form>
      )}

      {/* Tab 2: Millimeter Scan-vs-BIM Deviation */}
      {tab === "SCAN_DEVIATION" && (
        <form onSubmit={runScanDeviation} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Site Scan (.ply / .obj)
            </label>
            <input
              required
              type="file"
              accept=".ply,.obj,.stl,.glb"
              onChange={(e) => setScanFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Reference BIM Mesh (.ply / .obj)
            </label>
            <input
              required
              type="file"
              accept=".ply,.obj,.stl,.glb"
              onChange={(e) => setRefFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              IS Tolerance (mm)
            </label>
            <input
              type="number"
              min="1"
              step="0.5"
              value={toleranceMm}
              onChange={(e) => setToleranceMm(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[16px] sm:text-xs tabular-nums text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !scanFile || !refFile}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
            Compute Deviation
          </button>
        </form>
      )}

      {/* Tab 3: AWS Textract NABL & Challan Parser */}
      {tab === "TEXTRACT_PARSE" && (
        <form onSubmit={runTextract} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              NABL Cube Report, GST Challan, or Weighbridge Slip (.png / .jpg / single-page .pdf)
            </label>
            <input
              required
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !docFile}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Extract Tables via Textract
          </button>
        </form>
      )}

      {/* Tab 4: Direct Browser-to-Mumbai-S3 Vault Upload (Bypasses Vercel 4.5 MB limit) */}
      {tab === "S3_PRESIGN_UPLOAD" && (
        <form onSubmit={runS3DirectUpload} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Heavy BIM / Point Cloud / Archive (.ifc, .rvt, .ply, .e57, .zip) — Direct to Private S3
            </label>
            <input
              required
              type="file"
              onChange={(e) => setS3File(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-zinc-200 file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-white/15 file:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !s3File}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            Push Direct to Mumbai S3
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-2xl bg-black/40 border border-emerald-500/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Deterministic Output ({String(result.engine || "AWS_SIDECAR")})
            </span>
            {result.verdict && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  result.verdict === "PASS" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {String(result.verdict)}
              </span>
            )}
          </div>
          <pre className="text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-72 p-3 rounded-xl bg-zinc-950 border border-white/10">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
}
