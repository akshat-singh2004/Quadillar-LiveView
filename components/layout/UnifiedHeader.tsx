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
    <header className="sticky top-0 z-30 min-h-[56px] border-b border-white/[0.08] bg-[#09090B]/96 lg:bg-[#09090B]/90 lg:backdrop-blur-md [transform:translateZ(0)] ql-safe-x sm:px-5 flex items-center justify-between gap-2.5 select-none">
      {/* Left: 44px Mobile Menu Toggle + Spacious Project Switcher + Desktop Sandbox Pill */}
      <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
        <button
          type="button"
          onClick={handleToggleSidebar}
          className="ql-touch-target flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-xl border border-white/[0.09] bg-zinc-900/75 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer shrink-0"
          title={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
          aria-label="Toggle sidebar"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 h-11 lg:h-9 px-3 rounded-xl border border-white/[0.09] bg-zinc-900/75 min-w-0 flex-1 max-w-[280px] xl:max-w-[340px]">
          <Building2 className="h-4 w-4 text-zinc-400 shrink-0" />
          <select
            aria-label="Select Active Project"
            value={activeProject.projectId}
            onChange={(e) => selectProject(e.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] font-medium text-zinc-100 focus:outline-none truncate cursor-pointer"
          >
            {allProjects.map((p) => (
              <option key={p.projectId} value={p.projectId} className="bg-zinc-950 text-zinc-100">
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {sandbox && (
          <div className="ql-hide-micro hidden xl:inline-flex items-center gap-1.5 h-9 pl-2.5 pr-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-300 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span>Sandbox</span>
            <button
              type="button"
              onClick={handleResetSandbox}
              title="Reset local sandbox state"
              aria-label="Reset sandbox"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-300/90 hover:bg-amber-500/20 hover:text-amber-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right: Strict 3-Slot Mobile Chrome (Search + Quadmax); Full Utility Strip on Desktop */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleOpenSearch}
          title="Quick jump (Ctrl+K)"
          aria-label="Jump… Quick search"
          className="inline-flex items-center justify-center gap-1.5 h-11 w-11 lg:h-9 lg:w-9 xl:w-auto xl:px-3 rounded-xl border border-zinc-800/90 bg-zinc-900/75 text-[13px] text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer shrink-0"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="hidden xl:inline">Jump…</span>
          <kbd className="hidden 2xl:inline rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
            ⌘K
          </kbd>
        </button>

        <div className="hidden sm:flex items-center">
          <QuadmaxQuickLauncher compact />
        </div>

        {canPreviewRoles ? (
          <select
            aria-label="Active Role View"
            data-role-switcher="true"
            value={roleId}
            onChange={(e) => setRole(e.target.value)}
            className="hidden lg:block h-9 max-w-[138px] xl:max-w-[168px] rounded-xl border border-zinc-800/90 bg-zinc-900/75 px-2.5 text-[13px] text-zinc-200 focus:outline-none cursor-pointer"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id} className="bg-zinc-950 text-zinc-100">
                {r.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="hidden lg:inline-flex items-center h-9 px-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 text-[13px] text-zinc-300">
            {rolePolicy.shortLabel}
          </span>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light surface" : "Switch to matte dark surface"}
          aria-label="Toggle theme"
          className="hidden lg:flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800/90 bg-zinc-900/75 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer shrink-0"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {authUser ? (
          <button
            type="button"
            onClick={() => void signOut()}
            title={`Signed in as ${authUser.email || authUser.id} — Click to sign out`}
            aria-label="Sign out"
            className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-zinc-800/90 bg-zinc-900/75 text-[13px] text-zinc-200 hover:text-zinc-100 hover:bg-zinc-800 transition cursor-pointer shrink-0"
          >
            <span className="max-w-[96px] truncate font-medium">
              {authUser.appRole || "Account"}
            </span>
            <LogOut className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          </button>
        ) : (
          <Link
            href="/login"
            className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-zinc-100 hover:bg-white text-[13px] font-semibold text-zinc-950 transition whitespace-nowrap shrink-0"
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
