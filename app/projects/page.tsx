"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { WorkspaceControls, useUiTheme } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PortfolioProjectSummary,
  PortfolioRippleResult,
} from "@/lib/v2/portfolioRippleEngine";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  FolderPlus,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type ScaleTier = "HOME_VILLA" | "COMMERCIAL_MIDRISE" | "MEGA_EPC";

interface AccountInfo {
  userId: string;
  email: string;
  fullName: string;
  phone: string;
  designationLabel: string;
  mappedRole: string;
  organizationName: string | null;
  credentialNumber: string | null;
  verificationStatus: string;
}

interface ProjectRow {
  project_id: string;
  project_name: string;
  scale_tier: ScaleTier;
  contract_value_inr: number;
  status: string;
  created_at: string;
  myRole: string;
  myDesignation: string;
}

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export default function CleanProjectHubPage() {
  const router = useRouter();
  const { theme } = useUiTheme();
  const { askQuadmax } = useQuadmaxDrawer();
  const isLight = theme === "light";
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioRippleResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [showJoinForm, setShowJoinForm] = useState<boolean>(false);

  // Clean Project Form (Zero Fake Defaults)
  const [projectName, setProjectName] = useState<string>("");
  const [scaleTier, setScaleTier] = useState<ScaleTier>("HOME_VILLA");
  const [contractBudget, setContractBudget] = useState<string>("");
  const [inviteInput, setInviteInput] = useState<string>("");

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const [accRes, rollRes] = await Promise.all([
        fetch("/api/v2/account", { cache: "no-store" }),
        fetch("/api/v2/portfolio-rollup", { cache: "no-store" }).catch(() => null),
      ]);
      const data = await accRes.json();
      if (!accRes.ok || !data.authenticated) {
        router.replace("/login");
        return;
      }
      setAccount(data.account);
      setProjects(Array.isArray(data.projects) ? data.projects : []);

      if (rollRes && rollRes.ok) {
        const rollJson = await rollRes.json().catch(() => null);
        if (rollJson?.ok && rollJson?.totals) {
          setPortfolio(rollJson as PortfolioRippleResult);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  const portfolioById = useMemo(() => {
    const map = new Map<string, PortfolioProjectSummary>();
    for (const item of portfolio?.projects || []) {
      map.set(item.projectId, item);
    }
    return map;
  }, [portfolio]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const handleOpenProject = async (projectId: string) => {
    setBusy(projectId);
    setError(null);
    try {
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SELECT_PROJECT", projectId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not open project.");
        return;
      }
      window.location.assign("/");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !account) return;
    setBusy("CREATE");
    setError(null);
    const pid = `${slugify(projectName) || "project"}-${Date.now().toString(36).slice(-4)}`;
    const budgetNum = Number(contractBudget.replace(/,/g, "").trim() || "0");

    try {
      const res = await fetch("/api/v2/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOTSTRAP_PROJECT",
          projectId: pid,
          projectName: projectName.trim(),
          scaleTier,
          contractValueInr: Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to initialize project.");
        return;
      }
      window.location.assign("/");
    } finally {
      setBusy(null);
    }
  };

  const handleClaimInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteInput.includes("invite=")
      ? new URL(inviteInput, window.location.origin).searchParams.get("invite") || inviteInput
      : inviteInput.trim();
    if (!cleaned) return;
    setBusy("JOIN");
    setError(null);
    try {
      const res = await fetch("/api/v2/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CLAIM_INVITE", token: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid or expired invite token.");
        return;
      }
      window.location.assign("/");
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setBusy("LOGOUT");
    await fetch("/api/v2/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "LOGOUT" }),
    });
    router.replace("/login");
  };

  const cardSurface = isLight
    ? "bg-white/85 border-black/[0.08] shadow-[0_8px_30px_rgba(0,0,0,0.04)]"
    : "bg-zinc-900/65 border-zinc-800/80 shadow-[0_12px_40px_rgba(0,0,0,0.35)]";
  const inputSurface = isLight
    ? "bg-[#F5F5F7] border-black/10 text-[#1D1D1F] focus:border-black/40"
    : "bg-zinc-950/80 border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500";
  const mutedText = isLight ? "text-black/55" : "text-zinc-400";
  const subtleLabel = isLight ? "text-black/45" : "text-zinc-500";
  const primaryBtn = isLight
    ? "bg-[#1D1D1F] hover:bg-black text-white shadow-sm"
    : "bg-zinc-100 hover:bg-white text-zinc-950 shadow-sm";
  const secondaryBtn = isLight
    ? "bg-white border border-black/10 hover:bg-black/[0.03] text-[#1D1D1F]"
    : "bg-zinc-900/80 border border-zinc-800 hover:bg-zinc-800 text-zinc-100";

  return (
    <div
      className={`relative z-10 min-h-[100dvh] antialiased pb-safe transition-colors ${
        isLight ? "bg-transparent text-[#1D1D1F]" : "bg-transparent text-zinc-100"
      }`}
    >
      {/* Flagship Glass Header — Single Identity + Theme/QuadMax Controls + Verified Account */}
      <header
        className={`sticky top-0 z-20 backdrop-blur-2xl border-b pt-safe ${
          isLight
            ? "bg-white/80 border-black/[0.06]"
            : "bg-[#09090B]/80 border-zinc-800/80"
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border shrink-0 ${
                isLight
                  ? "bg-[#09090B] border-black/10 text-white"
                  : "bg-zinc-950 border-zinc-800 text-white"
              }`}
            >
              <QuadillarLogo size={22} mode="mark" strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <div className="font-semibold text-[15px] tracking-tight truncate">
                Quadillar LiveView
              </div>
              <div className={`text-[11px] truncate ${mutedText}`}>
                Verified Stakeholder Project Hub
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <QuadmaxQuickLauncher />
            <WorkspaceControls />
            {account && (
              <>
                <div
                  className={`px-3 py-1.5 rounded-full border text-xs flex items-center gap-2 ${
                    isLight
                      ? "bg-[#F5F5F7] border-black/[0.07] text-[#1D1D1F]"
                      : "bg-zinc-900/90 border-zinc-800 text-zinc-100"
                  }`}
                >
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="font-semibold">{account.fullName}</span>
                  <span className={`hidden sm:inline ${mutedText}`}>
                    • {account.designationLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={busy !== null}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                    isLight
                      ? "bg-black/[0.05] hover:bg-black/[0.09] text-black/75"
                      : "bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-9 space-y-6">
        {error && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs flex items-center gap-2 ${
              isLight
                ? "bg-rose-50 border-rose-500/25 text-rose-900"
                : "bg-rose-950/50 border-rose-500/30 text-rose-200"
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Executive Hero Command Bar */}
        <section className={`rounded-3xl border backdrop-blur-2xl p-5 sm:p-6 ${cardSurface}`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>Site Portfolio Command</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Your Projects
              </h1>
              <p className={`text-xs max-w-2xl leading-relaxed ${mutedText}`}>
                {account?.organizationName ? `${account.organizationName} • ` : ""}
                {account?.credentialNumber ? `Credential ${account.credentialNumber} • ` : ""}
                Only projects you initialize or are explicitly invited to appear here.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowJoinForm((v) => !v);
                  setShowCreateForm(false);
                }}
                className={`px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${secondaryBtn}`}
              >
                <KeyRound className="w-3.5 h-3.5" /> Join via Invite
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm((v) => !v);
                  setShowJoinForm(false);
                }}
                className={`px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${primaryBtn}`}
              >
                <Plus className="w-3.5 h-3.5" /> New Project
              </button>
            </div>
          </div>
        </section>

        {/* Create New Project Drawer */}
        {showCreateForm && (
          <section className={`rounded-3xl border backdrop-blur-2xl p-6 space-y-4 ${cardSurface}`}>
            <div className="flex items-center gap-2.5">
              <FolderPlus className="w-5 h-5 text-emerald-500" />
              <div>
                <h2 className="text-sm font-semibold">Initialize a New Governed Project</h2>
                <p className={`text-[11px] ${mutedText}`}>
                  Starts cleanly at Stage 0 with your verified profile ({account?.designationLabel}) as founding collaborator.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateProject} className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label className={`block text-[11px] font-semibold uppercase tracking-wider mb-1 ${subtleLabel}`}>
                  Project / Site Name
                </label>
                <input
                  required
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Enter real project name"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[16px] sm:text-sm min-h-[44px] focus:outline-none ${inputSurface}`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-semibold uppercase tracking-wider mb-1 ${subtleLabel}`}>
                  Project Scale Tier
                </label>
                <select
                  value={scaleTier}
                  onChange={(e) => setScaleTier(e.target.value as ScaleTier)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[16px] sm:text-sm min-h-[44px] focus:outline-none ${inputSurface}`}
                >
                  <option value="HOME_VILLA">Home / Villa (Guided Photos, Zero PLC)</option>
                  <option value="COMMERCIAL_MIDRISE">Commercial / Mid-Rise (GFC + NABL + 3D)</option>
                  <option value="MEGA_EPC">Mega-EPC / Infrastructure (Full Telemetry & EVM)</option>
                </select>
              </div>

              <div>
                <label className={`block text-[11px] font-semibold uppercase tracking-wider mb-1 ${subtleLabel}`}>
                  Contract Value (INR, optional)
                </label>
                <input
                  type="number"
                  min="0"
                  value={contractBudget}
                  onChange={(e) => setContractBudget(e.target.value)}
                  placeholder="0"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[16px] sm:text-sm tabular-nums min-h-[44px] focus:outline-none ${inputSurface}`}
                />
              </div>

              <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${secondaryBtn}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className={`px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${primaryBtn}`}
                >
                  {busy === "CREATE" ? "Initializing…" : "Create Project & Enter Workspace"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Join via Invite Token Drawer */}
        {showJoinForm && (
          <section className={`rounded-3xl border backdrop-blur-2xl p-6 space-y-3 ${cardSurface}`}>
            <div className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-500" /> Join an Existing Project via Invite Link
            </div>
            <form onSubmit={handleClaimInvite} className="flex flex-wrap gap-2.5">
              <input
                required
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste invite URL or token shared on WhatsApp"
                className={`w-full sm:flex-1 sm:min-w-[240px] px-3.5 py-2.5 rounded-xl border text-[16px] sm:text-xs font-mono min-h-[44px] focus:outline-none ${inputSurface}`}
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer transition"
              >
                {busy === "JOIN" ? "Joining…" : "Unlock Project"}
              </button>
            </form>
          </section>
        )}

        {/* Live Multi-Project Portfolio Command Strip (v5.9.7) */}
        {!loading && projects.length > 0 && portfolio && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`text-[11px] font-semibold uppercase tracking-wider ${subtleLabel}`}>
                Live SHA-256 Portfolio Telemetry • {portfolio.totals.projectCount} Governed Site(s)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    askQuadmax(
                      projects.length > 1
                        ? "Compare all my active projects by defense score, open escrow liens, BOQ overruns, and cross-site contractor ripples."
                        : "Give me an executive brief on my active project's defense score, certified spend, and open holds."
                    )
                  }
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                    isLight
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  {projects.length > 1 ? "Compare Sites with QuadMax" : "Brief with QuadMax"}
                </button>
                <button
                  type="button"
                  onClick={() => void loadHub()}
                  disabled={loading}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer transition ${secondaryBtn}`}
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Sync
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
              <div className={`rounded-2xl border backdrop-blur-xl p-4 ${cardSurface}`}>
                <div className={`text-[10px] font-semibold uppercase tracking-wider ${subtleLabel}`}>
                  Certified Spend
                </div>
                <div className="text-lg sm:text-xl font-semibold mt-1 truncate">
                  ₹{Math.round(portfolio.totals.totalCertifiedSpendInr).toLocaleString("en-IN")}
                </div>
                <div className={`text-[11px] mt-0.5 truncate ${mutedText}`}>
                  Envelope: ₹{Math.round(portfolio.totals.totalContractValueInr).toLocaleString("en-IN")}
                </div>
              </div>

              <div className={`rounded-2xl border backdrop-blur-xl p-4 ${cardSurface}`}>
                <div className={`text-[10px] font-semibold uppercase tracking-wider ${subtleLabel}`}>
                  Active Escrow Liens
                </div>
                <div
                  className={`text-lg sm:text-xl font-semibold mt-1 truncate ${
                    portfolio.totals.totalActiveLiensInr > 0
                      ? isLight ? "text-rose-600" : "text-rose-400"
                      : isLight ? "text-emerald-700" : "text-emerald-400"
                  }`}
                >
                  ₹{Math.round(portfolio.totals.totalActiveLiensInr).toLocaleString("en-IN")}
                </div>
                <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                  {portfolio.totals.totalBoqOverruns} BOQ overrun(s) tracked
                </div>
              </div>

              <div className={`rounded-2xl border backdrop-blur-xl p-4 ${cardSurface}`}>
                <div className={`text-[10px] font-semibold uppercase tracking-wider ${subtleLabel}`}>
                  Avg Defense Score
                </div>
                <div className="text-lg sm:text-xl font-semibold mt-1">
                  {portfolio.totals.averageDefenseScore} / 100
                </div>
                <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                  {portfolio.totals.projectsClearedCount} clear • {portfolio.totals.projectsConditionalCount} hold
                  {portfolio.totals.projectsFrozenCount > 0 ? ` • ${portfolio.totals.projectsFrozenCount} frozen` : ""}
                </div>
              </div>

              <div className={`rounded-2xl border backdrop-blur-xl p-4 ${cardSurface}`}>
                <div className={`text-[10px] font-semibold uppercase tracking-wider ${subtleLabel}`}>
                  Cross-Site Ripples
                </div>
                <div
                  className={`text-lg sm:text-xl font-semibold mt-1 ${
                    portfolio.totals.criticalRippleCount > 0
                      ? isLight ? "text-rose-600" : "text-rose-400"
                      : portfolio.totals.rippleAlertCount > 0
                      ? isLight ? "text-amber-600" : "text-amber-400"
                      : isLight ? "text-emerald-700" : "text-emerald-400"
                  }`}
                >
                  {portfolio.totals.rippleAlertCount} Alert{portfolio.totals.rippleAlertCount === 1 ? "" : "s"}
                </div>
                <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                  {portfolio.totals.rippleAlertCount === 0
                    ? "Zero cross-site contagion"
                    : `${portfolio.totals.criticalRippleCount} critical contagion`}
                </div>
              </div>
            </div>

            {portfolio.crossProjectRipples.length > 0 && (
              <div
                className={`rounded-2xl border p-4 space-y-2 ${
                  isLight
                    ? "bg-amber-50/90 border-amber-500/30"
                    : "bg-amber-950/35 border-amber-500/30"
                }`}
              >
                <div className={`text-xs font-semibold flex items-center gap-1.5 ${isLight ? "text-amber-950" : "text-amber-200"}`}>
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  Cross-Site Shared-Contractor & Portfolio Contagion ({portfolio.crossProjectRipples.length})
                </div>
                <div className="space-y-1.5">
                  {portfolio.crossProjectRipples.slice(0, 4).map((r) => (
                    <div
                      key={r.rippleId}
                      className={`rounded-xl border px-3 py-2 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 ${
                        isLight
                          ? "bg-white/85 border-amber-500/20 text-black/80"
                          : "bg-zinc-950/75 border-amber-500/20 text-zinc-200"
                      }`}
                    >
                      <div>
                        <span className={`font-mono font-semibold mr-1.5 ${isLight ? "text-amber-900" : "text-amber-300"}`}>
                          [{r.severity}]
                        </span>
                        {r.summary}
                      </div>
                      {r.exposureInr > 0 && (
                        <span className={`font-mono font-semibold shrink-0 tabular-nums ${isLight ? "text-rose-700" : "text-rose-400"}`}>
                          ₹{Math.round(r.exposureInr).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Project Grid or Honest Zero-Data Empty State */}
        {loading ? (
          <div className={`rounded-3xl border backdrop-blur-xl p-12 text-center text-xs ${cardSurface} ${mutedText}`}>
            Loading your verified workspaces…
          </div>
        ) : projects.length === 0 ? (
          <div className={`rounded-3xl border backdrop-blur-2xl p-10 text-center space-y-5 ${cardSurface}`}>
            <div
              className={`w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto ${
                isLight
                  ? "bg-[#F5F5F7] border-black/[0.07] text-[#1D1D1F]"
                  : "bg-zinc-950 border-zinc-800 text-zinc-100"
              }`}
            >
              <Building2 className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="text-lg font-semibold tracking-tight">No projects yet</h2>
              <p className={`text-xs leading-relaxed ${mutedText}`}>
                Your OS is completely clean. Initialize your first governed construction project, paste an invite link from a project owner, or ask QuadMax in the right rail to walk you through Day-1 setup.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className={`px-5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${primaryBtn}`}
              >
                <Plus className="w-4 h-4" /> Create First Project
              </button>
              <button
                type="button"
                onClick={() => setShowJoinForm(true)}
                className={`px-5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${secondaryBtn}`}
              >
                <KeyRound className="w-4 h-4" /> Join via Invite
              </button>
              <button
                type="button"
                onClick={() =>
                  askQuadmax("Walk me through initializing my first project BOQ, sensor cluster, and RBAC team.")
                }
                className={`px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  isLight
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                    : "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> Guided Setup with QuadMax
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {projects.map((p) => {
              const telemetry = portfolioById.get(p.project_id);
              const badgeTone = !telemetry
                ? isLight
                  ? "bg-black/[0.05] text-black/60"
                  : "bg-zinc-800 text-zinc-400"
                : !telemetry.chainValid
                ? isLight
                  ? "bg-rose-100 text-rose-800 border border-rose-300"
                  : "bg-rose-500/15 text-rose-300 border border-rose-500/35"
                : telemetry.defenseScore >= 95
                ? isLight
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                : isLight
                ? "bg-amber-50 text-amber-800 border border-amber-200"
                : "bg-amber-500/15 text-amber-300 border border-amber-500/35";
              return (
                <button
                  key={p.project_id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleOpenProject(p.project_id)}
                  className={`group text-left rounded-3xl border backdrop-blur-2xl p-5 transition-all duration-200 cursor-pointer space-y-3.5 ${cardSurface} ${
                    isLight
                      ? "hover:border-black/25 hover:-translate-y-0.5"
                      : "hover:border-zinc-600 hover:-translate-y-0.5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            isLight ? "bg-black/[0.05] text-black/65" : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {p.scale_tier.replace("_", " ")}
                        </span>
                        {telemetry && (
                          <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full tabular-nums ${badgeTone}`}>
                            {!telemetry.chainValid ? "TAMPER FREEZE" : `Defense ${telemetry.defenseScore}/100`}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold tracking-tight mt-2.5 truncate">
                        {p.project_name}
                      </h3>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 mt-1 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                        isLight ? "text-black/40" : "text-zinc-500 group-hover:text-zinc-200"
                      }`}
                    />
                  </div>

                  {telemetry && (
                    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums ${mutedText}`}>
                      <span>
                        Certified:{" "}
                        <strong className={isLight ? "text-[#1D1D1F]" : "text-zinc-100"}>
                          ₹{Math.round(telemetry.cumulativeCertifiedWorkInr).toLocaleString("en-IN")}
                        </strong>
                      </span>
                      {telemetry.totalActiveLienInr > 0 && (
                        <span className={`font-semibold ${isLight ? "text-rose-700" : "text-rose-400"}`}>
                          Lien: ₹{Math.round(telemetry.totalActiveLienInr).toLocaleString("en-IN")}
                        </span>
                      )}
                      {telemetry.boqOverrunCount > 0 && (
                        <span className={`font-semibold ${isLight ? "text-amber-700" : "text-amber-400"}`}>
                          {telemetry.boqOverrunCount} Overrun{telemetry.boqOverrunCount === 1 ? "" : "s"}
                        </span>
                      )}
                      {telemetry.incomingRippleCount > 0 && (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold ${
                            isLight
                              ? "text-amber-800 bg-amber-100/80"
                              : "text-amber-300 bg-amber-500/15"
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3" /> {telemetry.incomingRippleCount} Ripple
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    className={`flex items-center justify-between text-xs pt-2.5 border-t ${
                      isLight
                        ? "border-black/[0.06] text-black/55"
                        : "border-zinc-800/80 text-zinc-400"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{p.myDesignation}</span>
                    </span>
                    <span className={`font-semibold tabular-nums shrink-0 ${isLight ? "text-black/80" : "text-zinc-200"}`}>
                      ₹{Math.round(p.contract_value_inr || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
