"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";

/**
 * HoldToConfirmButton
 * Tactile press-and-hold guard with async progress handoff for high-stakes
 * site & commercial locks (e.g., BSA Section 63 Merkle seal, crane stop-work).
 */
interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  workingLabel?: string;
  confirmedLabel?: string;
  icon?: React.ReactNode;
  durationMs?: number;
  disabled?: boolean;
  tone?: "danger" | "emerald" | "neutral";
  className?: string;
  onConfirm: () => void | Promise<void>;
}

export function HoldToConfirmButton({
  label,
  holdingLabel = "Keep holding…",
  workingLabel = "Finalizing…",
  confirmedLabel = "Confirmed",
  icon,
  durationMs = 850,
  disabled = false,
  tone = "danger",
  className = "",
  onConfirm,
}: HoldToConfirmButtonProps) {
  const [pct, setPct] = useState(0);
  const [holding, setHolding] = useState(false);
  const [working, setWorking] = useState(false);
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
    if (disabled || working || confirmed) return;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const next = Math.min(1, (now - startRef.current) / durationMs);
      setPct(next);
      if (next >= 1) {
        rafRef.current = null;
        setHolding(false);
        setWorking(true);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(18);
          } catch {}
        }
        Promise.resolve(onConfirm())
          .then(() => {
            setConfirmed(true);
            setTimeout(() => {
              setConfirmed(false);
              setPct(0);
            }, 1400);
          })
          .catch(() => {
            setPct(0);
          })
          .finally(() => {
            setWorking(false);
          });
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const fillColor =
    tone === "danger"
      ? "bg-rose-500/35"
      : tone === "emerald"
      ? "bg-emerald-400/35"
      : "bg-white/20";

  return (
    <button
      type="button"
      disabled={disabled || working}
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
      className={`relative overflow-hidden select-none rounded-xl border px-4 py-2 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 ${fillColor} transition-[width] duration-75`}
        style={{ width: `${Math.round((working || confirmed ? 1 : pct) * 100)}%` }}
      />
      <span className="relative inline-flex items-center justify-center gap-1.5">
        {working ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{workingLabel}</span>
          </>
        ) : confirmed ? (
          <>
            <Check className="h-3.5 w-3.5" />
            <span>{confirmedLabel}</span>
          </>
        ) : (
          <>
            {icon}
            <span>{holding ? holdingLabel : label}</span>
          </>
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
 * 2D-aware spring-gliding pill indicator for segmented rows and responsive grids.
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
  tabClassName?: string;
  activeTextClassName?: string;
  inactiveTextClassName?: string;
}

export function SlidingPillTabs<T extends string>({
  items,
  value,
  onChange,
  className = "inline-flex items-center rounded-full p-1",
  pillClassName = "rounded-full bg-white shadow-sm",
  tabClassName = "rounded-full px-3.5 py-1.5 text-xs font-medium",
  activeTextClassName = "text-zinc-950 font-semibold",
  inactiveTextClassName = "opacity-75 hover:opacity-100",
}: SlidingPillTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });

  const measure = useCallback(() => {
    const activeEl = btnRefs.current[value];
    if (!activeEl) return;
    setPill({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      ready: true,
    });
  }, [value]);

  useEffect(() => {
    measure();
    const raf = requestAnimationFrame(measure);
    const el = containerRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
    <div ref={containerRef} role="tablist" className={`relative ${className}`}>
      {pill.ready && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-0 top-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${pillClassName}`}
          style={{
            transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
            width: `${pill.width}px`,
            height: `${pill.height}px`,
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
            className={`relative z-10 transition-colors duration-200 cursor-pointer ${tabClassName} ${
              active ? activeTextClassName : inactiveTextClassName
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
