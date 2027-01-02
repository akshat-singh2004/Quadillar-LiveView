"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isSandboxMode } from "@/lib/sandbox/mode";
import { QUADMAX_OPEN_EVENT, readQuadmaxConfig } from "@/lib/quadmax/hardwarePreflight";
import {
  resolveQuadmaxEntitlement,
  type QuadmaxEntitlementDecision,
} from "@/lib/quadmax/entitlements";
import type { QuadmaxExecutionResult } from "@/lib/quadmax/orchestrator";
import type {
  JarvisMemoryItem,
  QuadmaxSentinelAlert,
} from "@/lib/quadmax/jarvisMemoryStore";

export interface QuadmaxConversationEntry {
  id: string;
  prompt: string;
  result: QuadmaxExecutionResult;
  hitlState?: "PENDING" | "COMMITTED" | "DISMISSED";
  commitMessage?: string;
  commitSha256?: string;
  meta?: {
    tier?: "core" | "autopilot";
    personaLabel?: string;
    agentName?: string;
    serverGrounded?: boolean;
  };
}

export interface QuadmaxScreenContext {
  moduleLabel: string;
  entityId?: string;
  summary?: string;
  signals?: string[];
}

export interface QuadmaxLiveGateStatus {
  writeGateStatus: number | null;
  writeGateCode: string | null;
  defenseScore: number | null;
  blockingInterlockCodes: string[];
  ledgerEntryCount: number;
}

interface QuadmaxDrawerContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  toggleOpen: () => void;
  width: number;
  setWidth: (next: number) => void;
  entitlement: QuadmaxEntitlementDecision;
  entitlementLoaded: boolean;
  liveStatus: QuadmaxLiveGateStatus | null;
  refreshEntitlement: (projectId?: string) => Promise<void>;
  screenContext: QuadmaxScreenContext | null;
  publishScreenContext: (ctx: QuadmaxScreenContext | null) => void;
  entries: QuadmaxConversationEntry[];
  setEntries: React.Dispatch<React.SetStateAction<QuadmaxConversationEntry[]>>;
  clearEntries: () => void;
  sentinelAlerts: QuadmaxSentinelAlert[];
  sentinelAlertCount: number;
  sentinelLocked: boolean;
  sentinelUpgradePitch: string | null;
  refreshSentinel: () => Promise<void>;
  jarvisDirectives: JarvisMemoryItem[];
  jarvisMemoryPersistent: boolean;
  refreshJarvisMemory: () => Promise<void>;
  pinJarvisDirective: (text: string) => Promise<boolean>;
  removeJarvisDirective: (id: string) => Promise<void>;
  pendingPrompt: string | null;
  consumePendingPrompt: () => string | null;
  askQuadmax: (prompt: string) => void;
}

const WIDTH_STORAGE_KEY = "ql_quadmax_drawer_width_v1";
const OPEN_STORAGE_KEY = "ql_quadmax_drawer_open_v1";
const MIN_DRAWER_WIDTH = 340;
const MAX_DRAWER_WIDTH = 560;
const DEFAULT_DRAWER_WIDTH = 408;

function clampWidth(val: number): number {
  return Math.max(MIN_DRAWER_WIDTH, Math.min(MAX_DRAWER_WIDTH, Math.round(val)));
}

const FALLBACK_ENTITLEMENT = resolveQuadmaxEntitlement({
  projectId: null,
  role: null,
  isSandbox: false,
});

const QuadmaxDrawerContext = createContext<QuadmaxDrawerContextValue>({
  open: false,
  setOpen: () => {},
  toggleOpen: () => {},
  width: DEFAULT_DRAWER_WIDTH,
  setWidth: () => {},
  entitlement: FALLBACK_ENTITLEMENT,
  entitlementLoaded: false,
  liveStatus: null,
  refreshEntitlement: async () => {},
  screenContext: null,
  publishScreenContext: () => {},
  entries: [],
  setEntries: () => {},
  clearEntries: () => {},
  sentinelAlerts: [],
  sentinelAlertCount: 0,
  sentinelLocked: false,
  sentinelUpgradePitch: null,
  refreshSentinel: async () => {},
  jarvisDirectives: [],
  jarvisMemoryPersistent: false,
  refreshJarvisMemory: async () => {},
  pinJarvisDirective: async () => false,
  removeJarvisDirective: async () => {},
  pendingPrompt: null,
  consumePendingPrompt: () => null,
  askQuadmax: () => {},
});

