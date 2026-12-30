"use client";
import { isSandboxMode, PRODUCTION_PUBLIC_URL } from "@/lib/sandbox/mode";
import { SANDBOX_PROJECT_META } from "@/lib/sandbox/referenceProject";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CausalRippleStrip, type LiveCausalEdge, type LiveRippleInterventions } from "@/components/v2/CausalRippleStrip";
import { useProjectLiveSync } from "@/hooks/useProjectLiveSync";
import { useQuadmaxDrawer } from "@/context/QuadmaxDrawerContext";
import { SignalFusionPanel } from "@/components/v2/SignalFusionPanel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AwsAecComputeWorkbench from "@/components/console/AwsAecComputeWorkbench";
import AutodeskApsCard from "@/components/console/AutodeskApsCard";
import IfcIdsAuditCard from "@/components/console/IfcIdsAuditCard";
import DirectS3BimUploader from "@/components/console/DirectS3BimUploader";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Compass,
  FileCheck2,
  IndianRupee,
  Layers,
  LogOut,
  MapPin,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";

interface ActiveDrawing {
  id: number;
  drawing_code: string;
  discipline: string;
  revision_no: number;
  file_sha256: string;
  status: string;
}

interface GateRow {
  gateId: string;
  stageName: string;
  media?: Array<{ asset_id: string; fault_pins?: Array<{ resolved: boolean }> }>;
  laymanView: {
    trafficLight: "GREEN" | "AMBER" | "RED";
    headline: string;
    moneyProtectedInr: number;
  };
  proView: {
    gateType: string;
    status: string;
    requiredApproverRoles: string[];
    approvedByRoles: string[];
  };
}

interface WorkspacePayload {
  authenticated: boolean;
  project: {
    project_id: string;
    project_name: string;
    scale_tier: string;
    contract_value_inr: number;
  } | null;
  viewer?: {
    actorId: string;
    displayName: string;
    role: string;
    licenseRef: string | null;
  };
  laymanSummary?: {
    overallTrafficLight: "GREEN" | "AMBER" | "RED";
    moneySafeInEscrowInr: number;
    stagesCleared: string;
  };
  members?: Array<{
    actor_id: string;
    display_name: string;
    role: string;
    designation_label?: string | null;
    license_ref: string | null;
  }>;
  activeDrawings?: ActiveDrawing[];
  xrayVault?: Array<{ asset_id: string }>;
  gates?: GateRow[];
}

interface RailStatus {
  id: string;
  label: string;
  status: string;
  detail: string;
}

interface LedgerDefensePulse {
  defense: {
    defenseScore: number;
    maxScore: number;
    releaseDecision: string;
    effectiveReleaseDecision?: string;
    rtgsReleaseBlocked?: boolean;
    totalActiveLienInr: number;
    activeLienCount: number;
    cumulativeCertifiedWorkInr: number;
    latestCertifiedNetInr: number;
    boqOverrunCount: number;
    excludedExtraItemsInr: number;
    raBillCount: number;
    chainValid: boolean;
  };
  causalEdges?: LiveCausalEdge[];
  interventions?: LiveRippleInterventions | null;
  pulseTopic?: string;
  crossSiteRipples?: Array<{
    rippleId: string;
    code: string;
    severity: "CRITICAL" | "HIGH" | "ADVISORY";
    sourceProjectName: string;
    targetProjectName: string;
    sharedActorName: string;
    summary: string;
  }>;
  portfolioContext?: {
    projectCount: number;
    totalActiveLiensInr: number;
    totalCertifiedSpendInr: number;
  } | null;
}

