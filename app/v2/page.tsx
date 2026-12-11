"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  FileCheck2,
  HardHat,
  Home,
  IndianRupee,
  Layers,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Wrench,
} from "lucide-react";

type ScaleTier = "HOME_VILLA" | "COMMERCIAL_MIDRISE" | "MEGA_EPC";
type Role = "HOMEOWNER" | "ARCHITECT" | "SEOR" | "MEP_ENGINEER" | "CONTRACTOR" | "SUPERVISOR";

interface MemberRow {
  actor_id: string;
  display_name: string;
  role: Role;
  license_ref: string | null;
}

interface DualLensGate {
  gateId: string;
  stageOrder: number;
  stageName: string;
  laymanView: {
    trafficLight: "GREEN" | "AMBER" | "RED";
    headline: string;
    plainExplanation: string;
    moneyProtectedInr: number;
    moneySafeInEscrow: boolean;
    statusMessage: string;
    whatYouNeedToDo: string;
  };
  proView: {
    gateType: string;
    status: "PENDING_SUBMISSION" | "IN_REVIEW" | "REJECTED_REMEDIATION" | "APPROVED";
    requiredApproverRoles: string[];
    approvedByRoles: string[];
    missingRoles: string[];
    lifeSafetyLocked: boolean;
    requiresDrawingCode: string | null;
    activeDrawingSha256: string | null;
    submissionActorId: string | null;
    submissionSha256: string | null;
    remediationCount: number;
    rejectionReason: string | null;
  };
}

interface WorkspaceState {
  project: {
    project_id: string;
    project_name: string;
    scale_tier: ScaleTier;
    contract_value_inr: number;
    eway_threshold_inr: number;
  };
  viewer: {
    actorId: string;
    role: Role;
    lens: "LAYMAN_TRAFFIC_LIGHT" | "PRO_TECHNICAL" | "MOBILE_ACTION_QUEUE";
  };
  laymanSummary: {
    overallTrafficLight: "GREEN" | "AMBER" | "RED";
    moneySafeInEscrowInr: number;
    stagesCleared: string;
    plcOrHardwareRequired: boolean;
  };
  members: MemberRow[];
  activeDrawings: Array<{
    drawing_code: string;
    discipline: string;
    revision_no: number;
    file_sha256: string;
  }>;
  gates: DualLensGate[];
}

const DEFAULT_MEMBERS = [
  { actorId: "usr_owner_rajesh", displayName: "Rajesh (Homeowner)", role: "HOMEOWNER" as Role },
  { actorId: "usr_arch_priya", displayName: "Ar. Priya Sharma", role: "ARCHITECT" as Role, licenseRef: "CA/2018/99210" },
  { actorId: "usr_seor_mehta", displayName: "Er. R. Mehta (SEOR)", role: "SEOR" as Role, licenseRef: "STR-UP-4412" },
  { actorId: "usr_mep_khan", displayName: "Er. A. Khan (MEP)", role: "MEP_ENGINEER" as Role, licenseRef: "MEP-LKO-219" },
  { actorId: "usr_cont_vikram", displayName: "Vikram Builders", role: "CONTRACTOR" as Role },
  { actorId: "usr_sup_raju", displayName: "Raju (Supervisor)", role: "SUPERVISOR" as Role },
];

