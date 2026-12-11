"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  FileCheck2,
  FolderPlus,
  HardHat,
  Home,
  IndianRupee,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";

type ScaleTier = "HOME_VILLA" | "COMMERCIAL_MIDRISE" | "MEGA_EPC";
type Role =
  | "HOMEOWNER"
  | "ARCHITECT"
  | "SEOR"
  | "MEP_ENGINEER"
  | "QS_FINANCE"
  | "CONTRACTOR"
  | "SUPERVISOR";

interface ProjectSummary {
  project_id: string;
  project_name: string;
  scale_tier: ScaleTier;
  contract_value_inr: number;
  status: string;
  created_at: string;
}

interface MemberRow {
  actor_id: string;
  display_name: string;
  role: Role;
  license_ref: string | null;
}

interface DrawingRevision {
  id: number;
  drawing_code: string;
  discipline: "ARCHITECTURAL" | "STRUCTURAL" | "MEP";
  revision_no: number;
  file_sha256: string;
  status: "ACTIVE_GFC" | "SUPERSEDED";
  issued_by_actor_id: string;
  issued_at: string;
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
  activeDrawings: DrawingRevision[];
  drawingHistory: DrawingRevision[];
  gates: DualLensGate[];
}

const ROLE_META: Record<
  Role,
  { label: string; outlook: string; helper: string; deepLink?: { label: string; href: string } }
> = {
  HOMEOWNER: {
    label: "Owner / Client",
    outlook: "Calm Safety Shield",
    helper: "Plain-English safety status & escrow protection. Life-safety sign-offs stay locked to licensed engineers.",
    deepLink: { label: "Evidence Vault", href: "/closeout/audit-vault" },
  },
  ARCHITECT: {
    label: "Principal Architect",
    outlook: "Design & GFC Control",
    helper: "Freeze official drawings, verify finishes & materials, and review change-order scope.",
    deepLink: { label: "3D Spatial Twin", href: "/site/digital-twin" },
  },
  SEOR: {
    label: "Structural Engineer (SEOR)",
    outlook: "Structural Sign-Off Queue",
    helper: "Freeze structural blueprints, verify pre-pour steel/concrete, and lock or clear escrow holds.",
    deepLink: { label: "Maturity & NDT", href: "/engineering/concrete-maturity" },
  },
  MEP_ENGINEER: {
    label: "MEP Engineer",
    outlook: "Concealed Systems Lock",
    helper: "Verify plumbing hydro-pressure, electrical conduits, and waterproofing before walls or tiles close.",
    deepLink: { label: "Governance Hub", href: "/quality/governance-hub" },
  },
  QS_FINANCE: {
    label: "QS / Finance",
    outlook: "Commercial & Escrow Ledger",
    helper: "Allocate stage budgets, audit extra-work rates, and track verified escrow releases.",
    deepLink: { label: "RA Bills & EVM", href: "/finance/ra-bills" },
  },
  CONTRACTOR: {
    label: "Contractor",
    outlook: "Escrow Unlock Queue",
    helper: "Build strictly off active frozen drawings, upload site proof or fixes, and claim verified stage payouts.",
    deepLink: { label: "Scan-vs-BIM", href: "/quality/scan-vs-bim" },
  },
  SUPERVISOR: {
    label: "Site Supervisor",
    outlook: "Field Capture Mode",
    helper: "Distraction-free site photo submission for open construction stages.",
    deepLink: { label: "Voice-to-BIM", href: "/voice" },
  },
};

function formatInr(val: number): string {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const hashBuf = await window.crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback only if accessed over non-HTTPS local IP
  const bytes = new Uint8Array(buf);
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
  let out = "";
  const hex = "0123456789abcdef";
  for (let i = 0; i < 64; i++) {
    h = Math.imul(h ^ (i + 31), 16777619);
    out += hex[(h >>> 0) % 16];
  }
  return out;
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
    case "QS_FINANCE":
      return <IndianRupee className="w-3.5 h-3.5" />;
    case "CONTRACTOR":
      return <HardHat className="w-3.5 h-3.5" />;
    case "SUPERVISOR":
      return <Camera className="w-3.5 h-3.5" />;
  }
}

