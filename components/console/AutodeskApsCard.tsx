"use client";
import { isSandboxMode } from "@/lib/sandbox/mode";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Boxes,
  CheckCircle2,
  Eye,
  FileUp,
  Flame,
  Focus,
  Loader2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";

const APS_VIEWER_JS = "https://developer.api.autodesk.com/modelderivative/v2/viewers/7.*/viewer3D.min.js";
const APS_VIEWER_CSS = "https://developer.api.autodesk.com/modelderivative/v2/viewers/7.*/style.min.css";

function loadApsViewerSdk(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("Browser required"));
    if ((window as any).Autodesk?.Viewing) return resolve((window as any).Autodesk);

    if (!document.querySelector('link[data-aps-viewer="1"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = APS_VIEWER_CSS;
      link.setAttribute("data-aps-viewer", "1");
      document.head.appendChild(link);
    }

    const existing = document.querySelector('script[data-aps-viewer="1"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve((window as any).Autodesk));
      existing.addEventListener("error", () => reject(new Error("Failed to load Autodesk Viewer SDK")));
      return;
    }

    const script = document.createElement("script");
    script.src = APS_VIEWER_JS;
    script.async = true;
    script.setAttribute("data-aps-viewer", "1");
    script.onload = () => resolve((window as any).Autodesk);
    script.onerror = () => reject(new Error("Failed to load Autodesk Viewer SDK"));
    document.body.appendChild(script);
  });
}

