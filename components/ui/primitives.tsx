"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X } from "lucide-react";

export type Tone = "neutral" | "good" | "warn" | "danger";

const DOT_TONES: Record<Tone, string> = {
  neutral: "bg-zinc-500",
  good: "bg-emerald-400",
  warn: "bg-amber-400",
  danger: "bg-red-400",
};

const TEXT_TONES: Record<Tone, string> = {
  neutral: "text-zinc-400",
  good: "text-emerald-300",
  warn: "text-amber-300",
  danger: "text-red-300",
};

export const FIELD_REGISTER_TABS = [
  { label: "NCR Holds", href: "/quality/ncr" },
  { label: "Pour Cards", href: "/quality/pour-cards" },
  { label: "Permit to Work", href: "/safety/ptw" },
  { label: "Weighbridge", href: "/site/gate-inward" },
  { label: "NDT Testing", href: "/site/ndt" },
] as const;

export const inputClass =
  "w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition";

export const labelClass = "block text-xs font-medium text-zinc-400 mb-1.5";

export function StatusDot({
  label,
  tone = "neutral",
  mono = false,
}: {
  label: string;
  tone?: Tone;
  mono?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${TEXT_TONES[tone]} ${
        mono ? "font-mono" : "font-medium"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_TONES[tone]}`} />
      <span>{label}</span>
    </span>
  );
}

export function PageShell({
  title,
  subtitle,
  status,
  action,
  showFieldTabs = false,
  children,
}: {
  title: string;
  subtitle?: string;
  status?: React.ReactNode;
  action?: React.ReactNode;
  showFieldTabs?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {showFieldTabs && (
        <nav
          aria-label="Field Registers"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-zinc-800/80 pb-3"
        >
          {FIELD_REGISTER_TABS.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs transition ${
                  active
                    ? "bg-zinc-800 text-zinc-100 font-medium"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
              {title}
            </h1>
            {status}
          </div>
          {subtitle && <p className="text-xs sm:text-sm text-zinc-400 truncate">{subtitle}</p>}
        </div>
        {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
      </div>

      {children}
    </div>
  );
}

export interface StatItem {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}

export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-zinc-800/80 bg-[#0D0D10] divide-y lg:divide-y-0 lg:divide-x divide-zinc-800/80 overflow-hidden">
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3.5 space-y-1">
          <div className="text-xs text-zinc-500">{item.label}</div>
          <div
            className={`font-mono text-lg sm:text-xl font-semibold tabular-nums ${
              item.tone && item.tone !== "neutral" ? TEXT_TONES[item.tone] : "text-zinc-100"
            }`}
          >
            {item.value}
          </div>
          {item.hint && <div className="text-[11px] text-zinc-500 truncate">{item.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function SplitRegister({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Filter records…",
  filterBar,
  list,
  detail,
  emptyState,
  count,
}: {
  searchValue?: string;
  onSearchChange?: (v: string) => void;
  searchPlaceholder?: string;
  filterBar?: React.ReactNode;
  list: React.ReactNode;
  detail: React.ReactNode;
  emptyState: React.ReactNode;
  count: number;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-zinc-800/80 bg-[#0D0D10] overflow-hidden min-h-[460px]">
      <div className="lg:col-span-5 flex flex-col border-b lg:border-b-0 lg:border-r border-zinc-800/80">
        {(onSearchChange || filterBar) && (
          <div className="p-3 border-b border-zinc-800/80 space-y-2.5 bg-zinc-950/60">
            {onSearchChange && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={searchValue || ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-zinc-800 bg-[#09090B] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
                />
              </div>
            )}
            {filterBar}
          </div>
        )}

        <div className="flex-1 overflow-y-auto max-h-[540px] divide-y divide-zinc-800/70">
          {count > 0 ? list : <div className="p-8 text-center">{emptyState}</div>}
        </div>
      </div>

      <div className="lg:col-span-7 p-5 sm:p-6 bg-[#09090B]/40 flex flex-col justify-between">
        {detail}
      </div>
    </div>
  );
}

export function SlideOverForm({
  open,
  onClose,
  title,
  subtitle,
  onSubmit,
  submitLabel = "Save record",
  submitting = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  onSubmit: (e: React.FormEvent) => void;
  submitLabel?: string;
  submitting?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex justify-end bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-[#09090B] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-800/80">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
            {subtitle && <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-zinc-800/80 bg-zinc-950/90">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-50 px-4 py-2 text-xs font-semibold text-zinc-950 transition cursor-pointer"
          >
            {submitting ? "Saving…" : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ToastNotice({
  message,
  tone = "neutral",
  onDismiss,
}: {
  message: string | null;
  tone?: Tone;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(t);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div className="fixed bottom-18 lg:bottom-5 left-1/2 -translate-x-1/2 z-[65] max-w-[92vw]">
      <div className="flex items-center gap-2.5 rounded-full border border-zinc-800 bg-zinc-950/95 px-4 py-2 shadow-xl backdrop-blur-md">
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_TONES[tone]}`} />
        <span className="text-xs text-zinc-200 truncate">{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 border-b border-zinc-800/60 last:border-b-0">
      <span className="text-xs text-zinc-500 shrink-0">{label}</span>
      <span className={`text-xs text-zinc-200 text-right break-all ${mono ? "font-mono tabular-nums" : ""}`}>
        {value}
      </span>
    </div>
  );
}
