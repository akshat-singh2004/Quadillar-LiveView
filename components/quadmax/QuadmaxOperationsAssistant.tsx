"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  X,
  CheckCircle2,
  Cpu,
  Lock,
  Mic,
  MicOff,
  Bell,
  FolderPlus,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useUiTheme } from "@/components/brand/WorkspaceControls";
import { useActiveProject } from "@/context/ProjectContext";
import {
  useQuadmaxDrawer,
  type QuadmaxConversationEntry,
} from "@/context/QuadmaxDrawerContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import {
  QUADMAX_CONFIG_EVENT,
  QuadmaxUserConfig,
  readQuadmaxConfig,
} from "@/lib/quadmax/hardwarePreflight";
import { executeQuadmaxCommand } from "@/lib/quadmax/orchestrator";
import {
  commitHitlDraftAction,
  HitlDraftPayload,
  QUADMAX_ROUTE_CATALOG,
  registerQuadmaxWebMcpTools,
} from "@/lib/quadmax/toolRegistry";
import {
  canUseCapability,
  getLockedUpgradePrompt,
} from "@/lib/quadmax/entitlements";

const SANDBOX_QUICK_COMMANDS = [
  "Summarize QCT-HQ-01 holds & RA Bill #06",
  "Check steel weighbridge shortage",
  "Check 16.5 m/s tower crane wind lockout",
  "Raise NCR on Level 6 Facade Grid D-2 with ₹65,000 withholding",
  "Open NDT register",
];

