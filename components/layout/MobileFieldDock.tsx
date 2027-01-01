"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGovernor } from "@/context/GovernorContext";
import { useActiveRole } from "@/context/RoleContext";
import {
  Activity,
  Award,
  Box,
  Calculator,
  ClipboardCheck,
  FileDiff,
  Fingerprint,
  FlaskConical,
  Menu,
  Mic,
  PackageCheck,
  Receipt,
  ScanLine,
  ShieldAlert,
} from "lucide-react";

interface DockTab {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  showBadge?: boolean;
}

const ROLE_DOCK_TABS: Record<string, DockTab[]> = {
  PMC_LEAD: [
    { label: "Console", href: "/console", icon: Activity },
    { label: "War Room", href: "/executive/war-room", icon: ShieldAlert, showBadge: true },
    { label: "Twin", href: "/site/digital-twin", icon: Box },
    { label: "Bills", href: "/finance/ra-bills", icon: Receipt },
  ],
  PRINCIPAL_ARCHITECT: [
    { label: "Twin", href: "/site/digital-twin", icon: Box },
    { label: "Scan-BIM", href: "/quality/scan-vs-bim", icon: ScanLine },
    { label: "NCR", href: "/quality/ncr", icon: ShieldAlert, showBadge: true },
    { label: "Variations", href: "/contracts/variations", icon: FileDiff },
  ],
  SITE_ENGINEER: [
    { label: "DPR", href: "/site/dpr", icon: ClipboardCheck },
    { label: "NCR", href: "/quality/ncr", icon: ShieldAlert, showBadge: true },
    { label: "Voice", href: "/voice", icon: Mic },
    { label: "Twin", href: "/site/digital-twin", icon: Box },
  ],
  QA_QC_ENGINEER: [
    { label: "NCR", href: "/quality/ncr", icon: ShieldAlert, showBadge: true },
    { label: "Scan-BIM", href: "/quality/scan-vs-bim", icon: ScanLine },
    { label: "Pours", href: "/quality/pour-cards", icon: FlaskConical },
    { label: "Vault", href: "/closeout/audit-vault", icon: Fingerprint },
  ],
  QS_BILLING: [
    { label: "e-MB", href: "/finance/measurement-book", icon: Calculator },
    { label: "Bills", href: "/finance/ra-bills", icon: Receipt },
    { label: "Recon", href: "/materials/reconciliation", icon: PackageCheck },
    { label: "Claims", href: "/contracts/variations", icon: FileDiff },
  ],
  CLIENT_EXECUTIVE: [
    { label: "Console", href: "/console", icon: Activity },
    { label: "Twin", href: "/site/digital-twin", icon: Box },
    { label: "Milestones", href: "/milestones", icon: Award },
    { label: "Vault", href: "/closeout/audit-vault", icon: Fingerprint },
  ],
};

export default function MobileFieldDock() {
  const pathname = usePathname() || "/";
  const { snapshot } = useGovernor();
  const { roleId } = useActiveRole();
  const holdsCount = snapshot.violations.length;
  const tabs = ROLE_DOCK_TABS[String(roleId || "PMC_LEAD")] || ROLE_DOCK_TABS.PMC_LEAD;

  return (
    <nav
      aria-label="Mobile Navigation"
      data-role-dock={String(roleId || "PMC_LEAD")}
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-zinc-800/90 bg-[#09090B]/98 [transform:translateZ(0)] pb-[env(safe-area-inset-bottom)] px-1.5"
    >
      <div className="grid grid-cols-5 gap-1.5 py-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                active
                  ? "bg-zinc-800/90 text-zinc-100"
                  : "text-zinc-400 active:bg-zinc-900 active:text-zinc-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full px-0.5">{tab.label}</span>
              {tab.showBadge && holdsCount > 0 && (
                <span className="absolute top-1 right-2 inline-flex min-w-[16px] h-4 items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-semibold text-white">
                  {holdsCount}
                </span>
              )}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("quadillar:toggle-mobile-sidebar"))}
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium text-zinc-400 active:bg-zinc-900 active:text-zinc-100 transition-colors cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4 shrink-0" />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}