export default function LiveViewV2OperatingSystemPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [activeActorId, setActiveActorId] = useState<string>("");
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Panels & Progressive Disclosure
  const [showCreateProject, setShowCreateProject] = useState<boolean>(false);
  const [showTeamPanel, setShowTeamPanel] = useState<boolean>(false);
  const [showLegalSeal, setShowLegalSeal] = useState<boolean>(false);
  const [toast, setToast] = useState<{ kind: "ok" | "blocked" | "error"; title: string; detail: string } | null>(null);

  // Real Project Creation Form (zero prefilled fake names or budgets)
  const [newProjName, setNewProjName] = useState<string>("");
  const [newProjTier, setNewProjTier] = useState<ScaleTier>("HOME_VILLA");
  const [newProjBudget, setNewProjBudget] = useState<string>("");
  const [founderName, setFounderName] = useState<string>("");
  const [founderRole, setFounderRole] = useState<Role>("HOMEOWNER");
  const [founderLicense, setFounderLicense] = useState<string>("");

  // Add Real Collaborator Form
  const [memberName, setMemberName] = useState<string>("");
  const [memberRole, setMemberRole] = useState<Role>("SEOR");
  const [memberLicense, setMemberLicense] = useState<string>("");

  // Per-Gate Real Inputs (file hashes, remarks, quotes, budget edits)
  const [drawingCode, setDrawingCode] = useState<string>("STR-S1");
  const [drawingDiscipline, setDrawingDiscipline] = useState<"STRUCTURAL" | "ARCHITECTURAL" | "MEP">("STRUCTURAL");
  const [drawingFileHash, setDrawingFileHash] = useState<string>("");
  const [drawingFileName, setDrawingFileName] = useState<string>("");

  const [proofFilesByGate, setProofFilesByGate] = useState<Record<string, Array<{ name: string; sha256: string }>>>({});
  const [proofNotesByGate, setProofNotesByGate] = useState<Record<string, string>>({});
  const [rejectRemarksByGate, setRejectRemarksByGate] = useState<Record<string, string>>({});
  const [budgetDraftByGate, setBudgetDraftByGate] = useState<Record<string, string>>({});

  const loadDirectory = useCallback(async (selectProjectId?: string, selectActorId?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/v2/governance", { cache: "no-store" });
      if (!res.ok) {
        setProjects([]);
        setWorkspace(null);
        return;
      }
      const data = await res.json();
      const list = (Array.isArray(data.projects) ? data.projects : []) as ProjectSummary[];
      setProjects(list);

      const nextPid = selectProjectId || activeProjectId || (list[0]?.project_id ?? "");
      setActiveProjectId(nextPid);
      if (!nextPid) {
        setWorkspace(null);
        return;
      }

      const wRes = await fetch(
        `/api/v2/governance?projectId=${encodeURIComponent(nextPid)}${
          selectActorId ? `&actorId=${encodeURIComponent(selectActorId)}` : ""
        }`,
        { cache: "no-store" }
      );
      if (wRes.ok) {
        const ws = (await wRes.json()) as WorkspaceState;
        setWorkspace(ws);
        const resolvedActor =
          selectActorId && ws.members.some((m) => m.actor_id === selectActorId)
            ? selectActorId
            : ws.members[0]?.actor_id || "";
        setActiveActorId(resolvedActor);
      } else {
        setWorkspace(null);
      }
    } finally {
      setLoading(false);
    }
  }, [activeProjectId]);

  const loadWorkspace = useCallback(async (pid: string, actor: string) => {
    if (!pid) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v2/governance?projectId=${encodeURIComponent(pid)}&actorId=${encodeURIComponent(actor)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const ws = (await res.json()) as WorkspaceState;
        setWorkspace(ws);
        if (actor && !ws.members.some((m) => m.actor_id === actor) && ws.members[0]) {
          setActiveActorId(ws.members[0].actor_id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProjName.trim();
    const cleanFounder = founderName.trim();
    if (!cleanName || !cleanFounder) {
      setToast({ kind: "error", title: "Missing Required Details", detail: "Enter a project name and your name to create a workspace." });
      return;
    }

    const pid = `${slugify(cleanName) || "project"}-${Date.now().toString(36).slice(-4)}`;
    const actorId = `usr_${slugify(cleanFounder).replace(/-/g, "_") || "member"}`;
    const budgetNum = Number(newProjBudget.replace(/,/g, "").trim() || "0");

    setBusyAction("CREATE_PROJECT");
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOTSTRAP_PROJECT",
          projectId: pid,
          projectName: cleanName,
          scaleTier: newProjTier,
          contractValueInr: Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : 0,
          members: [
            {
              actorId,
              displayName: cleanFounder,
              role: founderRole,
              licenseRef: founderLicense.trim() || undefined,
            },
          ],
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setShowCreateProject(false);
        setNewProjName("");
        setNewProjBudget("");
        setFounderName("");
        setFounderLicense("");
        setToast({
          kind: "ok",
          title: `Created '${cleanName}'`,
          detail: "Add your Architect, Structural Engineer, MEP Engineer, and Contractor in Team & Authority to activate multi-signature gates.",
        });
        await loadDirectory(pid, actorId);
      } else {
        setToast({ kind: "error", title: "Creation Failed", detail: json.error || "Could not create project." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !memberName.trim()) return;
    const newActorId = `usr_${slugify(memberName).replace(/-/g, "_")}_${Date.now().toString(36).slice(-3)}`;
    setBusyAction("ADD_MEMBER");
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_MEMBER",
          projectId: workspace.project.project_id,
          actorId: activeActorId,
          newActorId,
          displayName: memberName.trim(),
          role: memberRole,
          licenseRef: memberLicense.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setMemberName("");
        setMemberLicense("");
        setToast({
          kind: "ok",
          title: "Collaborator Registered",
          detail: `${json.addedMember.displayName} added with '${json.addedMember.role}' authority.`,
        });
        await loadWorkspace(workspace.project.project_id, activeActorId);
      } else {
        setToast({ kind: "blocked", title: "Authority Required", detail: json.error || "Could not add collaborator." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (label: string, payload: Record<string, unknown>) => {
    if (!workspace) return;
    setBusyAction(label);
    setToast(null);
    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: workspace.project.project_id,
          actorId: activeActorId,
          ...payload,
        }),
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
              ? "Gate signed off & associated escrow lien cleared automatically."
              : json.ncrId
              ? `Hold active • Escrow locked (${formatInr(json.escrowLockedInr)}) • ${json.ncrId}`
              : json.revisionNo
              ? `${json.drawingCode} Rev ${json.revisionNo} frozen as Active GFC.`
              : json.stagePayoutInr !== undefined
              ? `Stage escrow allocation updated to ${formatInr(json.stagePayoutInr)}.`
              : `Recorded (Status: ${json.status || "OK"}).`,
        });
      } else {
        setToast({
          kind: res.status === 403 || res.status === 409 ? "blocked" : "error",
          title: `${res.status === 403 ? "Authority Lock" : "Gate Requirement"} (${json.code || `HTTP ${res.status}`})`,
          detail: json.error || "Action blocked by governance rules.",
        });
      }
      await loadWorkspace(workspace.project.project_id, activeActorId);
    } finally {
      setBusyAction(null);
    }
  };

  const handleBlueprintFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDrawingFileName(file.name);
    const sha = await computeFileSha256(file);
    setDrawingFileHash(sha);
  };

  const handleProofFilePick = async (gateId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const hashed = await Promise.all(
      files.map(async (f) => ({ name: f.name, sha256: await computeFileSha256(f) }))
    );
    setProofFilesByGate((prev) => ({ ...prev, [gateId]: hashed }));
  };

  const currentMember = useMemo(
    () => workspace?.members.find((m) => m.actor_id === activeActorId) || null,
    [workspace, activeActorId]
  );
  const viewerRole: Role = currentMember?.role || "HOMEOWNER";
  const isSupervisorFieldMode = viewerRole === "SUPERVISOR";
  const isLaymanMode = viewerRole === "HOMEOWNER";
  const isBudgetAdmin = viewerRole === "HOMEOWNER" || viewerRole === "QS_FINANCE";
  const activeStructDrawing = workspace?.activeDrawings.find((d) => d.drawing_code === "STR-S1");

  const visibleGates = useMemo(() => {
    if (!workspace) return [];
    // Supervisors only see active execution stages needing field photos — zero clutter
    if (isSupervisorFieldMode) {
      return workspace.gates.filter((g) => g.proView.gateType !== "GFC_DRAWING_FREEZE");
    }
    return workspace.gates;
  }, [workspace, isSupervisorFieldMode]);

  const trafficBadge = (light: "GREEN" | "AMBER" | "RED") => {
    if (light === "GREEN") return "bg-emerald-500/12 text-emerald-700 border-emerald-500/30";
    if (light === "RED") return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    return "bg-amber-500/12 text-amber-700 border-amber-500/30";
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-slate-900 selection:text-white">
      {/* Top Frosted Glass Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-white/85 border-b border-black/[0.06]">
        <div className="max-w-6xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-sm tracking-tight shadow-sm">
              Q
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[15px] tracking-tight">Quadillar LiveView</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/[0.05] text-black/65">
                  Universal OS
                </span>
              </div>
              <p className="text-[11px] text-black/50">
                Role-locked construction governance • Zero unverified bypasses
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select
                value={activeProjectId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setActiveProjectId(pid);
                  void loadDirectory(pid);
                }}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.04] border border-black/10 text-black/80 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.project_id} value={p.project_id}>
                    {p.project_name} ({p.scale_tier.replace("_", " ")})
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => setShowCreateProject((v) => !v)}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1D1D1F] hover:bg-black text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> New Project
            </button>

            {workspace && (
              <button
                onClick={() => setShowTeamPanel((v) => !v)}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/80 flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" /> Team ({workspace.members.length})
              </button>
            )}

            <Link
              href={ROLE_META[viewerRole].deepLink?.href || "/quality/governance-hub"}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-black/10 hover:bg-black/[0.03] text-black/75 flex items-center gap-1.5"
            >
              {ROLE_META[viewerRole].deepLink?.label || "Pro Console"} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Active Registered Team Switcher (Strictly Real Supabase Members Only) */}
        {workspace && workspace.members.length > 0 && (
          <div className="border-t border-black/[0.05] bg-white/60">
            <div className="max-w-6xl mx-auto px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-black/45 mr-1 shrink-0">
                Active Profile:
              </span>
              {workspace.members.map((m) => {
                const active = activeActorId === m.actor_id;
                return (
                  <button
                    key={m.actor_id}
                    onClick={() => {
                      setActiveActorId(m.actor_id);
                      void loadWorkspace(workspace.project.project_id, m.actor_id);
                    }}
                    className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition cursor-pointer border ${
                      active
                        ? "bg-white border-black/20 shadow-sm text-[#1D1D1F] font-semibold"
                        : "bg-transparent border-transparent hover:bg-black/[0.04] text-black/60"
                    }`}
                  >
                    {roleIcon(m.role)}
                    <span>{m.display_name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/[0.05] text-black/65">
                      {ROLE_META[m.role].label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-5 py-7 space-y-6">
        {/* Live Toast */}
        {toast && (
          <div
            className={`rounded-2xl px-4 py-3.5 border backdrop-blur-md flex items-start gap-3 ${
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

        {/* Create Real Project Drawer/Card */}
        {(showCreateProject || (!loading && projects.length === 0)) && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 sm:p-8 shadow-sm max-w-2xl mx-auto">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-[#1D1D1F] text-white flex items-center justify-center">
                <FolderPlus className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight">Initialize a New Governed Project</h1>
                <p className="text-xs text-black/55">
                  Clean zero-state workspace. Adaptive rules scale automatically from a home build to Mega-EPC.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Project Name
                  </label>
                  <input
                    required
                    type="text"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="Enter project or site name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Project Scale Tier
                  </label>
                  <select
                    value={newProjTier}
                    onChange={(e) => setNewProjTier(e.target.value as ScaleTier)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                  >
                    <option value="HOME_VILLA">Home / Villa (Guided Photos, Zero PLC Needed)</option>
                    <option value="COMMERCIAL_MIDRISE">Commercial / Mid-Rise (Drawings + NABL + 3D)</option>
                    <option value="MEGA_EPC">Mega-EPC / Infra (Full PLC, LoRaWAN, ULIP, EVM)</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Contract Budget (INR, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newProjBudget}
                    onChange={(e) => setNewProjBudget(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm tabular-nums focus:outline-none focus:border-black/35"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Your Name
                  </label>
                  <input
                    required
                    type="text"
                    value={founderName}
                    onChange={(e) => setFounderName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Your Role
                  </label>
                  <select
                    value={founderRole}
                    onChange={(e) => setFounderRole(e.target.value as Role)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                  >
                    {(Object.keys(ROLE_META) as Role[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {["ARCHITECT", "SEOR", "MEP_ENGINEER"].includes(founderRole) && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Professional Registration / License Number
                  </label>
                  <input
                    type="text"
                    value={founderLicense}
                    onChange={(e) => setFounderLicense(e.target.value)}
                    placeholder="COA / Structural / MEP License ID"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm focus:outline-none focus:border-black/35"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                {projects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateProject(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium bg-black/[0.05] hover:bg-black/[0.09] text-black/75 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="px-5 py-2.5 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer shadow-sm"
                >
                  {busyAction === "CREATE_PROJECT" ? "Creating…" : "Create Clean Workspace"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Team & Authority Registration Panel */}
        {workspace && showTeamPanel && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-4 h-4 text-black/75" />
                <h2 className="text-sm font-semibold">Project Team & Legal Authority Roster</h2>
              </div>
              <button
                onClick={() => setShowTeamPanel(false)}
                className="text-xs text-black/50 hover:text-black cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {workspace.members.map((m) => (
                <div key={m.actor_id} className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5 border border-black/[0.05]">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    {roleIcon(m.role)} {m.display_name}
                  </div>
                  <div className="text-[11px] text-black/60 mt-0.5">
                    {ROLE_META[m.role].label}
                    {m.license_ref ? ` • ${m.license_ref}` : ""}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddMember} className="pt-3 border-t border-black/[0.06] grid sm:grid-cols-4 gap-2.5">
              <input
                required
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Collaborator name"
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none focus:border-black/35"
              />
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as Role)}
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none focus:border-black/35"
              >
                {(Object.keys(ROLE_META) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_META[r].label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={memberLicense}
                onChange={(e) => setMemberLicense(e.target.value)}
                placeholder="License / Reg. ID (optional)"
                className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none focus:border-black/35"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-4 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Add Collaborator
              </button>
            </form>
          </section>
        )}

        {/* Active Project Workspace */}
        {workspace && (
          <>
            {/* Adaptive Profile Hero */}
            <section className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-6 shadow-[0_2px_20px_rgba(0,0,0,0.03)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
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
                        ? "All Active Gates Verified"
                        : workspace.laymanSummary.overallTrafficLight === "RED"
                        ? "Hold Active — Escrow Protected"
                        : "Verification In Progress"}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {workspace.project.scale_tier.replace("_", " ")}
                    </span>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-black/[0.04] text-black/65 font-medium">
                      {ROLE_META[viewerRole].outlook}
                    </span>
                  </div>

                  <h1 className="text-2xl font-semibold tracking-tight mt-3">
                    {workspace.project.project_name}
                  </h1>
                  <p className="text-sm text-black/60 mt-1">{ROLE_META[viewerRole].helper}</p>
                </div>

                {/* Hide financial summary in Site Supervisor Field Mode */}
                {!isSupervisorFieldMode && (
                  <div className="flex flex-wrap items-stretch gap-3">
                    <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[170px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <IndianRupee className="w-3 h-3" /> Protected in Escrow
                      </div>
                      <div className="text-xl font-semibold tracking-tight tabular-nums mt-0.5">
                        {formatInr(workspace.laymanSummary.moneySafeInEscrowInr)}
                      </div>
                      <div className="text-[11px] text-black/50 mt-0.5">
                        {workspace.laymanSummary.stagesCleared}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 border border-black/[0.05] min-w-[165px]">
                      <div className="text-[11px] text-black/50 font-medium flex items-center gap-1">
                        <FileCheck2 className="w-3 h-3" /> Active GFC Drawing
                      </div>
                      <div className="text-sm font-semibold mt-1">
                        {activeStructDrawing
                          ? `${activeStructDrawing.drawing_code} • Rev ${activeStructDrawing.revision_no}`
                          : "Awaiting Freeze"}
                      </div>
                      <div className="text-[11px] text-black/50 font-mono mt-0.5">
                        {activeStructDrawing ? `${activeStructDrawing.file_sha256.slice(0, 12)}…` : "No active GFC"}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-black/60">
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    Signed in as <strong className="text-black/85">{currentMember?.display_name}</strong> (
                    {ROLE_META[viewerRole].label})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {isLaymanMode && (
                    <button
                      onClick={() => setShowLegalSeal((v) => !v)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium bg-black/[0.04] hover:bg-black/[0.08] text-black/75 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {showLegalSeal ? "Hide Legal & Technical Seals" : "View Legal & Technical Seals"}
                    </button>
                  )}
                  <button
                    onClick={() => void loadWorkspace(workspace.project.project_id, activeActorId)}
                    className="p-1.5 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] text-black/70 cursor-pointer"
                    title="Refresh live state"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>
            </section>

            {/* Stage Gates Adapted to Active Profile */}
            <section className="space-y-4">
              {visibleGates.map((gate) => {
                const { laymanView: lv, proView: pv } = gate;
                const isAuthorizedApprover = pv.requiredApproverRoles.includes(viewerRole);
                const canSubmit = viewerRole === "CONTRACTOR" || viewerRole === "SUPERVISOR";
                const isDrawingGate = pv.gateType === "GFC_DRAWING_FREEZE";
                const canFreezeDrawing = viewerRole === "SEOR" || viewerRole === "ARCHITECT" || viewerRole === "MEP_ENGINEER";
                const selectedFiles = proofFilesByGate[gate.gateId] || [];

                return (
                  <div
                    key={gate.gateId}
                    className="rounded-3xl bg-white/90 backdrop-blur-xl border border-black/[0.07] p-5 shadow-[0_1px_12px_rgba(0,0,0,0.025)]"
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
                              ? "Paused — Fix Required"
                              : pv.status === "IN_REVIEW"
                              ? "Pending Sign-Off"
                              : "Awaiting Site Proof"}
                          </span>
                          {pv.lifeSafetyLocked && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-900/5 text-slate-700">
                              <Lock className="w-3 h-3" /> Dedicated Authority Lock
                            </span>
                          )}
                          {pv.remediationCount > 0 && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800">
                              Remediation Cycle #{pv.remediationCount}
                            </span>
                          )}
                        </div>

                        <h2 className="text-[17px] font-semibold tracking-tight">{lv.headline}</h2>
                        <p className="text-sm text-black/65 leading-relaxed">{lv.plainExplanation}</p>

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

                      {/* Money & Authority Column (Hidden for Site Supervisor) */}
                      {!isSupervisorFieldMode && (
                        <div className="flex flex-col items-end gap-2 min-w-[190px]">
                          {!isDrawingGate && (
                            <div className="text-right">
                              <div className="text-[11px] text-black/45 font-medium">Stage Escrow</div>
                              <div className="text-lg font-semibold tabular-nums">
                                {formatInr(lv.moneyProtectedInr)}
                              </div>
                              {isBudgetAdmin && pv.status !== "APPROVED" && (
                                <div className="mt-1.5 flex items-center justify-end gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    value={budgetDraftByGate[gate.gateId] ?? ""}
                                    onChange={(e) =>
                                      setBudgetDraftByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                    }
                                    placeholder="Set INR"
                                    className="w-24 px-2 py-1 rounded-lg bg-[#F5F5F7] border border-black/10 text-[11px] tabular-nums focus:outline-none"
                                  />
                                  <button
                                    disabled={busyAction !== null || !budgetDraftByGate[gate.gateId]}
                                    onClick={() =>
                                      void runAction("Update Stage Escrow", {
                                        action: "UPDATE_STAGE_BUDGET",
                                        gateId: gate.gateId,
                                        stagePayoutInr: Number(budgetDraftByGate[gate.gateId]),
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-black/[0.07] hover:bg-black/[0.12] text-[11px] font-medium cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="text-right text-[11px] text-black/50">
                            Required sign-off:{" "}
                            <span className="font-semibold text-black/80">{pv.requiredApproverRoles.join(" + ")}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Real Profile-Specific Controls */}
                    <div className="mt-4 pt-4 border-t border-black/[0.06] space-y-3">
                      {isDrawingGate ? (
                        canFreezeDrawing ? (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <input
                              type="text"
                              value={drawingCode}
                              onChange={(e) => setDrawingCode(e.target.value.toUpperCase())}
                              placeholder="Drawing code (STR-S1)"
                              className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-36 font-mono focus:outline-none"
                            />
                            <select
                              value={drawingDiscipline}
                              onChange={(e) => setDrawingDiscipline(e.target.value as any)}
                              className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs focus:outline-none"
                            >
                              <option value="STRUCTURAL">Structural (SEOR)</option>
                              <option value="ARCHITECTURAL">Architectural</option>
                              <option value="MEP">MEP</option>
                            </select>
                            <label className="px-3 py-2 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              {drawingFileName || "Select Blueprint (.pdf / .ifc / .dwg)"}
                              <input
                                type="file"
                                accept=".pdf,.ifc,.dwg,.dxf,.png,.jpg,.jpeg"
                                onChange={(e) => void handleBlueprintFilePick(e)}
                                className="hidden"
                              />
                            </label>
                            <button
                              disabled={busyAction !== null || !drawingFileHash}
                              onClick={() =>
                                void runAction(`Freeze ${drawingCode} as Active GFC`, {
                                  action: "FREEZE_DRAWING",
                                  drawingCode,
                                  discipline: drawingDiscipline,
                                  fileSha256: drawingFileHash,
                                })
                              }
                              className="px-4 py-2 rounded-xl bg-[#1D1D1F] disabled:opacity-40 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" /> Freeze Active GFC
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-black/55 flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-black/45" />
                            Blueprint freeze authority is restricted to licensed Structural / Architectural consultants.
                          </div>
                        )
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            {/* Contractor / Supervisor Real Proof Upload */}
                            {canSubmit && pv.status !== "APPROVED" && (
                              <>
                                <label className="px-3.5 py-2 rounded-xl bg-[#F5F5F7] hover:bg-black/[0.07] border border-black/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                                  <Camera className="w-3.5 h-3.5" />
                                  {selectedFiles.length > 0
                                    ? `${selectedFiles.length} file(s) hashed (SHA-256)`
                                    : "Attach Site Photos / Report"}
                                  <input
                                    type="file"
                                    multiple
                                    accept="image/*,.pdf"
                                    onChange={(e) => void handleProofFilePick(gate.gateId, e)}
                                    className="hidden"
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={proofNotesByGate[gate.gateId] || ""}
                                  onChange={(e) =>
                                    setProofNotesByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                  }
                                  placeholder="Site notes / rectification summary"
                                  className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-56 focus:outline-none"
                                />
                                <button
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void runAction(`Submit Proof (${lv.headline})`, {
                                      action: "SUBMIT_PROOF",
                                      gateId: gate.gateId,
                                      proof: {
                                        drawingSha256: pv.requiresDrawingCode
                                          ? activeStructDrawing?.file_sha256 || undefined
                                          : undefined,
                                        photoHashes: selectedFiles.map((f) => f.sha256),
                                        fileNames: selectedFiles.map((f) => f.name),
                                        notes: proofNotesByGate[gate.gateId] || "",
                                      },
                                    })
                                  }
                                  className="px-4 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                                >
                                  {pv.status === "REJECTED_REMEDIATION" ? "Submit Fix for Re-Inspection" : "Submit for Sign-Off"}
                                </button>
                              </>
                            )}

                            {/* Authorized Sign-Off Queue */}
                            {pv.status === "IN_REVIEW" && isAuthorizedApprover && (
                              <>
                                <button
                                  disabled={busyAction !== null}
                                  onClick={() =>
                                    void runAction(`Sign Off (${viewerRole})`, {
                                      action: "REVIEW_GATE",
                                      gateId: gate.gateId,
                                      decision: "APPROVE",
                                      remarks: `Verified and approved by ${currentMember?.display_name} (${viewerRole}).`,
                                    })
                                  }
                                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Sign Off & Approve
                                </button>
                                <input
                                  type="text"
                                  value={rejectRemarksByGate[gate.gateId] || ""}
                                  onChange={(e) =>
                                    setRejectRemarksByGate((prev) => ({ ...prev, [gate.gateId]: e.target.value }))
                                  }
                                  placeholder="Required rectification instruction…"
                                  className="px-3 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-xs w-64 focus:outline-none"
                                />
                                <button
                                  disabled={busyAction !== null || !(rejectRemarksByGate[gate.gateId] || "").trim()}
                                  onClick={() =>
                                    void runAction(`Hold & Request Fix (${viewerRole})`, {
                                      action: "REVIEW_GATE",
                                      gateId: gate.gateId,
                                      decision: "REJECT",
                                      remarks: (rejectRemarksByGate[gate.gateId] || "").trim(),
                                    })
                                  }
                                  className="px-4 py-2 rounded-xl bg-rose-600 disabled:opacity-40 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" /> Hold & Lock Escrow
                                </button>
                              </>
                            )}

                            {/* Calm Non-Authorized Lock Explanation */}
                            {pv.status === "IN_REVIEW" && !isAuthorizedApprover && (
                              <div className="text-xs text-black/55 flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                Sign-off is protected and locked exclusively to{" "}
                                <strong className="text-black/80">{pv.requiredApproverRoles.join(" + ")}</strong>.
                              </div>
                            )}
                          </div>

                          {/* Escrow Release Control (Hidden for Supervisor) */}
                          {!isSupervisorFieldMode && lv.moneyProtectedInr > 0 && (
                            <button
                              disabled={busyAction !== null || pv.status !== "APPROVED"}
                              onClick={() =>
                                void runAction(`Release Escrow (${formatInr(lv.moneyProtectedInr)})`, {
                                  action: "RELEASE_STAGE_PAYMENT",
                                  gateId: gate.gateId,
                                })
                              }
                              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                                pv.status === "APPROVED"
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm"
                                  : "bg-black/[0.04] text-black/45 cursor-not-allowed"
                              }`}
                            >
                              {pv.status === "APPROVED" ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" /> Release {formatInr(lv.moneyProtectedInr)}
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" /> Escrow Locked Until Signed Off
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Legal & Cryptographic Proof Bar (Pro Roles Always; Owner On-Demand) */}
                    {(showLegalSeal || (!isLaymanMode && !isSupervisorFieldMode)) && (
                      <div className="mt-3 pt-3 border-t border-dashed border-black/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-black/55">
                        <div>
                          <span className="text-black/35">GATE:</span> {pv.gateType}
                        </div>
                        <div>
                          <span className="text-black/35">SIGN-OFFS:</span> {pv.approvedByRoles.length}/
                          {pv.requiredApproverRoles.length} ({pv.approvedByRoles.join(",") || "none"})
                        </div>
                        <div>
                          <span className="text-black/35">GFC SHA:</span>{" "}
                          {pv.activeDrawingSha256 ? `${pv.activeDrawingSha256.slice(0, 12)}…` : "N/A"}
                        </div>
                        <div>
                          <span className="text-black/35">PROOF SHA:</span>{" "}
                          {pv.submissionSha256 ? `${pv.submissionSha256.slice(0, 12)}…` : "pending"}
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
