"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useActiveProject } from "@/context/ProjectContext";
import { supabase } from "@/lib/supabaseClient";
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCheck2,
  History,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from "lucide-react";

interface GroundApiResponse {
  ok: boolean;
  committed?: boolean;
  error?: string;
  grounded?: {
    extractorMode?: string;
    extraction?: {
      detectedLanguage?: string;
      englishSummary?: string;
      challanNo?: string;
      claimedGradeMpa?: number;
      challanVolumeM3?: number;
      plcBatchVolumeM3?: number;
    };
    ifcRecord?: {
      ifcClass?: string;
      globalId?: string;
      zoneId?: string;
    };
    triangulation?: {
      httpStatus?: number;
      trustScorePct?: number;
      recommendedEscrowHoldInr?: number;
      recommendedClause42PenaltyInr?: number;
      discrepancies?: Array<{
        code: string;
        severity?: string;
        explanation?: string;
        observed?: string;
      }>;
    };
  };
  ledgerReceipt?: {
    seq: number;
    chainHash: string;
    storageMode: string;
  } | null;
  milestoneSync?: {
    updated: boolean;
    milestoneId?: string;
    sequenceLabel?: string;
    title?: string;
    nextStatus?: string;
    gateName?: string;
    reason?: string;
  } | null;
  backendSync?: {
    updated: boolean;
    action: string;
    storageMode?: string;
    revision?: number;
    snapshotHttpStatus?: number;
    frozenInr?: number;
    windLatchActive: boolean;
    latchedWindMs: number;
    reason?: string;
  } | null;
}

interface SessionEntry {
  id: string;
  timestamp: string;
  transcript: string;
  ifcClass: string;
  zoneId: string;
  httpStatus: number;
  holdInr: number;
  committed: boolean;
  backendAction?: string;
}