function formatInr(val: number): string {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

function roleIcon(role: Role) {
  switch (role) {
    case "HOMEOWNER":
      return <Home className="w-3.5 h-3.5" />;
    case "ARCHITECT":
      return <Compass className="w-3.5 h-3.5" />;
    case "SEOR":
      return <ShieldCheck className="w-3.5 h-3.5" />;
    case "MEP_ENGINEER":
      return <Wrench className="w-3.5 h-3.5" />;
    case "CONTRACTOR":
      return <HardHat className="w-3.5 h-3.5" />;
    case "SUPERVISOR":
      return <Camera className="w-3.5 h-3.5" />;
  }
}

function roleOutlookTag(role: Role): string {
  if (role === "HOMEOWNER") return "Layman Shield";
  if (role === "CONTRACTOR") return "Payout Queue";
  if (role === "SUPERVISOR") return "Field Camera";
  return "Pro Sign-Off";
}

export default function LiveViewV2WorkspacePage() {
  const [projectId, setProjectId] = useState<string>("home-build-demo-01");
  const [scaleTier, setScaleTier] = useState<ScaleTier>("HOME_VILLA");
  const [activeActorId, setActiveActorId] = useState<string>("usr_owner_rajesh");
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showLegalSeal, setShowLegalSeal] = useState<boolean>(false);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ kind: "ok" | "blocked" | "error"; title: string; detail: string } | null>(null);

  const loadWorkspace = useCallback(async (pid: string, actor: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v2/governance?projectId=${encodeURIComponent(pid)}&actorId=${encodeURIComponent(actor)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as WorkspaceState;
        setWorkspace(data);
        setScaleTier(data.project.scale_tier);
      } else {
        setWorkspace(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(projectId, activeActorId);
  }, [projectId, activeActorId, loadWorkspace]);

  const bootstrapProject = async (tier: ScaleTier) => {
    setBusyAction("BOOTSTRAP");
    setToast(null);
    const slug = tier === "HOME_VILLA" ? "home-build-demo-01" : tier === "COMMERCIAL_MIDRISE" ? "midrise-build-demo-01" : "mega-epc-demo-01";
    const name =
      tier === "HOME_VILLA"
        ? "G+2 Family Residence — Gomti Nagar"
        : tier === "COMMERCIAL_MIDRISE"
        ? "Mid-Rise Commercial Tower (G+8)"
        : "Institutional Mega-EPC Campus";
    const contractVal = tier === "HOME_VILLA" ? 6500000 : tier === "COMMERCIAL_MIDRISE" ? 185000000 : 1200000000;

    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOTSTRAP_PROJECT",
          projectId: slug,
          projectName: name,
          scaleTier: tier,
          contractValueInr: contractVal,
          members: DEFAULT_MEMBERS,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setProjectId(slug);
        setToast({
          kind: "ok",
          title: `${tier.replace("_", " ")} Workspace Initialized`,
          detail: `6 verified collaborator profiles & role-locked gates live on '${slug}'.`,
        });
        await loadWorkspace(slug, activeActorId);
      } else {
        setToast({ kind: "error", title: "Bootstrap Failed", detail: json.error || "Check Supabase v2 tables." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (label: string, payload: Record<string, unknown>) => {
    setBusyAction(label);
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, actorId: activeActorId, ...payload }),
      });
      const json = await res.json();
      if (res.ok) {
        setToast({
          kind: "ok",
          title: label,
          detail:
            json.payoutRef
              ? `Escrow released ${formatInr(json.amountInr)} • Ref ${json.payoutRef}`
              : json.lienCleared
              ? "Gate approved & Supabase escrow lien automatically cleared."
              : json.ncrId
              ? `Gate paused for fix • Escrow locked (${formatInr(json.escrowLockedInr)}) • ${json.ncrId}`
              : json.revisionNo
              ? `${json.drawingCode} Rev ${json.revisionNo} frozen as Active GFC.`
              : `Recorded cleanly (Status: ${json.status || "OK"}).`,
        });
      } else {
        setToast({
          kind: res.status === 403 || res.status === 409 ? "blocked" : "error",
          title: `${res.status === 403 ? "Authority Lock Blocked" : "Stage Gate Enforced"} (${json.code || `HTTP ${res.status}`})`,
          detail: json.error || "Action blocked by LiveView v2 governance rules.",
        });
      }
      await loadWorkspace(projectId, activeActorId);
    } finally {
      setBusyAction(null);
    }
  };

  const currentMember = useMemo(
    () => workspace?.members.find((m) => m.actor_id === activeActorId) || null,
    [workspace, activeActorId]
  );
  const viewerRole: Role = currentMember?.role || "HOMEOWNER";
  const activeStructDrawing = workspace?.activeDrawings.find((d) => d.drawing_code === "STR-S1");

  const fakeValidSha = (seed: string) => {
    let out = "";
    const hex = "0123456789abcdef";
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    for (let i = 0; i < 64; i++) {
      h = Math.imul(h ^ (i + 17), 16777619);
      out += hex[(h >>> 0) % 16];
    }
    return out;
  };

  const trafficBadge = (light: "GREEN" | "AMBER" | "RED") => {
    if (light === "GREEN")
      return "bg-emerald-500/12 text-emerald-700 border-emerald-500/30";
    if (light === "RED")
      return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    return "bg-amber-500/12 text-amber-700 border-amber-500/30";
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-slate-900 selection:text-white">
      {/* Top Frosted Glass Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-white/80 border-b border-black/[0.06]">
        <div className="max-w-6xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-sm tracking-tight shadow-sm">
              Q
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[15px] tracking-tight">Quadillar LiveView</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/[0.05] text-black/70">
                  v2 Dual-Lens
                </span>
              </div>
              <p className="text-[11px] text-black/50">
                One cryptographic truth — tailored for every person building the project
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(["HOME_VILLA", "COMMERCIAL_MIDRISE", "MEGA_EPC"] as ScaleTier[]).map((tier) => (
              <button
                key={tier}
                onClick={() => void bootstrapProject(tier)}
                disabled={busyAction !== null}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  scaleTier === tier && workspace
                    ? "bg-[#1D1D1F] text-white shadow-sm"
                    : "bg-black/[0.04] hover:bg-black/[0.08] text-black/70"
                }`}
              >
                {tier === "HOME_VILLA" ? "Home / Villa" : tier === "COMMERCIAL_MIDRISE" ? "Commercial" : "Mega-EPC"}
              </button>
            ))}
            <Link
              href="/quality/governance-hub"
              className="ml-1 px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/80 flex items-center gap-1.5"
            >
              Pro Console <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* 6-Profile Instant Outlook Switcher */}
        <div className="border-t border-black/[0.05] bg-white/60">
          <div className="max-w-6xl mx-auto px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-black/45 mr-1 shrink-0">
              Viewing As:
            </span>
            {DEFAULT_MEMBERS.map((m) => {
              const active = activeActorId === m.actorId;
              return (
                <button
                  key={m.actorId}
                  onClick={() => setActiveActorId(m.actorId)}
                  className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition cursor-pointer border ${
                    active
                      ? "bg-white border-black/20 shadow-sm text-[#1D1D1F] font-semibold"
                      : "bg-transparent border-transparent hover:bg-black/[0.04] text-black/60"
                  }`}
                >
                  {roleIcon(m.role)}
                  <span>{m.displayName}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                      active ? "bg-black/[0.06] text-black/80" : "bg-black/[0.03] text-black/45"
                    }`}
                  >
                    {roleOutlookTag(m.role)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-7 space-y-6">
        {/* Live Feedback Banner */}
        {toast && (
          <div
            className={`rounded-2xl px-4 py-3.5 border backdrop-blur-md flex items-start gap-3 transition ${
              toast.kind === "ok"
                ? "bg-emerald-50/90 border-emerald-500/25 text-emerald-950"
                : toast.kind === "blocked"
                ? "bg-amber-50/95 border-amber-500/35 text-amber-950"
                : "bg-rose-50/95 border-rose-500/30 text-rose-950"
            }`}
          >
            {toast.kind === "ok" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-[13px]">{toast.title}</div>
              <div className="opacity-85 mt-0.5">{toast.detail}</div>
            </div>
          </div>
        )}

        {/* Empty / First-Run Onboarding Card */}
        {!workspace && !loading && (
          <div className="rounded-3xl bg-white/90 border border-black/[0.07] p-8 text-center shadow-sm max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#1D1D1F] text-white flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Build Any Project Safely — Without Technical Guesswork</h1>
            <p className="text-sm text-black/60 mt-2 max-w-lg mx-auto leading-relaxed">
              Choose a project scale to launch a live role-locked workspace in Supabase. Homeowners see calm plain English;
              Architects & Engineers get a surgical sign-off queue; Contractors see exactly what unlocks escrow.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => void bootstrapProject("HOME_VILLA")}
                className="px-5 py-2.5 rounded-2xl bg-[#1D1D1F] hover:bg-black text-white text-sm font-medium transition cursor-pointer shadow-sm"
              >
                Launch Home / Villa Live Build (₹65L)
              </button>
              <button
                onClick={() => void bootstrapProject("COMMERCIAL_MIDRISE")}
                className="px-5 py-2.5 rounded-2xl bg-white border border-black/15 hover:bg-black/[0.03] text-sm font-medium transition cursor-pointer"
              >
                Launch Commercial Mid-Rise (₹18.5 Cr)
              </button>
            </div>
          </div>
        )}

        {workspace && (
          <>
            {/* Adaptive Hero Strip — Morphs by Profile Outlook */}
            <section className="rounded-3xl bg-white/85 backdrop-blur-xl border border-black/[0.07] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.03)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${trafficBadge(
                        workspace.laymanSummary.overallTrafficLight
                      )}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          workspace.laymanSummary.overallTrafficLight === "GREEN"
                            ? "bg-emerald-500"
                            : workspace.laymanSummary.overallTrafficLight === "RED"
                            ? "bg-rose-500"
                            : "bg-amber-500"
                        }`}
                      />
                      {workspace.laymanSummary.overallTrafficLight === "GREEN"
                        ? "All Checks Verified Safe"
                        : workspace.laymanSummary.overallTrafficLight === "RED"
                        ? "Safety Hold Active — Money Protected"
                        : "Checks In Progress — Escrow Protected"}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {workspace.project.scale_tier.replace("_", " ")} Tier
                    </span>
                    {!workspace.laymanSummary.plcOrHardwareRequired && (
                      <span className="text-xs px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-800 font-medium">
                        Phone-Photo Mode (No PLC / Weighbridge Needed)
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl font-semibold tracking-tight mt-3">
                    {workspace.project.project_name}
                  </h1>
                  <p className="text-sm text-black/60 mt-1">
                    {viewerRole === "HOMEOWNER"
                      ? "Your home build is protected by independent engineers. No money moves unless the right specialist signs off."
                      : viewerRole === "CONTRACTOR"
                      ? "Clear the active checklists below using the frozen GFC drawing to unlock instant stage escrow payouts."
                      : viewerRole === "SUPERVISOR"
                      ? "Guided site capture mode: upload crisp timestamped photos for today's active stage."
                      : `Licensed Sign-Off Queue (${currentMember?.license_ref || viewerRole}) — every approval stamps your authority into the BSA-63 ledger.`}
                  </p>
                </div>

                {/* Calm Tabular Metrics */}
                <div className="flex items-stretch gap-3">
                  <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[170px]">
                    <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                      <IndianRupee className="w-3 h-3" /> Safe in Escrow
                    </div>
                    <div className="text-xl font-semibold tracking-tight tabular-nums mt-0.5">
                      {formatInr(workspace.laymanSummary.moneySafeInEscrowInr)}
                    </div>
                    <div className="text-[11px] text-black/50 mt-0.5">{workspace.laymanSummary.stagesCleared}</div>
                  </div>

                  <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[165px]">
                    <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                      <FileCheck2 className="w-3 h-3" /> Active Blueprint
                    </div>
                    <div className="text-sm font-semibold mt-1">
                      {activeStructDrawing ? `STR-S1 • Rev ${activeStructDrawing.revision_no}` : "Not Frozen Yet"}
                    </div>
                    <div className="text-[11px] text-black/50 font-mono mt-0.5">
                      {activeStructDrawing ? `${activeStructDrawing.file_sha256.slice(0, 10)}…` : "Awaiting SEOR"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Subtle Progressive Disclosure Bar */}
              <div className="mt-5 pt-4 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-black/60">
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    Active Lens: <strong className="text-black/85">{workspace.viewer.lens.replace(/_/g, " ")}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowLegalSeal((v) => !v)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {showLegalSeal ? "Hide Technical & Legal Seals" : "Peek Technical & Legal Seals"}
                  </button>
                  <button
                    onClick={() => void loadWorkspace(projectId, activeActorId)}
                    className="p-1.5 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] text-black/70 cursor-pointer"
                    title="Refresh live state"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>
            </section>

            {/* Stage-by-Stage Gate Cards (Dynamically Adapted to Current Outlook) */}
            <section className="space-y-4">
              {workspace.gates.map((gate) => {
                const { laymanView: lv, proView: pv } = gate;
                const isAuthorizedApprover = pv.requiredApproverRoles.includes(viewerRole);
                const canSubmit = viewerRole === "CONTRACTOR" || viewerRole === "SUPERVISOR";
                const isDrawingGate = pv.gateType === "GFC_DRAWING_FREEZE";

                return (
                  <div
                    key={gate.gateId}
                    className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-5 shadow-[0_1px_12px_rgba(0,0,0,0.025)] transition hover:border-black/[0.12]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-black/45">
                            {gate.stageName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${trafficBadge(
                              lv.trafficLight
                            )}`}
                          >
                            {lv.trafficLight === "GREEN"
                              ? "Verified Safe"
                              : lv.trafficLight === "RED"
                              ? "Paused — Fix Needed"
                              : pv.status === "IN_REVIEW"
                              ? "Engineer Checking"
                              : "Waiting on Site"}
                          </span>
                          {pv.lifeSafetyLocked && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-900/5 text-slate-700">
                              <Lock className="w-3 h-3" /> Life-Safety Locked
                            </span>
                          )}
                          {pv.remediationCount > 0 && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800">
                              Fix Cycle #{pv.remediationCount}
                            </span>
                          )}
                        </div>

                        <h2 className="text-[17px] font-semibold tracking-tight">{lv.headline}</h2>
                        <p className="text-sm text-black/65 leading-relaxed">{lv.plainExplanation}</p>

                        {/* Calm Status & Guidance Box */}
                        <div
                          className={`mt-2.5 rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                            lv.trafficLight === "RED"
                              ? "bg-rose-50/80 border-rose-500/20 text-rose-950"
                              : lv.trafficLight === "GREEN"
                              ? "bg-emerald-50/70 border-emerald-500/20 text-emerald-950"
                              : "bg-[#F5F5F7] border-black/[0.05] text-black/75"
                          }`}
                        >
                          <div className="font-medium">{lv.statusMessage}</div>
                          <div className="mt-0.5 opacity-80">{lv.whatYouNeedToDo}</div>
                        </div>
                      </div>

                      {/* Right Money & Role Stamp Column */}
                      <div className="flex flex-col items-end gap-2 min-w-[180px]">
                        {lv.moneyProtectedInr > 0 && (
                          <div className="text-right">
                            <div className="text-[11px] text-black/45 font-medium">Stage Escrow</div>
                            <div className="text-lg font-semibold tabular-nums">{formatInr(lv.moneyProtectedInr)}</div>
                            <div className="text-[11px] text-black/50 flex items-center justify-end gap-1">
                              {lv.moneySafeInEscrow ? (
                                <>
                                  <Lock className="w-3 h-3 text-amber-600" /> Held Safely
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3 h-3 text-emerald-600" /> Cleared to Release
                                </>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="text-right text-[11px] text-black/50">
                          Sign-off authority:{" "}
                          <span className="font-semibold text-black/80">{pv.requiredApproverRoles.join(" + ")}</span>
                        </div>
                      </div>
                    </div>

                    {/* Contextual Action Strip — Changes Per Profile Outlook */}
                    <div className="mt-4 pt-4 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
                      {/* Drawing Freeze Action */}
                      {isDrawingGate ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            disabled={busyAction !== null}
                            onClick={() =>
                              void runAction("Freeze Active Blueprint (STR-S1)", {
                                action: "FREEZE_DRAWING",
                                drawingCode: "STR-S1",
                                discipline: "STRUCTURAL",
                                fileSha256: fakeValidSha(`STR-S1-${Date.now()}`),
                              })
                            }
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                              viewerRole === "SEOR"
                                ? "bg-[#1D1D1F] hover:bg-black text-white"
                                : "bg-black/[0.05] hover:bg-black/[0.09] text-black/70"
                            }`}
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            {viewerRole === "SEOR"
                              ? activeStructDrawing
                                ? `Issue STR-S1 Rev ${activeStructDrawing.revision_no + 1} (Auto-Supersedes Old PDF)`
                                : "Freeze Official Blueprint STR-S1 (Rev 1)"
                              : "Test Unauthorized Blueprint Freeze (Blocked 403)"}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Contractor / Supervisor Submission Controls */}
                            {canSubmit && pv.status !== "APPROVED" && (
                              <>
                                <button
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void runAction(`Submit Site Proof (${lv.headline})`, {
                                      action: "SUBMIT_PROOF",
                                      gateId: gate.gateId,
                                      proof: {
                                        drawingSha256: activeStructDrawing?.file_sha256 || undefined,
                                        photoHashes: [
                                          `photo_a_${Date.now().toString(16)}`,
                                          `photo_b_${(Date.now() + 99).toString(16)}`,
                                        ],
                                        notes:
                                          pv.remediationCount > 0
                                            ? "Rectification completed per engineer remarks — fresh photos attached."
                                            : "Guided site photos uploaded against active GFC drawing.",
                                      },
                                    })
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  {pv.status === "REJECTED_REMEDIATION"
                                    ? "Upload Fix Photos & Re-Submit"
                                    : "Upload Guided Site Photos"}
                                </button>

                                {pv.requiresDrawingCode && activeStructDrawing && (
                                  <button
                                    disabled={busyAction !== null}
                                    onClick={() =>
                                      void runAction("Test Outdated WhatsApp PDF Upload", {
                                        action: "SUBMIT_PROOF",
                                        gateId: gate.gateId,
                                        proof: {
                                          drawingSha256: fakeValidSha("OLD-WHATSAPP-PDF"),
                                          photoHashes: ["photo_old_1", "photo_old_2"],
                                        },
                                      })
                                    }
                                    className="px-3 py-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 text-amber-900 text-xs font-medium cursor-pointer"
                                  >
                                    Test Old WhatsApp PDF (409)
                                  </button>
                                )}
                              </>
                            )}

                            {/* Review Controls — Dedicated Pro vs Unauthorized Bypass Test */}
                            {pv.status === "IN_REVIEW" && isAuthorizedApprover && (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void runAction(`Approve Gate (${viewerRole})`, {
                                      action: "REVIEW_GATE",
                                      gateId: gate.gateId,
                                      decision: "APPROVE",
                                      remarks: `Verified and signed off by ${currentMember?.display_name || viewerRole}.`,
                                    })
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Sign Off & Approve ({viewerRole})
                                </button>

                                <input
                                  type="text"
                                  value={rejectDrafts[gate.gateId] || ""}
                                  onChange={(e) =>
                                    setRejectDrafts((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                  }
                                  placeholder="Defect note (e.g. 25mm cover blocks missing)…"
                                  className="px-3 py-1.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-60 focus:outline-none focus:border-black/30"
                                />
                                <button
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void runAction(`Reject & Lock Escrow (${viewerRole})`, {
                                      action: "REVIEW_GATE",
                                      gateId: gate.gateId,
                                      decision: "REJECT",
                                      remarks:
                                        rejectDrafts[gate.gateId] ||
                                        "25mm cover blocks missing on cantilever beam — rectify and re-upload.",
                                    })
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Reject & Lock Escrow
                                </button>
                              </div>
                            )}

                            {/* Calm Educational Lock Shield for Non-Authorized Viewers (with live 403 proof button) */}
                            {pv.status === "IN_REVIEW" && !isAuthorizedApprover && (
                              <button
                                disabled={busyAction !== null}
                                onClick={() =>
                                  void runAction(`Attempt Unauthorized Override (${viewerRole})`, {
                                    action: "REVIEW_GATE",
                                    gateId: gate.gateId,
                                    decision: "APPROVE",
                                  })
                                }
                                className="px-3 py-2 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] text-black/65 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5 text-amber-600" />
                                {viewerRole === "HOMEOWNER"
                                  ? `Protected by ${pv.requiredApproverRoles.join(" + ")} (Tap to Test Safety Lock)`
                                  : `Locked to ${pv.requiredApproverRoles.join(" + ")} (Test 403 Block)`}
                              </button>
                            )}
                          </div>

                          {/* Escrow Release Action */}
                          {lv.moneyProtectedInr > 0 && (
                            <button
                              disabled={busyAction !== null}
                              onClick={() =>
                                void runAction(`Release Escrow (${formatInr(lv.moneyProtectedInr)})`, {
                                  action: "RELEASE_STAGE_PAYMENT",
                                  gateId: gate.gateId,
                                })
                              }
                              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                                pv.status === "APPROVED"
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                                  : "bg-black/[0.04] hover:bg-black/[0.08] text-black/60"
                              }`}
                            >
                              {pv.status === "APPROVED" ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" /> Release {formatInr(lv.moneyProtectedInr)} Escrow
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" /> Escrow Locked (Test Early Claim)
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Optional Progressive Disclosure: Technical & Legal Proof Strip */}
                    {(showLegalSeal || (viewerRole !== "HOMEOWNER" && viewerRole !== "SUPERVISOR")) && (
                      <div className="mt-3 pt-3 border-t border-dashed border-black/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-black/55">
                        <div>
                          <span className="text-black/35">GATE:</span> {pv.gateType}
                        </div>
                        <div>
                          <span className="text-black/35">APPROVALS:</span> {pv.approvedByRoles.length}/
                          {pv.requiredApproverRoles.length} ({pv.approvedByRoles.join(",") || "none"})
                        </div>
                        <div>
                          <span className="text-black/35">GFC HASH:</span>{" "}
                          {pv.activeDrawingSha256 ? `${pv.activeDrawingSha256.slice(0, 10)}…` : "N/A"}
                        </div>
                        <div>
                          <span className="text-black/35">PROOF SHA:</span>{" "}
                          {pv.submissionSha256 ? `${pv.submissionSha256.slice(0, 10)}…` : "pending"}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
