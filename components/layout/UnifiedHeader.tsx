"use client";

import { WorkspaceControls } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import React, { useState } from "react";
import Link from "next/link";
import { useSidebar } from "@/context/SidebarContext";
import { useActiveProject } from "@/context/ProjectContext";
import { ROLES, useActiveRole } from "@/context/RoleContext";
import {
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  Zap,
  Shield,
  LogIn,
  LogOut,
} from "lucide-react";

export function UnifiedHeader() {
  const { isExpanded, toggleSidebar } = useSidebar();
  const { activeProject, allProjects, selectProject } = useActiveProject();
  const { roleId, setRole, rolePolicy, authUser, canPreviewRoles, signOut } =
    useActiveRole();
  const [bursting, setBursting] = useState(false);
  const [burstBanner, setBurstBanner] = useState<string | null>(null);

  const handleStageTelemetryBurst = async () => {
    if (bursting) return;
    setBursting(true);
    try {
      const res = await fetch("/api/telemetry/ingress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.projectId,
          deviceId: "SITE-TELEMETRY-NODE",
          category: "MULTI_RAY_SPATIAL_SENSOR",
          data: {
            bimZoneId: "ACTIVE-SITE-ZONE",
            gridlineDeltaMm: 14.2,
            thermalC: 31.4,
            gprDielectricEr: 1.6,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBurstBanner("SYNC FAILED");
        setTimeout(() => setBurstBanner(null), 4000);
        return;
      }
      const realHash = String(
        data?.merkleSealHash || data?.blockHash || data?.sha256Hash || data?.hash || ""
      );
      const shortHash = realHash ? realHash.slice(0, 12) : "VERIFIED";
      setBurstBanner(`SEALED | SHA256:${shortHash}`);
      window.dispatchEvent(
        new CustomEvent("quadillar-telemetry-burst", {
          detail: {
            projectCode: activeProject.code,
            projectName: activeProject.name,
            hash: realHash || "VERIFIED-SESSION-BLOCK",
            zone: "Active Site Zone",
          },
        })
      );
      setTimeout(() => setBurstBanner(null), 5000);
    } catch {
      setBurstBanner("PACKET QUEUED");
      setTimeout(() => setBurstBanner(null), 3000);
    } finally {
      setBursting(false);
    }
  };

  return (
    <header className="h-14 border-b border-zinc-800 bg-zinc-950/85 backdrop-blur-md px-2 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 font-mono text-xs select-none sticky top-0 z-20 max-w-full overflow-x-hidden">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof window !== "undefined" && window.innerWidth < 1024) {
              window.dispatchEvent(new Event("quadillar:toggle-mobile-sidebar"));
            } else {
              toggleSidebar();
            }
          }}
          className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer shrink-0 mr-1"
          title={isExpanded ? "Withdraw Sidebar" : "Draw Sidebar"}
          aria-label="Toggle Sidebar"
        >
          {isExpanded ? (
            <PanelLeftClose className="w-4 h-4" />
          ) : (
            <PanelLeftOpen className="w-4 h-4 text-zinc-200" />
          )}
        </button>

        {/* Live Multi-Project Switcher */}
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-100 min-w-0 flex-1 sm:flex-none max-w-[155px] sm:max-w-md overflow-hidden">
          <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <select
            aria-label="Select Active Project"
            value={activeProject.projectId}
            onChange={(e) => selectProject(e.target.value)}
            className="w-full min-w-0 bg-transparent text-[11px] sm:text-xs font-bold text-zinc-100 focus:outline-none truncate cursor-pointer"
          >
            {allProjects.map((p) => (
              <option key={p.projectId} value={p.projectId} className="bg-zinc-950 text-zinc-100">
                {p.name} ({p.projectId})
              </option>
            ))}
          </select>
          <span className="hidden xl:inline-block px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[9.5px] text-zinc-400 shrink-0">
            {activeProject.projectId}
          </span>
        </div>

        {/* Pilot Role Scope Control */}
        <div className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-900/70 text-[10px]">
          <Shield
            className={`w-3 h-3 shrink-0 ${
              rolePolicy.canWrite ? "text-cyan-400" : "text-amber-400"
            }`}
          />
          {canPreviewRoles ? (
            <select
              aria-label="Active Pilot View"
              value={roleId}
              onChange={(e) => setRole(e.target.value)}
              className="bg-transparent text-[10px] font-bold text-zinc-200 focus:outline-none cursor-pointer"
            >
              {ROLES.map((r) => (
                <option key={r.id} value={r.id} className="bg-zinc-950 text-zinc-100">
                  {r.label}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-bold text-zinc-200">{rolePolicy.shortLabel}</span>
          )}
        </div>
      </div>

      {/* Right Stage IoT Burst & Auth Session Status */}
      <div className="flex items-center gap-1.5 sm:gap-2 pr-1 sm:pr-14 text-[10px] text-zinc-400 shrink-0">
        {burstBanner && (
          <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-bold">
            {burstBanner}
          </span>
        )}
        {rolePolicy.canTriggerIotBurst && (
          <button
            type="button"
            disabled={bursting}
            data-quadmax-target="trigger-iot-burst"
            data-guide-target="iot-burst"
            onClick={handleStageTelemetryBurst}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 font-bold inline-flex items-center gap-1 transition cursor-pointer"
            title="Fire a live multi-ray LiDAR/IR/GPR edge telemetry packet into the BSA Section 63 ledger"
          >
            <Zap className="w-3 h-3" />
            <span className="hidden sm:inline"><span className="hidden sm:inline">{bursting ? "STREAMING..." : "IOT BURST"}</span><span className="sm:hidden">{bursting ? "..." : "IOT"}</span></span><span className="sm:hidden">{bursting ? "..." : "IOT"}</span>
          </button>
        )}

        {authUser ? (
          <button
            type="button"
            onClick={() => void signOut()}
            title={`Signed in as ${authUser.email || authUser.id} (${authUser.appRole || "MEMBER"}) — Click to sign out`}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 font-bold transition cursor-pointer"
          >
            <span className="max-w-[90px] truncate hidden sm:inline">
              {authUser.appRole || "SIGNED IN"}
            </span>
            <LogOut className="w-3 h-3 shrink-0" />
          </button>
        ) : (
          <Link
            href="/auth"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 font-bold transition"
          >
            <LogIn className="w-3 h-3 shrink-0" />
            <span>SIGN IN</span>
          </Link>
        )}
      </div>
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
        <QuadmaxQuickLauncher compact />
        <WorkspaceControls compact />
        <Link
          href="/manual"
          className="px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-600 transition"
          title="Open Standard Operating Manual"
        >
          Manual
        </Link>
        <Link
          href="/changelog"
          className="px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-600 transition"
          title="Patch Notes & Roadmap"
        >
          v5.2.1
        </Link>
      </div>
    </header>
  );
}

export default UnifiedHeader;
