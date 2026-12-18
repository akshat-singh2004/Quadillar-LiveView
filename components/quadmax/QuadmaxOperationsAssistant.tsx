"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Mic,
  MicOff,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useUiTheme } from "@/components/brand/WorkspaceControls";
import { useActiveProject } from "@/context/ProjectContext";
import { isSandboxMode } from "@/lib/sandbox/mode";
import {
  QUADMAX_CONFIG_EVENT,
  QUADMAX_OPEN_EVENT,
  QuadmaxUserConfig,
  readQuadmaxConfig,
} from "@/lib/quadmax/hardwarePreflight";
import {
  executeQuadmaxCommand,
  QuadmaxExecutionResult,
} from "@/lib/quadmax/orchestrator";
import {
  commitHitlDraftAction,
  HitlDraftPayload,
  registerQuadmaxWebMcpTools,
} from "@/lib/quadmax/toolRegistry";

interface ConversationEntry {
  id: string;
  prompt: string;
  result: QuadmaxExecutionResult;
  hitlState?: "PENDING" | "COMMITTED" | "DISMISSED";
  commitMessage?: string;
  commitSha256?: string;
}

const QUICK_COMMANDS = [
  "Summarize QCT-HQ-01 holds & RA Bill #06",
  "Check steel weighbridge shortage",
  "Check 16.5 m/s tower crane wind lockout",
  "Raise NCR on Level 6 Facade Grid D-2 with ₹65,000 withholding",
  "Switch to light mode",
  "Open NDT register",
];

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

export default function QuadmaxOperationsAssistant({ initialOpen = false }: { initialOpen?: boolean }) {
  const router = useRouter();
  const { setTheme, toggleFullscreen } = useUiTheme();
  const { activeProjectId } = useActiveProject();

  const [open, setOpen] = useState(initialOpen);
  const [config, setConfig] = useState<QuadmaxUserConfig>(() => readQuadmaxConfig());
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [webMcpActive, setWebMcpActive] = useState(false);
  const [entries, setEntries] = useState<ConversationEntry[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);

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
    const onOpenRequest = () => {
      setOpen(true);
      setTimeout(() => inputRef.current?.focus(), 60);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setTimeout(() => inputRef.current?.focus(), 60);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };

    window.addEventListener(QUADMAX_CONFIG_EVENT, onConfigChange);
    window.addEventListener(QUADMAX_OPEN_EVENT, onOpenRequest);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(QUADMAX_CONFIG_EVENT, onConfigChange);
      window.removeEventListener(QUADMAX_OPEN_EVENT, onOpenRequest);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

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
        pathname: typeof window !== "undefined" ? window.location.pathname : "/",
        onStream: (partial) => {
          const partialEntry: ConversationEntry = {
            id: entryId,
            prompt,
            result: {
              tier: partial.tier,
              governanceClass: "CLASS_A_AUTO",
              title: partial.title,
              answer: partial.answer,
              latencyMs: 0,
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

      // Apply Class A immediate UI actions
      if (res.themeAction) setTheme(res.themeAction);
      if (res.fullscreenAction) void toggleFullscreen();
      if (res.navigateTo) router.push(res.navigateTo);

      // Silent 3D Digital Twin spatial focus bridge (canonical QCT-HQ-01 / Sandbox only)
      const allowCanonicalFocus = isSandboxMode() || activeProjectId === "QCT-HQ-01";
      const focusIds = allowCanonicalFocus
        ? (res.spatialFocusIds && res.spatialFocusIds.length > 0
            ? res.spatialFocusIds
            : inferCanonicalSpatialFocus(prompt, res.answer || ""))
        : [];
      if (focusIds.length > 0 && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("quadmax:spatial-focus", {
            detail: { focusIds },
          })
        );
        const onTwinRoute = window.location.pathname.startsWith("/site/digital-twin");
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

      const finalEntry: ConversationEntry = {
        id: entryId,
        prompt,
        result: res,
        hitlState: res.hitlDraft ? "PENDING" : undefined,
      };
      if (streamed) {
        setEntries((prev) => prev.map((item) => (item.id === entryId ? finalEntry : item)));
      } else {
        setEntries((prev) => [finalEntry, ...prev.slice(0, 14)]);
      }
      setRunning(false);
    },
    [input, running, config, activeProjectId, entries, setTheme, toggleFullscreen, router]
  );

  const handleApproveHitl = async (entryId: string, draft: HitlDraftPayload) => {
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

    // Production noisy-site rail: compressed MediaRecorder -> /api/v2/voice (Sarvam / Gemini Hinglish)
    if (
      !isSandboxMode() &&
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

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-y-0 right-0 z-[75] w-full max-w-md border-l border-zinc-800 bg-[#09090B] text-zinc-100 shadow-2xl flex flex-col">
      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg border border-sky-500/30 bg-sky-500/10 flex items-center justify-center text-sky-300 shrink-0">
            <Cpu className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              Quadmax Operations Assistant
            </div>
            <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-1.5">
              <span>{config.localInferenceEnabled ? "Cloud Streaming + Local Fallback • MCP" : "Cloud Streaming + MCP Rail"}</span>
              {webMcpActive && <span>• WebMCP Active</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-white transition"
            title="Quadmax Settings & Hardware Diagnostics"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
            aria-label="Close Quadmax Assistant"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Execution Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {entries.length === 0 && (
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-1.5">
              <div className="text-xs font-medium text-white">
                Natural-Language MCP Orchestration Ready
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Issue voice or text commands in English or Hinglish to navigate modules, inspect
                NCR/NDT/Weighbridge telemetry, run IS/CPWD checks, or stage HITL-governed field
                drafts.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-zinc-500">
                Suggested Operations
              </div>
              <div className="flex flex-col gap-1.5">
                {QUICK_COMMANDS.map((cmd) => (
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
                <span className="rounded bg-zinc-950 border border-zinc-800 px-1.5 py-0.5 text-[9px] font-mono text-zinc-400">
                  {result.tier.replace(/_/g, " ")} • {result.latencyMs}ms
                </span>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">{result.answer}</p>

              {result.metrics && result.metrics.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {result.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5"
                    >
                      <div className="text-[9px] font-mono uppercase text-zinc-500">{m.label}</div>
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

                  {entry.hitlState === "PENDING" && (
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
                      onClick={() => setOpen(false)}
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
      </div>

      {voiceNotice && (
        <div className="px-4 py-1.5 border-t border-zinc-800/80 bg-zinc-950 text-[10px] font-mono text-sky-300">
          {voiceNotice}
        </div>
      )}

      {/* Command Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleRun();
        }}
        className="p-3 border-t border-zinc-800 bg-zinc-950/90 flex items-center gap-2"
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
          placeholder="Command Quadmax (e.g. open NCRs, check 16 m/s wind)…"
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
        />

        <button
          type="submit"
          disabled={running || !input.trim()}
          className="h-9 px-3 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer transition"
          aria-label="Execute Quadmax Command"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
