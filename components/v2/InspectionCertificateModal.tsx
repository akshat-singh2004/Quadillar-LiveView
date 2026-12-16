"use client";

import React, { useEffect } from "react";
import { CheckCircle2, Printer, ShieldCheck, X } from "lucide-react";
import type { MediaAssetItem } from "@/components/v2/VisualProofLightbox";

interface CertificateGate {
  gateId: string;
  stageName: string;
  media: MediaAssetItem[];
  laymanView: {
    headline: string;
    plainExplanation: string;
    moneyProtectedInr: number;
  };
  proView: {
    gateType: string;
    status: string;
    requiredApproverRoles: string[];
    approvedByRoles: string[];
    approvedByActors?: Array<{ actorId: string; role: string; signedAtUtc: string }>;
    activeDrawingSha256: string | null;
    submissionSha256: string | null;
    remediationCount: number;
  };
}

interface Props {
  projectName: string;
  projectId: string;
  scaleTier: string;
  gate: CertificateGate;
  onClose: () => void;
}

export default function InspectionCertificateModal({ projectName, projectId, scaleTier, gate, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const signers = gate.proView.approvedByActors || [];

  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 z-50 bg-white sm:bg-black/75 sm:backdrop-blur-md flex items-start sm:items-center justify-center sm:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white text-[#1D1D1F] sm:rounded-3xl max-w-3xl w-full min-h-[100dvh] sm:min-h-0 sm:shadow-2xl overflow-hidden sm:border sm:border-black/10 sm:my-6 print:border-0 print:shadow-none print:my-0">
        {/* Non-print Toolbar */}
        <div className="sticky top-0 z-10 px-4 sm:px-6 py-3 pt-safe bg-[#F5F5F7]/95 backdrop-blur-md border-b border-black/[0.08] flex items-center justify-between gap-2 print:hidden">
          <div className="text-xs font-semibold flex items-center gap-2 text-emerald-800">
            <ShieldCheck className="w-4 h-4" /> BSA Section 63 Tamper-Evident Inspection Certificate
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-black/[0.06] hover:bg-black/[0.12] cursor-pointer"
              aria-label="Close certificate"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Official Certificate Body */}
        <div className="p-4 sm:p-8 pb-safe space-y-5 sm:space-y-6">
          <div className="flex items-start justify-between border-b border-black/10 pb-5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-black/45">
                Quadillar LiveView • Statutory Construction Governance Record
              </div>
              <h2 className="text-2xl font-semibold tracking-tight mt-1">{gate.laymanView.headline}</h2>
              <p className="text-xs text-black/60 mt-1">
                {projectName} • Tier: {scaleTier.replace("_", " ")} • Project ID: <span className="font-mono">{projectId}</span>
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 shrink-0">
              <CheckCircle2 className="w-4 h-4" /> VERIFIED & CLEARED
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl bg-[#F5F5F7] p-4 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-black/45">Governance Scope</div>
              <div className="font-semibold">{gate.stageName}</div>
              <p className="text-black/65 leading-relaxed">{gate.laymanView.plainExplanation}</p>
            </div>

            <div className="rounded-2xl bg-[#F5F5F7] p-4 space-y-1.5 font-mono text-[11px]">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-black/45">
                Cryptographic Integrity Seals
              </div>
              <div>Gate ID: {gate.gateId}</div>
              <div>GFC SHA-256: {gate.proView.activeDrawingSha256 ? `${gate.proView.activeDrawingSha256.slice(0, 22)}…` : "N/A"}</div>
              <div>Proof SHA-256: {gate.proView.submissionSha256 ? `${gate.proView.submissionSha256.slice(0, 22)}…` : "N/A"}</div>
              <div>Remediation Cycles: {gate.proView.remediationCount}</div>
            </div>
          </div>

          {/* Dedicated Professional Sign-Off Signatures */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-black/50">
              Authorized Professional Sign-Offs
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {signers.length > 0 ? (
                signers.map((s) => (
                  <div key={`${s.actorId}-${s.role}`} className="rounded-2xl border border-emerald-500/25 bg-emerald-50/40 p-3.5 text-xs">
                    <div className="font-semibold text-emerald-950">{s.role} Sign-Off Sealed</div>
                    <div className="text-[11px] font-mono text-black/60 mt-1">Actor: {s.actorId}</div>
                    <div className="text-[11px] text-black/55 mt-0.5">
                      Signed UTC: {new Date(s.signedAtUtc).toLocaleString()}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-xs text-black/50">Verified by roles: {gate.proView.approvedByRoles.join(", ")}</div>
              )}
            </div>
          </div>

          {/* Verified Visual Evidence Thumbnails */}
          {gate.media && gate.media.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-black/50">
                Cryptographically Bound Visual Evidence ({gate.media.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {gate.media.map((m) => (
                  <div key={m.asset_id} className="rounded-2xl border border-black/10 overflow-hidden bg-[#F5F5F7]">
                    {m.signed_url && m.mime_type.startsWith("image/") ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={m.signed_url} alt={m.file_name} className="w-full h-28 object-cover" />
                    ) : (
                      <div className="h-28 flex items-center justify-center text-xs text-black/45">PDF Document</div>
                    )}
                    <div className="p-2 text-[10px]">
                      <div className="font-semibold truncate">{m.room_or_zone}</div>
                      <div className="font-mono text-black/50 truncate">SHA: {m.sha256_hex.slice(0, 14)}…</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-black/10 text-[10px] text-black/45 flex items-center justify-between">
            <span>Generated by Quadillar LiveView Universal OS • Separation of Duties Enforced</span>
            <span>Stage Escrow Value: ₹{Math.round(gate.laymanView.moneyProtectedInr || 0).toLocaleString("en-IN")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
