"use client";

import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { useActiveRole } from "@/context/RoleContext";
import { canAccessRoute } from "@/lib/rbac/pilotRoles";
import { 
  Compass,
  Layers,
  FileText,
  Users,
  Truck,
  Wrench,
  HardHat,
  FlaskConical,
  Thermometer,
  ShieldAlert,
  Clock,
  Calendar,
  Award,
  Calculator,
  Scale,
  FileDiff,
  PackageCheck,
  Landmark,
  TrendingUp,
  Receipt,
  ClipboardCheck,
  FileSpreadsheet,
  Fingerprint,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Camera,
  Activity,
  Scissors,
  Box, SlidersHorizontal, X } from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: any;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAVIGATION_SECTIONS: NavSection[] = [
  {
    title: "1. Executive & Spatial CDE",
    items: [
      { label: "Master Command Center", href: "/", icon: Activity },
      { label: "Executive War Room", href: "/executive/war-room", icon: ShieldAlert },
      { label: "3D BIM Digital Twin", href: "/site/digital-twin", icon: Box },
      { label: "Site GIS & Crane Radar", href: "/site/gis", icon: Compass },
      { label: "360° Reality Tour", href: "/site/360-tour", icon: Camera },
    ],
  },
  {
    title: "2. Field Telemetry & Labor",
    items: [
      { label: "Field Voice Intake", href: "/voice", icon: Activity },
      { label: "Daily Progress Report (DPR)", href: "/site/dpr", icon: FileText },
      { label: "Gate Inward & Weighbridge", href: "/site/gate-inward", icon: Truck },
      { label: "Plant & Machinery (P&M)", href: "/operations/plant-machinery", icon: Wrench },
      { label: "Biometric Labor Muster", href: "/site/labor", icon: Users },
      { label: "Permit to Work (PTW)", href: "/safety/ptw", icon: HardHat },
      { label: "Hindrance Register & EOT", href: "/commercial/hindrance-eot", icon: Clock },
      { label: "Master Schedule (CPM)", href: "/schedule/gantt", icon: Calendar },
      { label: "EVM S-Curve Cashflow", href: "/executive/evm-scurve", icon: TrendingUp },
      { label: "Governed Milestones", href: "/milestones", icon: Award },
    ],
  },
  {
    title: "3. Structural Quality & Materials",
    items: [
      { label: "Pour Cards & IS 516 Cubes", href: "/quality/pour-cards", icon: FlaskConical },
      { label: "Rebar BBS & Billet Nesting", href: "/engineering/bbs", icon: Scissors },
      { label: "Geotechnical & Pile Load", href: "/engineering/geotechnical", icon: Activity },
      { label: "Concrete Maturity & Stripping", href: "/engineering/concrete-maturity", icon: Thermometer },
      { label: "NCR Quality Debit Liens", href: "/quality/ncr", icon: ShieldAlert },
      { label: "Material Recon (Cl. 42)", href: "/materials/reconciliation", icon: PackageCheck },
    ],
  },
  {
    title: "4. Commercial & Legal Handover",
    items: [
      { label: "Measurement Book (e-MB)", href: "/finance/measurement-book", icon: Calculator },
      { label: "Running Account (RA) Bills", href: "/finance/ra-bills", icon: Receipt },
      { label: "Retainage Waterfall Ledger", href: "/finance/payment-applications", icon: Landmark },
      { label: "Contract Variations (VO)", href: "/contracts/variations", icon: FileDiff },
      { label: "Claims & Dispute Board (DAB)", href: "/contracts/claims-disputes", icon: Scale },
      { label: "RERA QPR Form 1 & 2", href: "/compliance/rera", icon: FileSpreadsheet },
      { label: "TOC & Snag Clearance", href: "/handover/punch-list", icon: ClipboardCheck },
      { label: "BSA Section 63 Audit Vault", href: "/closeout/audit-vault", icon: Fingerprint },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onToggle = () => setMobileOpen((v) => !v);
    const onClose = () => setMobileOpen(false);
    window.addEventListener("quadillar:toggle-mobile-sidebar", onToggle);
    window.addEventListener("quadillar:close-mobile-sidebar", onClose);
    return () => {
      window.removeEventListener("quadillar:toggle-mobile-sidebar", onToggle);
      window.removeEventListener("quadillar:close-mobile-sidebar", onClose);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  const { isExpanded, toggleSidebar } = useSidebar();
  const { roleId, rolePolicy } = useActiveRole();
  const visibleSections = NAVIGATION_SECTIONS.map((sec) => ({
    ...sec,
    items: sec.items.filter((item) => canAccessRoute(roleId, item.href)),
  })).filter((sec) => sec.items.length > 0);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <>
      {/* MOBILE SLIDE-OVER DRAWER (< lg only) */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[84vw] flex-col bg-zinc-950 border-r border-zinc-800 shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-zinc-800">
              <div>
                <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 group"><QuadillarLogo size={23} mode="mark" className="text-white" strokeWidth={2.5} /></div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">QUADILLAR OS</div>
                <div className="text-sm font-bold text-emerald-400">LiveView.OS Core</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close Menu"
                className="p-2 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
              {visibleSections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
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
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs transition ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/30"
                            : "text-zinc-300 hover:bg-zinc-900"
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-emerald-400" : "text-zinc-500"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
            {rolePolicy.canManageSettings && (
<div className="p-3 border-t border-zinc-800 bg-zinc-950">
              <Link
                href="/settings"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-mono font-semibold text-zinc-200 hover:bg-zinc-900"
              >
                <SlidersHorizontal className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>System Settings & Limits</span>
              </Link>
            </div>
)}
          </aside>
        </div>
      )}

      <aside
      className={`hidden lg:flex sticky top-0 h-screen shrink-0 border-r border-zinc-800 bg-zinc-950 flex flex-col select-none font-mono text-xs transition-all duration-300 ease-in-out z-30 ${
        isExpanded ? "w-72" : "w-16"
      }`}
    >
      {/* BRAND & WITHDRAWAL HEADER */}
      <div
        className={`h-14 border-b border-zinc-800 flex items-center shrink-0 bg-zinc-950 px-3 ${
          isExpanded ? "justify-between" : "justify-center"
        }`}
      >
        {isExpanded ? (
          <>
            <div className="flex items-center gap-2 overflow-hidden pl-1">
              <div>
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">QUADILLAR OS</div>
                <div className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5 mt-0.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="truncate">LiveView.OS Core</span>
                </div>
              </div>
            </div>

            
          </>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleSidebar();
            }}
            className="p-2 rounded-lg border border-zinc-800 bg-zinc-900 text-cyan-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Draw Sidebar"
            aria-label="Draw Sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* NAVIGATION SECTIONS */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3.5 scrollbar-thin scrollbar-thumb-zinc-800 overflow-x-hidden">
        {visibleSections.map((sec) => {
          const isCollapsed = collapsedSections[sec.title];

          return (
            <div key={sec.title} className="space-y-1">
              {isExpanded ? (
                <button
                  type="button"
                  onClick={() => toggleSection(sec.title)}
                  className="w-full flex items-center justify-between text-[10px] uppercase font-bold text-zinc-500 hover:text-zinc-300 py-1 px-2 tracking-wider cursor-pointer"
                >
                  <span className="truncate">{sec.title}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform shrink-0 ${isCollapsed ? "-rotate-90" : ""}`}
                  />
                </button>
              ) : (
                <div className="h-px bg-zinc-850 my-2 mx-1" />
              )}

              {(!isCollapsed || !isExpanded) && (
                <div className="space-y-0.5">
                  {sec.items.map((item) => {
                    const isActive = pathname === item.href;
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={item.label}
                        className={`flex items-center rounded-xl transition ${
                          isExpanded ? "gap-2.5 px-3 py-2" : "justify-center p-2.5"
                        } ${
                          isActive
                            ? "bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/30"
                            : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${isActive ? "text-emerald-400" : "text-zinc-500"}`}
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
      </div>
{/* SYSTEM GOVERNANCE & SETTINGS LINK */}
      {rolePolicy.canManageSettings && (
<div className="p-3 border-t border-zinc-800 bg-zinc-950/80">
        <a
          href="/settings"
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-mono font-medium text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition group"
        >
          <SlidersHorizontal className="w-4 h-4 text-cyan-400 group-hover:rotate-45 transition-transform duration-200" />
          <span>System Settings &amp; Limits</span>
        </a>
      </div>
)}
    
    </aside>
    </>
  );
}

export default Sidebar;