const WISPR_FIELD_SCENARIOS = [
  {
    id: "theft-422",
    label: "Hinglish Short-Pour (422 Hold)",
    badge: "FRAUD",
    transcript:
      "Tower A Level 3 Transfer Girder TG-03 mein RMC challan CH-8841 aaya hai, M40 grade bol rahe hain par plant PLC pe sirf 5.4 cubic meter batch hua jabki bill 7.5 cubic meter ka hai aur slump ke liye extra pani milaya gaya hai.",
  },
  {
    id: "wind-lock",
    label: "Crane Wind Alert (18.4 m/s)",
    badge: "IS 875",
    transcript:
      "Tower Crane 01 pe anemometer reading 18.4 m/s cross kar gayi hai, TG-03 deck pe tez hawa chal rahi hai, hoisting immediately lock karo.",
  },
  {
    id: "compliant-200",
    label: "Verified Pour (200 OK)",
    badge: "PASS",
    transcript:
      "Tower A Level 3 Transfer Girder TG-03 challan CH-8849 M40 concrete 6.0 cubic meter billed aur 6.0 cubic meter batching plant PLC se verified hai, cement 410 kg per cubic meter, water cement ratio 0.40, sab IS 456 compliant hai.",
  },
];

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export default function WisprFlowHubPage() {
  const { activeProjectId, allProjects, selectProject } = useActiveProject();
  const [projectId, setProjectId] = useState<string>(
    activeProjectId || "GOMTI-NAGAR-PH1-FITOUT"
  );
  const [transcript, setTranscript] = useState<string>("");
  const [challanImageDataUrl, setChallanImageDataUrl] = useState<string | null>(null);
  const [challanFileName, setChallanFileName] = useState<string | null>(null);
  const [role, setRole] = useState<"SITE_ENGINEER" | "DIRECTOR">("SITE_ENGINEER");
  const [pin, setPin] = useState<string>("1122");
  const [autoSyncBackend, setAutoSyncBackend] = useState<boolean>(true);
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [capturePulse, setCapturePulse] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState<boolean>(false);
  const [speechLang, setSpeechLang] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [loadingMode, setLoadingMode] = useState<"idle" | "evaluate" | "commit">("idle");
  const [result, setResult] = useState<GroundApiResponse | null>(null);
  const [bsaHeaderHash, setBsaHeaderHash] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionLog, setSessionLog] = useState<SessionEntry[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (activeProjectId) setProjectId(activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
      try {
        mediaRecorderRef.current?.stop();
      } catch {}
    };
  }, []);

  async function runGrounding(opts?: {
    overrideTranscript?: string;
    audioDataUrl?: string | null;
    commitToLedger?: boolean;
    fallbackPreviewOn401?: boolean;
  }) {
    const text = (opts?.overrideTranscript ?? transcript).trim();
    const audioPayload = opts?.audioDataUrl ?? null;
    const wantCommit = opts?.commitToLedger ?? false;

    if (!text && !challanImageDataUrl && !audioPayload) {
      setErrorMsg("Dictate via Wispr Flow, record site audio, or attach a challan photo.");
      return;
    }

    setErrorMsg(null);
    setNoticeMsg(null);
    setLoadingMode(wantCommit ? "commit" : "evaluate");

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (wantCommit) {
        headers["x-operator-role"] = role;
        headers["x-operator-pin"] = pin;
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData?.session?.access_token;
          if (token) {
            headers["Authorization"] = `Bearer ${token}`;
          }
        } catch {}
      }

      const res = await fetch("/api/field/ground", {
        method: "POST",
        headers,
        body: JSON.stringify({
          projectId,
          transcript: text || undefined,
          challanImageDataUrl,
          audioDataUrl: audioPayload,
          commitToLedger: wantCommit,
          role,
          pin: wantCommit ? pin : undefined,
          actor: audioPayload ? "Wispr Flow Audio Intake" : "Wispr Flow Field Hub",
        }),
      });

      if (res.status === 401 && wantCommit && opts?.fallbackPreviewOn401) {
        setNoticeMsg(
          "Showing live triangulation preview. Sign in or unlock Operator PIN in Options to seal directly to the ledger."
        );
        await runGrounding({
          overrideTranscript: text,
          audioDataUrl: audioPayload,
          commitToLedger: false,
          fallbackPreviewOn401: false,
        });
        return;
      }

      const bsaHash = res.headers.get("x-bsa-sec63-hash");
      const data: GroundApiResponse = await res.json();

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || `HTTP ${res.status}: Unable to process field intake.`);
        if (data.grounded) setResult(data);
        return;
      }

      setResult(data);
      setBsaHeaderHash(bsaHash || data.ledgerReceipt?.chainHash || null);

      if (data.committed) {
        window.dispatchEvent(new Event("focus"));
      }

      const g = data.grounded;
      setSessionLog((prev) =>
        [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            transcript: text || "[Field Audio Note]",
            ifcClass: g?.ifcRecord?.ifcClass || "IfcElement",
            zoneId: g?.ifcRecord?.zoneId || "—",
            httpStatus: g?.triangulation?.httpStatus ?? 200,
            holdInr: g?.triangulation?.recommendedEscrowHoldInr ?? 0,
            committed: Boolean(data.committed),
            backendAction: data.backendSync?.action,
          },
          ...prev,
        ].slice(0, 8)
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error calling /api/field/ground");
    } finally {
      setLoadingMode("idle");
    }
  }

  function triggerScenario(text: string) {
    setTranscript(text);
    setCapturePulse(true);
    setTimeout(() => setCapturePulse(false), 1400);
    void runGrounding({
      overrideTranscript: text,
      commitToLedger: autoSyncBackend,
      fallbackPreviewOn401: true,
    });
  }

  function toggleBrowserSpeech() {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const w = window as unknown as Record<string, any>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg("Live speech transcription is unavailable in this browser — use Wispr Flow keyboard or Record Audio.");
      return;
    }

    setErrorMsg(null);
    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event: any) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0]?.transcript || "";
      }
      if (combined.trim()) {
        setTranscript(combined.trim());
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => {
      setIsListening(false);
      const val = textareaRef.current?.value.trim();
      if (val) {
        setCapturePulse(true);
        setTimeout(() => setCapturePulse(false), 1600);
        void runGrounding({
          overrideTranscript: val,
          commitToLedger: autoSyncBackend,
          fallbackPreviewOn401: true,
        });
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  async function toggleAudioClipRecording() {
    if (isRecordingAudio) {
      mediaRecorderRef.current?.stop();
      setIsRecordingAudio(false);
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone capture is unavailable in this browser.");
      return;
    }

    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            setCapturePulse(true);
            setTimeout(() => setCapturePulse(false), 1600);
            void runGrounding({
              overrideTranscript: transcript,
              audioDataUrl: reader.result,
              commitToLedger: autoSyncBackend,
              fallbackPreviewOn401: true,
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = rec;
      rec.start();
      setIsRecordingAudio(true);
    } catch {
      setErrorMsg("Microphone permission denied.");
    }
  }

  function handleChallanUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setChallanFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setChallanImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  const g = result?.grounded;
  const hasResult = Boolean(g);
  const isHold =
    (g?.triangulation?.httpStatus ?? 200) === 422 || Boolean(result?.backendSync?.windLatchActive);
  const trustPct = g?.triangulation?.trustScorePct ?? 100;
  const holdInr = g?.triangulation?.recommendedEscrowHoldInr ?? 0;
  const clause42Inr = g?.triangulation?.recommendedClause42PenaltyInr ?? 0;
  const discrepancies = g?.triangulation?.discrepancies ?? [];
  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="min-h-[calc(100vh-5rem)] p-3 sm:p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Compact Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono tracking-wide text-cyan-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>WISPR FLOW · QUADILLAR FIELD HUB</span>
            </div>
            <h1 className="text-lg sm:text-xl md:text-2xl font-semibold tracking-tight text-white mt-0.5">
              Voice-First Vernacular BIM Grounding & Escrow Interlock
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                selectProject(e.target.value);
              }}
              className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-cyan-500"
            >
              {allProjects.map((p) => (
                <option key={p.projectId} value={p.projectId}>
                  {p.projectId}
                </option>
              ))}
            </select>
            <Link
              href="/closeout/verify-dossier"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-cyan-500 transition shrink-0"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-cyan-400" />
              Verify Proof
              <ExternalLink className="w-3 h-3 opacity-50" />
            </Link>
          </div>
        </div>

        {/* 2-Pane Responsive Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Wispr Flow Mobile & Desktop Dictation Surface (5 cols) */}
          <div className="lg:col-span-5 rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    capturePulse || isListening || isRecordingAudio
                      ? "bg-emerald-400 animate-ping"
                      : "bg-cyan-400"
                  }`}
                />
                <span className="text-xs font-medium text-zinc-200 truncate">
                  {isRecordingAudio
                    ? "Recording Field Audio..."
                    : isListening
                    ? "Listening..."
                    : capturePulse
                    ? "Wispr Synced to OS"
                    : "Wispr Flow Dictation Input"}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoSyncBackend((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition ${
                    autoSyncBackend
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800"
                  }`}
                  title="Automatically seal and enforce fail-safe holds on incoming Wispr Flow reports"
                >
                  <Radio className="w-3 h-3" />
                  {autoSyncBackend ? "Auto-Sync ON" : "Preview"}
                </button>
                <span className="text-zinc-500">{wordCount}w</span>
                {transcript && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript("");
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition"
                    title="Clear transcript"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Mobile-First Capture Bar */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={toggleAudioClipRecording}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-medium transition ${
                    isRecordingAudio
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                      : "bg-zinc-950/60 text-zinc-200 border-zinc-800 hover:border-cyan-500/40"
                  }`}
                >
                  {isRecordingAudio ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <AudioLines className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  {isRecordingAudio ? "Send" : "Audio"}
                </button>

                <button
                  type="button"
                  onClick={toggleBrowserSpeech}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-medium transition ${
                    isListening
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                      : "bg-zinc-950/60 text-zinc-200 border-zinc-800 hover:border-cyan-500/40"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  {isListening ? "Stop" : "Dictate"}
                </button>

                <label className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 text-xs font-medium text-zinc-200 hover:border-cyan-500/40 cursor-pointer transition">
                  <Paperclip className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{challanFileName || "Challan"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleChallanUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {challanImageDataUrl && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-300">
                  <span className="truncate">Attached: {challanFileName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setChallanImageDataUrl(null);
                      setChallanFileName(null);
                    }}
                    className="text-rose-400 hover:text-rose-300 ml-2"
                    title="Remove challan photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                rows={6}
                placeholder="Tap here and speak with Wispr Flow keyboard (mobile) or Wispr Flow hotkey (desktop) in Hindi, Hinglish, or English — e.g. TG-03 challan volume mismatch, cement grade, or crane wind alert..."
                className="w-full rounded-xl bg-zinc-950/60 border border-zinc-800/90 p-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-500/60 resize-none"
              />

              {/* Quick Vernacular Field Test Triggers */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Quick Hinglish Site Scenarios
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WISPR_FIELD_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      disabled={loadingMode !== "idle"}
                      onClick={() => triggerScenario(sc.transcript)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-cyan-500/50 text-[11px] text-zinc-300 hover:text-white transition disabled:opacity-50"
                    >
                      <span
                        className={`text-[9px] font-mono font-bold px-1 py-0.5 rounded ${
                          sc.badge === "PASS"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {sc.badge}
                      </span>
                      <span>{sc.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Action Row */}
              <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/70">
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => void runGrounding({ commitToLedger: autoSyncBackend, fallbackPreviewOn401: true })}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {loadingMode === "evaluate" ? "Grounding..." : "Ground & Check"}
                </button>
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => void runGrounding({ commitToLedger: true })}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {loadingMode === "commit" ? "Sealing..." : "Seal & Sync"}
                </button>
              </div>
            </div>

            {/* Collapsible Operator Options */}
            <div className="px-4 py-2.5 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400">
              <span className="font-mono text-zinc-500">
                Role: {role} · {speechLang}
              </span>
              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Options
                {showOptions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>

            {showOptions && (
              <div className="px-4 py-3 border-t border-zinc-800/70 grid grid-cols-3 gap-2 text-[11px] bg-zinc-950/40">
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">Role</span>
                  <select
                    value={role}
                    onChange={(e) => {
                      const next = e.target.value as "SITE_ENGINEER" | "DIRECTOR";
                      setRole(next);
                      setPin(next === "DIRECTOR" ? "4220" : "1122");
                    }}
                    className="w-full px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-200"
                  >
                    <option value="SITE_ENGINEER">SITE_ENGINEER</option>
                    <option value="DIRECTOR">DIRECTOR</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">PIN</span>
                  <input
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">Locale</span>
                  <select
                    value={speechLang}
                    onChange={(e) => setSpeechLang(e.target.value as "hi-IN" | "en-IN")}
                    className="w-full px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-200"
                  >
                    <option value="hi-IN">hi-IN</option>
                    <option value="en-IN">en-IN</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Unified Governance Receipt (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            {errorMsg && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {noticeMsg && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-300">
                {noticeMsg}
              </div>
            )}

            <div className="rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden divide-y divide-zinc-800/80">
              {/* 1. Verdict & Financial Exposure */}
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  {!hasResult ? (
                    <Sparkles className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                  ) : isHold ? (
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md ${
                          !hasResult
                            ? "bg-zinc-800 text-zinc-400"
                            : isHold
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {!hasResult
                          ? "AWAITING WISPR DICTATION"
                          : `HTTP ${g?.triangulation?.httpStatus ?? 200} · ${
                              result?.backendSync?.windLatchActive
                                ? `CRANE WIND LOCK (${result.backendSync.latchedWindMs} m/s)`
                                : isHold
                                ? "ESCROW HOLD"
                                : "COMPLIANT"
                            }`}
                      </span>
                      {hasResult && (
                        <span className="text-xs font-mono text-zinc-400">Trust {trustPct}%</span>
                      )}
                      {g?.extraction?.detectedLanguage && (
                        <span className="text-[11px] font-mono text-zinc-500">
                          · {g.extraction.detectedLanguage}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-300 leading-snug">
                      {g?.extraction?.englishSummary ||
                        "Dictate in Hindi, Hinglish, or English via Wispr Flow or tap a site scenario to triangulate against IFC BIM, batching plant PLC, and escrow rules."}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Escrow Hold
                  </div>
                  <div
                    className={`text-2xl font-mono font-bold tracking-tight ${
                      !hasResult
                        ? "text-zinc-500"
                        : holdInr > 0
                        ? "text-rose-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {hasResult ? formatInr(holdInr) : "—"}
                  </div>
                  {clause42Inr > 0 && (
                    <div className="text-[11px] font-mono text-amber-400 mt-0.5">
                      Clause 42: {formatInr(clause42Inr)}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Hairline Telemetry & IFC Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/80 text-xs">
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">IFC Element</div>
                  <div className="font-mono font-semibold text-cyan-400 mt-0.5">
                    {g?.ifcRecord?.ifcClass || "—"}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Zone</div>
                  <div className="font-mono text-zinc-100 mt-0.5 truncate">
                    {g?.ifcRecord?.zoneId || "—"}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Challan</div>
                  <div className="font-mono text-zinc-100 mt-0.5 truncate">
                    {g?.extraction?.challanNo || "—"}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Grade</div>
                  <div className="font-mono text-zinc-100 mt-0.5">
                    {g?.extraction?.claimedGradeMpa ? `M${g.extraction.claimedGradeMpa}` : "—"}
                  </div>
                </div>
                <div className="px-4 py-3 col-span-2 sm:col-span-1">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Billed / Plant</div>
                  <div className="font-mono text-zinc-100 mt-0.5">
                    {g?.extraction?.challanVolumeM3 ?? "—"} / {g?.extraction?.plcBatchVolumeM3 ?? "—"} m³
                  </div>
                </div>
              </div>

              {/* 3. Triangulation Findings */}
              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  <span>5-Way Triangulation ({discrepancies.length} Findings)</span>
                  <span className="truncate max-w-[180px]">
                    BIM: {g?.ifcRecord?.globalId || "—"}
                  </span>
                </div>

                {!hasResult ? (
                  <div className="text-xs text-zinc-500 py-1">
                    No active inspection in this session.
                  </div>
                ) : discrepancies.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-400 py-1">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Volume, grade, cement dosage, and water-cement ratio verified compliant.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {discrepancies.map((d, idx) => (
                      <div
                        key={`${d.code}-${idx}`}
                        className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-mono font-semibold text-rose-400">
                            {d.code}
                          </span>
                          {(d.explanation || d.observed) && (
                            <p className="text-xs text-zinc-300 mt-0.5 leading-snug">
                              {d.explanation || d.observed}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-rose-300/90 shrink-0">
                          {d.severity || "CRITICAL"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. BSA Section 63 + Live Backend Sync Footer */}
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] font-mono">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span className="text-zinc-500 shrink-0">BSA Sec 63:</span>
                  <span className="text-zinc-300 truncate">
                    {bsaHeaderHash || "Ready to mint SHA-256 chain hash on Seal & Sync"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                {result?.milestoneSync?.updated && (
                  <Link
                    href="/milestones"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 transition"
                  >
                    <span>MILESTONE LOCKED · {result.milestoneSync.sequenceLabel}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                {result?.backendSync ? (
                  <span
                    className={`shrink-0 ${
                      result.backendSync.updated ? "text-emerald-400" : "text-cyan-400"
                    }`}
                  >
                    {result.backendSync.updated
                      ? `LIVE OS SYNCED · ${result.backendSync.action}`
                      : "LOGGED · NO AUTO-RELEASE"}
                  </span>
                ) : (
                  result?.ledgerReceipt && (
                    <span className="text-emerald-400 shrink-0">
                      SEQ #{result.ledgerReceipt.seq} · SEALED
                    </span>
                  )
                )}
                </div>
              </div>
            </div>

            {/* Collapsible Session History Bar */}
            {sessionLog.length > 0 && (
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-zinc-400 hover:text-zinc-200 transition"
                >
                  <span className="inline-flex items-center gap-2 font-mono text-[11px]">
                    <History className="w-3.5 h-3.5" />
                    Session History ({sessionLog.length})
                  </span>
                  {showHistory ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showHistory && (
                  <div className="px-4 pb-3 divide-y divide-zinc-800/70 border-t border-zinc-800/70">
                    {sessionLog.map((item) => (
                      <div
                        key={item.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                            {item.timestamp}
                          </span>
                          <span className="font-mono text-[11px] text-cyan-400 shrink-0">
                            {item.ifcClass}
                          </span>
                          <span className="text-zinc-300 truncate">{item.transcript}</span>
                        </div>
                        <span
                          className={`font-mono text-[11px] shrink-0 ${
                            item.httpStatus === 422 ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {item.httpStatus === 422 ? formatInr(item.holdInr) : "200 OK"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