function formatInr(val: number): string {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

export default function ProEngineeringCommandCenterPage() {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const { publishScreenContext } = useQuadmaxDrawer();

  useEffect(() => {
    if (!workspace?.project) {
      publishScreenContext({
        moduleLabel: "Project Governance Console",
        summary: "Viewing live project governance console.",
      });
      return () => publishScreenContext(null);
    }
    publishScreenContext({
      moduleLabel: "Project Governance Console",
      entityId: workspace.project.project_id,
      summary: `${workspace.project.project_name} | Status: ${workspace.laymanSummary?.overallTrafficLight || "NOMINAL"} | Stages Cleared: ${workspace.laymanSummary?.stagesCleared || "N/A"}.`,
      signals: [
        `Traffic Light: ${workspace.laymanSummary?.overallTrafficLight || "N/A"}`,
        `Drawings: ${workspace.activeDrawings?.length ?? 0}`,
      ],
    });
    return () => publishScreenContext(null);
  }, [workspace, publishScreenContext]);
  const [rails, setRails] = useState<RailStatus[]>([]);
  const [ledgerPulse, setLedgerPulse] = useState<LedgerDefensePulse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadLiveState = useCallback(async (opts?: { silent?: boolean }) => {
    if (isSandboxMode()) {
      setLoading(false);
      return;
    }
    if (!opts?.silent) setLoading(true);
    try {
      const [wsRes, railRes, defRes] = await Promise.all([
        fetch("/api/v2/governance", { cache: "no-store" }),
        fetch("/api/v2/readiness", { cache: "no-store" }),
        fetch("/api/v2/defense-gate", { cache: "no-store" }).catch(() => null),
      ]);
      if (wsRes.ok) {
        const ws = (await wsRes.json()) as WorkspacePayload;
        if (!ws.authenticated || !ws.project) {
          router.replace("/projects");
          return;
        }
        setWorkspace(ws);
      } else {
        router.replace("/projects");
        return;
      }
      if (railRes.ok) {
        const rj = await railRes.json();
        if (Array.isArray(rj.rails)) setRails(rj.rails);
      }
      if (defRes && defRes.ok) {
        const dj = await defRes.json().catch(() => null);
        if (dj?.ok && dj?.defense) setLedgerPulse(dj as LedgerDefensePulse);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadLiveState();
  }, [loadLiveState]);

  const liveSync = useProjectLiveSync(ledgerPulse?.pulseTopic, () => loadLiveState({ silent: true }));

  const metrics = useMemo(() => {
    const gates = workspace?.gates || [];
    const totalMedia = gates.reduce((sum, g) => sum + (g.media?.length || 0), 0);
    const openPins = gates.reduce(
      (sum, g) =>
        sum +
        (g.media || []).reduce(
          (mSum, m) => mSum + (m.fault_pins || []).filter((p) => !p.resolved).length,
          0
        ),
      0
    );
    const approvedGates = gates.filter((g) => g.proView.status === "APPROVED").length;
    const heldGates = gates.filter((g) => g.proView.status === "REJECTED_REMEDIATION").length;
    const drawingsCount = workspace?.activeDrawings?.length || 0;
    const xrayCount = workspace?.xrayVault?.length || 0;
    const membersCount = workspace?.members?.length || 0;
    return {
      totalGates: gates.length,
      approvedGates,
      heldGates,
      totalMedia,
      openPins,
      drawingsCount,
      xrayCount,
      membersCount,
    };
  }, [workspace]);

  const governorModules = useMemo(
    () => [
      {
        id: "ARGUS",
        name: "ARGUS — Vision, NDT & Field Capture",
        metric: `${metrics.totalMedia} Proof • ${metrics.openPins} Open Pins`,
        summary:
          metrics.totalMedia === 0
            ? "Clean standby — awaiting first verified site photo or scan capture."
            : `${metrics.totalMedia} server-hashed evidence file(s) logged across active stages.`,
        links: [
          { label: "Quality Governance Hub", href: "/quality/governance-hub" },
          { label: "Scan-vs-BIM Deviation Audit", href: "/quality/scan-vs-bim" },
          { label: "Concrete Maturity & NDT", href: "/engineering/concrete-maturity" },
          { label: "Site 360° Reality Tour", href: "/site/360-tour" },
          { label: "Weighbridge & Gate Inward", href: "/site/gate-inward" },
        ],
      },
      {
        id: "MIDAS",
        name: "MIDAS — Commercial, Escrow & BOQ",
        metric: ledgerPulse?.defense
          ? `${ledgerPulse.defense.defenseScore}/100 • ${formatInr(ledgerPulse.defense.cumulativeCertifiedWorkInr || workspace?.laymanSummary?.moneySafeInEscrowInr || 0)}`
          : formatInr(workspace?.laymanSummary?.moneySafeInEscrowInr || 0),
        summary: ledgerPulse?.defense
          ? `${ledgerPulse.defense.raBillCount} sealed RA Bill(s) • Liens: ${formatInr(ledgerPulse.defense.totalActiveLienInr)} • ${ledgerPulse.defense.boqOverrunCount || 0} BOQ overrun(s).`
          : (workspace?.laymanSummary?.moneySafeInEscrowInr || 0) === 0
          ? "Clean financial ledger — ₹0 allocated in stage escrow so far."
          : `${formatInr(workspace?.laymanSummary?.moneySafeInEscrowInr || 0)} protected across governed milestone gates.`,
        links: [
          { label: "RA Bills & Payment Ledger", href: "/finance/ra-bills" },
          { label: "Executive Defense War Room", href: "/executive/war-room" },
          { label: "Contract Variations & Overruns", href: "/contracts/variations" },
          { label: "Material Reconciliation (Cl. 42)", href: "/materials/reconciliation" },
          { label: "Price Escalation (10CA/10CC)", href: "/finance/price-escalation" },
          { label: "Executive EVM S-Curve", href: "/executive/evm-scurve" },
        ],
      },
      {
        id: "MINERVA",
        name: "MINERVA — 3D BIM, GFC & Schedule",
        metric: `${metrics.drawingsCount} Active GFC`,
        summary:
          metrics.drawingsCount === 0
            ? "No GFC blueprint frozen yet — freeze Stage 0 drawing in Universal OS."
            : `${metrics.drawingsCount} active GFC revision(s) locked with SHA-256 verification.`,
        links: [
          { label: "Federated 3D Digital Twin", href: "/site/digital-twin" },
          { label: "Master Schedule & Gantt", href: "/schedule/gantt" },
          { label: "Clash Detection Matrix", href: "/engineering/clashes" },
          { label: "GFC Redline Drawings", href: "/drawings/redlines" },
          { label: "As-Built Handover Vault", href: "/handover/as-built" },
        ],
      },
      {
        id: "HERMES",
        name: "HERMES — BSA Sec. 63 & Legal Vault",
        metric: `${metrics.approvedGates}/${metrics.totalGates} Verified`,
        summary:
          metrics.heldGates > 0
            ? `${metrics.heldGates} stage hold(s) active — escrow automatically locked.`
            : `${metrics.approvedGates} stage(s) cryptographically cleared with zero active holds.`,
        links: [
          { label: "BSA Section 63 Audit Vault", href: "/closeout/audit-vault" },
          { label: "BSA Inspection Certificate", href: "/closeout/bsa-certificate" },
          { label: "NCR & Defect Lien Register", href: "/quality/ncr" },
          { label: "Hindrance & EOT Register", href: "/commercial/hindrance-eot" },
          { label: "Voice-to-BIM Field Log", href: "/voice" },
        ],
      },
    ],
    [metrics, workspace, ledgerPulse]
  );

  const handleSignOut = async () => {
    await fetch("/api/v2/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "LOGOUT" }),
    });
    router.replace("/login");
  };


  if (isSandboxMode() && !workspace) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                Interactive Sandbox · {SANDBOX_PROJECT_META.projectId}
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-zinc-100 mt-1">
                Engineering Command Console
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                Production live governance rails (Autodesk APS, AWS AEC Compute, and live PostgreSQL telemetry) require an authenticated project session. Explore the interactive sandbox modules below.
              </p>
            </div>
            <a
              href={`${PRODUCTION_PUBLIC_URL}/login`}
              className="inline-flex items-center rounded-xl bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition shrink-0"
            >
              Sign In to Production
            </a>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            {[
              { label: "Demo Hub", href: "/sandbox/workspace" },
              { label: "3D Digital Twin", href: "/site/digital-twin" },
              { label: "RA Bills & Escrow", href: "/finance/ra-bills" },
              { label: "NCR Quality Holds", href: "/quality/ncr" },
              { label: "Material Reconciliation", href: "/materials/reconciliation" },
              { label: "BSA-63 Audit Vault", href: "/closeout/audit-vault" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl border border-zinc-800 bg-zinc-950/70 hover:bg-zinc-800/80 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition"
              >
                {item.label} →
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24 lg:pb-10">
      {/* Top Navigation & Project Context Strip */}
      <div className="rounded-3xl bg-zinc-900/80 border border-white/10 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
              Pro Engineering Command Center
            </span>
            {workspace?.project && (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-200 font-medium">
                {workspace.project.scale_tier.replace("_", " ")}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white truncate">
            {workspace?.project?.project_name || "Loading Active Project…"}
          </h1>
          <p className="text-xs text-zinc-400">
            {workspace?.viewer
              ? `Verified Session: ${workspace.viewer.displayName} (${workspace.viewer.role}${workspace.viewer.licenseRef ? ` • ${workspace.viewer.licenseRef}` : ""})`
              : "Verifying scoped project authority…"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Universal OS
          </Link>
          <button
            onClick={async () => {
              await fetch("/api/v2/account", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "LEAVE_PROJECT" }),
              });
              router.push("/projects");
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5" /> Projects
          </button>
          <button
            onClick={() => void loadLiveState()}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 text-xs flex items-center gap-1.5 cursor-pointer"
            aria-label="Refresh telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => void handleSignOut()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Cross-Site Portfolio Contagion Banner (v5.9.6 Multi-Project Ripple) */}
      {(ledgerPulse?.crossSiteRipples?.length || 0) > 0 && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Cross-Site Portfolio Contagion Alert ({ledgerPulse?.crossSiteRipples?.length}): </span>
              <span className="text-amber-200/90">{ledgerPulse?.crossSiteRipples?.[0]?.summary}</span>
            </div>
          </div>
          <Link
            href="/executive/war-room"
            className="px-3 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 font-semibold shrink-0 text-center"
          >
            Inspect War Room →
          </Link>
        </div>
      )}

      <>
          <div className="flex items-center justify-end gap-2 font-mono text-[10px] text-zinc-400">
            <span className={`inline-block w-2 h-2 rounded-full ${liveSync.status === "LIVE" ? "bg-emerald-400" : liveSync.status === "CONNECTING" ? "bg-amber-400" : "bg-zinc-600"}`} />
            <span>
              {liveSync.status === "LIVE"
                ? `Live Push Active${liveSync.pulseCount > 0 ? ` • ${liveSync.pulseCount} sync(s)` : ""}`
                : liveSync.status === "CONNECTING"
                ? "Connecting Live Push…"
                : "Manual Sync Mode"}
            </span>
          </div>
          <CausalRippleStrip edges={ledgerPulse?.causalEdges} interventions={ledgerPulse?.interventions} compact autoFetch refreshKey={liveSync.pulseCount} />
          <SignalFusionPanel refreshKey={liveSync.pulseCount} onResolved={() => loadLiveState({ silent: true })} />
        </>

      {/* Live Project KPI Strip (100% Real Data — Zero Mock Fallbacks) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-400" /> Stages Cleared
          </div>
          <div className="text-xl sm:text-2xl font-semibold tabular-nums text-white">
            {metrics.approvedGates} / {metrics.totalGates}
          </div>
          <div className="text-[11px] text-zinc-500">
            {metrics.heldGates > 0 ? `${metrics.heldGates} hold(s) active` : "Zero active holds"}
          </div>
        </div>

        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-sky-400" /> Protected Escrow
          </div>
          <div className="text-xl sm:text-2xl font-semibold tabular-nums text-white truncate">
            {formatInr(workspace?.laymanSummary?.moneySafeInEscrowInr || 0)}
          </div>
          <div className="text-[11px] text-zinc-500 truncate">
            {ledgerPulse?.defense
              ? `Certified: ${formatInr(ledgerPulse.defense.cumulativeCertifiedWorkInr)} • Liens: ${formatInr(ledgerPulse.defense.totalActiveLienInr)}`
              : `Contract: ${formatInr(workspace?.project?.contract_value_inr || 0)}`}
          </div>
        </div>

        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-amber-400" /> Proof & Fault Pins
          </div>
          <div className="text-xl sm:text-2xl font-semibold tabular-nums text-white">
            {metrics.totalMedia} files
          </div>
          <div className="text-[11px] text-zinc-500">
            {metrics.openPins} open pin(s) • {metrics.xrayCount} X-Ray
          </div>
        </div>

        <div className="rounded-2xl bg-zinc-900/75 border border-white/10 p-4 space-y-1">
          <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-violet-400" /> Verified Roster & GFC
          </div>
          <div className="text-xl sm:text-2xl font-semibold tabular-nums text-white">
            {metrics.membersCount} member{metrics.membersCount === 1 ? "" : "s"}
          </div>
          <div className="text-[11px] text-zinc-500">
            {metrics.drawingsCount} active GFC revision(s)
          </div>
        </div>
      </div>

      {/* Four Engineering Governors (Live Metrics + Direct Module Deep Links) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {governorModules.map((mod) => (
          <section
            key={mod.id}
            className="rounded-3xl bg-zinc-900/75 border border-white/10 p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
                  {mod.name}
                </h2>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/10 text-zinc-200 shrink-0">
                  {mod.metric}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{mod.summary}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {mod.links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.07] text-xs text-zinc-200 flex items-center justify-between gap-2 transition"
                >
                  <span className="truncate">{l.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Deterministic AWS Mumbai AEC Compute Workbench */}
      <AwsAecComputeWorkbench />

      {/* Autodesk Platform Services (.RVT / .DWG Model Derivative Free Tier) */}
      <AutodeskApsCard />

      {/* Native Zero-AWS IFC Revision Diff & buildingSMART IDS 1.0 GFC Gate */}
      <DirectS3BimUploader />
        <IfcIdsAuditCard />

      {/* Active GFC Drawings & External Rails Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Active GFC Registry */}
        <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-sky-400" /> Frozen GFC Blueprints
            </h2>
            <Link href="/" className="text-xs text-sky-400 hover:underline">
              Manage in Universal OS
            </Link>
          </div>
          {!workspace?.activeDrawings || workspace.activeDrawings.length === 0 ? (
            <div className="rounded-2xl bg-black/30 border border-white/5 p-6 text-center text-xs text-zinc-400">
              No GFC blueprints frozen for this project yet. Upload and freeze Stage 0 drawings in the Universal OS.
            </div>
          ) : (
            <div className="space-y-2">
              {workspace.activeDrawings.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl bg-black/30 border border-white/10 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white">
                      {d.drawing_code} • Rev {d.revision_no} ({d.discipline})
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                      SHA-256: {d.file_sha256}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                    ACTIVE GFC
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live External Production Rails */}
        <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" /> Live External Production Rails
            </h2>
            <span className="text-[11px] text-zinc-400">
              {rails.filter((r) => r.status === "LIVE").length}/{rails.length || 25} Live
            </span>
          </div>
          <div className="space-y-2">
            {rails.length === 0 ? (
              <div className="rounded-2xl bg-black/30 border border-white/5 p-6 text-center text-xs text-zinc-400">
                Checking production rail status…
              </div>
            ) : (
              rails.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-black/30 border border-white/10 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100">{r.label}</div>
                    <div className="text-[11px] text-zinc-400 truncate">{r.detail}</div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      r.status === "LIVE"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Verified Active Project Roster */}
      <section className="rounded-3xl bg-zinc-900/75 border border-white/10 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Verified Project Collaborators
          </h2>
          <span className="text-[11px] text-zinc-400 flex items-center gap-1">
            <ScanLine className="w-3.5 h-3.5" /> Scoped to {workspace?.project?.project_id || "—"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(workspace?.members || []).map((m) => (
            <div key={m.actor_id} className="rounded-2xl bg-black/30 border border-white/10 p-3 text-xs">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{m.display_name}</span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                {m.designation_label || m.role}
                {m.license_ref ? ` • ${m.license_ref}` : ""}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
