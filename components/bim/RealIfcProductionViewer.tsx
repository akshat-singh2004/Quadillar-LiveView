"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  FileUp,
  Loader2,
  Search,
  ShieldCheck,
  Download,
  Sparkles,
  Upload,
} from "lucide-react";
import { useActiveProject } from "@/context/ProjectContext";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import { loadFieldRegister } from "@/lib/v2/fieldLogClient";
import { downloadBcf3Package } from "@/lib/v2/bcfExportClient";
import type { BcfTopicInput } from "@/lib/v2/bcf3Engine";
import {
  uploadLargeBimDirectToS3,
  type DirectS3UploadOutcome,
  type DirectS3UploadProgress,
} from "@/lib/v2/directS3Client";
import type { IfcIdsAuditResult } from "@/lib/v2/ifcIdsEngine";
import {
  clearCachedIfcFile,
  getCachedIfcMeta,
  loadCachedIfcFile,
  saveCachedIfcFile,
  type CachedIfcRecord,
} from "@/lib/bim/ifcOpfsCache";
import {
  mountRealIfcThreeViewer,
  type RealIfcElementMeta,
  type RealIfcEngineHandle,
  type RealIfcLoadSummary,
  type RealIfcThemeMode,
} from "@/lib/bim/realIfcThreeLoader";

interface RealIfcProductionViewerProps {
  projectName: string;
  isDark: boolean;
}

