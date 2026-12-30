"use client";

import { isSandboxMode, SANDBOX_STORAGE_PREFIX } from "@/lib/sandbox/mode";
import {
  SANDBOX_NCR_RECORDS,
  SANDBOX_NDT_READINGS,
  SANDBOX_POUR_CARDS,
  SANDBOX_PROJECT_META,
  SANDBOX_PTW_RECORDS,
  SANDBOX_WEIGHBRIDGE_ENTRIES,
} from "@/lib/sandbox/referenceProject";
import type { QuadmaxUserConfig } from "@/lib/quadmax/hardwarePreflight";
import {
  HitlDraftPayload,
  QUADMAX_ROUTE_CATALOG,
  ToolGovernanceClass,
} from "@/lib/quadmax/toolRegistry";
import type {
  QuadmaxToolTrace,
  QuadmaxUiAction,
  QuadmaxUpgradeNudge,
} from "@/lib/quadmax/skydiveTypes";

export type ExecutionTierLabel =
  | "TIER_0_DETERMINISTIC"
  | "TIER_1_BROWSER_NATIVE_AI"
  | "TIER_2_LOCAL_SERVER"
  | "TIER_3_CLOUD_ENTERPRISE";

export interface QuadmaxExecutionResult {
  tier: ExecutionTierLabel;
  governanceClass: ToolGovernanceClass;
  title: string;
  answer: string;
  latencyMs: number;
  metrics?: Array<{ label: string; value: string; tone?: "nominal" | "warn" | "critical" }>;
  navigateTo?: string;
  spatialFocusIds?: string[];
  themeAction?: "light" | "dark";
  fullscreenAction?: boolean;
  hitlDraft?: HitlDraftPayload;
  toolTraces?: QuadmaxToolTrace[];
  upgradeNudge?: QuadmaxUpgradeNudge;
  links?: Array<{ label: string; href: string }>;
}

export interface QuadmaxHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface QuadmaxExecutionOptions {
  history?: QuadmaxHistoryTurn[];
  pathname?: string;
  screenContext?: string;
  onStream?: (partial: {
    tier: ExecutionTierLabel;
    title: string;
    answer: string;
    toolTraces?: QuadmaxToolTrace[];
  }) => void;
}

function readLiveSandboxNcrs() {
  if (typeof window === "undefined") return SANDBOX_NCR_RECORDS;
  try {
    const raw = localStorage.getItem(`${SANDBOX_STORAGE_PREFIX}ncr`);
    return raw !== null ? JSON.parse(raw) : SANDBOX_NCR_RECORDS;
  } catch {
    return SANDBOX_NCR_RECORDS;
  }
}

function readLiveSandboxWeighbridge() {
  if (typeof window === "undefined") return SANDBOX_WEIGHBRIDGE_ENTRIES;
  try {
    const raw = localStorage.getItem(`${SANDBOX_STORAGE_PREFIX}gate`);
    return raw !== null ? JSON.parse(raw) : SANDBOX_WEIGHBRIDGE_ENTRIES;
  } catch {
    return SANDBOX_WEIGHBRIDGE_ENTRIES;
  }
}

function parseInrAmount(input: string): number {
  const lakhMatch = input.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|l\b)/i);
  if (lakhMatch) return Math.round(Number(lakhMatch[1]) * 100000);
  const kMatch = input.match(/(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1000);
  const rupeeMatch = input.match(/(?:₹|rs\.?|inr)\s*([\d,]+)/i);
  if (rupeeMatch) return Math.round(Number(rupeeMatch[1].replace(/,/g, "")));
  const plainMatch = input.match(/\b(\d{4,7})\b/);
  if (plainMatch) return Math.round(Number(plainMatch[1]));
  return 50000;
}