export default function AutodeskApsCard() {
  const [status, setStatus] = useState<string>("CHECKING");
  const [probing, setProbing] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [file, setFile] = useState<File | null>(null);
  const [urn, setUrn] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Record<string, any> | null>(null);

  // Interactive 3D Viewer state
  const [viewerOpen, setViewerOpen] = useState<boolean>(false);
  const [viewerState, setViewerState] = useState<string>("IDLE");
  const [selectedProps, setSelectedProps] = useState<{ dbId: number; name: string; props: Array<{ name: string; value: string }> } | null>(null);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerInstanceRef = useRef<any>(null);

  const probeAps = useCallback(async (liveCheck = false) => {
    if (isSandboxMode() && !liveCheck) {
      setStatus("STANDBY");
      return;
    }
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
    return () => {
      if (viewerInstanceRef.current) {
        try {
          viewerInstanceRef.current.finish();
        } catch {}
        viewerInstanceRef.current = null;
      }
    };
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

  const launch3dViewer = async () => {
    const cleanUrn = urn.trim().replace(/^urn:/i, "");
    if (!cleanUrn) return;
    setError(null);
    setViewerOpen(true);
    setViewerState("LOADING_SDK");
    setSelectedProps(null);

    try {
      const Autodesk = await loadApsViewerSdk();
      setViewerState("INITIALIZING");

      Autodesk.Viewing.Initializer(
        {
          env: "AutodeskProduction2",
          api: "streamingV2",
          getAccessToken: async (onTokenReady: (token: string, expire: number) => void) => {
            const res = await fetch("/api/v2/autodesk-aps/viewer-token", { cache: "no-store" });
            const tok = await res.json();
            if (tok?.accessToken) onTokenReady(tok.accessToken, tok.expiresIn || 3599);
          },
        },
        () => {
          if (!viewerContainerRef.current) return;
          if (viewerInstanceRef.current) {
            try {
              viewerInstanceRef.current.finish();
            } catch {}
          }
          const viewer = new Autodesk.Viewing.GuiViewer3D(viewerContainerRef.current);
          viewer.start();
          viewerInstanceRef.current = viewer;

          viewer.addEventListener(Autodesk.Viewing.SELECTION_CHANGED_EVENT, (ev: any) => {
            const dbIds: number[] = ev.dbIdArray || [];
            if (dbIds.length === 0) {
              setSelectedProps(null);
              return;
            }
            const dbId = dbIds[0];
            viewer.getProperties(dbId, (res: any) => {
              const props = (res?.properties || [])
                .slice(0, 14)
                .map((p: any) => ({ name: String(p.displayName || p.attributeName), value: String(p.displayValue ?? "") }));
              setSelectedProps({ dbId, name: String(res?.name || `Element #${dbId}`), props });
            });
          });

          setViewerState("LOADING_MODEL");
          Autodesk.Viewing.Document.load(
            `urn:${cleanUrn}`,
            (doc: any) => {
              const viewable = doc.getRoot().getDefaultGeometry();
              if (!viewable) {
                setViewerState("NO_GEOMETRY");
                setError("Translation has no viewable 3D/2D geometry yet — check manifest progress.");
                return;
              }
              viewer.loadDocumentNode(doc, viewable).then(() => {
                setViewerState("READY");
              });
            },
            (_code: any, msg: string) => {
              setViewerState("ERROR");
              setError(`APS Viewer load failed: ${msg || "Model may still be translating (check Manifest)."}`);
            }
          );
        }
      );
    } catch (err) {
      setViewerState("ERROR");
      setError(err instanceof Error ? err.message : "Could not initialize Autodesk 3D Viewer.");
    }
  };

  const isolateSelection = () => {
    const v = viewerInstanceRef.current;
    if (!v) return;
    const ids = v.getSelection();
    if (ids?.length) v.isolate(ids);
  };

  const highlightSelectionNcr = () => {
    const v = viewerInstanceRef.current;
    const THREE = (window as any).THREE;
    if (!v || !THREE) return;
    const ids = v.getSelection();
    if (ids?.length) {
      const red = new THREE.Vector4(0.95, 0.2, 0.25, 0.85);
      ids.forEach((id: number) => v.setThemingColor(id, red));
    }
  };

  const resetViewer = () => {
    const v = viewerInstanceRef.current;
    if (!v) return;
    v.clearThemingColors();
    v.showAll();
    v.fitToView();
  };

  return (
    <section className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <Boxes className="w-4 h-4 text-emerald-400 shrink-0" />
              Autodesk Platform Services (APS) — Native .RVT / .DWG Translator & 3D Viewer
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
              {status} • SVF2 3D VIEWER
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Translates native Revit (.rvt), AutoCAD (.dwg), and IFC files into SVF2 2D/3D viewables with scoped <span className="font-mono">viewables:read</span> tokens and NCR element highlighting.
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

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto_auto] gap-2.5 items-center pt-2 border-t border-white/10">
        <input
          type="text"
          value={urn}
          onChange={(e) => setUrn(e.target.value)}
          placeholder="Paste APS Model URN to inspect manifest, extract properties, or launch live 3D viewer…"
          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[16px] sm:text-xs font-mono text-zinc-100 focus:outline-none"
        />
        <button
          type="button"
          disabled={busy || !urn.trim()}
          onClick={() => void queryUrn("MANIFEST_STATUS")}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-zinc-100 cursor-pointer"
        >
          Manifest
        </button>
        <button
          type="button"
          disabled={busy || !urn.trim()}
          onClick={() => void queryUrn("EXTRACT_PROPERTIES")}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" /> Properties
        </button>
        <button
          type="button"
          disabled={!urn.trim()}
          onClick={() => void launch3dViewer()}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" /> Launch 3D Viewer
        </button>
      </div>

      {/* Interactive 3D SVF2 Viewport */}
      {viewerOpen && (
        <div className="rounded-2xl bg-black/50 border border-sky-500/30 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-zinc-950/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-sky-300 font-mono">APS SVF2 3D VIEWPORT • {viewerState}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={isolateSelection}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <Focus className="w-3 h-3" /> Isolate
              </button>
              <button
                type="button"
                onClick={highlightSelectionNcr}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-[11px] text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <Flame className="w-3 h-3" /> Flag NCR Red
              </button>
              <button
                type="button"
                onClick={resetViewer}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
              <button
                type="button"
                onClick={() => viewerInstanceRef.current?.fitToView()}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" /> Fit
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px]">
            <div ref={viewerContainerRef} className="relative w-full h-[380px] sm:h-[440px] bg-zinc-950" />
            <div className="border-t lg:border-t-0 lg:border-l border-white/10 p-3.5 bg-zinc-950/90 space-y-2 max-h-[440px] overflow-y-auto">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Selected BIM Element
              </div>
              {!selectedProps ? (
                <p className="text-xs text-zinc-500">Click any column, slab, wall, or MEP duct in the 3D canvas to inspect its native Revit/AutoCAD properties.</p>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-white">
                    {selectedProps.name} <span className="font-mono text-zinc-400">(#{selectedProps.dbId})</span>
                  </div>
                  <div className="space-y-1">
                    {selectedProps.props.map((p, idx) => (
                      <div key={idx} className="flex justify-between gap-2 text-[11px] border-b border-white/5 pb-1">
                        <span className="text-zinc-400 truncate">{p.name}</span>
                        <span className="text-zinc-100 font-mono text-right truncate">{p.value || "—"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
