"use client";

import React, { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { FileUp, Lock, RefreshCw, CheckCircle2, ArrowRight, Layers } from "lucide-react";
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

export function ProjectArtifactGate({
  requires,
  title,
  subtitle,
  uploadHref = "/",
  uploadLabel = "Open Project Workspace & Upload Files",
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
    () => cachedManifest?.data ?? null
  );
  const [loading, setLoading] = useState<boolean>(!cachedManifest);
  const [refreshing, setRefreshing] = useState<boolean>(false);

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

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-zinc-950 p-6">
        <div className="flex items-center gap-2.5 text-xs font-mono text-zinc-400">
          <Layers className="h-4 w-4 animate-pulse text-zinc-500" />
          Checking project baseline artifacts…
        </div>
      </div>
    );
  }

  const allSatisfied =
    Boolean(manifest) &&
    requires.every((k) => Boolean(manifest?.gates?.[k]?.ready));

  if (allSatisfied) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[70vh] bg-zinc-950 px-4 py-10 sm:px-8 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-start justify-between gap-4">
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
          {manifest?.projectId && (
            <span className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-mono text-zinc-400">
              {manifest.projectId}
            </span>
          )}
        </div>

        <p className="text-xs sm:text-sm leading-relaxed text-zinc-400">
          This module remains unloaded until its required upstream project files are uploaded and
          SHA-256 indexed. No placeholder 3D models, zones, clashes, or metrics are generated
          before real artifacts exist.
        </p>

        <div className="space-y-2.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            Required Upstream Artifacts
          </div>
          <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 bg-zinc-950/60">
            {requires.map((key) => {
              const gate = manifest?.gates?.[key];
              const ready = Boolean(gate?.ready);
              return (
                <div key={key} className="flex items-start justify-between gap-3 p-3.5">
                  <div className="space-y-0.5 min-w-0">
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
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-mono ${
                      ready
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                    }`}
                  >
                    {ready ? `VERIFIED (${gate?.count ?? 1})` : "AWAITING UPLOAD"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href={uploadHref}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-950 hover:bg-white transition"
          >
            {uploadLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Checking…" : "Re-check Artifacts"}
          </button>
        </div>
      </div>
    </div>
  );
}