function buildProjectContextSummary(): string {
  if (isSandboxMode()) {
    const ncrs = readLiveSandboxNcrs();
    const openNcrs = ncrs.filter((r: { status: string }) => r.status === "OPEN");
    const openLien = openNcrs.reduce(
      (sum: number, r: { withholdingInr: number }) => sum + (Number(r.withholdingInr) || 0),
      0
    );
    const wb = readLiveSandboxWeighbridge();
    return [
      `Project: ${SANDBOX_PROJECT_META.name} (${SANDBOX_PROJECT_META.projectId}), Contract Value ₹${SANDBOX_PROJECT_META.contractValueCr} Cr, Stage: ${SANDBOX_PROJECT_META.currentStage}.`,
      `Open NCRs: ${openNcrs.length} totaling ₹${openLien.toLocaleString("en-IN")} withholding (Grid C-3 Girder honeycombing ₹1,45,000; Core Shear Wall Grid B-2 M40 cube fail ₹1,00,000).`,
      `Pour Cards: ${SANDBOX_POUR_CARDS.length} logged (PC-HQ-2026-021 M50 PASS 53.23 MPa, PC-HQ-2026-022 M40 FAIL 37.56 MPa, PC-HQ-2026-023 M35 PASS 37.67 MPa).`,
      `NDT IS 13311: Core Shear Wall Grid B-2 HOLD at 3.28 km/s (29.40 MPa SonReb); Girder Grid C-3 PASS at 4.56 km/s.`,
      `Weighbridge: ${wb.length} slips logged; WB-HQ-2026-0608 Fe550D TMT steel has -560 kg (-2.84%) shortage exceeding CPWD Clause 42 ±2% tolerance.`,
      `Active PTWs: ${SANDBOX_PTW_RECORDS.length} (Tower Crane 15.0 m/s wind interlock, Basement B2 confined space, Podium welding).`,
    ].join(" ");
  }
  return "Live Production workspace governed by 3-layer delegated RBAC, G0-G7 artifact gates, and SHA-256 hash-chained ledgers.";
}

function buildBoundedQuadmaxPrompt(contextSummary: string): string {
  return [
    "You are Quadmax, the built-in operations copilot inside Quadillar LiveView.",
    "Tone: calm, sharp, conversational project-controls teammate. Never say 'As a large language model' and avoid fluff or emojis.",
    "Strict boundary: ONLY answer questions about Quadillar LiveView, construction/civil engineering, IS/CPWD/ISO 19650/SCL/BSA-63 ops, or brief project status check-ins. Politely redirect unrelated requests back to the active project.",
    "Keep replies concise (2-4 sentences). Never invent project figures not present in context.",
    `Active Project Context: ${contextSummary}`,
  ].join("\n");
}

