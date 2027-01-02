"use client";

export type BuiltInAiAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable";

export interface PreflightCheckRow {
  id: string;
  label: string;
  detected: string;
  requirement: string;
  status: "PASS" | "FAIL" | "INFO";
}

export interface QuadmaxPreflightReport {
  checkedAt: string;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number;
  isSecureContext: boolean;
  hasWebCrypto: boolean;
  hasIndexedDb: boolean;
  hasWebGpu: boolean;
  webGpuAdapterLabel: string | null;
  hasVoiceInput: boolean;
  builtInAiStatus: BuiltInAiAvailability;
  storageQuotaMb: number | null;
  assistantEligible: boolean;
  localInferenceHardwareEligible: boolean;
  recommendLowMemoryMode: boolean;
  ineligibleReason: string | null;
  checks: PreflightCheckRow[];
}

export type QuadmaxAutoBriefMode = "off" | "urgent_only" | "full_digest";
export type QuadmaxResponseStyle = "executive" | "engineer" | "field_hinglish";
export type QuadmaxSignalFilter = "all" | "warn_and_critical" | "critical_only";

export interface QuadmaxUserConfig {
  enabled: boolean;
  localInferenceEnabled: boolean;
  lowMemoryFieldMode: boolean;
  voiceLanguage: "en-IN" | "hi-IN";
  localEndpointUrl: string;
  localModelName: string;
  localEndpointVerified: boolean;
  alwaysDockedDesktop: boolean;
  autoBriefOnLaunch: QuadmaxAutoBriefMode;
  ambientIdlePrompts: boolean;
  autoExpandOnCritical: boolean;
  responseStyle: QuadmaxResponseStyle;
  signalSeverityFilter: QuadmaxSignalFilter;
}

export const QUADMAX_CONFIG_KEY = "ql_quadmax_assistant_config_v1";
export const QUADMAX_CONFIG_EVENT = "quadillar:quadmax-config-changed";
export const QUADMAX_OPEN_EVENT = "quadillar:quadmax-open";

export const DEFAULT_QUADMAX_CONFIG: QuadmaxUserConfig = {
  enabled: true,
  localInferenceEnabled: false,
  lowMemoryFieldMode: false,
  voiceLanguage: "en-IN",
  localEndpointUrl: "http://localhost:11434/v1",
  localModelName: "gemma4:e4b",
  localEndpointVerified: false,
  alwaysDockedDesktop: true,
  autoBriefOnLaunch: "urgent_only",
  ambientIdlePrompts: true,
  autoExpandOnCritical: false,
  responseStyle: "executive",
  signalSeverityFilter: "all",
};

interface NavigatorCapabilities extends Navigator {
  deviceMemory?: number;
  gpu?: {
    requestAdapter?: () => Promise<{
      info?: { vendor?: string; architecture?: string; description?: string };
    } | null>;
  };
}

interface WindowWithCapabilities extends Window {
  LanguageModel?: {
    availability?: () => Promise<string>;
  };
  ai?: {
    languageModel?: {
      capabilities?: () => Promise<{ available?: string }>;
    };
  };
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
}

export function readQuadmaxConfig(): QuadmaxUserConfig {
  if (typeof window === "undefined") return { ...DEFAULT_QUADMAX_CONFIG };
  try {
    const raw = localStorage.getItem(QUADMAX_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_QUADMAX_CONFIG };
    const parsed = JSON.parse(raw) as Partial<QuadmaxUserConfig>;
    return {
      ...DEFAULT_QUADMAX_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_QUADMAX_CONFIG };
  }
}

