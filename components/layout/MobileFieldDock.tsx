"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGovernor } from "@/context/GovernorContext";
import { Box, ClipboardCheck, Menu, Receipt, ShieldAlert } from "lucide-react";

const DOCK_TABS = [
  { label: "DPR", href: "/site/dpr", icon: ClipboardCheck },
  { label: "NCR", href: "/quality/ncr", icon: ShieldAlert, showBadge: true },
  { label: "Twin", href: "/site/digital-twin", icon: Box },
  { label: "Bills", href: "/finance/ra-bills", icon: Receipt },
];

export default function MobileFieldDock() {
  const pathname = usePathname() || "/";
  const { snapshot } = useGovernor();
  const holdsCount = snapshot.violations.length;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-zinc-800/90 bg-[#09090B]/98 [transform:translateZ(0)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-14">
        {DOCK_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? "text-zinc-100" : "text-zinc-500 active:text-zinc-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {tab.showBadge && holdsCount > 0 && (
                <span className="absolute top-1.5 right-3 inline-flex min-w-[16px] h-4 items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-semibold text-white">
                  {holdsCount}
                </span>
              )}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("quadillar:toggle-mobile-sidebar"))}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-zinc-500 active:text-zinc-200 transition-colors cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}
