"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, ShieldAlert, X } from "lucide-react";
import type { ReversalReasonCode } from "@/lib/v2/projectLedger";

export interface ReversalQueueItem {
  requestId: string;
  action: "REVERSE" | "REINSTATE";
  targetEntryId: string;
  reasonCode: ReversalReasonCode;
  justification: string;
  evidenceRefs: string[];
  requester: { actorId: string; role: string };
  verifiedApprovers: Array<{ actorId: string; role: string }>;
  createdAtIso: string;
}

interface PreviewResponse {
  rejectionCode?: string | null;
  rejectionMessage?: string | null;
  policy?: {
    category: string;
    escalatedOver24h: boolean;
    requiresDualSign: boolean;
    requiredApproverRoles: string[];
    lifeSafetyLocked: boolean;
    policyNote: string;
  } | null;
  preview?: {
    lienDeltaInr: number;
    liensRemoved: Array<{ holdId: string; amountInr: number }>;
    liensRemainingActive: Array<{ holdId: string; amountInr: number }>;
    defenseBefore: { defenseScore: number };
    defenseAfter: { defenseScore: number };
    postCertificationCreditInr: number;
    priorBillRef: string | null;
    churnAlert: { triggered: boolean; detail: string };
  } | null;
}

const REASON_OPTIONS: Array<{ value: ReversalReasonCode; label: string }> = [
  { value: "INPUT_OR_VOICE_MISPARSE", label: "Voice / Hinglish / OCR Misparse" },
  { value: "WRONG_ZONE_OR_ELEMENT", label: "Wrong Zone / Element Logged" },
  { value: "DUPLICATE_SUBMISSION", label: "Duplicate Submission" },
  { value: "SENSOR_CALIBRATION_FAULT", label: "Sensor / Lab Calibration Fault" },
  { value: "WRONG_PROJECT_OR_TEST_ENTRY", label: "Wrong Project / Test Entry" },
  { value: "FACTUAL_REASSESSMENT", label: "Factual Reassessment (Proof Required)" },
];

