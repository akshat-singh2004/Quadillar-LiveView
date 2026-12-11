"use client";

import React, { useState } from "react";
import { CheckCircle2, FileText, Loader2, MapPin, ShieldCheck, Sparkles, X } from "lucide-react";

export interface FaultPin {
  pinId: string;
  xPct: number;
  yPct: number;
  note: string;
  authorName: string;
  authorRole: string;
  createdAtUtc: string;
  resolved: boolean;
}

export interface MediaAssetItem {
  asset_id: string;
  gate_id: string;
  asset_kind: string;
  file_name: string;
  mime_type: string;
  sha256_hex: string;
  room_or_zone: string;
  uploaded_by_role: string;
  created_at: string;
  signed_url: string | null;
  fault_pins: FaultPin[];
}

interface AiFinding {
  xPct: number;
  yPct: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
  label: string;
  instruction: string;
}

interface Props {
  asset: MediaAssetItem;
  canAnnotate: boolean;
  onClose: () => void;
  onPinsUpdated: (assetId: string, pins: FaultPin[]) => void;
}

export default function VisualProofLightbox({ asset, canAnnotate, onClose, onPinsUpdated }: Props) {
  const [pins, setPins] = useState<FaultPin[]>(Array.isArray(asset.fault_pins) ? asset.fault_pins : []);
  const [draftCoord, setDraftCoord] = useState<{ xPct: number; yPct: number } | null>(null);
  const [draftNote, setDraftNote] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Advisory 4K AI Pre-Check state (engineer must still explicitly stamp any pin)
  const [auditingAi, setAuditingAi] = useState<boolean>(false);
  const [aiResult, setAiResult] = useState<{ engine: string; verdict: string; summary: string; findings: AiFinding[] } | null>(null);

  const isPdf = asset.mime_type === "application/pdf";

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canAnnotate || isPdf) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDraftCoord({ xPct, yPct });
    setDraftNote("");
    setError(null);
  };

  const persistPin = async (xPct: number, yPct: number, note: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: asset.asset_id,
          action: "ADD_PIN",
          xPct,
          yPct,
          note: note.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not place pin.");
        return false;
      }
      setPins(json.faultPins);
      onPinsUpdated(asset.asset_id, json.faultPins);
      return true;
    } finally {
      setSaving(false);
    }
  };

  const savePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCoord || !draftNote.trim()) return;
    const ok = await persistPin(draftCoord.xPct, draftCoord.yPct, draftNote);
    if (ok) {
      setDraftCoord(null);
      setDraftNote("");
    }
  };

  const runAiPreCheck = async () => {
    setAuditingAi(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/media/ai-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: asset.asset_id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "AI pre-check failed.");
        return;
      }
      setAiResult({
        engine: json.engine,
        verdict: json.verdict,
        summary: json.summary,
        findings: Array.isArray(json.findings) ? json.findings : [],
      });
    } finally {
      setAuditingAi(false);
    }
  };

  const acceptAiFinding = async (finding: AiFinding, idx: number) => {
    const ok = await persistPin(finding.xPct, finding.yPct, `[${finding.label}] ${finding.instruction}`);
    if (ok && aiResult) {
      setAiResult({
        ...aiResult,
        findings: aiResult.findings.filter((_, i) => i !== idx),
      });
    }
  };

  const resolvePin = async (pinId: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/v2/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: asset.asset_id, action: "RESOLVE_PIN", pinId }),
      });
      const json = await res.json();
      if (res.ok) {
        setPins(json.faultPins);
        onPinsUpdated(asset.asset_id, json.faultPins);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#111215] text-white border border-white/10 rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Top Bar */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold flex items-center gap-2">
              <span>{asset.file_name}</span>
              <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                {asset.room_or_zone}
              </span>
            </div>
            <div className="text-[11px] font-mono text-white/45 mt-0.5 flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Server SHA-256: {asset.sha256_hex.slice(0, 20)}… • Uploaded by {asset.uploaded_by_role}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close lightbox"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Split: Visual Canvas + Fault Pin & AI Pre-Check Inspector */}
        <div className="flex-1 grid lg:grid-cols-[1fr_340px] overflow-hidden">
          <div className="p-4 flex items-center justify-center bg-black/40 overflow-auto relative">
            {!asset.signed_url ? (
              <div className="text-xs text-white/50">Signed preview unavailable.</div>
            ) : isPdf ? (
              <div className="text-center space-y-3">
                <FileText className="w-12 h-12 mx-auto text-white/60" />
                <div className="text-sm font-medium">Official PDF Blueprint / Document</div>
                <a
                  href={asset.signed_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold"
                >
                  Open Private Signed PDF
                </a>
              </div>
            ) : (
              <div
                onClick={handleImageClick}
                className={`relative inline-block max-w-full ${canAnnotate ? "cursor-crosshair" : "cursor-default"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.signed_url}
                  alt={asset.file_name}
                  className="max-h-[68vh] w-auto rounded-2xl border border-white/10 select-none"
                />

                {/* Official Engineer-Stamped Pins */}
                {pins.map((p, idx) => (
                  <div
                    key={p.pinId}
                    style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}
                    title={`${p.authorName} (${p.authorRole}): ${p.note}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shadow-lg border-2 border-white ${
                      p.resolved ? "bg-emerald-500 text-white" : "bg-rose-600 text-white animate-pulse"
                    }`}
                  >
                    {idx + 1}
                  </div>
                ))}

                {/* AI-Suggested Advisory Pins (Amber Dashed — Pending Engineer Confirmation) */}
                {(aiResult?.findings || []).map((f, idx) => (
                  <div
                    key={`ai-${idx}`}
                    style={{ left: `${f.xPct}%`, top: `${f.yPct}%` }}
                    title={`AI Advisory (${f.severity}): ${f.label}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-amber-400/90 text-black text-[10px] font-bold flex items-center justify-center border-2 border-dashed border-white shadow-lg"
                  >
                    AI
                  </div>
                ))}

                {draftCoord && (
                  <div
                    style={{ left: `${draftCoord.xPct}%`, top: `${draftCoord.yPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-sky-400 text-black text-xs font-bold flex items-center justify-center border-2 border-white shadow-lg"
                  >
                    +
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Side Inspector */}
          <aside className="border-t lg:border-t-0 lg:border-l border-white/10 p-4 overflow-y-auto space-y-3.5 bg-[#16181D]">
            {/* 4K AI Defect Pre-Check Card (Pros Only, Non-PDF) */}
            {canAnnotate && !isPdf && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> 4K AI Defect Pre-Check
                  </span>
                  <button
                    disabled={auditingAi}
                    onClick={() => void runAiPreCheck()}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-black text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {auditingAi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    {auditingAi ? "Scanning…" : "Run Pre-Check"}
                  </button>
                </div>

                {aiResult && (
                  <div className="space-y-2 text-[11px]">
                    <div className="text-white/50 font-mono text-[10px]">
                      Engine: {aiResult.engine} • {aiResult.verdict}
                    </div>
                    <p className="text-white/80 leading-relaxed">{aiResult.summary}</p>
                    {aiResult.findings.map((f, idx) => (
                      <div key={idx} className="rounded-xl bg-amber-400/10 border border-amber-400/30 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-amber-200">{f.label}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-100">{f.severity}</span>
                        </div>
                        <p className="text-white/80">{f.instruction}</p>
                        <button
                          disabled={saving}
                          onClick={() => void acceptAiFinding(f, idx)}
                          className="w-full py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Accept & Stamp Official Fault Pin
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white/70 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-400" /> Official Fault Pins ({pins.length})
              </h3>
              {canAnnotate && !isPdf && (
                <span className="text-[10px] text-white/45">Click photo to drop pin</span>
              )}
            </div>

            {error && (
              <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            {draftCoord && canAnnotate && (
              <form onSubmit={savePin} className="rounded-2xl bg-white/5 border border-sky-400/40 p-3 space-y-2">
                <div className="text-[11px] text-sky-300 font-medium">
                  New Fault Pin at ({draftCoord.xPct.toFixed(1)}%, {draftCoord.yPct.toFixed(1)}%)
                </div>
                <textarea
                  required
                  rows={2}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Exact rectification instruction for site team…"
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftCoord(null)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold cursor-pointer"
                  >
                    {saving ? "Saving…" : "Drop Pin"}
                  </button>
                </div>
              </form>
            )}

            {pins.length === 0 ? (
              <div className="text-xs text-white/45 py-4 text-center">
                No official fault pins marked on this evidence.
              </div>
            ) : (
              <div className="space-y-2">
                {pins.map((p, idx) => (
                  <div
                    key={p.pinId}
                    className={`rounded-2xl p-3 border text-xs ${
                      p.resolved
                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-100"
                        : "bg-rose-500/10 border-rose-500/25 text-rose-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        #{idx + 1} • {p.authorName} ({p.authorRole})
                      </span>
                      {p.resolved ? (
                        <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Fixed
                        </span>
                      ) : canAnnotate ? (
                        <button
                          disabled={saving}
                          onClick={() => void resolvePin(p.pinId)}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                        >
                          Mark Fixed
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-1 text-white/85 leading-relaxed">{p.note}</p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
