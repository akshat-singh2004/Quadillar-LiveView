"use client";

import React from "react";
import Link from "next/link";
import { useSidebar } from "@/context/SidebarContext";
import { useActiveProject } from "@/context/ProjectContext";
import { ROLES, useActiveRole } from "@/context/RoleContext";
import { useUiTheme } from "@/components/brand/WorkspaceControls";
import { QuadmaxQuickLauncher } from "@/components/quadmax/QuadmaxQuickLauncher";
import { isSandboxMode, resetSandboxLocalState } from "@/lib/sandbox/mode";
import {
  Building2,
  LogIn,
  LogOut,
  Moon,
  PanelLeft,
  RotateCcw,
  Search,
  Sun,
} from "lucide-react";

export function UnifiedHeader() {
  const { isExpanded, toggleSidebar } = useSidebar();
  const { activeProject, allProjects, selectProject } = useActiveProject();
  const { roleId, setRole, rolePolicy, authUser, canPreviewRoles, signOut } =
    useActiveRole();
  const { theme, toggleTheme } = useUiTheme();
  const sandbox = isSandboxMode();

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.dispatchEvent(new Event("quadillar:toggle-mobile-sidebar"));
    } else {
      toggleSidebar();
    }
  };

  const handleOpenSearch = () => {
    window.dispatchEvent(new Event("quadillar:open-palette"));
  };

  const handleResetSandbox = () => {
    resetSandboxLocalState();
    window.location.reload();
  };

  return (
    <header className="sticky top-0 z-30 min-h-[52px] border-b border-white/[0.08] bg-[#09090B]/96 lg:bg-[#09090B]/90 lg:backdrop-blur-md [transform:translateZ(0)] ql-safe-x sm:px-5 flex items-center justify-between gap-2 select-none">
      {/* Left: Sidebar Toggle + Project Switcher + Sandbox Pill */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleToggleSidebar}
          className="ql-touch-target flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-zinc-900/70 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer shrink-0"
          title={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
          aria-label="Toggle sidebar"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 h-9 px-2.5 rounded-xl border border-white/[0.08] bg-zinc-900/70 min-w-0 max-w-[180px] sm:max-w-[320px] xl:max-w-[380px]">
          <Building2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          <select
            aria-label="Select Active Project"
            value={activeProject.projectId}
            onChange={(e) => selectProject(e.target.value)}
            className="w-full min-w-0 bg-transparent text-xs font-medium text-zinc-100 focus:outline-none truncate cursor-pointer"
          >
            {allProjects.map((p) => (
              <option key={p.projectId} value={p.projectId} className="bg-zinc-950 text-zinc-100">
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {sandbox && (
          <div className="ql-hide-micro inline-flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-300 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="hidden sm:inline">Sandbox</span>
            <button
              type="button"
              onClick={handleResetSandbox}
              title="Reset local sandbox state"
              aria-label="Reset sandbox"
              className="ml-0.5 text-amber-300/80 hover:text-amber-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Right: Command Search + Quadmax + Role + Theme + Session */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={handleOpenSearch}
          title="Quick jump (Ctrl+K)"
          aria-label="Quick search"
          className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-zinc-800/90 bg-zinc-900/70 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Jump…</span>
          <kbd className="hidden md:inline rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ⌘K
          </kbd>
        </button>

        <QuadmaxQuickLauncher compact />

        {canPreviewRoles ? (
          <select
            aria-label="Active Role View"
            value={roleId}
            onChange={(e) => setRole(e.target.value)}
            className="hidden lg:block h-8 max-w-[140px] rounded-lg border border-zinc-800/90 bg-zinc-900/70 px-2 text-xs text-zinc-300 focus:outline-none cursor-pointer"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id} className="bg-zinc-950 text-zinc-100">
                {r.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="hidden lg:inline-flex items-center h-8 px-2.5 rounded-lg border border-zinc-800/90 bg-zinc-900/50 text-xs text-zinc-400">
            {rolePolicy.shortLabel}
          </span>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light surface" : "Switch to matte dark surface"}
          aria-label="Toggle theme"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800/90 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {authUser ? (
          <button
            type="button"
            onClick={() => void signOut()}
            title={`Signed in as ${authUser.email || authUser.id} — Click to sign out`}
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-zinc-800/90 bg-zinc-900/70 text-xs text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer"
          >
            <span className="hidden sm:inline max-w-[84px] truncate font-medium">
              {authUser.appRole || "Account"}
            </span>
            <LogOut className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-zinc-100 hover:bg-white text-xs font-semibold text-zinc-950 transition"
          >
            <LogIn className="h-3.5 w-3.5 shrink-0" />
            <span>Sign in</span>
          </Link>
        )}
      </div>
    </header>
  );
}

export default UnifiedHeader;
