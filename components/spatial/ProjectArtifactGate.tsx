"use client";

import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { FileUp, Lock, RefreshCw, CheckCircle2, ArrowRight, Upload } from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { buildSandboxReadinessManifest } from "@/lib/sandbox/referenceProject";
import type {
  ArtifactGateKey,
  ProjectReadinessManifest,
} from "@/app/api/v2/project-readiness/route";

let cachedManifest: { data: ProjectReadinessManifest; fetchedAt: number } | null = null;
let inflightPromise: Promise<ProjectReadinessManifest | null> | null = null;
const CACHE_TTL_MS = 10_000;

export function invalidateProjectReadinessCache() {
  cachedManifest = null;
}

async function fetchManifest(force = false): Promise<ProjectReadinessManifest | null> {
  if (isSandboxMode()) {
    return buildSandboxReadinessManifest();
  }
  if (!force && cachedManifest && Date.now() - cachedManifest.fetchedAt < CACHE_TTL_MS) {
    return cachedManifest.data;
  }
  if (!force && inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/v2/project-readiness", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json: ProjectReadinessManifest | null) => {
      if (json?.ok) {
        cachedManifest = { data: json, fetchedAt: Date.now() };
        return json;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

const GATE_UPLOAD_CONFIG: Record<
  ArtifactGateKey,
  { assetKind: string; accept: string; buttonLabel: string }
> = {
  G1_bim: {
    assetKind: "BIM_MODEL",
    accept: ".ifc,.glb,.gltf,.rvt,.nwd,.nwc",
    buttonLabel: "Upload BIM (.ifc / .glb)",
  },
  G1_lidar: {
    assetKind: "LIDAR_SCAN",
    accept: ".las,.laz,.e57,.ply",
    buttonLabel: "Upload Point Cloud",
  },
  G1_tour360: {
    assetKind: "TOUR_360",
    accept: "image/jpeg,image/png,image/webp",
    buttonLabel: "Upload 360° Capture",
  },
  G2_gfc: {
    assetKind: "GFC_BLUEPRINT",
    accept: "application/pdf,image/png,image/jpeg",
    buttonLabel: "Upload GFC Sheet",
  },
  G3_boq: {
    assetKind: "BOQ_BASELINE",
    accept: ".csv,.xlsx,.xls,application/pdf",
    buttonLabel: "Upload BOQ (.csv / .xlsx)",
  },
  G4_schedule: {
    assetKind: "SCHEDULE_BASELINE",
    accept: ".xer,.mpp,.xml,.csv",
    buttonLabel: "Upload Schedule (.xer / .xml)",
  },
  G5_field: {
    assetKind: "SITE_PHOTO",
    accept: "image/jpeg,image/png,image/webp",
    buttonLabel: "Upload Site Photo",
  },
  G6_billing: {
    assetKind: "BOQ_BASELINE",
    accept: "application/pdf,.csv,.xlsx",
    buttonLabel: "Upload Billing Sheet",
  },
  G7_telemetry: {
    assetKind: "NABL_REPORT",
    accept: "application/pdf,image/jpeg,image/png",
    buttonLabel: "Upload NABL Report",
  },
};

export function ProjectArtifactGate({
  requires,
  title,
  subtitle,
  uploadHref = "/",
  uploadLabel = "Open Project Workspace",
  children,
}: {
  requires: ArtifactGateKey[];
  title: string;
  subtitle?: string;
  uploadHref?: string;
  uploadLabel?: string;
  children: ReactNode;
}) {
  const [manifest, setManifest] = useState<ProjectReadinessManifest | null>(
    () => cachedManifest?.data ?? (isSandboxMode() ? buildSandboxReadinessManifest() : null)
  );
  const [loading, setLoading] = useState<boolean>(() => !cachedManifest && !isSandboxMode());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [uploadingGate, setUploadingGate] = useState<ArtifactGateKey | null>(null);
  const [sandboxPreviewLock, setSandboxPreviewLock] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingGateRef = useRef<ArtifactGateKey | null>(null);

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else if (!cachedManifest) setLoading(true);
    const data = await fetchManifest(force);
    setManifest(data);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const triggerUpload = (key: ArtifactGateKey) => {
    pendingGateRef.current = key;
    if (fileInputRef.current) {
      fileInputRef.current.accept = GATE_UPLOAD_CONFIG[key].accept;
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const gateKey = pendingGateRef.current;
    if (!file || !gateKey) return;

    if (file.size > 4.2 * 1024 * 1024) {
      setUploadMsg({
        ok: false,
        text: "File exceeds 4 MB direct upload ceiling. Export a lightweight IFC/GLB/PDF or split discipline models.",
      });
      return;
    }

    setUploadingGate(gateKey);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("gateId", "baseline");
      fd.append("assetKind", GATE_UPLOAD_CONFIG[gateKey].assetKind);
      fd.append("roomOrZone", "Project Baseline");

      const res = await fetch("/api/v2/media", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setUploadMsg({ ok: false, text: json.error || "Upload rejected." });
        return;
      }

      invalidateProjectReadinessCache();
      setUploadMsg({
        ok: true,
        text: `SHA-256 notarized: ${file.name} (${String(json.asset?.sha256_hex || "").slice(0, 12)}…)`,
      });
      await load(true);
    } catch {
      setUploadMsg({ ok: false, text: "Network error during upload." });
    } finally {
      setUploadingGate(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center gap-4 bg-zinc-950 p-6">
        <QuadillarLogo size={76} mode="loader" className="text-zinc-100" />
        <div className="text-xs font-mono tracking-wide text-zinc-400">
          Verifying project baseline artifacts…
        </div>
      </div>
    );
  }

  const allSatisfied =
    Boolean(manifest) &&
    requires.every((k) => Boolean(manifest?.gates?.[k]?.ready));

  if (allSatisfied && !(isSandboxMode() && sandboxPreviewLock)) {
    return (
      <div className="ql-surface-enter relative">
        {isSandboxMode() && (
          <div className="flex items-center justify-end px-4 pt-2.5 pb-1">
            <button
              type="button"
              onClick={() => setSandboxPreviewLock(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-500/35 bg-zinc-950/90 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-zinc-900 transition cursor-pointer whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Preview Prod Pre-Upload Gate</span>
              <span className="sm:hidden">Pre-Upload Gate</span>
            </button>
          </div>
        )}
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-zinc-950 px-4 py-10 sm:px-8 flex items-center justify-center">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />
      <div className="ql-surface-enter w-full max-w-2xl rounded-2xl border border-zinc-800/90 bg-zinc-900/75 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="hidden sm:flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950/90">
              <QuadillarLogo size={46} mode="draw" className="text-zinc-100" strokeWidth={2.2} />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-mono uppercase tracking-wider text-amber-300">
                <Lock className="h-3 w-3" />
                Pre-Upload Gate • Zero Synthetic Data
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
                {title}
              </h1>
              {subtitle && <p className="text-sm text-zinc-400">{subtitle}</p>}
            </div>
          </div>
          {manifest?.projectId && (
            <span className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-zinc-400">
              {manifest.projectId}
            </span>
          )}
        </div>

        <p className="text-xs sm:text-sm leading-relaxed text-zinc-400">
          This module stays unloaded until its required upstream project files are uploaded and
          SHA-256 indexed. Upload the baseline file below to unlock it immediately.
        </p>

        {uploadMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-mono ${
              uploadMsg.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {uploadMsg.text}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            Required Upstream Artifacts
          </div>
          <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 bg-zinc-950/60">
            {requires.map((key) => {
              const gate = manifest?.gates?.[key];
              const ready = Boolean(gate?.ready);
              const cfg = GATE_UPLOAD_CONFIG[key];
              const isBusy = uploadingGate === key;
              return (
                <div key={key} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                      {ready ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <FileUp className="h-4 w-4 shrink-0 text-amber-400" />
                      )}
                      <span>{gate?.label || key}</span>
                    </div>
                    <p className="text-xs text-zinc-400 pl-6">
                      {gate?.requiredArtifact || "Required project baseline file"}
                    </p>
                  </div>

                  {ready ? (
                    <span className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      VERIFIED ({gate?.count ?? 1})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerUpload(key)}
                      disabled={uploadingGate !== null}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 transition cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {isBusy ? "Uploading…" : cfg.buttonLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href={uploadHref}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
          >
            {uploadLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>

          {isSandboxMode() && sandboxPreviewLock && (
            <button
              type="button"
              onClick={() => setSandboxPreviewLock(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition cursor-pointer"
            >
              Return to Unlocked Sandbox View
            </button>
          )}

          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Checking…" : "Re-check Artifacts"}
          </button>
        </div>
      </div>
    </div>
  );
}
