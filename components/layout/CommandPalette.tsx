"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useGovernor } from "@/context/GovernorContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { Search } from "lucide-react";

interface PaletteItem {
  id: string;
  label: string;
  group: string;
  keywords: string;
  href?: string;
  action?: () => void;
}

export function CommandPalette({ initialOpen = false }: { initialOpen?: boolean }) {
  const router = useRouter();
  const { setMode, patchInput } = useGovernor();
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sandbox = isSandboxMode();

  const items: PaletteItem[] = useMemo(() => {
    const base: PaletteItem[] = [
      { id: "nav-home", label: "Command Center", group: "Overview", keywords: "home dashboard overview", href: "/" },
      { id: "nav-war", label: "Executive War Room", group: "Overview", keywords: "executive war room summary", href: "/executive/war-room" },
      { id: "nav-console", label: "Engineering Console", group: "Overview", keywords: "console bim aps aws ifc", href: "/console" },
      { id: "nav-ncr", label: "NCR Quality Holds", group: "Field Registers", keywords: "ncr defect snag hold lien", href: "/quality/ncr" },
      { id: "nav-pour", label: "Pour Cards & IS 516 Cubes", group: "Field Registers", keywords: "pour card concrete cube slump is516", href: "/quality/pour-cards" },
      { id: "nav-ptw", label: "Permit to Work (PTW)", group: "Field Registers", keywords: "ptw safety permit crane height", href: "/safety/ptw" },
      { id: "nav-gate", label: "Gate Inward & Weighbridge", group: "Field Registers", keywords: "gate truck cement weighbridge challan", href: "/site/gate-inward" },
      { id: "nav-ndt", label: "NDT Testing (IS 13311 & SonReb)", group: "Field Registers", keywords: "ndt upv rebound hammer sonreb core", href: "/site/ndt" },
      { id: "nav-dpr", label: "Daily Progress Report (DPR)", group: "Field Registers", keywords: "dpr capture photo sha256 offline camera", href: "/site/dpr" },
      { id: "nav-voice", label: "Field Voice Intake", group: "Field Registers", keywords: "voice hindi hinglish audio mic log", href: "/voice" },
      { id: "nav-emb", label: "Measurement Book (e-MB)", group: "Commercial", keywords: "measurement book emb boq is1200 export", href: "/finance/measurement-book" },
      { id: "nav-ra", label: "RA Bills & Escrow Gates", group: "Commercial", keywords: "ra bill escrow payment gst tds rtgs", href: "/finance/ra-bills" },
      { id: "nav-pay", label: "Payment Applications Ledger", group: "Commercial", keywords: "payment retainage waterfall ledger", href: "/finance/payment-applications" },
      { id: "nav-recon", label: "Material Reconciliation (Clause 42)", group: "Commercial", keywords: "material reconciliation clause 42 penalty", href: "/materials/reconciliation" },
      { id: "nav-eot", label: "Hindrance Register & EoT", group: "Commercial", keywords: "hindrance eot extension time delay", href: "/commercial/hindrance-eot" },
      { id: "nav-twin", label: "3D BIM Digital Twin", group: "Engineering", keywords: "3d bim revit model spatial twin", href: "/site/digital-twin" },
      { id: "nav-gantt", label: "Master Schedule (CPM Gantt)", group: "Engineering", keywords: "gantt schedule cpm critical path", href: "/schedule/gantt" },
      { id: "nav-bbs", label: "Rebar BBS & Nesting", group: "Engineering", keywords: "rebar bbs steel bar bending", href: "/engineering/bbs" },
      { id: "nav-mat", label: "Concrete Maturity & Thermal", group: "Engineering", keywords: "concrete maturity thermal probe is456", href: "/engineering/concrete-maturity" },
      { id: "nav-scan", label: "LiDAR Scan vs BIM", group: "Engineering", keywords: "lidar deviation heatmap tolerance", href: "/quality/scan-vs-bim" },
      { id: "nav-360", label: "360° Reality Tour", group: "Engineering", keywords: "360 tour walkthrough camera", href: "/site/360-tour" },
      { id: "nav-qr", label: "Zone QR Anchor Stickers", group: "Engineering", keywords: "qr print sticker anchor", href: "/site/qr-anchors" },
      { id: "nav-wind", label: "Wind & Crane Stability (IS 875)", group: "Engineering", keywords: "wind crane overturning stability", href: "/site/wind-stability" },
      { id: "nav-evm", label: "EVM S-Curve (SPI / CPI)", group: "Engineering", keywords: "evm spi cpi eac cashflow", href: "/executive/evm-scurve" },
      { id: "nav-vault", label: "BSA Section 63 Audit Vault", group: "Governance", keywords: "audit vault inbox bsa sha256", href: "/closeout/audit-vault" },
      { id: "nav-cert", label: "BSA Section 63(4) Certificate (A4 PDF)", group: "Governance", keywords: "bsa 63 certificate legal pdf print", href: "/closeout/bsa-certificate" },
      { id: "nav-settings", label: "Settings & Quadmax Controls", group: "Governance", keywords: "settings notification sms whatsapp quadmax", href: "/settings" },
      { id: "nav-manual", label: "Standard Operating Manual", group: "Governance", keywords: "manual guide help docs", href: "/manual" },
      { id: "nav-changelog", label: "Release Changelog", group: "Governance", keywords: "changelog release notes version", href: "/changelog" },
    ];

    if (sandbox) {
      base.push(
        { id: "act-stress", label: "Sandbox: Simulate Governor Fault Hold", group: "Sandbox Sim", keywords: "simulate governor stress fault", action: () => setMode("stress-test") },
        { id: "act-pass", label: "Sandbox: Restore Compliant State", group: "Sandbox Sim", keywords: "compliant green pass release", action: () => setMode("compliant") },
        { id: "act-wind", label: "Sandbox: Trigger 18.5 m/s Wind Gust", group: "Sandbox Sim", keywords: "wind gust crane ptw is875", action: () => patchInput({ windSpeedMs: 18.5 }) }
      );
    }

    return base;
  }, [patchInput, sandbox, setMode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        i.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenEvt = () => setOpen(true);

    window.addEventListener("keydown", onKey);
    window.addEventListener("quadillar:open-palette", onOpenEvt);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("quadillar:open-palette", onOpenEvt);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const execute = (item: PaletteItem) => {
    setOpen(false);
    if (item.action) item.action();
    if (item.href) router.push(item.href);
  };

  if (!open) return null;

  return (
    <div
      className="print:hidden fixed inset-0 z-[75] flex items-start justify-center bg-black/70 backdrop-blur-xs p-4 pt-[12vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-[#09090B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-800/80 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-500 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && filtered[selectedIdx]) {
                e.preventDefault();
                execute(filtered[selectedIdx]);
              }
            }}
            placeholder="Jump to workspace, register, certificate, or settings…"
            className="flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">No matching modules or commands.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => execute(item)}
                className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                  idx === selectedIdx ? "bg-zinc-800 text-zinc-100" : "text-zinc-300 hover:bg-zinc-900"
                }`}
              >
                <span className="font-medium truncate">{item.label}</span>
                <span className="shrink-0 text-[11px] text-zinc-500">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