export function LedgerReversalModal({
  targetEntryId,
  targetEntryType,
  actionMode = "REVERSE",
  targetReversalEntryId,
  onClose,
  onSubmitted,
}: {
  targetEntryId: string;
  targetEntryType: string;
  actionMode?: "REVERSE" | "REINSTATE";
  targetReversalEntryId?: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [reasonCode, setReasonCode] = useState<ReversalReasonCode>("INPUT_OR_VOICE_MISPARSE");
  const [justification, setJustification] = useState("");
  const [evidenceInput, setEvidenceInput] = useState("");
  const [duplicateOfEntryId, setDuplicateOfEntryId] = useState("");
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const evidenceRefs = evidenceInput
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const runPreview = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/ledger-reversal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "PREVIEW",
          targetEntryId,
          reasonCode,
          justification: justification || "Dry-run reverse-ripple impact preview.",
          evidenceRefs,
          duplicateOfEntryId: duplicateOfEntryId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || `Preview failed (HTTP ${res.status})`);
      else setPreviewData(json);
    } finally {
      setBusy(false);
    }
  };

  const submitRequest = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/v2/ledger-reversal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "REQUEST",
          action: actionMode,
          targetEntryId,
          ...(targetReversalEntryId ? { targetReversalEntryId } : {}),
          reasonCode,
          justification,
          evidenceRefs,
          duplicateOfEntryId: duplicateOfEntryId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || `Request blocked (HTTP ${res.status})`);
      } else {
        setSuccessMsg(`Queued ${json.request?.requestId} for independent Maker-Checker co-sign.`);
        onSubmitted();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Append-Only Ledger Reversal"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="ql-stage-in w-full max-w-xl rounded-2xl bg-[#111113] border border-white/[0.08] p-5 space-y-4 text-xs text-zinc-200 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
              BSA-63 Append-Only Compensating Reversal
            </div>
            <h3 className="text-sm font-semibold text-white mt-0.5">
              {actionMode === "REINSTATE" ? "Reinstate" : "Reverse"} {targetEntryId} ({targetEntryType})
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Original record stays hash-chained. An independent checker must co-sign from their own session.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reversal dialog"
            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Structured Reason Code</label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value as ReversalReasonCode)}
              className="w-full px-3 py-2 rounded-xl bg-[#18181b] border border-white/[0.08] text-white"
            >
              {REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {reasonCode === "DUPLICATE_SUBMISSION" && (
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Duplicate Of Entry ID</label>
              <input
                value={duplicateOfEntryId}
                onChange={(e) => setDuplicateOfEntryId(e.target.value)}
                placeholder="e.g. LDG-0002-A1B2C3D4"
                className="w-full px-3 py-2 rounded-xl bg-[#18181b] border border-white/[0.08] text-white font-mono"
              />
            </div>
          )}

          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Audit Justification (min 12 chars)</label>
            <textarea
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explain exact field misunderstanding, misparse, or calibration fault..."
              className="w-full px-3 py-2 rounded-xl bg-[#18181b] border border-white/[0.08] text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">Counter-Evidence Refs (comma-separated photo hash / NABL cert / slip ID)</label>
            <input
              value={evidenceInput}
              onChange={(e) => setEvidenceInput(e.target.value)}
              placeholder="e.g. AUDIO-SHA-8812, NABL-CAL-2026-77"
              className="w-full px-3 py-2 rounded-xl bg-[#18181b] border border-white/[0.08] text-white font-mono"
            />
          </div>
        </div>

        {previewData?.policy && (
          <div className="rounded-xl bg-[#18181b] border border-white/[0.07] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <span className="text-amber-300 font-semibold">{previewData.policy.category}</span>
              <span className="text-zinc-400">
                Required: {previewData.policy.requiredApproverRoles.join(previewData.policy.requiresDualSign ? " + " : " / ")}
              </span>
            </div>
            <p className="text-[11px] text-zinc-300">{previewData.policy.policyNote}</p>
            {previewData.preview && (
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                <div className="rounded-lg bg-black/40 p-2 border border-white/[0.05]">
                  <div className="text-[10px] text-zinc-500">LIEN DELTA</div>
                  <div className="text-emerald-300 tabular-nums">
                    ₹{previewData.preview.lienDeltaInr.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg bg-black/40 p-2 border border-white/[0.05]">
                  <div className="text-[10px] text-zinc-500">DEFENSE SCORE</div>
                  <div className="text-white tabular-nums">
                    {previewData.preview.defenseBefore.defenseScore} → {previewData.preview.defenseAfter.defenseScore}/100
                  </div>
                </div>
                <div className="rounded-lg bg-black/40 p-2 border border-white/[0.05]">
                  <div className="text-[10px] text-zinc-500">SURVIVING ACTIVE LIENS</div>
                  <div className="text-zinc-200 tabular-nums">
                    {previewData.preview.liensRemainingActive.length} hold(s) kept intact
                  </div>
                </div>
                <div className="rounded-lg bg-black/40 p-2 border border-white/[0.05]">
                  <div className="text-[10px] text-zinc-500">POST-BILL CREDIT NOTE</div>
                  <div className="text-cyan-300 tabular-nums">
                    {previewData.preview.postCertificationCreditInr > 0
                      ? `+₹${previewData.preview.postCertificationCreditInr.toLocaleString("en-IN")}`
                      : "Pre-billing unwind"}
                  </div>
                </div>
              </div>
            )}
            {previewData.preview?.churnAlert?.triggered && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {previewData.preview.churnAlert.detail}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-2 text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runPreview()}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-100 font-semibold cursor-pointer"
          >
            {busy ? "Computing…" : "Preview Reverse Ripple"}
          </button>
          <button
            type="button"
            disabled={busy || justification.trim().length < 12}
            onClick={() => void submitRequest()}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Submit for Checker Co-Sign
          </button>
        </div>
      </div>
    </div>
  );
}