export function QuadmaxDrawerProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpenState] = useState(false);
  const [width, setWidthState] = useState(DEFAULT_DRAWER_WIDTH);
  const [entitlement, setEntitlement] = useState<QuadmaxEntitlementDecision>(() =>
    resolveQuadmaxEntitlement({
      projectId: isSandboxMode() ? "QCT-HQ-01" : null,
      role: isSandboxMode() ? "DIRECTOR" : null,
      isSandbox: isSandboxMode(),
    })
  );
  const [entitlementLoaded, setEntitlementLoaded] = useState(false);
  const [liveStatus, setLiveStatus] = useState<QuadmaxLiveGateStatus | null>(null);
  const [screenContext, setScreenContext] = useState<QuadmaxScreenContext | null>(null);
  const [entries, setEntries] = useState<QuadmaxConversationEntry[]>([]);
  const [sentinelAlerts, setSentinelAlerts] = useState<QuadmaxSentinelAlert[]>([]);
  const [sentinelAlertCount, setSentinelAlertCount] = useState(0);
  const [sentinelLocked, setSentinelLocked] = useState(false);
  const [sentinelUpgradePitch, setSentinelUpgradePitch] = useState<string | null>(null);
  const [jarvisDirectives, setJarvisDirectives] = useState<JarvisMemoryItem[]>([]);
  const [jarvisMemoryPersistent, setJarvisMemoryPersistent] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const pendingPromptRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedWidth = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_DRAWER_WIDTH) {
        setWidthState(clampWidth(savedWidth));
      }
      const savedOpen = localStorage.getItem(OPEN_STORAGE_KEY);
      const cfg = readQuadmaxConfig();
      const isPublicLanding = window.location.pathname === "/sandbox";
      if (window.innerWidth >= 1280 && !isPublicLanding && savedOpen === "1" && cfg.alwaysDockedDesktop !== false) {
        setOpenState(true);
      }
    } catch {
      // Ignore storage access failures
    }
  }, []);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(OPEN_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const toggleOpen = useCallback(() => {
    setOpenState((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(OPEN_STORAGE_KEY, next ? "1" : "0");
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }, []);

  const setWidth = useCallback((next: number) => {
    const clamped = clampWidth(next);
    setWidthState(clamped);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const refreshEntitlement = useCallback(async (projectId?: string) => {
    const sandbox = isSandboxMode();
    try {
      const res = await fetch("/api/v2/quadmax-entitlement", {
        method: "GET",
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          entitlement?: QuadmaxEntitlementDecision;
          liveStatus?: QuadmaxLiveGateStatus | null;
        };
        if (json.ok && json.entitlement) {
          setEntitlement(json.entitlement);
          setLiveStatus(json.liveStatus ?? null);
          setEntitlementLoaded(true);
          return;
        }
      }
    } catch {
      // Fallback cleanly to deterministic local resolution
    }

    setEntitlement(
      resolveQuadmaxEntitlement({
        projectId: projectId || (sandbox ? "QCT-HQ-01" : null),
        role: sandbox ? "DIRECTOR" : null,
        isSandbox: sandbox,
      })
    );
    setEntitlementLoaded(true);
  }, []);

  const publishScreenContext = useCallback((ctx: QuadmaxScreenContext | null) => {
    setScreenContext(ctx);
  }, []);

  const clearEntries = useCallback(() => {
    setEntries([]);
  }, []);

  const hasLiveSession = Boolean(liveStatus);

  const refreshSentinel = useCallback(async () => {
    if (!isSandboxMode() && !hasLiveSession) {
      setSentinelAlerts([]);
      setSentinelAlertCount(0);
      return;
    }
    try {
      const res = await fetch("/api/v2/quadmax-sentinel", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        locked?: boolean;
        alertCount?: number;
        alerts?: QuadmaxSentinelAlert[];
        upgradePitch?: string;
      };
      if (!json.ok) return;
      setSentinelLocked(Boolean(json.locked));
      setSentinelAlertCount(Number(json.alertCount || 0));
      setSentinelAlerts(Array.isArray(json.alerts) ? json.alerts : []);
      setSentinelUpgradePitch(json.upgradePitch || null);
    } catch {
      // Non-fatal background sentinel check
    }
  }, [hasLiveSession]);

  const refreshJarvisMemory = useCallback(async () => {
    try {
      const res = await fetch("/api/v2/quadmax-memory", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        persistentEnabled?: boolean;
        storageMode?: string;
        directives?: JarvisMemoryItem[];
        recentTurns?: JarvisMemoryItem[];
      };
      if (!json.ok) return;
      setJarvisMemoryPersistent(Boolean(json.persistentEnabled));
      if (json.storageMode === "sandbox_local" && typeof window !== "undefined") {
        try {
          const saved = JSON.parse(localStorage.getItem("ql_sandbox_jarvis_directives_v1") || "[]");
          if (Array.isArray(saved)) setJarvisDirectives(saved as JarvisMemoryItem[]);
        } catch {}
        return;
      }
      if (Array.isArray(json.directives)) setJarvisDirectives(json.directives);
      if (Array.isArray(json.recentTurns) && json.recentTurns.length > 0) {
        setEntries((prev) => {
          if (prev.length > 0) return prev;
          return json.recentTurns!.slice(0, 6).map((t) => ({
            id: t.id,
            prompt: t.title,
            result: {
              tier: "TIER_3_CLOUD_ENTERPRISE",
              governanceClass: "CLASS_A_AUTO",
              title: "Restored QuadMax Memory",
              answer: t.content,
              latencyMs: 0,
            },
          }));
        });
      }
    } catch {
      // Non-fatal memory recall
    }
  }, []);

  const pinJarvisDirective = useCallback(async (text: string): Promise<boolean> => {
    const clean = text.trim();
    if (!clean) return false;
    try {
      const res = await fetch("/api/v2/quadmax-memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "DIRECTIVE", title: clean.slice(0, 80), content: clean }),
      });
      if (!res.ok) return false;
      const json = (await res.json()) as { ok?: boolean; item?: JarvisMemoryItem; storageMode?: string };
      if (!json.ok || !json.item) return false;
      setJarvisDirectives((prev) => {
        const next = [json.item!, ...prev.filter((d) => d.id !== json.item!.id)].slice(0, 8);
        if (json.storageMode === "sandbox_local" && typeof window !== "undefined") {
          try {
            localStorage.setItem("ql_sandbox_jarvis_directives_v1", JSON.stringify(next));
          } catch {}
        }
        return next;
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const removeJarvisDirective = useCallback(async (id: string) => {
    setJarvisDirectives((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (isSandboxMode() && typeof window !== "undefined") {
        try {
          localStorage.setItem("ql_sandbox_jarvis_directives_v1", JSON.stringify(next));
        } catch {}
      }
      return next;
    });
    try {
      await fetch(`/api/v2/quadmax-memory?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {}
  }, []);

  const askQuadmax = useCallback(
    (prompt: string) => {
      const clean = prompt.trim();
      if (!clean) return;
      pendingPromptRef.current = clean;
      setPendingPrompt(clean);
      setOpen(true);
    },
    [setOpen]
  );

  const consumePendingPrompt = useCallback(() => {
    const value = pendingPromptRef.current;
    pendingPromptRef.current = null;
    setPendingPrompt(null);
    return value;
  }, []);

  // Global keyboard shortcut (Ctrl/Cmd+J) and legacy open event bridge
  useEffect(() => {
    const onOpenEvent = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggleOpen();
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener(QUADMAX_OPEN_EVENT, onOpenEvent);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(QUADMAX_OPEN_EVENT, onOpenEvent);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen, toggleOpen]);

  const value = useMemo<QuadmaxDrawerContextValue>(
    () => ({
      open,
      setOpen,
      toggleOpen,
      width,
      setWidth,
      entitlement,
      entitlementLoaded,
      liveStatus,
      refreshEntitlement,
      screenContext,
      publishScreenContext,
      entries,
      setEntries,
      clearEntries,
      sentinelAlerts,
      sentinelAlertCount,
      sentinelLocked,
      sentinelUpgradePitch,
      refreshSentinel,
      jarvisDirectives,
      jarvisMemoryPersistent,
      refreshJarvisMemory,
      pinJarvisDirective,
      removeJarvisDirective,
      pendingPrompt,
      consumePendingPrompt,
      askQuadmax,
    }),
    [
      open,
      setOpen,
      toggleOpen,
      width,
      setWidth,
      entitlement,
      entitlementLoaded,
      liveStatus,
      refreshEntitlement,
      screenContext,
      publishScreenContext,
      entries,
      clearEntries,
      sentinelAlerts,
      sentinelAlertCount,
      sentinelLocked,
      sentinelUpgradePitch,
      refreshSentinel,
      jarvisDirectives,
      jarvisMemoryPersistent,
      refreshJarvisMemory,
      pinJarvisDirective,
      removeJarvisDirective,
      pendingPrompt,
      consumePendingPrompt,
      askQuadmax,
    ]
  );

  return (
    <QuadmaxDrawerContext.Provider value={value}>
      {children}
    </QuadmaxDrawerContext.Provider>
  );
}

export function useQuadmaxDrawer() {
  return useContext(QuadmaxDrawerContext);
}