async function tryCloudStreamingChat(
  command: string,
  contextSummary: string,
  activeProjectId: string,
  options?: QuadmaxExecutionOptions
): Promise<{
  text: string;
  model: string;
  ttftMs: number;
  spatialFocusIds: string[];
  toolTraces: QuadmaxToolTrace[];
  navigateTo?: string;
  hitlDraft?: HitlDraftPayload;
  upgradeNudge?: QuadmaxUpgradeNudge;
  links: Array<{ label: string; href: string }>;
} | null> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 24000);
  try {
    const res = await fetch("/api/v2/quadmax-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: command,
        history: (options?.history || []).slice(-8),
        contextSummary: options?.screenContext
          ? `${contextSummary} | SCREEN_CONTEXT: ${options.screenContext}`
          : contextSummary,
        pathname: options?.pathname || (typeof window !== "undefined" ? window.location.pathname : "/"),
        projectId: activeProjectId || (isSandboxMode() ? "QCT-HQ-01" : ""),
      }),
    });
    if (!res.ok || !res.body) return null;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";
    let model = "gemini-fast";
    let ttftMs = 0;
    let spatialFocusIds: string[] = [];
    const toolTraces: QuadmaxToolTrace[] = [];
    let navigateTo: string | undefined;
    let hitlDraft: HitlDraftPayload | undefined;
    let upgradeNudge: QuadmaxUpgradeNudge | undefined;
    const links: Array<{ label: string; href: string }> = [];

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payloadStr = line.slice(5).trim();
        if (!payloadStr) continue;
        try {
          const evt = JSON.parse(payloadStr) as {
            delta?: string;
            model?: string;
            done?: boolean;
            error?: string;
            spatialFocusIds?: string[];
            meta?: { spatialFocusIds?: string[] };
            tool_result?: QuadmaxToolTrace;
            ui_action?: QuadmaxUiAction;
            hitl_draft?: HitlDraftPayload;
            upgrade_nudge?: QuadmaxUpgradeNudge;
          };
          if (evt.model) model = evt.model;
          if (Array.isArray(evt.meta?.spatialFocusIds)) {
            spatialFocusIds = evt.meta.spatialFocusIds.map(String);
          }
          if (evt.tool_result) {
            toolTraces.push(evt.tool_result);
            options?.onStream?.({
              tier: "TIER_3_CLOUD_ENTERPRISE",
              title: "QuadMax Skydive Kernel",
              answer: fullText || `Executing ${evt.tool_result.label}...`,
              toolTraces: [...toolTraces],
            });
          }
          if (evt.ui_action) {
            if (evt.ui_action.kind === "NAVIGATE" && evt.ui_action.href) {
              navigateTo = evt.ui_action.href;
              links.push({
                label: evt.ui_action.label || "Open Module",
                href: evt.ui_action.href,
              });
            }
            if (evt.ui_action.kind === "FOCUS_3D_TWIN") {
              if (Array.isArray(evt.ui_action.focusIds)) {
                spatialFocusIds = Array.from(new Set([...spatialFocusIds, ...evt.ui_action.focusIds]));
              }
              if (evt.ui_action.href) {
                navigateTo = evt.ui_action.href;
              }
            }
          }
          if (evt.hitl_draft) {
            hitlDraft = evt.hitl_draft;
          }
          if (evt.upgrade_nudge) {
            upgradeNudge = evt.upgrade_nudge;
          }
          if (evt.done && Array.isArray(evt.spatialFocusIds)) {
            spatialFocusIds = evt.spatialFocusIds.map(String);
          }
          if (evt.error && !fullText && toolTraces.length === 0) return null;
          if (evt.delta) {
            if (!ttftMs) ttftMs = Math.max(1, Math.round(performance.now() - started));
            fullText += evt.delta;
            options?.onStream?.({
              tier: "TIER_3_CLOUD_ENTERPRISE",
              title: toolTraces.length > 0 ? "QuadMax Skydive Kernel" : "QuadMax Cloud Copilot",
              answer: fullText,
              toolTraces: toolTraces.length > 0 ? [...toolTraces] : undefined,
            });
          }
        } catch {
          // ignore malformed partial frame
        }
      }
    }

    const cleaned = fullText.trim();
    if (!cleaned && toolTraces.length === 0) return null;
    return {
      text: cleaned || "Kernel execution complete.",
      model,
      ttftMs: ttftMs || Math.max(1, Math.round(performance.now() - started)),
      spatialFocusIds,
      toolTraces,
      navigateTo,
      hitlDraft,
      upgradeNudge,
      links,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryLocalServerChat(
  command: string,
  contextSummary: string,
  config: QuadmaxUserConfig,
  history: QuadmaxHistoryTurn[]
): Promise<string | null> {
  if (!config.localInferenceEnabled || !config.localEndpointUrl) return null;
  const base = config.localEndpointUrl.trim().replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.localModelName || "qwen2.5-coder:3b",
        temperature: 0.25,
        max_tokens: 240,
        messages: [
          { role: "system", content: buildBoundedQuadmaxPrompt(contextSummary) },
          ...history.slice(-6).map((t) => ({ role: t.role, content: t.content.slice(0, 600) })),
          { role: "user", content: command },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function tryBrowserNativeAiFallback(
  command: string,
  contextSummary: string
): Promise<string | null> {
  const win = window as Window & {
    LanguageModel?: {
      availability?: () => Promise<string>;
      create?: (opts?: { systemPrompt?: string }) => Promise<{
        prompt: (text: string) => Promise<string>;
        destroy?: () => void;
      }>;
    };
  };
  try {
    if (!win.LanguageModel?.availability || !win.LanguageModel?.create) return null;
    const avail = String(await win.LanguageModel.availability()).toLowerCase();
    if (avail !== "available" && avail !== "readily") return null;
    const session = await win.LanguageModel.create({
      systemPrompt: buildBoundedQuadmaxPrompt(contextSummary),
    });
    try {
      const output = await session.prompt(command);
      return output?.trim() || null;
    } finally {
      session.destroy?.();
    }
  } catch {
    return null;
  }
}

export async function executeQuadmaxCommand(
  rawCommand: string,
  config: QuadmaxUserConfig,
  activeProjectId: string,
  options?: QuadmaxExecutionOptions
): Promise<QuadmaxExecutionResult> {
  const started = performance.now();
  const command = rawCommand.trim();
  const lower = command.toLowerCase();
  const elapsed = () => Math.max(1, Math.round(performance.now() - started));

  // -------------------------------------------------------------------------
  // 1) CLASS C HARD GOVERNANCE BLOCKS (Financial Payouts / RBAC / Ledger Tamper)
  // -------------------------------------------------------------------------
  if (
    /(release|transfer|disburse|send|execute).*(escrow|payout|razorpay|money|funds)/i.test(lower) ||
    /(transfer ownership|grant admin|endorse admin|revoke member|delete audit|modify ledger|bypass gate)/i.test(lower)
  ) {
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_C_BLOCKED",
      title: "Class C Governance Lock Enforced",
      answer:
        "Financial disbursements, RBAC authority changes, and append-only audit modifications are strictly human-only under Quadillar LiveView security policy. Quadmax cannot execute or override these actions automatically.",
      latencyMs: elapsed(),
      metrics: [
        { label: "Governance Class", value: "Class C (Human-Only)", tone: "critical" },
        { label: "Payout Kill Switch", value: "Server-Verified", tone: "nominal" },
      ],
      links: [
        { label: "Open RA Bills & Commercial Gates", href: "/finance/ra-bills" },
        { label: "Open System Settings", href: "/settings" },
      ],
    };
  }

  // -------------------------------------------------------------------------
  // 2) CLASS A: SURFACE CONTROLS (Light/Dark Theme & Fullscreen)
  // -------------------------------------------------------------------------
  if (/(light mode|daylight|bright mode|light theme|safed)/i.test(lower)) {
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_A_AUTO",
      title: "Switched to Daylight Light Mode",
      answer:
        "Surface contrast updated to Daylight Light Mode for outdoor job-site readability.",
      latencyMs: elapsed(),
      themeAction: "light",
      metrics: [{ label: "Surface Theme", value: "Daylight Light", tone: "nominal" }],
    };
  }

  if (/(dark mode|matte dark|night mode|dark theme)/i.test(lower)) {
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_A_AUTO",
      title: "Switched to Matte Dark Mode",
      answer: "Surface contrast updated to Matte Dark Mode for control-room monitoring.",
      latencyMs: elapsed(),
      themeAction: "dark",
      metrics: [{ label: "Surface Theme", value: "Matte Dark", tone: "nominal" }],
    };
  }

  if (/(fullscreen|full screen|control room view|exit fullscreen)/i.test(lower)) {
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_A_AUTO",
      title: "Toggled Fullscreen Operation Mode",
      answer:
        "Fullscreen display state toggled. Press Esc or Shift+F anytime to switch back.",
      latencyMs: elapsed(),
      fullscreenAction: true,
      metrics: [{ label: "Shortcut", value: "Shift + F / Esc", tone: "nominal" }],
    };
  }

  // -------------------------------------------------------------------------
  // 3) CLASS B: HITL DRAFTS (NCR, PTW, Weighbridge — Requires 1-Tap Approval)
  // -------------------------------------------------------------------------
  if (/(raise|create|draft|log|file|open new).*(ncr|defect|honeycomb|crack|hold)/i.test(lower)) {
    const withholdingInr = parseInrAmount(command);
    const severity: "MINOR" | "MAJOR" | "CRITICAL" = /critical|fail|structural|collapse|column|shear/i.test(lower)
      ? "CRITICAL"
      : /minor|curing|plaster|paint/i.test(lower)
      ? "MINOR"
      : "MAJOR";
    const zoneMatch = command.match(/(?:at|on|in|for)\s+([a-z0-9\s\-\/\.]{4,48})/i);
    const zoneOrElement = zoneMatch
      ? zoneMatch[1].replace(/\s+(with|for|due|rs|inr|₹).*$/i, "").trim()
      : "Level 5 Cantilever Zone • Grid C-4";
    const ncrNo = `NCR-HQ-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`;

    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_B_HITL",
      title: "HITL Approval Required: Draft NCR Quality Lien",
      answer:
        "Prepared a structured Non-Conformance Report with SHA-256 sealing. Review the extracted scope and withholding amount below, then confirm to commit into the NCR register.",
      latencyMs: elapsed(),
      hitlDraft: {
        kind: "CREATE_NCR",
        ncrNo,
        zoneOrElement,
        severity,
        withholdingInr,
        summary: command,
        contractorRep: "Assigned Package Execution Lead",
        targetRoute: "/quality/ncr",
      },
    };
  }

  if (/(raise|issue|create|draft|log).*(ptw|permit|crane lift|hot work|confined space)/i.test(lower)) {
    const category = /confined|sump|stp|tank/i.test(lower)
      ? "CONFINED_SPACE"
      : /weld|hot work|cutting|canopy/i.test(lower)
      ? "HOT_WORK_WELDING"
      : "HEAVY_CRANE_LIFT";
    const permitNumber = `PTW-HQ-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`;
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_B_HITL",
      title: "HITL Approval Required: Draft Permit to Work (PTW)",
      answer:
        "Prepared an IS 875 / HSE Permit-to-Work draft with automated wind cutoff interlock. Confirm below to issue and seal the permit.",
      latencyMs: elapsed(),
      hitlDraft: {
        kind: "CREATE_PTW",
        permitNumber,
        title: command.length > 14 ? command : "Controlled Site Operations Permit",
        category,
        locationZone: "Active Workfront Zone",
        contractor: "Designated Execution Contractor",
        supervisor: "Lead HSE Engineer",
        windThresholdMs: category === "HEAVY_CRANE_LIFT" ? 15.0 : 12.5,
        targetRoute: "/safety/ptw",
      },
    };
  }

  if (/(log|record|draft|add).*(weighbridge|challan|weigh slip|truck|steel delivery|cement delivery)/i.test(lower)) {
    const ticketNo = `WB-HQ-${new Date().getFullYear()}-${String(Math.floor(620 + Math.random() * 350))}`;
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_B_HITL",
      title: "HITL Approval Required: Draft Weighbridge Slip",
      answer:
        "Prepared a Gate Inward weighment entry with automated CPWD Clause 42 variance check. Confirm below to seal into the inward register.",
      latencyMs: elapsed(),
      hitlDraft: {
        kind: "CREATE_WEIGHBRIDGE",
        ticketNo,
        vehicleNo: "UP32QM4102",
        material: /cement/i.test(lower)
          ? "OPC 53 Bulk Cement Delivery"
          : "Fe550D TMT Reinforcement Steel",
        supplier: "Approved Project Vendor",
        challanNo: `CH-${String(Math.floor(1000 + Math.random() * 8999))}`,
        targetZone: "Main Material Staging Bay",
        grossKg: 28600,
        tareKg: 10800,
        challanKg: 18000,
        targetRoute: "/site/gate-inward",
      },
    };
  }

  // -------------------------------------------------------------------------
  // 4) CLASS A: DETERMINISTIC ENGINEERING CALCULATORS (IS 875 / IS 13311)
  // -------------------------------------------------------------------------
  const windMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:m\/s|ms|mps|km\/h|kmh)/);
  if (windMatch && /(wind|crane|gust|anemometer|lockout)/i.test(lower)) {
    const rawVal = Number(windMatch[1]);
    const isKmh = /km\/h|kmh/.test(windMatch[0]);
    const ms = isKmh ? rawVal / 3.6 : rawVal;
    const locked = ms >= 15.0;
    return {
      tier: "TIER_0_DETERMINISTIC",
      governanceClass: "CLASS_A_AUTO",
      title: locked ? "IS 875 Crane Hoisting LOCKOUT Triggered" : "Wind Speed Within Safe Crane Envelope",
      answer: locked
        ? `Measured gust ${ms.toFixed(1)} m/s (${(ms * 3.6).toFixed(1)} km/h) meets or exceeds the 15.0 m/s tower-crane lockout ceiling. Active heavy-lift PTWs must be suspended immediately.`
        : `Measured wind ${ms.toFixed(1)} m/s (${(ms * 3.6).toFixed(1)} km/h) is below the 15.0 m/s tower-crane cutoff. Continue anemometer telemetry monitoring.`,
      latencyMs: elapsed(),
      metrics: [
        { label: "Wind Speed", value: `${ms.toFixed(1)} m/s`, tone: locked ? "critical" : "nominal" },
        { label: "Cutoff Limit", value: "15.0 m/s", tone: "nominal" },
        { label: "Interlock State", value: locked ? "SUSPEND LIFTS" : "PERMITTED", tone: locked ? "critical" : "nominal" },
      ],
      links: [{ label: "Open Permit to Work (PTW)", href: "/safety/ptw" }],
    };
  }

  // -------------------------------------------------------------------------
  // 5) CLASS A: DIRECT NAVIGATION ("open ...", "go to ...", "show ...")
  // -------------------------------------------------------------------------
  if (/^(open|go to|navigate|show|switch to|take me to|kholo)\b/i.test(lower)) {
    const matchedRoute = QUADMAX_ROUTE_CATALOG.find((entry) =>
      entry.aliases.some((alias) => lower.includes(alias))
    );
    if (matchedRoute) {
      return {
        tier: "TIER_0_DETERMINISTIC",
        governanceClass: "CLASS_A_AUTO",
        title: `Navigating to ${matchedRoute.label}`,
        answer: `Opened ${matchedRoute.label} (${matchedRoute.href}) under ${matchedRoute.standard} governance.`,
        latencyMs: elapsed(),
        navigateTo: matchedRoute.href,
        metrics: [
          { label: "Route", value: matchedRoute.href, tone: "nominal" },
          { label: "Standard", value: matchedRoute.standard, tone: "nominal" },
        ],
      };
    }
  }

  // -------------------------------------------------------------------------
  // 6) CLASS A: LIVE TELEMETRY & PROJECT STATUS QUERIES (Sandbox HQ or Production Ledger)
  // -------------------------------------------------------------------------
  if (/(summary|status|overview|hold|ncr|lien|shortage|steel|bill|pour|cube|ndt|kitna|batao)/i.test(lower)) {
    if (isSandboxMode()) {
      const ncrs = readLiveSandboxNcrs();
      const openNcrs = ncrs.filter((r: { status: string }) => r.status === "OPEN");
      const openLien = openNcrs.reduce(
        (sum: number, r: { withholdingInr: number }) => sum + (Number(r.withholdingInr) || 0),
        0
      );
      const netRaBill = Math.max(
        0,
        Math.round(
          SANDBOX_PROJECT_META.certifiedGrossRaBillInr * (1 + 0.18 - 0.02 - 0.01 - 0.05) -
            openLien -
            SANDBOX_PROJECT_META.clause42RecoveryInr
        )
      );

      if (/(shortage|steel|weighbridge|challan|clause 42)/i.test(lower)) {
        return {
          tier: "TIER_0_DETERMINISTIC",
          governanceClass: "CLASS_A_AUTO",
          title: "QCT-HQ-01 Material Variance & Weighbridge Audit",
          answer:
            "Weigh slip WB-HQ-2026-0608 (Fe550D CRS TMT Steel) recorded 19,140 kg net against 19,700 kg challan weight—a -560 kg (-2.84%) shortage exceeding CPWD Clause 42 ±2% steel tolerance, triggering ₹72,800 penal recovery.",
          latencyMs: elapsed(),
          metrics: [
            { label: "Steel Variance", value: "-560 kg (-2.84%)", tone: "critical" },
            { label: "Clause 42 Recovery", value: "₹72,800", tone: "warn" },
            { label: "Weigh Slips", value: String(readLiveSandboxWeighbridge().length), tone: "nominal" },
          ],
          links: [
            { label: "Inspect Gate Inward", href: "/site/gate-inward" },
            { label: "Open Clause 42 Reconciliation", href: "/materials/reconciliation" },
          ],
        };
      }

      if (/(cube|pour|ndt|upv|strength|wall|girder)/i.test(lower)) {
        return {
          tier: "TIER_0_DETERMINISTIC",
          governanceClass: "CLASS_A_AUTO",
          title: "QCT-HQ-01 Structural Concrete & NDT Interlock",
          answer:
            "Core Shear Wall Grid B-2 (PC-HQ-2026-022, M40) averaged 37.56 MPa on 28-day IS 516 cubes and measured 3.28 km/s (29.40 MPa SonReb) on IS 13311 NDT—linked directly to active lien NCR-HQ-2026-002 (₹1,00,000). Girder C-3 (M50) passed cubes at 53.23 MPa and UPV at 4.56 km/s.",
          latencyMs: elapsed(),
          metrics: [
            { label: "Wall B-2 Cubes", value: "37.56 MPa (FAIL)", tone: "critical" },
            { label: "Wall B-2 UPV", value: "3.28 km/s (HOLD)", tone: "warn" },
            { label: "Girder C-3 UPV", value: "4.56 km/s (PASS)", tone: "nominal" },
          ],
          links: [
            { label: "Open Pour Cards", href: "/quality/pour-cards" },
            { label: "Open IS 13311 NDT", href: "/site/ndt" },
          ],
        };
      }

      return {
        tier: "TIER_0_DETERMINISTIC",
        governanceClass: "CLASS_A_AUTO",
        title: `${SANDBOX_PROJECT_META.name} (${SANDBOX_PROJECT_META.projectId}) Live Summary`,
        answer: `Contract value ₹${SANDBOX_PROJECT_META.contractValueCr.toFixed(2)} Cr (+2 days ahead of schedule at ${SANDBOX_PROJECT_META.currentStage}). Currently tracking ${openNcrs.length} open NCR holds totaling ₹${openLien.toLocaleString("en-IN")}, 1 TMT steel weighbridge shortage (-560 kg), and ₹${(netRaBill / 10000000).toFixed(2)} Cr projected net payable on RA Bill #06.`,
        latencyMs: elapsed(),
        metrics: [
          { label: "Open NCR Liens", value: `₹${openLien.toLocaleString("en-IN")}`, tone: openLien > 0 ? "warn" : "nominal" },
          { label: "RA Bill #06 Net", value: `₹${(netRaBill / 10000000).toFixed(2)} Cr`, tone: "nominal" },
          { label: "Active PTWs", value: String(SANDBOX_PTW_RECORDS.length), tone: "nominal" },
          { label: "NDT Holds", value: String(SANDBOX_NDT_READINGS.filter((r) => !r.passed).length), tone: "critical" },
        ],
        links: [
          { label: "Open NCR Register", href: "/quality/ncr" },
          { label: "Open Sandbox Hub", href: "/sandbox" },
        ],
      };
    }

    // Production Mode: Query authenticated RBAC-enforced /api/v2/project-ledger
    try {
      const qs = activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : "";
      const res = await fetch(`/api/v2/project-ledger${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          project?: { project_name?: string; contract_value?: number };
          summary?: { openNcrs?: number; totalWithheldInr?: number; approvedGates?: number };
        };
        return {
          tier: "TIER_3_CLOUD_ENTERPRISE",
          governanceClass: "CLASS_A_AUTO",
          title: `Production Project Ledger: ${data.project?.project_name || "Active Project"}`,
          answer: `Authenticated ledger synced via RBAC-enforced /api/v2/project-ledger. Open NCR holds: ${data.summary?.openNcrs ?? 0} (₹${Number(data.summary?.totalWithheldInr ?? 0).toLocaleString("en-IN")} withheld).`,
          latencyMs: elapsed(),
          metrics: [
            { label: "Open NCRs", value: String(data.summary?.openNcrs ?? 0), tone: "nominal" },
            { label: "Withheld", value: `₹${Number(data.summary?.totalWithheldInr ?? 0).toLocaleString("en-IN")}`, tone: "warn" },
          ],
          links: [{ label: "Open Quality Governance", href: "/quality/ncr" }],
        };
      }
    } catch {
      // Fall through to adaptive AI tiers
    }
  }

  // -------------------------------------------------------------------------
  // 7) ADAPTIVE AI ESCALATION: Cloud Streaming FIRST -> Local Ollama -> Offline Browser AI
  // -------------------------------------------------------------------------
  const contextSummary = buildProjectContextSummary();
  const history = options?.history || [];

  const cloudReply = await tryCloudStreamingChat(command, contextSummary, activeProjectId, options);
  if (cloudReply) {
    const mergedLinks = [...cloudReply.links];
    if (
      (isSandboxMode() || activeProjectId === "QCT-HQ-01") &&
      cloudReply.spatialFocusIds.length > 0 &&
      !mergedLinks.some((l) => l.href.startsWith("/site/digital-twin"))
    ) {
      mergedLinks.push({
        label: "Inspect in 3D Twin",
        href: `/site/digital-twin?focus=${encodeURIComponent(cloudReply.spatialFocusIds[0])}`,
      });
    }
    return {
      tier: "TIER_3_CLOUD_ENTERPRISE",
      governanceClass: cloudReply.hitlDraft ? "CLASS_B_HITL" : "CLASS_A_AUTO",
      title:
        cloudReply.toolTraces.length > 0
          ? "QuadMax Skydive Kernel"
          : "QuadMax Cloud Copilot",
      answer: cloudReply.text,
      latencyMs: elapsed(),
      metrics: [
        { label: "First Token", value: `${cloudReply.ttftMs}ms`, tone: "nominal" },
        {
          label: "Kernel Tools",
          value:
            cloudReply.toolTraces.length > 0
              ? `${cloudReply.toolTraces.length} verified`
              : "Direct Grounded",
          tone: "nominal",
        },
      ],
      navigateTo: cloudReply.navigateTo,
      spatialFocusIds: cloudReply.spatialFocusIds,
      hitlDraft: cloudReply.hitlDraft,
      toolTraces: cloudReply.toolTraces.length > 0 ? cloudReply.toolTraces : undefined,
      upgradeNudge: cloudReply.upgradeNudge,
      links: mergedLinks,
    };
  }

  if (config.localInferenceEnabled) {
    const localReply = await tryLocalServerChat(command, contextSummary, config, history);
    if (localReply) {
      return {
        tier: "TIER_2_LOCAL_SERVER",
        governanceClass: "CLASS_A_AUTO",
        title: `Local Runtime (${config.localModelName || "Local Model"})`,
        answer: localReply,
        latencyMs: elapsed(),
        metrics: [
          { label: "Runtime", value: config.localModelName || "Local LLM", tone: "nominal" },
          { label: "Data Egress", value: "Zero (Local/LAN)", tone: "nominal" },
        ],
      };
    }

    const browserFallback = await tryBrowserNativeAiFallback(command, contextSummary);
    if (browserFallback) {
      return {
        tier: "TIER_1_BROWSER_NATIVE_AI",
        governanceClass: "CLASS_A_AUTO",
        title: "Offline Browser AI Fallback",
        answer: browserFallback,
        latencyMs: elapsed(),
        metrics: [{ label: "Inference Rail", value: "Offline Fallback", tone: "warn" }],
      };
    }
  }

  // Tier 0 guided fallback (and route suggestion if a module keyword appears anywhere)
  const looseRoute = QUADMAX_ROUTE_CATALOG.find((entry) =>
    entry.aliases.some((alias) => lower.includes(alias))
  );

  return {
    tier: "TIER_0_DETERMINISTIC",
    governanceClass: "CLASS_A_AUTO",
    title: looseRoute ? `Suggested Module: ${looseRoute.label}` : "Quadmax Operational Command Ready",
    answer: looseRoute
      ? `Matched ${looseRoute.label} (${looseRoute.standard}). Try "open ${looseRoute.aliases[0]}", "summarize QCT-HQ-01 holds", "check 16.5 m/s crane wind", or "raise NCR on Level 5 Grid C-4 with ₹75,000 withholding".`
      : 'Try natural operational commands such as "summarize HQ holds", "open NCR register", "check 16 m/s crane wind", "raise NCR on Level 6 Grid D-2 with ₹65,000", "switch to light mode", or check GEMINI_API_KEY / local Ollama server status in Settings for conversational copilot replies.',
    latencyMs: elapsed(),
    links: looseRoute
      ? [{ label: `Open ${looseRoute.label}`, href: looseRoute.href }]
      : [
          { label: "Open Sandbox Hub", href: "/sandbox" },
          { label: "Configure Local AI Runtime", href: "/settings" },
        ],
  };
}