export function RealIfcProductionViewer({ projectName, isDark }: RealIfcProductionViewerProps) {
  const { activeProject } = useActiveProject();
  const activeProjectId = activeProject?.projectId || projectName;
  const { askQuadmax } = useQuadmaxDrawer();
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RealIfcEngineHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedFileRef = useRef<File | null>(null);

  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RealIfcLoadSummary | null>(null);
  const [selected, setSelected] = useState<RealIfcElementMeta | null>(null);
  const [hovered, setHovered] = useState<RealIfcElementMeta | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [xrayShell, setXrayShell] = useState(false);
  const [violationsOnly, setViolationsOnly] = useState(false);

  const [idsAudit, setIdsAudit] = useState<IfcIdsAuditResult | null>(null);
  const [idsLoading, setIdsLoading] = useState(false);
  const [idsNotice, setIdsNotice] = useState<string | null>(null);
  const [s3Uploading, setS3Uploading] = useState(false);
  const [s3Progress, setS3Progress] = useState<DirectS3UploadProgress | null>(null);
  const [s3Receipt, setS3Receipt] = useState<DirectS3UploadOutcome | null>(null);
  const [s3Error, setS3Error] = useState<string | null>(null);
  const [bcfExporting, setBcfExporting] = useState(false);
  const [bcfNotice, setBcfNotice] = useState<string | null>(null);
  const [bcfError, setBcfError] = useState<string | null>(null);
  const [ncrLinkedGlobalIds, setNcrLinkedGlobalIds] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    loadFieldRegister<{ id: string; status?: string; zoneOrElement?: string; summary?: string }>("NCR", activeProjectId, [])
      .then((res) => {
        const rows = Array.isArray(res?.records) ? res.records : [];
        if (!alive) return;
        const gids = new Set<string>();
        for (const r of rows) {
          if (r.status && r.status !== "OPEN") continue;
          const hay = `${r.zoneOrElement || ""} ${r.summary || ""}`;
          for (const m of hay.matchAll(/\[IFC:([^\]]+)\]/g)) gids.add(m[1].trim());
        }
        setNcrLinkedGlobalIds(Array.from(gids));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeProjectId]);
  const [cachedMeta, setCachedMeta] = useState<CachedIfcRecord | null>(null);

  useEffect(() => {
    setCachedMeta(getCachedIfcMeta(projectName));
  }, [projectName]);

  useEffect(() => {
    engineRef.current?.setTheme((isDark ? "dark" : "light") as RealIfcThemeMode);
  }, [isDark]);

  useEffect(() => {
    engineRef.current?.setXrayShell(xrayShell);
  }, [xrayShell]);

  const violationGlobalIds = useMemo(() => {
    const ids = (idsAudit?.idsAudit?.violationsSample || []).map((v) => v.globalId).filter(Boolean);
    return Array.from(new Set([...ids, ...ncrLinkedGlobalIds]));
  }, [idsAudit, ncrLinkedGlobalIds]);

  useEffect(() => {
    engineRef.current?.setViolations(violationGlobalIds, violationsOnly);
  }, [violationGlobalIds, violationsOnly]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleLoadIfcFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(".ifc")) {
        setError("Please select a valid ISO-10303-21 .ifc file.");
        return;
      }
      setError(null);
      setIdsAudit(null);
      setIdsNotice(null);
      setSelected(null);
      setHovered(null);
      setViolationsOnly(false);
      setLoadingFile(true);

      engineRef.current?.dispose();
      engineRef.current = null;

      try {
        setSummary(null);
        await new Promise((r) => setTimeout(r, 30));
        if (!mountRef.current) throw new Error("3D viewport mount unavailable.");

        const { handle, summary: loaded } = await mountRealIfcThreeViewer(
          mountRef.current,
          file,
          {
            onSelect: (meta) => setSelected(meta),
            onHover: (meta) => setHovered(meta),
          },
          isDark ? "dark" : "light"
        );
        engineRef.current = handle;
        loadedFileRef.current = file;
        setS3Receipt(null);
        setS3Error(null);
        setS3Progress(null);
        setSummary(loaded);
        if (loaded.elements.length > 0) {
          setSelected(loaded.elements[0]);
        }
        const saved = await saveCachedIfcFile(projectName, file);
        if (saved) setCachedMeta(saved);

        if (file.size <= 4 * 1024 * 1024) {
          setIdsLoading(true);
          try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/v2/ifc-ids-audit", {
              method: "POST",
              body: fd,
            });
            const json = (await res.json().catch(() => null)) as
              | ({ ok?: boolean; error?: string } & Partial<IfcIdsAuditResult>)
              | null;
            if (res.ok && json?.ok && json.idsAudit) {
              setIdsAudit(json as IfcIdsAuditResult);
            } else if (res.status === 401 || res.status === 403) {
              setIdsNotice("3D geometry loaded locally. Sign in with a technical project role to run server IDS 1.0 checks.");
            } else if (json?.error) {
              setIdsNotice(json.error);
            }
          } catch {
            setIdsNotice("3D geometry loaded locally (IDS server audit offline).");
          } finally {
            setIdsLoading(false);
          }
        } else {
          setIdsNotice("Large model (>4 MB) rendered locally in WebGL WASM. Use Direct-to-S3 Multipart for server IDS archiving.");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to parse .ifc model in WebGL WASM.");
      } finally {
        setLoadingFile(false);
      }
    },
    [isDark]
  );

  const filteredElements = useMemo(() => {
    if (!summary) return [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? summary.elements.filter(
          (el) =>
            el.name.toLowerCase().includes(q) ||
            el.ifcClass.toLowerCase().includes(q) ||
            el.globalId.toLowerCase().includes(q)
        )
      : summary.elements;
    return list.slice(0, 120);
  }, [summary, searchTerm]);

  const selectedViolations = useMemo(() => {
    if (!selected || !idsAudit?.idsAudit?.violationsSample) return [];
    return idsAudit.idsAudit.violationsSample.filter((v) => v.globalId === selected.globalId);
  }, [selected, idsAudit]);

  return (
    <div
      data-real-ifc-production-viewer="true"
      className={`min-h-[calc(100vh-4rem)] flex flex-col transition-colors ${
        isDark ? "bg-[#0b0d10] text-zinc-100" : "bg-[#f8fafc] text-zinc-900"
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".ifc"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadIfcFile(f);
          e.target.value = "";
        }}
      />

      <header
        className={`border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${
          isDark ? "border-zinc-800/80 bg-zinc-950/90" : "border-zinc-200 bg-white/95"
        }`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className={`flex flex-wrap items-center gap-2 text-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
            <span className="uppercase tracking-widest font-mono font-semibold text-emerald-500">
              Zero-Ghost Spatial Gate • Production Workspace
            </span>
            {summary && (
              <>
                <span>•</span>
                <span className="font-mono">{summary.schema}</span>
                <span>•</span>
                <span className="font-mono">SHA-256 {summary.sha256.slice(0, 12)}…</span>
              </>
            )}
          </div>
          <h1 className="text-base font-semibold tracking-tight truncate">
            {summary ? `${projectName} — ${summary.fileName}` : `${projectName} — Real .IFC Digital Twin`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingFile}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
              isDark
                ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                : "bg-zinc-900 text-white hover:bg-zinc-800"
            }`}
          >
            {loadingFile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
            {summary ? "Load Another .IFC" : "Inspect Local .IFC in WebGL"}
          </button>
          {summary && (
            <button
              type="button"
              disabled={s3Uploading}
              onClick={async () => {
                if (!loadedFileRef.current) return;
                setS3Uploading(true);
                setS3Error(null);
                setS3Receipt(null);
                try {
                  const outcome = await uploadLargeBimDirectToS3(loadedFileRef.current, (prog) => {
                    setS3Progress(prog);
                  });
                  setS3Receipt(outcome);
                } catch (err) {
                  setS3Error(err instanceof Error ? err.message : "Direct-to-S3 BIM archival failed.");
                } finally {
                  setS3Uploading(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-white cursor-pointer transition"
            >
              {s3Uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {s3Uploading && s3Progress ? `Sealing ${s3Progress.percent}%` : "Seal to S3 + Ledger"}
            </button>
          )}
          {summary && (violationGlobalIds.length > 0 || selected) && (
            <button
              type="button"
              disabled={bcfExporting}
              onClick={async () => {
                setBcfExporting(true);
                setBcfError(null);
                setBcfNotice(null);
                try {
                  const holdSet = new Set(violationGlobalIds);
                  const holdElements = summary.elements.filter((el) => holdSet.has(el.globalId));
                  const targetElements = (holdElements.length > 0 ? holdElements : selected ? [selected] : []).slice(0, 100);
                  const topics: BcfTopicInput[] = targetElements.map((el) => ({
                    title: `${el.ifcClass}: ${el.name}`,
                    description: `Exported from Quadillar 3D WASM Twin (${summary.fileName}). IFC GlobalId: ${el.globalId}${holdSet.has(el.globalId) ? " [ACTIVE IDS/NCR HOLD]" : ""}`,
                    topicType: holdSet.has(el.globalId) ? "Error" : "Request",
                    topicStatus: "Open",
                    priority: holdSet.has(el.globalId) ? "Critical" : "Normal",
                    labels: [el.ifcClass, holdSet.has(el.globalId) ? "HOLD" : "INSPECTION"],
                    ifcGlobalIds: [el.globalId],
                    highlightHex: holdSet.has(el.globalId) ? "EF4444" : "0EA5E9",
                  }));
                  const res = await downloadBcf3Package(topics);
                  if (res.ok) {
                    setBcfNotice(
                      `Exported ${res.topicCount} 3D viewpoint${res.topicCount === 1 ? "" : "s"} to ${res.fileName} (BCF ${res.bcfVersion}${res.sha256 ? ` · SHA-256 ${res.sha256.slice(0, 14)}…` : ""})`
                    );
                  } else {
                    setBcfError(res.error);
                  }
                } finally {
                  setBcfExporting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-sky-200 cursor-pointer transition"
            >
              {bcfExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {bcfExporting ? "Exporting BCF…" : "Export .BCFZIP"}
            </button>
          )}
          <Link
            href="/console"
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
              isDark
                ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            Direct-to-S3 BIM Uploader
          </Link>
        </div>
      </header>

      {error && (
        <div className="mx-5 mt-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {s3Error && (
        <div className="mx-5 mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{s3Error}</span>
        </div>
      )}

      {s3Receipt && (
        <div className="mx-5 mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Sealed to Direct S3 ({s3Receipt.totalParts} part{s3Receipt.totalParts === 1 ? "" : "s"}) · URN{" "}
            <code className="font-mono">{s3Receipt.urn.slice(0, 20)}…</code>
          </span>
          {s3Receipt.ledgerEntryId && (
            <span className="font-mono text-[11px] text-emerald-300">
              Ledger Entry: {s3Receipt.ledgerEntryId}
            </span>
          )}
        </div>
      )}

      {bcfError && (
        <div className="mx-5 mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{bcfError}</span>
        </div>
      )}

      {bcfNotice && (
        <div className="mx-5 mt-3 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bcfNotice}</span>
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[270px_1fr_340px] min-h-[600px]">
        <aside
          className={`border-r p-4 space-y-4 overflow-y-auto ${
            isDark ? "border-zinc-800/80 bg-zinc-950/75" : "border-zinc-200 bg-white/90"
          }`}
        >
          <div className="space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              Attested IFC Elements {summary ? `(${summary.elementCount})` : "(0)"}
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter GlobalId, class, name…"
                className={`w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs focus:outline-none ${
                  isDark
                    ? "border-zinc-800 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500"
                    : "border-zinc-200 bg-slate-50 text-zinc-900"
                }`}
              />
            </div>
          </div>

          {!summary ? (
            <div className="rounded-xl border border-dashed border-zinc-700/70 p-4 text-xs text-zinc-400 space-y-2">
              <div className="font-medium text-zinc-200">Zero-Ghost Isolation Active</div>
              <p className="leading-relaxed">
                No sample or fallback 3D geometry is loaded on production projects. Select your attested{" "}
                <code className="font-mono">.ifc</code> file to stream real IFC2X3/IFC4 meshes and GlobalIds.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredElements.map((el) => {
                const active = selected?.expressID === el.expressID;
                const hasFail = violationGlobalIds.includes(el.globalId);
                return (
                  <button
                    key={el.expressID}
                    type="button"
                    onClick={() => engineRef.current?.focusExpressId(el.expressID)}
                    className={`w-full text-left p-2.5 rounded-lg border transition cursor-pointer ${
                      active
                        ? isDark
                          ? "border-sky-500/60 bg-sky-500/10 text-zinc-100"
                          : "border-zinc-900 bg-zinc-100 text-zinc-900"
                        : isDark
                          ? "border-zinc-800/80 bg-zinc-900/40 text-zinc-300 hover:border-zinc-700"
                          : "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{el.name}</span>
                      {hasFail && (
                        <span className="rounded bg-red-500/15 border border-red-500/40 px-1.5 py-0.5 text-[9.5px] font-mono text-red-400 shrink-0">
                          IDS HOLD
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] font-mono text-zinc-500 mt-0.5 truncate">
                      {el.ifcClass} · {el.globalId}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <main
          className={`relative min-h-[520px] ${isDark ? "bg-[#0b0d10]" : "bg-[#f8fafc]"}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleLoadIfcFile(f);
          }}
        >
          <div ref={mountRef} className="w-full h-full min-h-[540px]" />

          {!summary && !loadingFile && (
            <div className="absolute inset-0 flex items-center justify-center p-6">
              <div
                className={`max-w-xl w-full rounded-2xl border p-6 space-y-4 backdrop-blur-xl ${
                  isDark ? "border-zinc-800 bg-zinc-900/80" : "border-zinc-200 bg-white/95 shadow-sm"
                }`}
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-emerald-500 font-mono font-semibold">
                  <Box className="h-4 w-4" />
                  <span>No Attested 3D BIM Asset Uploaded for {projectName}</span>
                </div>
                <p className={`text-sm leading-relaxed ${isDark ? "text-zinc-300" : "text-zinc-600"}`}>
                  Production Digital Twin strictly enforces tenant isolation and never falls back to sample models.
                  Drop a real <code className="font-mono">.ifc</code> file here to decode geometry locally via{" "}
                  <code className="font-mono">web-ifc</code> WASM, compute its SHA-256 hash, run buildingSMART IDS 1.0
                  checks, and bind GlobalIds directly to QuadMax & NCR holds.
                </p>
                {cachedMeta && (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-sky-300">
                      Local {cachedMeta.storageTier} cache ready:{" "}
                      <span className="font-mono font-semibold">{cachedMeta.fileName}</span> (
                      {(cachedMeta.byteLength / 1024).toFixed(1)} KB)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const cached = await loadCachedIfcFile(projectName);
                          if (cached) void handleLoadIfcFile(cached);
                        }}
                        className="rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Restore Cached .IFC
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await clearCachedIfcFile(projectName);
                          setCachedMeta(null);
                        }}
                        className="rounded-lg border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition ${
                      isDark
                        ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                        : "bg-zinc-900 text-white hover:bg-zinc-800"
                    }`}
                  >
                    <FileUp className="h-4 w-4" /> Select .IFC File
                  </button>
                  <Link
                    href="/quality/ncr"
                    className={`px-4 py-2 rounded-lg border text-sm transition ${
                      isDark
                        ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                        : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    View NCR Quality Liens
                  </Link>
                </div>
              </div>
            </div>
          )}

          {loadingFile && (
            <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-xs font-mono text-zinc-200">
              <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
              <span>Streaming IFC geometry via WebGL WASM & computing SHA-256…</span>
            </div>
          )}

          {hovered && summary && (
            <div
              className={`pointer-events-none absolute top-3 left-3 rounded-lg border px-3 py-1.5 text-xs backdrop-blur-md ${
                isDark
                  ? "border-zinc-700/80 bg-zinc-950/90 text-zinc-100"
                  : "border-zinc-200 bg-white/95 text-zinc-900 shadow-sm"
              }`}
            >
              <div className="font-medium">{hovered.name}</div>
              <div className="text-[11px] font-mono text-zinc-400">
                {hovered.ifcClass} · {hovered.globalId}
              </div>
            </div>
          )}

          {summary && (
            <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-2 pointer-events-none">
              <div className="flex justify-center">
                <div
                  className={`pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1 rounded-full border px-2 py-1.5 backdrop-blur-xl shadow-lg ${
                    isDark
                      ? "border-zinc-700/80 bg-zinc-950/90 text-zinc-200"
                      : "border-zinc-300 bg-white/95 text-zinc-800"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setXrayShell((v) => !v)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                      xrayShell
                        ? isDark
                          ? "bg-zinc-100 text-zinc-950"
                          : "bg-zinc-900 text-white"
                        : isDark
                          ? "hover:bg-zinc-800 text-zinc-300"
                          : "hover:bg-zinc-100 text-zinc-700"
                    }`}
                  >
                    X-Ray Shell
                  </button>
                  {violationGlobalIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViolationsOnly((v) => !v)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                        violationsOnly
                          ? "bg-red-500 text-white"
                          : isDark
                            ? "hover:bg-zinc-800 text-red-300"
                            : "hover:bg-red-50 text-red-700"
                      }`}
                    >
                      IDS Holds ({violationGlobalIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetView()}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition ${
                      isDark ? "hover:bg-zinc-800 text-zinc-300" : "hover:bg-zinc-100 text-zinc-700"
                    }`}
                  >
                    Reset View
                  </button>
                  {selected && (
                    <button
                      type="button"
                      onClick={() =>
                        askQuadmax(
                          `Inspect real IFC element ${selected.name} (${selected.ifcClass}, GlobalId ${selected.globalId}) from ${summary.fileName} (SHA-256 ${summary.sha256.slice(0, 12)}): check ISO 19650 / RCC compliance and advise any NCR or BOQ linkage.`
                        )
                      }
                      className="rounded-full bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer transition inline-flex items-center gap-1"
                    >
                      <Sparkles className="h-3 w-3" /> Ask QuadMax
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[11px] font-mono backdrop-blur-md ${
                  isDark
                    ? "border-zinc-800/80 bg-zinc-950/85 text-zinc-400"
                    : "border-zinc-200 bg-white/90 text-zinc-600 shadow-sm"
                }`}
              >
                <span>
                  {summary.elementCount} elements · {summary.meshCount} meshes · {summary.triangleCount.toLocaleString("en-IN")} tris
                </span>
                <span>Loaded in {summary.loadMs} ms · {(summary.byteLength / 1024).toFixed(1)} KB</span>
              </div>
            </div>
          )}
        </main>

        <aside
          className={`border-l p-4 overflow-y-auto space-y-4 ${
            isDark ? "border-zinc-800/80 bg-zinc-950/90" : "border-zinc-200 bg-white/95"
          }`}
        >
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
              buildingSMART IDS 1.0 Gate
            </div>
            {idsLoading ? (
              <div className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400 flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                <span>Auditing IFC against ISO 19650 / RCC rules…</span>
              </div>
            ) : idsAudit ? (
              <div
                className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                  idsAudit.idsAudit.gateVerdict === "GFC_READY"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                }`}
              >
                <div className="flex items-center justify-between font-mono font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {idsAudit.idsAudit.gateVerdict === "GFC_READY" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {idsAudit.idsAudit.gateVerdict}
                  </span>
                  <span>{idsAudit.idsAudit.compliancePct}%</span>
                </div>
                <div className="text-[11px] opacity-85">
                  Critical failures: {idsAudit.idsAudit.criticalFailures} · Advisory: {idsAudit.idsAudit.advisoryFailures}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 text-[11px] text-zinc-400">
                {idsNotice || "Upload a .ifc file to execute automated SHA-256 + IDS 1.0 validation."}
              </div>
            )}
          </div>

          {selected ? (
            <div className="space-y-3 border-t border-zinc-800/80 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-sky-500/15 border border-sky-500/35 px-2 py-0.5 text-[10px] font-mono text-sky-300">
                  {selected.ifcClass}
                </span>
                <span className="text-[10.5px] font-mono text-zinc-500">#{selected.expressID}</span>
              </div>
              <h2 className="text-sm font-semibold">{selected.name}</h2>
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3 space-y-1.5 text-[11px] font-mono">
                <div>
                  <span className="text-zinc-500">GlobalId:</span>{" "}
                  <span className="text-zinc-200 break-all">{selected.globalId}</span>
                </div>
                {selected.objectType && (
                  <div>
                    <span className="text-zinc-500">ObjectType:</span>{" "}
                    <span className="text-zinc-200">{selected.objectType}</span>
                  </div>
                )}
                {selected.tag && (
                  <div>
                    <span className="text-zinc-500">Tag:</span>{" "}
                    <span className="text-zinc-200">{selected.tag}</span>
                  </div>
                )}
                <div>
                  <span className="text-zinc-500">Meshes:</span>{" "}
                  <span className="text-zinc-200">{selected.meshCount}</span>
                </div>
              </div>

              {selectedViolations.length > 0 && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 space-y-1.5">
                  <div className="text-[10.5px] font-mono font-semibold text-red-300 uppercase">
                    IDS Rule Violations ({selectedViolations.length})
                  </div>
                  {selectedViolations.map((v, i) => (
                    <div key={`${v.ruleId}-${i}`} className="text-[11px] text-red-200 leading-snug">
                      <strong>{v.ruleId}:</strong> {v.requirement}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    askQuadmax(
                      `Diagnose real IFC element ${selected.name} (${selected.ifcClass}, GlobalId ${selected.globalId}) in project ${projectName}. Check if an NCR quality lien or BOQ verification step is recommended.`
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer transition"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Inspect with QuadMax
                </button>
                <Link
                  href={`/quality/ncr?globalId=${encodeURIComponent(selected.globalId)}&element=${encodeURIComponent(selected.name)}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 hover:bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Link to NCR Quality Liens
                </Link>
              </div>
            </div>
          ) : (
            <div className="text-xs text-zinc-500 py-6 text-center">
              Load a real .ifc file and click any 3D structural member to inspect its IFC GlobalId, SHA-256 provenance, and IDS compliance.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
