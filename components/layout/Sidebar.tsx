"use client";

import React, { useEffect, useState } from "react";
import { PLATFORM_VERSION } from "@/lib/v2/platformManifest";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { useSidebar } from "@/context/SidebarContext";
import { useActiveRole } from "@/context/RoleContext";
import { canAccessRoute } from "@/lib/rbac/pilotRoles";
import {
  Activity,
  Award,
  BookOpen,
  Box,
  Calculator,
  Calendar,
  Camera,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Compass,
  FileDiff,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FlaskConical,
  HardHat,
  Landmark,
  Mic,
  PackageCheck,
  Receipt,
  Scale,
  Scissors,
  ShieldAlert,
  SlidersHorizontal,
  Thermometer,
  Truck,
  Users,
  Waves,
  Wrench,
  X,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: NavItem[];
}

const NAVIGATION_SECTIONS: NavSection[] = [
  {
    id: "overview",
    title: "Overview",
    defaultOpen: true,
    items: [
      { label: "Command Center", href: "/", icon: Activity },
      { label: "War Room", href: "/executive/war-room", icon: ShieldAlert },
      { label: "Milestones", href: "/milestones", icon: Award },
    ],
  },
  {
    id: "field",
    title: "Field Registers",
    defaultOpen: true,
    items: [
      { label: "NCR Holds", href: "/quality/ncr", icon: ShieldAlert },
      { label: "Pour Cards", href: "/quality/pour-cards", icon: FlaskConical },
      { label: "Permit to Work", href: "/safety/ptw", icon: HardHat },
      { label: "Gate Weighbridge", href: "/site/gate-inward", icon: Truck },
      { label: "NDT Testing", href: "/site/ndt", icon: Waves },
      { label: "Daily Progress", href: "/site/dpr", icon: FileText },
      { label: "Voice Intake", href: "/voice", icon: Mic },
    ],
  },
  {
    id: "commercial",
    title: "Commercial",
    defaultOpen: true,
    items: [
      { label: "Measurement Book", href: "/finance/measurement-book", icon: Calculator },
      { label: "RA Bills", href: "/finance/ra-bills", icon: Receipt },
      { label: "Payment Ledger", href: "/finance/payment-applications", icon: Landmark },
      { label: "Material Recon", href: "/materials/reconciliation", icon: PackageCheck },
      { label: "Hindrance & EoT", href: "/commercial/hindrance-eot", icon: Clock },
      { label: "Variations", href: "/contracts/variations", icon: FileDiff },
      { label: "Claims & DAB", href: "/contracts/claims-disputes", icon: Scale },
    ],
  },
  {
    id: "engineering",
    title: "Engineering & Twin",
    defaultOpen: false,
    items: [
      { label: "3D Digital Twin", href: "/site/digital-twin", icon: Box },
      { label: "Master Schedule", href: "/schedule/gantt", icon: Calendar },
      { label: "Rebar BBS", href: "/engineering/bbs", icon: Scissors },
      { label: "Concrete Maturity", href: "/engineering/concrete-maturity", icon: Thermometer },
      { label: "Geotechnical", href: "/engineering/geotechnical", icon: Activity },
      { label: "Site GIS", href: "/site/gis", icon: Compass },
      { label: "360° Tour", href: "/site/360-tour", icon: Camera },
      { label: "Plant & Machinery", href: "/operations/plant-machinery", icon: Wrench },
      { label: "Labor Muster", href: "/site/labor", icon: Users },
    ],
  },
  {
    id: "governance",
    title: "Governance",
    defaultOpen: false,
    items: [
      { label: "BSA-63 Audit Vault", href: "/closeout/audit-vault", icon: Fingerprint },
      { label: "RERA Compliance", href: "/compliance/rera", icon: FileSpreadsheet },
      { label: "Handover Snags", href: "/handover/punch-list", icon: ClipboardCheck },
      { label: "Operating Manual", href: "/manual", icon: BookOpen },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname() || "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isExpanded } = useSidebar();
  const { roleId, rolePolicy } = useActiveRole();

  const visibleSections = NAVIGATION_SECTIONS.map((sec) => ({
    ...sec,
    items: sec.items.filter((item) => canAccessRoute(roleId, item.href)),
  })).filter((sec) => sec.items.length > 0);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const sec of NAVIGATION_SECTIONS) {
      init[sec.id] = Boolean(sec.defaultOpen);
    }
    return init;
  });

  useEffect(() => {
    const activeSec = NAVIGATION_SECTIONS.find((sec) =>
      sec.items.some((item) => item.href === pathname)
    );
    if (activeSec) {
      setOpenSections((prev) => (prev[activeSec.id] ? prev : { ...prev, [activeSec.id]: true }));
    }
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onToggle = () => setMobileOpen((v) => !v);
    window.addEventListener("quadillar:toggle-mobile-sidebar", onToggle);
    return () => {
      window.removeEventListener("quadillar:toggle-mobile-sidebar", onToggle);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <>
      {/* Mobile Slide-Over Drawer (< lg) */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-[#09090B] border-r border-zinc-800/80 shadow-2xl">
            <div className="flex h-13 items-center justify-between px-4 border-b border-zinc-800/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 shrink-0">
                  <QuadillarLogo size={18} mode="mark" className="text-zinc-100" strokeWidth={2.4} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 truncate">Quadillar LiveView</div>
                  <div className="text-[10px] font-mono text-zinc-500">v{PLATFORM_VERSION}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
              {visibleSections.map((section) => (
                <div key={section.id} className="space-y-0.5">
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-500">
                    {section.title}
                  </div>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition ${
                          isActive
                            ? "bg-zinc-800/90 text-zinc-100 font-medium"
                            : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-100" : "text-zinc-500"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>

            {rolePolicy.canManageSettings && (
              <div className="p-3 border-t border-zinc-800/80">
                <Link
                  href="/settings"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 transition"
                >
                  <SlidersHorizontal className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Settings</span>
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Desktop Left Rail (lg+) */}
      <aside
        className={`hidden lg:flex sticky top-0 h-screen shrink-0 border-r border-zinc-800/80 bg-[#09090B] flex-col select-none transition-[width] duration-200 ease-out z-20 ${
          isExpanded ? "w-60" : "w-14"
        }`}
      >
        <div
          className={`h-13 border-b border-zinc-800/80 flex items-center shrink-0 px-3 ${
            isExpanded ? "gap-2.5" : "justify-center"
          }`}
        >
          <Link
            href="/"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 shrink-0"
            title="Quadillar LiveView"
          >
            <QuadillarLogo size={18} mode="mark" className="text-zinc-100" strokeWidth={2.4} />
          </Link>
          {isExpanded && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold tracking-tight text-zinc-100 truncate">
                Quadillar LiveView
              </div>
              <div className="text-[10px] font-mono text-zinc-500">v{PLATFORM_VERSION}</div>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3 space-y-3 no-scrollbar">
          {visibleSections.map((sec) => {
            const isOpen = openSections[sec.id] ?? true;

            return (
              <div key={sec.id} className="space-y-0.5">
                {isExpanded ? (
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    className="w-full flex items-center justify-between px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-300 transition cursor-pointer"
                  >
                    <span className="truncate">{sec.title}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? "" : "-rotate-90"}`}
                    />
                  </button>
                ) : (
                  <div className="h-px bg-zinc-800/70 my-2 mx-1.5" />
                )}

                {(isOpen || !isExpanded) && (
                  <div className="space-y-0.5">
                    {sec.items.map((item) => {
                      const isActive = pathname === item.href;
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={item.label}
                          className={`flex items-center rounded-lg text-xs transition ${
                            isExpanded ? "gap-2.5 px-2.5 py-1.5" : "justify-center h-9 w-9 mx-auto"
                          } ${
                            isActive
                              ? "bg-zinc-800/90 text-zinc-100 font-medium"
                              : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-100" : "text-zinc-500"}`}
                          />
                          {isExpanded && <span className="truncate">{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {rolePolicy.canManageSettings && (
          <div className="p-2 border-t border-zinc-800/80">
            <Link
              href="/settings"
              title="Settings"
              className={`flex items-center rounded-lg text-xs transition ${
                isExpanded ? "gap-2.5 px-2.5 py-2" : "justify-center h-9 w-9 mx-auto"
              } ${
                pathname === "/settings"
                  ? "bg-zinc-800/90 text-zinc-100 font-medium"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              {isExpanded && <span className="truncate">Settings</span>}
            </Link>
          </div>
        )}
      </aside>
    </>
  );
}

export default Sidebar;