export function saveQuadmaxConfig(next: QuadmaxUserConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(QUADMAX_CONFIG_KEY, JSON.stringify(next));
    window.dispatchEvent(
      new CustomEvent(QUADMAX_CONFIG_EVENT, { detail: next })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function runQuadmaxHardwarePreflight(): Promise<QuadmaxPreflightReport> {
  if (typeof window === "undefined") {
    return {
      checkedAt: new Date().toISOString(),
      deviceMemoryGb: null,
      hardwareConcurrency: 4,
      isSecureContext: true,
      hasWebCrypto: true,
      hasIndexedDb: true,
      hasWebGpu: false,
      webGpuAdapterLabel: null,
      hasVoiceInput: false,
      builtInAiStatus: "unavailable",
      storageQuotaMb: null,
      assistantEligible: false,
      localInferenceHardwareEligible: false,
      recommendLowMemoryMode: false,
      ineligibleReason: "Awaiting browser environment check.",
      checks: [],
    };
  }

  const nav = navigator as NavigatorCapabilities;
  const win = window as WindowWithCapabilities;

  const deviceMemoryGb =
    typeof nav.deviceMemory === "number" && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 2;
  const isSecureContext = Boolean(window.isSecureContext);
  const hasWebCrypto = Boolean(window.crypto && window.crypto.subtle);
  const hasIndexedDb = Boolean(window.indexedDB);
  const hasVoiceInput = Boolean(
    win.SpeechRecognition ||
      win.webkitSpeechRecognition ||
      typeof MediaRecorder !== "undefined"
  );

  let hasWebGpu = false;
  let webGpuAdapterLabel: string | null = null;
  try {
    if (nav.gpu && typeof nav.gpu.requestAdapter === "function") {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        hasWebGpu = true;
        const info = adapter.info;
        webGpuAdapterLabel =
          [info?.vendor, info?.architecture, info?.description]
            .filter(Boolean)
            .join(" ")
            .trim() || "Hardware WebGPU Adapter";
      }
    }
  } catch {
    hasWebGpu = false;
  }

  let builtInAiStatus: BuiltInAiAvailability = "unavailable";
  try {
    if (win.LanguageModel && typeof win.LanguageModel.availability === "function") {
      const state = String(await win.LanguageModel.availability()).toLowerCase();
      if (state === "available" || state === "readily") builtInAiStatus = "available";
      else if (state === "downloadable" || state === "after-download")
        builtInAiStatus = "downloadable";
      else if (state === "downloading") builtInAiStatus = "downloading";
    } else if (
      win.ai?.languageModel &&
      typeof win.ai.languageModel.capabilities === "function"
    ) {
      const cap = await win.ai.languageModel.capabilities();
      const state = String(cap?.available || "").toLowerCase();
      if (state === "readily" || state === "available") builtInAiStatus = "available";
      else if (state === "after-download") builtInAiStatus = "downloadable";
    }
  } catch {
    builtInAiStatus = "unavailable";
  }

  let storageQuotaMb: number | null = null;
  try {
    if (navigator.storage && typeof navigator.storage.estimate === "function") {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === "number" && est.quota > 0) {
        storageQuotaMb = Math.round(est.quota / (1024 * 1024));
      }
    }
  } catch {
    storageQuotaMb = null;
  }

  // Hard RAM lockout for <= 2 GB devices; Safari/Firefox fallback uses cores + WebGPU
  const memoryPass =
    deviceMemoryGb !== null
      ? deviceMemoryGb >= 4
      : hardwareConcurrency >= 4 || hasWebGpu;

  const coreRuntimePass = isSecureContext && hasWebCrypto && hasIndexedDb;
  const assistantEligible = memoryPass && coreRuntimePass;

  let ineligibleReason: string | null = null;
  if (!assistantEligible) {
    if (deviceMemoryGb !== null && deviceMemoryGb < 4) {
      ineligibleReason = `Detected ${deviceMemoryGb} GB device memory. Minimum 4 GB RAM is required to run the Quadmax Agentic Operations Assistant safely without browser memory pressure.`;
    } else if (!coreRuntimePass) {
      ineligibleReason =
        "Requires an HTTPS secure context with WebCrypto (SHA-256) and IndexedDB enabled.";
    } else {
      ineligibleReason =
        "Device processor and graphics profile fall below the minimum 4-core / 4 GB RAM specification.";
    }
  }

  const localInferenceHardwareEligible =
    assistantEligible &&
    (builtInAiStatus === "available" ||
      builtInAiStatus === "downloadable" ||
      (hasWebGpu && (deviceMemoryGb === null || deviceMemoryGb >= 8)));

  const recommendLowMemoryMode =
    (deviceMemoryGb !== null && deviceMemoryGb <= 4) || hardwareConcurrency <= 4;

  const checks: PreflightCheckRow[] = [
    {
      id: "memory",
      label: "System Memory (RAM)",
      detected:
        deviceMemoryGb !== null
          ? `${deviceMemoryGb} GB reported`
          : `Protected by browser (${hardwareConcurrency} cores fallback)`,
      requirement: "≥ 4 GB RAM (Hybrid) • ≥ 8 GB (Local GPU)",
      status: memoryPass ? "PASS" : "FAIL",
    },
    {
      id: "cores",
      label: "Logical CPU Threads",
      detected: `${hardwareConcurrency} threads`,
      requirement: "≥ 4 threads recommended",
      status: hardwareConcurrency >= 4 ? "PASS" : "INFO",
    },
    {
      id: "runtime",
      label: "Secure Context, WebCrypto & IndexedDB",
      detected: coreRuntimePass ? "Active (SHA-256 + Offline Store)" : "Missing required API",
      requirement: "HTTPS + WebCrypto + IndexedDB",
      status: coreRuntimePass ? "PASS" : "FAIL",
    },
    {
      id: "voice",
      label: "Multimodal Voice Capture",
      detected: hasVoiceInput ? "Web Speech / MediaRecorder Ready" : "Text-only fallback",
      requirement: "Microphone / Web Speech API (optional)",
      status: hasVoiceInput ? "PASS" : "INFO",
    },
    {
      id: "webgpu",
      label: "WebGPU Acceleration",
      detected: hasWebGpu
        ? webGpuAdapterLabel || "Available"
        : "Not exposed on this browser",
      requirement: "Required for On-Device GPU Inference",
      status: hasWebGpu ? "PASS" : "INFO",
    },
    {
      id: "builtin_ai",
      label: "Browser-Native Local AI (LanguageModel)",
      detected:
        builtInAiStatus === "available"
          ? "Ready (Zero-Download Runtime)"
          : builtInAiStatus === "downloadable"
          ? "Supported (Model Downloadable)"
          : builtInAiStatus === "downloading"
          ? "Downloading..."
          : "Not available (uses Tier 0 / Site Server / Cloud)",
      requirement: "Optional (Chrome Built-in AI)",
      status:
        builtInAiStatus === "available" || builtInAiStatus === "downloadable"
          ? "PASS"
          : "INFO",
    },
    {
      id: "storage",
      label: "Browser Storage Quota",
      detected: storageQuotaMb !== null ? `${storageQuotaMb.toLocaleString("en-IN")} MB` : "Managed by browser",
      requirement: "≥ 50 MB for offline queue",
      status: storageQuotaMb === null || storageQuotaMb >= 50 ? "PASS" : "INFO",
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    deviceMemoryGb,
    hardwareConcurrency,
    isSecureContext,
    hasWebCrypto,
    hasIndexedDb,
    hasWebGpu,
    webGpuAdapterLabel,
    hasVoiceInput,
    builtInAiStatus,
    storageQuotaMb,
    assistantEligible,
    localInferenceHardwareEligible,
    recommendLowMemoryMode,
    ineligibleReason,
    checks,
  };
}

export async function pingLocalInferenceEndpoint(
  endpointUrl: string
): Promise<{ ok: boolean; models: string[]; error?: string }> {
  const cleaned = endpointUrl.trim().replace(/\/+$/, "");
  if (!cleaned || !/^https?:\/\//i.test(cleaned)) {
    return { ok: false, models: [], error: "Enter a valid http:// or https:// base URL." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${cleaned}/models`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, models: [], error: `Endpoint returned HTTP ${res.status}` };
    }
    const json = (await res.json().catch(() => ({}))) as {
      data?: Array<{ id?: string }>;
      models?: Array<{ name?: string; id?: string }>;
    };
    const fromData = Array.isArray(json.data)
      ? json.data.map((m) => String(m.id || "")).filter(Boolean)
      : [];
    const fromModels = Array.isArray(json.models)
      ? json.models.map((m) => String(m.id || m.name || "")).filter(Boolean)
      : [];
    return { ok: true, models: Array.from(new Set([...fromData, ...fromModels])).slice(0, 12) };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Connection timed out after 3.5s (check LAN IP or CORS headers)."
        : "Unable to reach local inference server (verify Ollama / LiteRT-LM is running with CORS enabled).";
    return { ok: false, models: [], error: msg };
  } finally {
    clearTimeout(timer);
  }
}
