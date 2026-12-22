"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";

/**
 * HoldToConfirmButton
 * Tactile press-and-hold guard for high-stakes site & commercial locks
 * (e.g., IS 875 crane stop-work, pour hold, SHA-256 vault seal).
 */
interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  confirmedLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  tone?: "danger" | "emerald" | "neutral";
  className?: string;
  onConfirm: () => void | Promise<void>;
}

export function HoldToConfirmButton({
  label,
  holdingLabel = "Keep holding…",
  confirmedLabel = "Confirmed",
  durationMs = 850,
  disabled = false,
  tone = "danger",
  className = "",
  onConfirm,
}: HoldToConfirmButtonProps) {
  const [pct, setPct] = useState(0);
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setPct(0);
  }, []);

  useEffect(() => () => cancelHold(), [cancelHold]);

  const startHold = () => {
    if (disabled || confirmed) return;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const next = Math.min(1, (now - startRef.current) / durationMs);
      setPct(next);
      if (next >= 1) {
        rafRef.current = null;
        setHolding(false);
        setConfirmed(true);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(18);
          } catch {}
        }
        Promise.resolve(onConfirm()).finally(() => {
          setTimeout(() => {
            setConfirmed(false);
            setPct(0);
          }, 1400);
        });
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const fillColor =
    tone === "danger"
      ? "bg-rose-500/30"
      : tone === "emerald"
      ? "bg-emerald-500/30"
      : "bg-white/20";

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") cancelHold();
      }}
      className={`relative overflow-hidden select-none rounded-xl border px-4 py-2.5 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-45 cursor-pointer ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 ${fillColor} transition-[width] duration-75`}
        style={{ width: `${Math.round((confirmed ? 1 : pct) * 100)}%` }}
      />
      <span className="relative inline-flex items-center justify-center gap-2">
        {confirmed ? (
          <>
            <Check className="h-3.5 w-3.5" />
            {confirmedLabel}
          </>
        ) : holding ? (
          holdingLabel
        ) : (
          label
        )}
      </span>
    </button>
  );
}

/**
 * ActionProgressButton
 * Button-to-progress inline morph for exports, verification, and auth submits.
 */
interface ActionProgressButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  status: "idle" | "working" | "done";
  idleLabel: React.ReactNode;
  workingLabel?: string;
  doneLabel?: string;
}

export function ActionProgressButton({
  status,
  idleLabel,
  workingLabel = "Processing…",
  doneLabel = "Completed",
  className = "",
  disabled,
  ...rest
}: ActionProgressButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || status === "working"}
      className={`relative inline-flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] ${className}`}
    >
      {status === "working" ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{workingLabel}</span>
        </>
      ) : status === "done" ? (
        <>
          <Check className="h-4 w-4" />
          <span>{doneLabel}</span>
        </>
      ) : (
        idleLabel
      )}
    </button>
  );
}

/**
 * SlidingPillTabs
 * Spring-gliding pill indicator for segmented workspace & showcase tabs.
 */
interface SlidingTabItem<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface SlidingPillTabsProps<T extends string> {
  items: Array<SlidingTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  pillClassName?: string;
}

export function SlidingPillTabs<T extends string>({
  items,
  value,
  onChange,
  className = "",
  pillClassName = "bg-white text-zinc-950 shadow-sm",
}: SlidingPillTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeEl = btnRefs.current[value];
    if (!activeEl) return;
    setPill({ left: activeEl.offsetLeft, width: activeEl.offsetWidth, ready: true });
  }, [value]);

  useEffect(() => {
    measure();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center rounded-full p-1 ${className}`}
    >
      {pill.ready && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 bottom-1 rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${pillClassName}`}
          style={{
            transform: `translateX(${pill.left - 4}px)`,
            width: `${pill.width}px`,
          }}
        />
      )}
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              btnRefs.current[item.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={`relative z-10 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              active ? "text-zinc-950" : "opacity-75 hover:opacity-100"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
