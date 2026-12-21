"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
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

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] antialiased pb-safe">
      {/* Clean Top Bar — Strictly Identity + Sign Out (Zero Construction Tabs) */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-white/85 border-b border-black/[0.06] pt-safe">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0 group"><span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#09090B] text-white"><QuadillarLogo size={22} mode="mark" strokeWidth={2.6} /></span></div>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-sm">
              Q
            </div>
            <div>
              <div className="font-semibold text-[15px] tracking-tight">Quadillar LiveView</div>
              <div className="text-[11px] text-black/50">Verified Stakeholder Project Hub</div>
            </div>
          </div>

          {account && (
            <div className="flex items-center gap-2.5">
              <div className="px-3 py-1.5 rounded-full bg-[#F5F5F7] border border-black/[0.07] text-xs flex items-center gap-2">
                <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-semibold">{account.fullName}</span>
                <span className="text-black/50 hidden sm:inline">• {account.designationLabel}</span>
              </div>
              <button
                onClick={() => void handleSignOut()}
                disabled={busy !== null}
                className="px-3 py-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.09] text-xs font-medium text-black/70 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {error && (
          <div className="rounded-2xl bg-rose-50 border border-rose-500/25 px-4 py-3 text-xs text-rose-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Header Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Your Projects</h1>
            <p className="text-xs text-black/55 mt-1">
              {account?.organizationName ? `${account.organizationName} • ` : ""}
              {account?.credentialNumber ? `Credential ${account.credentialNumber} • ` : ""}
              Only projects you initialize or are explicitly invited to appear here.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setShowJoinForm((v) => !v);
                setShowCreateForm(false);
              }}
              className="px-4 py-2 rounded-2xl bg-white border border-black/10 hover:bg-black/[0.03] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" /> Join via Invite
            </button>
            <button
              onClick={() => {
                setShowCreateForm((v) => !v);
                setShowJoinForm(false);
              }}
              className="px-4 py-2 rounded-2xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> New Project
            </button>
          </div>
        </div>

        {/* Create New Project Drawer */}
        {showCreateForm && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <FolderPlus className="w-5 h-5 text-[#1D1D1F]" />
              <div>
                <h2 className="text-sm font-semibold">Initialize a New Governed Project</h2>
                <p className="text-[11px] text-black/55">
                  Starts cleanly at Stage 0 with your verified profile ({account?.designationLabel}) as founding collaborator.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateProject} className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                  Project / Site Name
                </label>
                <input
                  required
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Enter real project name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                  Project Scale Tier
                </label>
                <select
                  value={scaleTier}
                  onChange={(e) => setScaleTier(e.target.value as ScaleTier)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                >
                  <option value="HOME_VILLA">Home / Villa (Guided Photos, Zero PLC)</option>
                  <option value="COMMERCIAL_MIDRISE">Commercial / Mid-Rise (GFC + NABL + 3D)</option>
                  <option value="MEGA_EPC">Mega-EPC / Infrastructure (Full Telemetry & EVM)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/50 mb-1">
                  Contract Value (INR, optional)
                </label>
                <input
                  type="number"
                  min="0"
                  value={contractBudget}
                  onChange={(e) => setContractBudget(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm tabular-nums min-h-[44px] focus:outline-none focus:border-black/40"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 rounded-xl bg-black/[0.05] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="px-5 py-2 rounded-xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  {busy === "CREATE" ? "Initializing…" : "Create Project & Enter Workspace"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Join via Invite Token Drawer */}
        {showJoinForm && (
          <section className="rounded-3xl bg-white/95 border border-black/[0.08] p-6 shadow-sm space-y-3">
            <div className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600" /> Join an Existing Project via Invite Link
            </div>
            <form onSubmit={handleClaimInvite} className="flex flex-wrap gap-2.5">
              <input
                required
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste invite URL or token shared on WhatsApp"
                className="w-full sm:flex-1 sm:min-w-[240px] px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-xs font-mono min-h-[44px] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                {busy === "JOIN" ? "Joining…" : "Unlock Project"}
              </button>
            </form>
          </section>
        )}

        {/* Live Multi-Project Portfolio Command Strip (v5.9.7) */}
        {!loading && projects.length > 0 && portfolio && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-black/50">
                Live SHA-256 Portfolio Telemetry • {portfolio.totals.projectCount} Governed Site(s)
              </div>
              <button
                type="button"
                onClick={() => void loadHub()}
                disabled={loading}
                className="px-2.5 py-1 rounded-full bg-white border border-black/[0.08] hover:bg-black/[0.03] text-[11px] font-medium text-black/65 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Sync
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-4 shadow-sm">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-black/45">
                  Certified Spend
                </div>
                <div className="text-lg sm:text-xl font-semibold text-[#1D1D1F] mt-1 truncate">
                  ₹{Math.round(portfolio.totals.totalCertifiedSpendInr).toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-black/50 mt-0.5 truncate">
                  Envelope: ₹{Math.round(portfolio.totals.totalContractValueInr).toLocaleString("en-IN")}
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-4 shadow-sm">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-black/45">
                  Active Escrow Liens
                </div>
                <div
                  className={`text-lg sm:text-xl font-semibold mt-1 truncate ${
                    portfolio.totals.totalActiveLiensInr > 0 ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  ₹{Math.round(portfolio.totals.totalActiveLiensInr).toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-black/50 mt-0.5">
                  {portfolio.totals.totalBoqOverruns} BOQ overrun(s) tracked
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-4 shadow-sm">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-black/45">
                  Avg Defense Score
                </div>
                <div className="text-lg sm:text-xl font-semibold text-[#1D1D1F] mt-1">
                  {portfolio.totals.averageDefenseScore} / 100
                </div>
                <div className="text-[11px] text-black/50 mt-0.5">
                  {portfolio.totals.projectsClearedCount} clear • {portfolio.totals.projectsConditionalCount} hold
                  {portfolio.totals.projectsFrozenCount > 0 ? ` • ${portfolio.totals.projectsFrozenCount} frozen` : ""}
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-4 shadow-sm">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-black/45">
                  Cross-Site Ripples
                </div>
                <div
                  className={`text-lg sm:text-xl font-semibold mt-1 ${
                    portfolio.totals.criticalRippleCount > 0
                      ? "text-rose-600"
                      : portfolio.totals.rippleAlertCount > 0
                      ? "text-amber-600"
                      : "text-emerald-700"
                  }`}
                >
                  {portfolio.totals.rippleAlertCount} Alert{portfolio.totals.rippleAlertCount === 1 ? "" : "s"}
                </div>
                <div className="text-[11px] text-black/50 mt-0.5">
                  {portfolio.totals.rippleAlertCount === 0
                    ? "Zero cross-site contagion"
                    : `${portfolio.totals.criticalRippleCount} critical contagion`}
                </div>
              </div>
            </div>

            {portfolio.crossProjectRipples.length > 0 && (
              <div className="rounded-2xl bg-amber-50/90 border border-amber-500/30 p-4 space-y-2">
                <div className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Cross-Site Shared-Contractor & Portfolio Contagion ({portfolio.crossProjectRipples.length})
                </div>
                <div className="space-y-1.5">
                  {portfolio.crossProjectRipples.slice(0, 4).map((r) => (
                    <div
                      key={r.rippleId}
                      className="rounded-xl bg-white/85 border border-amber-500/20 px-3 py-2 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                    >
                      <div className="text-black/80">
                        <span className="font-mono font-semibold text-amber-900 mr-1.5">[{r.severity}]</span>
                        {r.summary}
                      </div>
                      {r.exposureInr > 0 && (
                        <span className="font-mono font-semibold text-rose-700 shrink-0 tabular-nums">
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
          <div className="rounded-3xl bg-white/80 border border-black/[0.06] p-12 text-center text-xs text-black/45">
            Loading your verified workspaces…
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-3xl bg-white/95 border border-black/[0.07] p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] text-[#1D1D1F] flex items-center justify-center mx-auto">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto">
              <h2 className="text-base font-semibold tracking-tight">No projects yet</h2>
              <p className="text-xs text-black/55 mt-1 leading-relaxed">
                Your OS is completely clean. Initialize your first governed construction project or paste an invite link from a project owner.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-5 py-2.5 rounded-2xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" /> Create First Project
              </button>
              <button
                onClick={() => setShowJoinForm(true)}
                className="px-5 py-2.5 rounded-2xl bg-white border border-black/10 hover:bg-black/[0.03] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" /> Join via Invite
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
            {projects.map((p) => {
              const telemetry = portfolioById.get(p.project_id);
              const badgeTone = !telemetry
                ? "bg-black/[0.05] text-black/60"
                : !telemetry.chainValid
                ? "bg-rose-100 text-rose-800 border border-rose-300"
                : telemetry.defenseScore >= 95
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200";
              return (
                <button
                  key={p.project_id}
                  disabled={busy !== null}
                  onClick={() => void handleOpenProject(p.project_id)}
                  className="text-left rounded-3xl bg-white/95 border border-black/[0.07] hover:border-black/25 p-5 shadow-sm transition cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/[0.05] text-black/65">
                          {p.scale_tier.replace("_", " ")}
                        </span>
                        {telemetry && (
                          <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full tabular-nums ${badgeTone}`}>
                            {!telemetry.chainValid ? "TAMPER FREEZE" : `Defense ${telemetry.defenseScore}/100`}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold tracking-tight mt-2 truncate">{p.project_name}</h3>
                    </div>
                    <ArrowRight className="w-4 h-4 text-black/40 mt-1 shrink-0" />
                  </div>

                  {telemetry && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-black/60">
                      <span>
                        Certified:{" "}
                        <strong className="text-[#1D1D1F]">
                          ₹{Math.round(telemetry.cumulativeCertifiedWorkInr).toLocaleString("en-IN")}
                        </strong>
                      </span>
                      {telemetry.totalActiveLienInr > 0 && (
                        <span className="text-rose-700 font-semibold">
                          Lien: ₹{Math.round(telemetry.totalActiveLienInr).toLocaleString("en-IN")}
                        </span>
                      )}
                      {telemetry.boqOverrunCount > 0 && (
                        <span className="text-amber-700 font-semibold">
                          {telemetry.boqOverrunCount} Overrun{telemetry.boqOverrunCount === 1 ? "" : "s"}
                        </span>
                      )}
                      {telemetry.incomingRippleCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded-md font-semibold">
                          <AlertTriangle className="w-3 h-3" /> {telemetry.incomingRippleCount} Ripple
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-black/55 pt-2 border-t border-black/[0.05]">
                    <span className="flex items-center gap-1.5 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{p.myDesignation}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-black/80 shrink-0">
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
