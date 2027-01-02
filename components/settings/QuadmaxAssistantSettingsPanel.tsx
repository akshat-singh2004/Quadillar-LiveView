"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  HelpCircle,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import {
  DEFAULT_QUADMAX_CONFIG,
  pingLocalInferenceEndpoint,
  QuadmaxPreflightReport,
  QuadmaxUserConfig,
  readQuadmaxConfig,
  runQuadmaxHardwarePreflight,
  saveQuadmaxConfig,
} from "@/lib/quadmax/hardwarePreflight";

export function QuadmaxAssistantSettingsPanel({
  compact = false,
  onOpenAssistant,
}: {
  compact?: boolean;
  onOpenAssistant?: () => void;
}) {
  const [config, setConfig] = useState<QuadmaxUserConfig>(DEFAULT_QUADMAX_CONFIG);
  const [preflight, setPreflight] = useState<QuadmaxPreflightReport | null>(null);
  const [checking, setChecking] = useState(true);
  const [showRequirements, setShowRequirements] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [pingStatus, setPingStatus] = useState<{
    ok: boolean;
    message: string;
    models?: string[];
  } | null>(null);

  const runCheck = async () => {
    setChecking(true);
    const report = await runQuadmaxHardwarePreflight();
    setPreflight(report);
    const stored = readQuadmaxConfig();

    // Enforce hardware safety lock if device drops below minimum spec
    const sanitized: QuadmaxUserConfig = {
      ...stored,
      enabled: report.assistantEligible ? stored.enabled : false,
      localInferenceEnabled:
        report.assistantEligible &&
        (report.localInferenceHardwareEligible || stored.localEndpointVerified)
          ? stored.localInferenceEnabled
          : false,
      lowMemoryFieldMode:
        stored.lowMemoryFieldMode || report.recommendLowMemoryMode,
    };
    setConfig(sanitized);
    saveQuadmaxConfig(sanitized);
    setChecking(false);
  };

  useEffect(() => {
    void runCheck();
  }, []);

  const updateConfig = (patchObj: Partial<QuadmaxUserConfig>) => {
    const next: QuadmaxUserConfig = { ...config, ...patchObj };
    setConfig(next);
    saveQuadmaxConfig(next);
  };

  const handleTestEndpoint = async () => {
    setPinging(true);
    setPingStatus(null);
    const res = await pingLocalInferenceEndpoint(config.localEndpointUrl);
    setPinging(false);
    if (res.ok) {
      const preferredModel =
        res.models.find((m) => /gemma|qwen|llama|mistral|muse/i.test(m)) ||
        res.models[0] ||
        config.localModelName;
      updateConfig({
        localEndpointVerified: true,
        localModelName: preferredModel,
      });
      setPingStatus({
        ok: true,
        message: `Connected. Detected ${res.models.length || 1} model(s).`,
        models: res.models,
      });
    } else {
      updateConfig({ localEndpointVerified: false });
      setPingStatus({
        ok: false,
        message: res.error || "Connection failed.",
      });
    }
  };

  const assistantEligible = Boolean(preflight?.assistantEligible);
  const localEligible = Boolean(
    assistantEligible &&
      (preflight?.localInferenceHardwareEligible || config.localEndpointVerified)
  );

  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-zinc-900/60 ${
        compact ? "p-4 space-y-4" : "p-5 sm:p-6 space-y-5"
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl border border-sky-500/30 bg-sky-500/10 flex items-center justify-center text-sky-300 shrink-0">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-white">
                Quadmax Agentic Operations Assistant
              </h2>
              {checking ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-mono text-zinc-400">
                  <Loader2 className="h-3 w-3 animate-spin" /> Running Preflight…
                </span>
              ) : assistantEligible ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> Device Compatible
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-mono text-red-300">
                  <Lock className="h-3 w-3" /> Device Below Minimum Specification
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Opt-in Model Context Protocol (MCP) tool orchestration, multimodal voice-to-action
              intake, and Human-in-the-Loop (HITL) approval gates.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRequirements((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-2.5 py-1.5 text-xs font-mono text-zinc-200 transition cursor-pointer"
            title="Inspect Capabilities & Hardware Requirements"
            aria-expanded={showRequirements}
          >
            <HelpCircle className="h-3.5 w-3.5 text-sky-400" />
            <span>Requirements & Specs</span>
          </button>
          <button
            type="button"
            onClick={() => void runCheck()}
            className="inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
            title="Re-run Hardware Compatibility Preflight"
            aria-label="Re-run Hardware Compatibility Preflight"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Apple-Grade Command Rail & Autonomous Reporting Controls */}
      <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/75 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-zinc-100">
              Command Rail & Autonomous Reporting
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Control how QuadMax stays docked, reports on launch, filters sensor signals, and formats briefs.
            </p>
          </div>
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-950 transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Command Rail
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Automatic Reporting on App Launch */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="text-[11px] font-medium text-zinc-200">
              Automatic Reporting When App Opens
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
              {(
                [
                  { id: "off", label: "Off" },
                  { id: "urgent_only", label: "Urgent Only" },
                  { id: "full_digest", label: "Full Digest" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateConfig({ autoBriefOnLaunch: opt.id })}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition cursor-pointer ${
                    config.autoBriefOnLaunch === opt.id
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Briefing Style & Density */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="text-[11px] font-medium text-zinc-200">
              Briefing Persona & Density
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
              {(
                [
                  { id: "executive", label: "Executive" },
                  { id: "engineer", label: "Engineer" },
                  { id: "field_hinglish", label: "Hinglish" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateConfig({ responseStyle: opt.id })}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition cursor-pointer ${
                    config.responseStyle === opt.id
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Signals Severity Filter */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="text-[11px] font-medium text-zinc-200">
              Unified Signals Feed Threshold
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
              {(
                [
                  { id: "all", label: "All Signals" },
                  { id: "warn_and_critical", label: "Warn+" },
                  { id: "critical_only", label: "Critical" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateConfig({ signalSeverityFilter: opt.id })}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition cursor-pointer ${
                    config.signalSeverityFilter === opt.id
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Persistent Behavior Toggles */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2.5">
            {(
              [
                {
                  key: "alwaysDockedDesktop",
                  label: "Keep QuadMax docked open on desktop",
                },
                {
                  key: "ambientIdlePrompts",
                  label: "Show ambient cross-site prompts when idle",
                },
                {
                  key: "autoExpandOnCritical",
                  label: "Auto-expand rail on Critical Interlock (423 / Wind)",
                },
              ] as const
            ).map((row) => (
              <label
                key={row.key}
                className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer"
              >
                <span>{row.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(config[row.key])}
                  onChange={(e) => updateConfig({ [row.key]: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Always-Accessible ? Requirements & Live Hardware Diagnostic Matrix */}
      {showRequirements && (
        <div className="rounded-xl border border-sky-500/25 bg-zinc-950/90 p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-sky-300">
                What Quadmax Does & Minimum Device Specification
              </div>
              <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                Quadmax executes natural-language navigation, real-time NCR/Pour Card/Weighbridge
                diagnostics, and draft creation across LiveView via typed MCP tools. Write actions
                always pause at a <strong>Human-in-the-Loop (HITL) Approval Gate</strong>, while
                escrow disbursements and RBAC edits remain strictly human-only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRequirements(false)}
              className="rounded-md p-1 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Close Requirements Panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 space-y-1">
              <div className="font-mono text-[11px] font-semibold text-zinc-100">
                Tier 0 + Hybrid Cloud Assistant (Checkbox 1)
              </div>
              <div className="text-zinc-400">
                Requires <strong>≥ 4 GB RAM</strong> (or 4+ core Safari/Firefox device), HTTPS
                secure context, WebCrypto (SHA-256), and IndexedDB. Zero AI weights downloaded to
                the browser.
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 space-y-1">
              <div className="font-mono text-[11px] font-semibold text-zinc-100">
                On-Device / Site-Server Inference (Checkbox 2)
              </div>
              <div className="text-zinc-400">
                Requires <strong>Chrome Built-in AI</strong>, OR <strong>≥ 8 GB RAM + WebGPU</strong>,
                OR a reachable <strong>Local / Site-Office LAN Runtime</strong> (Ollama / LiteRT-LM
                serving Gemma 4 or Qwen3.5).
              </div>
            </div>
          </div>

          {preflight && (
            <div className="overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[10px] uppercase text-zinc-400">
                  <tr>
                    <th className="p-2.5">Hardware / Runtime Check</th>
                    <th className="p-2.5">Detected</th>
                    <th className="p-2.5">Minimum Spec</th>
                    <th className="p-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {preflight.checks.map((row) => (
                    <tr key={row.id}>
                      <td className="p-2.5 font-medium text-zinc-200">{row.label}</td>
                      <td className="p-2.5 font-mono text-[11px] text-zinc-300">{row.detected}</td>
                      <td className="p-2.5 text-zinc-400">{row.requirement}</td>
                      <td className="p-2.5 text-right">
                        {row.status === "PASS" ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> PASS
                          </span>
                        ) : row.status === "FAIL" ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-red-300">
                            <XCircle className="h-3 w-3" /> FAIL
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] text-zinc-400">INFO</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Checkbox 1: Enable Quadmax Agentic Operations Assistant */}
      <div className="space-y-3">
        <div
          className={`rounded-xl border p-3.5 transition ${
            assistantEligible
              ? "border-zinc-800 bg-zinc-950/70"
              : "border-zinc-800/60 bg-zinc-950/40 opacity-60"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <label
              className={`flex items-start gap-3 ${
                assistantEligible ? "cursor-pointer" : "cursor-not-allowed"
              }`}
            >
              <input
                type="checkbox"
                checked={assistantEligible && config.enabled}
                disabled={!assistantEligible || checking}
                onChange={(e) => updateConfig({ enabled: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-zinc-600 accent-sky-400 disabled:cursor-not-allowed"
              />
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-medium text-white flex items-center gap-2">
                  <span>Enable Quadmax Agentic Operations Assistant</span>
                  <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                    Ctrl+J
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  {assistantEligible
                    ? "Loads the lazy-bundled command & voice assistant (<18 KB) with Tier 0 instant routing and HITL safety gates."
                    : preflight?.ineligibleReason ||
                      "Disabled on devices below 4 GB RAM to guarantee stable field performance."}
                </p>
              </div>
            </label>

            <button
              type="button"
              onClick={() => setShowRequirements(true)}
              className="shrink-0 rounded-full p-1 text-zinc-400 hover:text-sky-300 cursor-pointer"
              title="Why is this enabled or disabled? View hardware requirements."
              aria-label="View Quadmax hardware requirements"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Checkbox 2: Enable Local On-Device / Site-Server Inference */}
        <div
          className={`rounded-xl border p-3.5 space-y-3 transition ${
            localEligible && config.enabled
              ? "border-zinc-800 bg-zinc-950/70"
              : "border-zinc-800/60 bg-zinc-950/40 opacity-65"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <label
              className={`flex items-start gap-3 ${
                localEligible && config.enabled ? "cursor-pointer" : "cursor-not-allowed"
              }`}
            >
              <input
                type="checkbox"
                checked={localEligible && config.enabled && config.localInferenceEnabled}
                disabled={!localEligible || !config.enabled}
                onChange={(e) =>
                  updateConfig({ localInferenceEnabled: e.target.checked })
                }
                className="mt-1 h-4 w-4 rounded border-zinc-600 accent-emerald-400 disabled:cursor-not-allowed"
              />
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-medium text-white flex flex-wrap items-center gap-2">
                  <span>Enable Local On-Device / Site-Office Server Inference</span>
                  <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                    Zero External Egress
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  {localEligible
                    ? "Routes open-ended queries to Chrome Built-in AI or your verified local/LAN runtime (Gemma 4 / Qwen3.5 via Ollama) before cloud fallback."
                    : "Requires Browser-Native Local AI, ≥ 8 GB RAM + WebGPU, or a verified Site-Office LAN endpoint below."}
                </p>
              </div>
            </label>

            <button
              type="button"
              onClick={() => setShowRequirements(true)}
              className="shrink-0 rounded-full p-1 text-zinc-400 hover:text-sky-300 cursor-pointer"
              title="Inspect local inference requirements"
              aria-label="Inspect local inference requirements"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>

          {/* Site-Office LAN / Local OpenAI-Compatible Endpoint Config */}
          {assistantEligible && config.enabled && (
            <div className="pl-7 pt-1 space-y-2 border-t border-zinc-800/70">
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 pt-2">
                <Server className="h-3.5 w-3.5 text-zinc-400" />
                <span>Optional Site-Office / Local OpenAI-Compatible Runtime (Run: node scripts/start-quadmax-lan-hub.mjs)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  value={config.localEndpointUrl}
                  onChange={(e) =>
                    updateConfig({
                      localEndpointUrl: e.target.value,
                      localEndpointVerified: false,
                    })
                  }
                  placeholder="http://localhost:11434/v1"
                  className="sm:col-span-6 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-zinc-500 focus:outline-none"
                />
                <input
                  value={config.localModelName}
                  onChange={(e) => updateConfig({ localModelName: e.target.value })}
                  placeholder="gemma4:e4b"
                  className="sm:col-span-3 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleTestEndpoint()}
                  disabled={pinging}
                  className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-mono text-zinc-100 cursor-pointer disabled:opacity-50 transition"
                >
                  {pinging ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Verify Endpoint"}
                </button>
              </div>
              {pingStatus && (
                <div
                  className={`text-[11px] font-mono flex items-center gap-1.5 ${
                    pingStatus.ok ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {pingStatus.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{pingStatus.message}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Checkbox 3: Low-Memory Field Optimization Mode + Voice Language */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.lowMemoryFieldMode}
              onChange={(e) => updateConfig({ lowMemoryFieldMode: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-zinc-600 accent-amber-400"
            />
            <div className="space-y-0.5">
              <div className="text-xs sm:text-sm font-medium text-white">
                Low-Memory Field Optimization Mode
              </div>
              <p className="text-[11px] text-zinc-400">
                Disables GPU backdrop blurs and heavy animations for smooth operation on 2 GB–4 GB
                site phones and older office desktops.
              </p>
            </div>
          </label>

          {assistantEligible && config.enabled && (
            <div className="flex items-center gap-2">
              <Mic className="h-3.5 w-3.5 text-zinc-400" />
              <select
                aria-label="QuadMax assistant option"
                value={config.voiceLanguage}
                onChange={(e) =>
                  updateConfig({
                    voiceLanguage: e.target.value === "hi-IN" ? "hi-IN" : "en-IN",
                  })
                }
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-mono text-zinc-200 focus:outline-none"
              >
                <option value="en-IN">Voice: English / Hinglish (en-IN)</option>
                <option value="hi-IN">Voice: Hindi (hi-IN)</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>RBAC Parity Enforced • Zero Idle Bundle When Unchecked</span>
        </div>

        {assistantEligible && config.enabled && onOpenAssistant && (
          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer transition"
          >
            <Sparkles className="h-3.5 w-3.5" /> Open Quadmax Assistant
          </button>
        )}
      </div>
    </div>
  );
}

export default QuadmaxAssistantSettingsPanel;