function getContextualQuickCommands(
  pathname: string,
  personaId: string,
  isSandbox: boolean,
  isAutopilot: boolean
): string[] {
  if (isSandbox) return SANDBOX_QUICK_COMMANDS;

  const base: string[] = [];
  if (pathname.startsWith("/finance") || personaId === "qs_billing") {
    base.push(
      "Explain active billing interlocks & write-gate status",
      "Check Clause 42 material variance & deductions",
      "Open IS 1200 e-MB measurement book"
    );
  } else if (pathname.startsWith("/quality") || pathname.startsWith("/site")) {
    base.push(
      "Summarize open NCRs and active site holds",
      "Check IS 875 tower crane wind interlock limits",
      "Open BSA Sec. 63 Audit Vault"
    );
  } else if (pathname.startsWith("/engineering") || pathname.startsWith("/schedule")) {
    base.push(
      "Explain active BIM IDS or critical path blockers",
      "Open BIM Clash Matrix (BCF 3.0)",
      "Open Rebar BBS & Billet Nesting"
    );
  } else {
    base.push(
      "Summarize active project write-gate & interlock status",
      "Open RA Bills & Certified Billing",
      "Open NCR Quality Liens"
    );
  }

  if (isAutopilot) {
    base.push("Draft a new NCR or PTW check for this zone");
  }
  return base.slice(0, 4);
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function inferCanonicalSpatialFocus(prompt: string, answer: string): string[] {
  const hay = `${prompt} ${answer}`;
  const ids: string[] = [];
  if (/NCR-HQ-2026-001|Grid\s*C-3|Cantilever\s*Transfer\s*Girder|honeycomb/i.test(hay)) ids.push("GRID-C3-GIRDER");
  if (/NCR-HQ-2026-002|Grid\s*B-2|Core\s*Shear\s*Wall|37\.56|3\.28\s*km\/s/i.test(hay)) ids.push("CORE-SW-B2");
  if (/WB-HQ-2026-0608|weighbridge|-?560\s*kg|-?2\.84%|clause\s*42|tmt\s*steel/i.test(hay)) ids.push("WB-HQ-2026-0608");
  if (/NCR-HQ-2026-003|Grid\s*A-1|waterstop|Basement\s*B1/i.test(hay)) ids.push("B1-JOINT-A1");
  if (/TC-01|tower\s*crane|15\s*m\/s|wind\s*lockout|IS\s*875/i.test(hay)) ids.push("TC-01");
  if (/3DCP|R&D\s*Wing|Print\s*Gantry/i.test(hay)) ids.push("WING-3DCP-RD");
  if (/RA[\s-]*BILL[\s-#]*0?6|Level\s*5|Innovation\s*Deck/i.test(hay)) ids.push("L5-INNOVATION-DECK");
  return ids;
}

export default function QuadmaxOperationsAssistant({
  initialOpen = false,
  mode = "docked",
}: {
  initialOpen?: boolean;
  mode?: "docked" | "overlay";
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { setTheme, toggleFullscreen } = useUiTheme();
  const { activeProjectId, activeProject, allProjects } = useActiveProject();
  const {
    open,
    setOpen,
    width,
    setWidth,
    entitlement,
    liveStatus,
    refreshEntitlement,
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
    screenContext,
    entries,
    setEntries,
    clearEntries,
    pendingPrompt,
    consumePendingPrompt,
  } = useQuadmaxDrawer();

  const [config, setConfig] = useState<QuadmaxUserConfig>(() => readQuadmaxConfig());
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [webMcpActive, setWebMcpActive] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [sentinelExpanded, setSentinelExpanded] = useState(false);
  const [memoryExpanded, setMemoryExpanded] = useState(false);
  const [directiveDraft, setDirectiveDraft] = useState("");
  const [railTab, setRailTab] = useState<"chat" | "signals">("chat");
  const [ambientOffset, setAmbientOffset] = useState(0);
  const autoBriefRanRef = useRef(false);
  const autoExpandedCriticalRef = useRef(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const dragStartRef = useRef<{ x: number; startWidth: number } | null>(null);

  const sandbox = isSandboxMode();
  const isAutopilot = entitlement.tier === "autopilot";
  const canStageHitl = canUseCapability(entitlement.tier, "autonomous_drafts_hitl");

  const activeRouteMeta = useMemo(() => {
    return (
      QUADMAX_ROUTE_CATALOG.find(
        (r) => pathname === r.href || pathname.startsWith(`${r.href}/`)
      ) || null
    );
  }, [pathname]);

  const activeModuleLabel =
    screenContext?.moduleLabel || activeRouteMeta?.label || "LiveView Workspace";

  const quickCommands = useMemo(
    () =>
      getContextualQuickCommands(
        pathname,
        entitlement.persona.id,
        sandbox,
        isAutopilot
      ),
    [pathname, entitlement.persona.id, sandbox, isAutopilot]
  );

  useEffect(() => {
    if (initialOpen) setOpen(true);
  }, [initialOpen, setOpen]);

  useEffect(() => {
    void refreshEntitlement(activeProjectId || undefined);
    void refreshSentinel();
    void refreshJarvisMemory();
  }, [activeProjectId, refreshEntitlement, refreshSentinel, refreshJarvisMemory]);

  useEffect(() => {
    const registered = registerQuadmaxWebMcpTools({
      navigate: (href) => router.push(href),
      setTheme,
      toggleFullscreen,
    });
    setWebMcpActive(registered);
  }, [router, setTheme, toggleFullscreen]);

  useEffect(() => {
    const onConfigChange = () => setConfig(readQuadmaxConfig());
    window.addEventListener(QUADMAX_CONFIG_EVENT, onConfigChange);
    return () => window.removeEventListener(QUADMAX_CONFIG_EVENT, onConfigChange);
  }, []);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(id);
    }
  }, [open]);

  // Desktop left-edge drag resize handler (Antigravity split-pane feel)
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      if (!dragStartRef.current) return;
      const delta = dragStartRef.current.x - e.clientX;
      setWidth(dragStartRef.current.startWidth + delta);
    };
    const onUp = () => {
      setResizing(false);
      dragStartRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing, setWidth]);

  const serializedScreenContext = useMemo(() => {
    const bits: string[] = [`Module=${activeModuleLabel}`, `ResponseStyle=${config.responseStyle || "executive"}`];
    if (screenContext?.entityId) bits.push(`Entity=${screenContext.entityId}`);
    if (screenContext?.summary) bits.push(screenContext.summary);
    if (screenContext?.signals && screenContext.signals.length > 0) {
      bits.push(`Signals=${screenContext.signals.slice(0, 4).join(", ")}`);
    }
    return bits.join(" | ");
  }, [activeModuleLabel, screenContext]);

  const handleRun = useCallback(
    async (textOverride?: string) => {
      const prompt = (textOverride ?? input).trim();
      if (!prompt || running) return;
      setInput("");
      setRunning(true);

      const entryId = `qm_${Date.now()}`;
      let streamed = false;

      const history = entries
        .slice(0, 6)
        .reverse()
        .flatMap((item) => [
          { role: "user" as const, content: item.prompt },
          { role: "assistant" as const, content: item.result.answer },
        ])
        .filter((m) => Boolean(m.content?.trim()));

      const res = await executeQuadmaxCommand(prompt, config, activeProjectId, {
        history,
        pathname,
        screenContext: serializedScreenContext,
        onStream: (partial) => {
          const partialEntry: QuadmaxConversationEntry = {
            id: entryId,
            prompt,
            result: {
              tier: partial.tier,
              governanceClass: "CLASS_A_AUTO",
              title: partial.title,
              answer: partial.answer,
              latencyMs: 0,
              toolTraces: partial.toolTraces,
              metrics: [{ label: "Status", value: "Streaming...", tone: "nominal" }],
            },
          };
          if (!streamed) {
            streamed = true;
            setEntries((prev) => [partialEntry, ...prev.slice(0, 14)]);
          } else {
            setEntries((prev) =>
              prev.map((item) => (item.id === entryId ? partialEntry : item))
            );
          }
        },
      });

      // Apply Class A immediate Skydive UI actions while keeping the drawer docked open
      if (res.themeAction) setTheme(res.themeAction);
      if (res.fullscreenAction) void toggleFullscreen();
      if (res.navigateTo) router.push(res.navigateTo);

      // Silent 3D Digital Twin spatial focus bridge (canonical QCT-HQ-01 / Sandbox only)
      const allowCanonicalFocus = sandbox || activeProjectId === "QCT-HQ-01";
      const focusIds = allowCanonicalFocus
        ? res.spatialFocusIds && res.spatialFocusIds.length > 0
          ? res.spatialFocusIds
          : inferCanonicalSpatialFocus(prompt, res.answer || "")
        : [];
      if (focusIds.length > 0 && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("quadmax:spatial-focus", {
            detail: { focusIds },
          })
        );
        const onTwinRoute = pathname.startsWith("/site/digital-twin");
        const existingLinks = res.links || [];
        const hasTwinLink = existingLinks.some((lk) => lk.href.startsWith("/site/digital-twin"));
        if (!onTwinRoute && !hasTwinLink) {
          res.links = [
            ...existingLinks,
            {
              label: "Inspect in 3D Twin",
              href: `/site/digital-twin?focus=${encodeURIComponent(focusIds[0])}`,
            },
          ];
        }
      }

      const finalEntry: QuadmaxConversationEntry = {
        id: entryId,
        prompt,
        result: res,
        hitlState: res.hitlDraft ? "PENDING" : undefined,
        meta: {
          tier: entitlement.tier,
          personaLabel: entitlement.persona.label,
        },
      };
      if (streamed) {
        setEntries((prev) => prev.map((item) => (item.id === entryId ? finalEntry : item)));
      } else {
        setEntries((prev) => [finalEntry, ...prev.slice(0, 14)]);
      }
      setRunning(false);
    },
    [
      input,
      running,
      config,
      activeProjectId,
      entries,
      pathname,
      serializedScreenContext,
      setTheme,
      toggleFullscreen,
      router,
      sandbox,
      entitlement.tier,
      entitlement.persona.label,
      setEntries,
    ]
  );

  // Consume prompts dispatched from anywhere in LiveView via askQuadmax(...)
  useEffect(() => {
    if (!open || !pendingPrompt || running) return;
    const next = consumePendingPrompt();
    if (next) void handleRun(next);
  }, [open, pendingPrompt, running, consumePendingPrompt, handleRun]);

  const handleApproveHitl = async (entryId: string, draft: HitlDraftPayload) => {
    if (!canStageHitl) return;
    const committed = await commitHitlDraftAction(draft, activeProjectId);
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entryId
          ? {
              ...item,
              hitlState: "COMMITTED",
              commitMessage: committed.message,
              commitSha256: committed.sha256,
            }
          : item
      )
    );
    router.push(committed.route);
  };

  const handleDismissHitl = (entryId: string) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entryId ? { ...item, hitlState: "DISMISSED" } : item
      )
    );
  };

  const startBrowserSpeechFallback = () => {
    const win = window as Window & {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNotice("Microphone speech API unavailable on this browser.");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = config.voiceLanguage || "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setVoiceNotice(null);
          setInput(transcript);
          void handleRun(transcript);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      setVoiceNotice("Listening (Browser Speech)...");
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const toggleVoice = async () => {
    if (listening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setListening(false);
      return;
    }

    if (
      !sandbox &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        audioChunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
        const recorder = new MediaRecorder(stream, { mimeType });
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          audioStreamRef.current?.getTracks().forEach((t) => t.stop());
          audioStreamRef.current = null;
          const blob = new Blob(audioChunksRef.current, { type: mimeType });
          audioChunksRef.current = [];
          if (blob.size < 400) {
            setVoiceNotice(null);
            return;
          }
          setVoiceNotice("Transcribing noisy-site audio via /api/v2/voice...");
          try {
            const form = new FormData();
            form.append("audio", blob, "quadmax-site-cmd.webm");
            form.append("gateTitle", "Quadmax Field Command");
            const res = await fetch("/api/v2/voice", { method: "POST", body: form });
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              transcript?: string;
              engine?: string;
            };
            if (res.ok && json.ok && json.transcript && json.transcript !== "[No speech detected]") {
              setVoiceNotice(`Transcribed via ${json.engine || "Voice Rail"}`);
              setInput(json.transcript);
              void handleRun(json.transcript);
              return;
            }
            setVoiceNotice("Voice rail on standby — type command or retry.");
          } catch {
            setVoiceNotice("Audio upload failed — type command manually.");
          }
        };
        mediaRecorderRef.current = recorder;
        setListening(true);
        setVoiceNotice("Recording site audio (tap mic again to send)...");
        recorder.start();
        return;
      } catch {
        // Fall back to browser speech recognition if mic stream unavailable
      }
    }

    startBrowserSpeechFallback();
  };

  const realProjects = useMemo(
    () => (allProjects || []).filter((pr) => Boolean(pr?.projectId)),
    [allProjects]
  );
  const hasActiveProject = Boolean(sandbox || activeProjectId || liveStatus);
  const hasMultipleProjects = realProjects.length > 1;
  const activeSiteName =
    activeProject?.name && activeProject.name !== "Active Project"
      ? activeProject.name
      : activeProjectId || "Active Site";

  const filteredSignals = useMemo(() => {
    const modeFilter = config.signalSeverityFilter || "all";
    return sentinelAlerts.filter((al) => {
      if (modeFilter === "critical_only") return al.severity === "critical";
      if (modeFilter === "warn_and_critical") return al.severity === "critical" || al.severity === "warn";
      return true;
    });
  }, [sentinelAlerts, config.signalSeverityFilter]);

  const criticalCount = useMemo(
    () => filteredSignals.filter((al) => al.severity === "critical").length,
    [filteredSignals]
  );

  // Rotate calm ambient site prompts when no urgent alerts exist
  useEffect(() => {
    if (!config.ambientIdlePrompts || !hasActiveProject) return;
    const id = window.setInterval(() => {
      setAmbientOffset((prev) => prev + 1);
    }, 18000);
    return () => window.clearInterval(id);
  }, [config.ambientIdlePrompts, hasActiveProject]);

  // Auto-expand docked rail once per session if a Critical Interlock arrives
  useEffect(() => {
    if (
      mode === "docked" &&
      !open &&
      config.autoExpandOnCritical &&
      criticalCount > 0 &&
      !autoExpandedCriticalRef.current &&
      typeof window !== "undefined" &&
      window.innerWidth >= 1280
    ) {
      autoExpandedCriticalRef.current = true;
      setOpen(true);
      setRailTab("signals");
    }
  }, [mode, open, config.autoExpandOnCritical, criticalCount, setOpen]);

  // Auto-Briefing on App Launch (controlled in /settings)
  useEffect(() => {
    if (!open || !hasActiveProject || running || entries.length > 0 || autoBriefRanRef.current) return;
    const briefMode = config.autoBriefOnLaunch || "urgent_only";
    if (briefMode === "off") return;
    if (briefMode === "urgent_only" && filteredSignals.length === 0) return;
    if (typeof window !== "undefined") {
      const key = `ql_quadmax_autobrief_${activeProjectId || "sandbox"}`;
      if (sessionStorage.getItem(key) === "1") {
        autoBriefRanRef.current = true;
        return;
      }
      sessionStorage.setItem(key, "1");
    }
    autoBriefRanRef.current = true;
    const briefPrompt =
      briefMode === "full_digest"
        ? `Give me an automatic launch executive brief for ${activeSiteName}: active holds, live sensor cluster status, and what needs my decision first.`
        : `Brief me on the ${filteredSignals.length} active signal(s) on ${activeSiteName} and tell me the fastest action to clear them.`;
    void handleRun(briefPrompt);
  }, [open, hasActiveProject, running, entries.length, config.autoBriefOnLaunch, filteredSignals.length, activeProjectId, activeSiteName, handleRun]);

  const ambientIdlePrompts = useMemo(() => {
    const pool = hasMultipleProjects
      ? [
          `Want a 30-second brief on what changed on ${activeSiteName} today?`,
          "Compare this site's quality holds and billing velocity against your other projects?",
          "Check if today's sensor cluster readings tripped any IS 875 or ASTM C1074 gates?",
          "Audit recent weighbridge slips against the active RA Bill before certification?",
          "Show me which zone on the 3D twin carries the highest commercial risk right now?",
        ]
      : [
          `Want a 30-second brief on what happened on ${activeSiteName} today?`,
          "Check if today's weighbridge & crane sensor streams are clean under CPWD Clause 42 & IS 875?",
          "Summarize what is currently holding up the next RA Bill milestone?",
          "Review concrete curing maturity & NDT compliance before shuttering removal?",
          "Inspect the BSA Sec. 63 audit trail readiness for this site?",
        ];
    const start = ambientOffset % pool.length;
    return [pool[start], pool[(start + 1) % pool.length], pool[(start + 2) % pool.length]];
  }, [hasMultipleProjects, activeSiteName, ambientOffset]);

  if (!open) {
    if (mode === "overlay") return null;
    return (
      <aside
        className="hidden lg:flex flex-col items-center justify-between py-3 w-12 shrink-0 sticky top-0 h-[100dvh] border-l border-zinc-800/90 bg-[#09090B]/95 backdrop-blur-xl z-[35]"
        aria-label="QuadMax Collapsed Command Rail"
      >
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setRailTab("chat");
              setOpen(true);
            }}
            className="relative h-8 w-8 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 flex items-center justify-center transition cursor-pointer"
            title="Open QuadMax Command Rail (Ctrl+J)"
            aria-label="Open QuadMax Command Rail"
          >
            <Sparkles className="h-4 w-4" />
            {criticalCount > 0 && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-[#09090B]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setRailTab("signals");
              setOpen(true);
            }}
            className="relative h-8 w-8 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center transition cursor-pointer"
            title={`Live Site Signals (${filteredSignals.length})`}
            aria-label={filteredSignals.length > 0 ? `Open Live Site Signals (${filteredSignals.length})` : "Open Live Site Signals"}
          >
            <Bell className="h-3.5 w-3.5" />
            {filteredSignals.length > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center ${
                  criticalCount > 0 ? "bg-red-500 text-white" : "bg-amber-400 text-zinc-950"
                }`}
              >
                {filteredSignals.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-8 w-8 rounded-xl border border-zinc-800 bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          title="Expand QuadMax Rail (Ctrl+J)"
          aria-label="Expand QuadMax Rail"
        >
          <PanelRightOpen className="h-3.5 w-3.5" />
        </button>
      </aside>
    );
  }

  const panelBody = (
    <div className="flex flex-col h-full w-full bg-[#09090B] text-zinc-100">
      {/* Drawer Header — Separate Jarvis Entity Identity + Tier Pill */}
      <div className="shrink-0 px-3.5 py-3 border-b border-zinc-800/90 flex items-center justify-between gap-2 bg-zinc-950/90">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 ${
              isAutopilot
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-sky-500/35 bg-sky-500/10 text-sky-300"
            }`}
          >
            {isAutopilot ? <Sparkles className="h-4 w-4" /> : <Cpu className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold text-white truncate">QuadMax</span>
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide shrink-0 ${
                  isAutopilot
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-300"
                }`}
              >
                {isAutopilot ? (entitlement.isTrial ? "Autopilot Trial" : "Autopilot") : "Core"}
              </span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400 truncate">
              {entitlement.persona.label}
              {webMcpActive ? " • WebMCP" : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={clearEntries}
              className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              title="Clear QuadMax thread"
              aria-label="Clear QuadMax thread"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <Link
            href="/settings"
            className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-white transition"
            title="QuadMax Settings & Local Inference"
            aria-label="QuadMax Settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
            title="Dock-collapse QuadMax (Esc / Ctrl+J)"
            aria-label="Close QuadMax Drawer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Screen-Awareness Context Strip */}
      <div className="shrink-0 px-3.5 py-2 border-b border-zinc-800/80 bg-zinc-950/50 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
        <div className="flex items-center gap-1.5 min-w-0 text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
          <span className="truncate">{activeModuleLabel}</span>
          {screenContext?.entityId && (
            <span className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-zinc-400">
              {screenContext.entityId}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {activeProjectId && (
            <span className="text-zinc-500">{activeProjectId}</span>
          )}
          {liveStatus?.writeGateStatus !== null && liveStatus?.writeGateStatus !== undefined && (
            <span
              className={`rounded px-1.5 py-0.5 border ${
                liveStatus.writeGateStatus === 423
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              {liveStatus.writeGateStatus === 423
                ? `423 HOLD (${liveStatus.blockingInterlockCodes.length})`
                : "GATE 200"}
            </span>
          )}
        </div>
      </div>

      {/* Unified Rail Mode Switcher — QuadMax Chat & Live Signals in One Window */}
      <div className="shrink-0 px-3 py-2 border-b border-zinc-800/80 bg-zinc-950/75">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-1">
          <button
            type="button"
            onClick={() => setRailTab("chat")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition cursor-pointer ${
              railTab === "chat"
                ? "bg-zinc-100 text-zinc-950 shadow-xs"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>QuadMax</span>
          </button>
          <button
            type="button"
            onClick={() => setRailTab("signals")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition cursor-pointer ${
              railTab === "signals"
                ? "bg-zinc-100 text-zinc-950 shadow-xs"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Bell className="h-3 w-3" />
            <span>Signals</span>
            {filteredSignals.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold ${
                  railTab === "signals"
                    ? "bg-zinc-950 text-zinc-100"
                    : criticalCount > 0
                    ? "bg-red-500/20 text-red-300 border border-red-500/35"
                    : "bg-amber-500/20 text-amber-300 border border-amber-500/35"
                }`}
              >
                {filteredSignals.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Proactive Sentinel Alert Strip */}
      {(sentinelAlertCount > 0 || sentinelAlerts.length > 0) && (
        <div className="shrink-0 border-b border-zinc-800/80 bg-zinc-950/70">
          <button
            type="button"
            onClick={() => setSentinelExpanded((p) => !p)}
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-[10px] font-mono hover:bg-zinc-900/70 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Proactive Sentinel: {sentinelAlertCount} active signal{sentinelAlertCount === 1 ? "" : "s"}
              </span>
            </span>
            <span className="text-zinc-400 flex items-center gap-1">
              {sentinelLocked ? "Autopilot" : sentinelExpanded ? "Hide" : "Inspect"}
              {sentinelExpanded ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </span>
          </button>

          {sentinelExpanded && (
            <div className="px-3.5 pb-2.5 space-y-1.5">
              {sentinelLocked ? (
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-200 flex items-start gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-300" />
                  <span>{sentinelUpgradePitch || getLockedUpgradePrompt("proactive_sentinel")}</span>
                </div>
              ) : (
                sentinelAlerts.slice(0, 3).map((al) => (
                  <div
                    key={al.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[11px] font-medium text-zinc-100 leading-snug">
                        {al.title}
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                          al.severity === "critical"
                            ? "border-red-500/35 bg-red-500/10 text-red-300"
                            : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {al.severity}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 leading-relaxed">{al.detail}</div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSentinelExpanded(false);
                          void handleRun(al.investigatePrompt);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-zinc-100 hover:bg-white px-2 py-1 text-[10px] font-semibold text-zinc-950 cursor-pointer transition"
                      >
                        Investigate <ArrowRight className="h-3 w-3" />
                      </button>
                      {al.href && (
                        <Link
                          href={al.href}
                          className="text-[10px] font-mono text-sky-300 hover:text-sky-200"
                        >
                          Open screen
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Role-Scoped Jarvis Directives Strip (Autopilot persistent memory) */}
      <div className="shrink-0 border-b border-zinc-800/80 bg-zinc-950/40">
        <button
          type="button"
          onClick={() => setMemoryExpanded((p) => !p)}
          className="w-full px-3.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Bookmark className="h-3 w-3 text-sky-400" />
            <span>
              Jarvis Memory ({jarvisDirectives.length} pinned{jarvisMemoryPersistent ? "" : " • Core session"})
            </span>
          </span>
          {memoryExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>

        {memoryExpanded && (
          <div className="px-3.5 pb-2.5 space-y-2">
            {!isAutopilot ? (
              <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-2.5 py-2 text-[11px] text-zinc-300 flex items-start gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-300" />
                <span>
                  QuadMax Core uses per-session context. Upgrade to Autopilot to pin standing stakeholder rules and persist threads across sessions.
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <input
                    value={directiveDraft}
                    onChange={(e) => setDirectiveDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const val = directiveDraft.trim();
                        if (val) {
                          setDirectiveDraft("");
                          void pinJarvisDirective(val);
                        }
                      }
                    }}
                    placeholder="Pin a personal rule (e.g. Report steel variance in MT)..."
                    className="flex-1 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = directiveDraft.trim();
                      if (val) {
                        setDirectiveDraft("");
                        void pinJarvisDirective(val);
                      }
                    }}
                    disabled={!directiveDraft.trim()}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 px-2 py-1.5 text-[11px] text-zinc-100 disabled:opacity-40 cursor-pointer"
                    aria-label="Pin Jarvis Directive"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {jarvisDirectives.length > 0 && (
                  <div className="space-y-1">
                    {jarvisDirectives.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-zinc-300"
                      >
                        <span className="truncate">{d.content}</span>
                        <button
                          type="button"
                          onClick={() => void removeJarvisDirective(d.id)}
                          className="text-zinc-500 hover:text-red-300 shrink-0 cursor-pointer"
                          aria-label="Remove pinned directive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Execution Feed */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {railTab === "signals" ? (
          <div className="space-y-3">
            {!hasActiveProject ? (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <FolderPlus className="h-4 w-4 text-sky-400" />
                  <span>No active project connected yet</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Once you create or open a site, live sensor cluster trips, NCR holds, and billing gate alerts will stream right here—each with 1-click navigation and QuadMax diagnostics.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-950 transition"
                  >
                    Create / Open Project <ArrowRight className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setRailTab("chat")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                  >
                    Ask QuadMax
                  </button>
                </div>
              </div>
            ) : sentinelLocked ? (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-[11px] text-sky-200 flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-sky-300" />
                <span>{sentinelUpgradePitch || getLockedUpgradePrompt("proactive_sentinel")}</span>
              </div>
            ) : filteredSignals.length === 0 ? (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>All Site Gates & Sensors Nominal</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  No urgent holds or sensor interlocks on {activeSiteName}. Want to run a proactive check?
                </p>
                <div className="flex flex-col gap-1.5 pt-1">
                  {ambientIdlePrompts.slice(0, 2).map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => {
                        setRailTab("chat");
                        void handleRun(promptText);
                      }}
                      className="text-left rounded-lg border border-zinc-800 bg-zinc-950/70 hover:border-zinc-600 px-2.5 py-2 text-[11px] text-zinc-200 hover:text-white transition cursor-pointer"
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              filteredSignals.map((al) => (
                <div
                  key={al.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/65 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
                        <Radio className="h-3 w-3 text-sky-400 shrink-0" />
                        <span className="truncate">{al.source.replace(/_/g, " ")}</span>
                      </div>
                      <div className="text-xs font-semibold text-zinc-100 leading-snug">
                        {al.title}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                        al.severity === "critical"
                          ? "border-red-500/35 bg-red-500/10 text-red-300"
                          : al.severity === "warn"
                          ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                          : "border-sky-500/35 bg-sky-500/10 text-sky-300"
                      }`}
                    >
                      {al.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{al.detail}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {al.href && (
                      <Link
                        href={al.href}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 hover:bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 transition"
                      >
                        Open Page <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRailTab("chat");
                        void handleRun(al.investigatePrompt);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 transition cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3 text-emerald-400" />
                      Ask QuadMax
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
        <>
        {entries.length === 0 && !hasActiveProject && (
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FolderPlus className="h-4 w-4 text-sky-400" />
                <span>You don't have any active projects right now</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                I stay docked right here across every screen. Create your first construction site or load the QCT-HQ-01 digital twin—and I'll stream live sensor signals, billing holds, and cross-site comparisons automatically.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-950 transition"
                >
                  Create / Select Project <ArrowRight className="h-3 w-3" />
                </Link>
                <Link
                  href="/manual"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition"
                >
                  Operating Manual
                </Link>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-zinc-500">
                Or ask me anything right now
              </div>
              {[
                "How do I connect weighbridge, crane, and maturity sensors to LiveView?",
                "Explain how CPWD Clause 42 & BSA Sec. 63 work together on RA Bills",
                "Walk me through setting up my first project BOQ and RBAC team",
              ].map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void handleRun(starter)}
                  className="w-full text-left rounded-xl border border-zinc-800 bg-zinc-900/40 hover:border-zinc-600 hover:bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {entries.length === 0 && hasActiveProject && (
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-1.5">
              <div className="text-xs font-medium text-white">
                {isAutopilot
                  ? "QuadMax Autopilot — Skydive Workspace Operator"
                  : "QuadMax Core — LiveView Operations Assistant"}
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {isAutopilot
                  ? "Persistent across every LiveView screen. Ask in English or Hinglish to diagnose live holds, jump directly to modules or 3D zones, and stage SHA-256 HITL field drafts."
                  : "Docked beside your workspace to explain live RA bills, BOQ flags, physics interlocks, and navigate modules. Upgrade to Autopilot for counterfactual simulations and autonomous HITL drafting."}
              </p>
            </div>

            {!isAutopilot && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.05] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-sky-300 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Optional Add-On: QuadMax Autopilot
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Unlock autonomous Skydive UI orchestration, deterministic what-if simulations, and one-click HITL drafts for NCRs, PTWs, and debit notes.
                </p>
              </div>
            )}

            {config.ambientIdlePrompts && filteredSignals.length === 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-emerald-400/90 flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3" />
                  <span>All quiet on site — quick pulse ideas</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {ambientIdlePrompts.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => void handleRun(idea)}
                      className="text-left rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] hover:border-emerald-500/45 hover:bg-emerald-500/[0.08] px-3 py-2 text-xs text-zinc-200 hover:text-white transition cursor-pointer"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-zinc-500">
                Suggested on {activeModuleLabel}
              </div>
              <div className="flex flex-col gap-1.5">
                {quickCommands.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => void handleRun(cmd)}
                    className="text-left rounded-xl border border-zinc-800 bg-zinc-900/40 hover:border-zinc-600 hover:bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:text-white transition cursor-pointer"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {entries.map((entry) => {
          const { result } = entry;
          return (
            <div
              key={entry.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3"
            >
              <div className="text-[11px] font-mono text-zinc-400 border-b border-zinc-800/70 pb-2">
                {">"} {entry.prompt}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  {result.governanceClass === "CLASS_C_BLOCKED" ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span>{result.title}</span>
                </div>
                <span className="rounded bg-zinc-950 border border-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                  {result.tier.replace(/_/g, " ")} • {result.latencyMs}ms
                </span>
              </div>

              {result.toolTraces && result.toolTraces.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Deterministic Kernel Execution Trace
                  </div>
                  <div className="space-y-1">
                    {result.toolTraces.map((tr) => (
                      <div
                        key={tr.id}
                        className="rounded-lg border border-zinc-800/90 bg-zinc-950/90 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono"
                      >
                        <div className="min-w-0">
                          <div className="text-zinc-200 truncate">{tr.label}</div>
                          <div className="text-zinc-400 truncate">{tr.summary}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 border text-[10px] uppercase ${
                            tr.status === "VERIFIED"
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                              : tr.status === "LOCKED"
                              ? "border-sky-500/35 bg-sky-500/10 text-sky-300"
                              : tr.status === "BLOCKED_RBAC" || tr.status === "ERROR"
                              ? "border-red-500/35 bg-red-500/10 text-red-300"
                              : "border-zinc-700 bg-zinc-900 text-zinc-300"
                          }`}
                        >
                          {tr.status === "VERIFIED" && tr.latencyMs !== undefined
                            ? `${tr.latencyMs}ms`
                            : tr.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                {result.answer}
              </p>

              {result.upgradeNudge && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.07] p-3 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>QuadMax Autopilot Feature: {result.upgradeNudge.label}</span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {result.upgradeNudge.pitch}
                  </p>
                </div>
              )}

              {result.metrics && result.metrics.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {result.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5"
                    >
                      <div className="text-[10px] font-mono uppercase text-zinc-500">{m.label}</div>
                      <div
                        className={`text-xs font-mono font-semibold mt-0.5 ${
                          m.tone === "critical"
                            ? "text-red-300"
                            : m.tone === "warn"
                            ? "text-amber-300"
                            : "text-emerald-300"
                        }`}
                      >
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Class B Human-in-the-Loop (HITL) Approval Gate Card */}
              {result.hitlDraft && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 space-y-2.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                    Human-in-the-Loop (HITL) Approval Gate
                  </div>

                  {result.hitlDraft.kind === "CREATE_NCR" && (
                    <div className="text-[11px] font-mono text-zinc-200 space-y-1">
                      <div>Ref: {result.hitlDraft.ncrNo} ({result.hitlDraft.severity})</div>
                      <div>Element: {result.hitlDraft.zoneOrElement}</div>
                      <div>Withholding: ₹{result.hitlDraft.withholdingInr.toLocaleString("en-IN")}</div>
                    </div>
                  )}

                  {result.hitlDraft.kind === "CREATE_PTW" && (
                    <div className="text-[11px] font-mono text-zinc-200 space-y-1">
                      <div>Permit: {result.hitlDraft.permitNumber} ({result.hitlDraft.category})</div>
                      <div>Wind Cutoff: {result.hitlDraft.windThresholdMs} m/s</div>
                    </div>
                  )}

                  {result.hitlDraft.kind === "CREATE_WEIGHBRIDGE" && (
                    <div className="text-[11px] font-mono text-zinc-200 space-y-1">
                      <div>Slip: {result.hitlDraft.ticketNo} • {result.hitlDraft.material}</div>
                      <div>
                        Net: {(result.hitlDraft.grossKg - result.hitlDraft.tareKg).toLocaleString("en-IN")} kg vs Challan {result.hitlDraft.challanKg.toLocaleString("en-IN")} kg
                      </div>
                    </div>
                  )}

                  {entry.hitlState === "PENDING" && canStageHitl && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleApproveHitl(entry.id, result.hitlDraft!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 cursor-pointer transition"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve & Seal (SHA-256)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissHitl(entry.id)}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-2.5 py-1.5 text-[11px] text-zinc-300 cursor-pointer transition"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {entry.hitlState === "PENDING" && !canStageHitl && (
                    <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-200 flex items-start gap-2">
                      <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-300" />
                      <span>{getLockedUpgradePrompt("autonomous_drafts_hitl")}</span>
                    </div>
                  )}

                  {entry.hitlState === "COMMITTED" && (
                    <div className="text-[11px] font-mono text-emerald-300 space-y-1">
                      <div className="flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {entry.commitMessage}
                      </div>
                      {entry.commitSha256 && (
                        <div className="text-[10px] text-zinc-400 truncate">
                          SHA-256: {entry.commitSha256}
                        </div>
                      )}
                    </div>
                  )}

                  {entry.hitlState === "DISMISSED" && (
                    <div className="text-[11px] font-mono text-zinc-400">
                      Draft cancelled — no record committed.
                    </div>
                  )}
                </div>
              )}

              {result.links && result.links.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {result.links.map((lk) => (
                    <Link
                      key={lk.href}
                      href={lk.href}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-zinc-600 px-2.5 py-1 text-[11px] font-mono text-sky-300 transition"
                    >
                      {lk.label} <ArrowRight className="h-3 w-3" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
              </>
        )}
      </div>

      {voiceNotice && (
        <div className="shrink-0 px-3.5 py-1.5 border-t border-zinc-800/80 bg-zinc-950 text-[10px] font-mono text-sky-300">
          {voiceNotice}
        </div>
      )}

      {/* Command Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleRun();
        }}
        className="shrink-0 p-3 border-t border-zinc-800 bg-zinc-950/90 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => void toggleVoice()}
          title={listening ? "Stop Voice Capture" : "Push-to-Talk Voice Command"}
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition ${
            listening
              ? "border-red-500/60 bg-red-500/20 text-red-300"
              : "border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isAutopilot
              ? "Command QuadMax (navigate, diagnose, or stage draft)..."
              : "Ask QuadMax about this screen or jump to a module..."
          }
          className="flex-1 min-w-0 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
        />

        <button
          type="submit"
          disabled={running || !input.trim()}
          className="h-9 px-3 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer transition shrink-0"
          aria-label="Execute QuadMax Command"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );

  if (mode === "overlay") {
    return (
      <div className="fixed top-14 bottom-0 right-0 z-[75] w-full max-w-md border-l border-zinc-800 bg-[#09090B] shadow-2xl flex flex-col">
        {panelBody}
      </div>
    );
  }

  return (
    <>
      {/* Desktop Docked Split-Pane (Antigravity-style right drawer) */}
      <aside
        style={{ width }}
        className="hidden lg:flex shrink-0 sticky top-0 h-[100dvh] border-l border-zinc-800/90 bg-[#09090B] relative z-[35]"
        aria-label="QuadMax Docked Right Drawer"
      >
        {/* Left-edge drag resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize QuadMax drawer"
          onMouseDown={(e) => {
            e.preventDefault();
            dragStartRef.current = { x: e.clientX, startWidth: width };
            setResizing(true);
          }}
          className={`absolute inset-y-0 -left-1 w-2 cursor-col-resize z-10 transition ${
            resizing ? "bg-sky-500/40" : "hover:bg-zinc-600/40"
          }`}
        />
        {panelBody}
      </aside>

      {/* Mobile / Tablet Responsive Slide-Over Sheet (Escape-dismissed via provider) */}
      <div
        className="lg:hidden fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex justify-end"
        onClick={() => setOpen(false)}
      >
        <div
          className="h-full w-full max-w-md border-l border-zinc-800 bg-[#09090B] shadow-2xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </div>
      </div>
    </>
  );
}
