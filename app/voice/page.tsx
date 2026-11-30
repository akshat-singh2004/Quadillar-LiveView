"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Layers,
  Lock,
  Mic,
  MicOff,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

interface VernacularPreset {
  presetId: string;
  label: string;
  language?: string;
  transcript: string;
  expectedOutcome?: string;
}

interface GroundApiResponse {
  ok: boolean;
  committed?: boolean;
  operatorRole?: string;
  authSource?: string;
  projectName?: string;
  error?: string;
  quarantined?: boolean;
  grounded?: {
    extractorMode?: string;
    modelUsed?: string;
    extraction?: {
      detectedLanguage?: string;
      englishSummary?: string;
      challanNo?: string;
      claimedGradeMpa?: number;
      challanVolumeM3?: number;
      plcBatchVolumeM3?: number;
      weighbridgeNetKg?: number;
      plcCementKg?: number;
      plcWaterCementRatio?: number;
      inSituEstimatedMpa?: number;
      confidencePct?: number;
    };
    ifcRecord?: {
      ifcClass?: string;
      globalId?: string;
      zoneId?: string;
      complianceStatus?: string;
      discrepancyCodes?: string[];
    };
    triangulation?: {
      httpStatus?: number;
      verdict?: string;
      trustScorePct?: number;
      recommendedEscrowHoldInr?: number;
      recommendedClause42PenaltyInr?: number;
      discrepancies?: Array<{
        code: string;
        severity?: string;
        explanation?: string;
        expected?: string;
        observed?: string;
      }>;
    };
  };
  evidenceReceipt?: {
    id: string;
    sha256: string;
    mediaStorageMode: string;
    mediaUrl: string | null;
    storageMode: string;
  } | null;
  ledgerReceipt?: {
    seq: number;
    chainHash: string;
    storageMode: string;
    eventType: string;
  } | null;
}

interface SessionEntry {
  id: string;
  timestamp: string;
  transcript: string;
  language: string;
  ifcClass: string;
  zoneId: string;
  httpStatus: number;
  holdInr: number;
  committed: boolean;
  chainHash?: string;
}

const FALLBACK_PRESETS: VernacularPreset[] = [
  {
    presetId: "hinglish-fraud",
    label: "Hinglish Ghost Billing (BIT-4-TG03)",
    language: "Hinglish",
    transcript:
      "Sir Tower A transfer girder BIT-4-TG03 mein M40 pour chal raha tha, challan CH-4092 mein 42 cum bill kiya hai par batching plant se sirf 30 cum aaya, M30 mix lag raha hai, cement 310 kg per cum aur water cement ratio 0.56 hai.",
  },
  {
    presetId: "hindi-devanagari",
    label: "Hindi Devanagari Footing Shortage",
    language: "Hindi (Devanagari)",
    transcript:
      "राफ्ट फाउंडेशन RAFT-FND-01 पर चालान CH-8812 में M35 कंक्रीट के लिए 28 क्यूबिक मीटर बिल हुआ है, लेकिन प्लांट स्लिप 22 क्यूबिक मीटर की है और सीमेंट कम है।",
  },
  {
    presetId: "hinglish-self-correction",
    label: "Hinglish Mid-Sentence Self-Correction",
    language: "Hinglish (Self-Correct)",
    transcript:
      "Arre bhaiya SLAB-L04-S02 pe pehle 12 cum bola tha, galat tha, asli challan CH-5120 mein 42 cum bill hai jabki plant se 34 cum nikla hai, M40 grade check karwana.",
  },
  {
    presetId: "clean-slab",
    label: "Compliant Slab Pour (HTTP 200)",
    language: "English / Hinglish",
    transcript:
      "Slab SLAB-L04-S02 pour complete, challan CH-7710, M35 grade verified, 24 cum billed matches 24 cum batching plant slip, cement 380 kg/m3, w/c 0.42.",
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

export default function WisprVoiceCommandHubPage() {
  const [presets, setPresets] = useState<VernacularPreset[]>(FALLBACK_PRESETS);
  const [projectId, setProjectId] = useState<string>("VANGUARD-LKO-01");
  const [transcript, setTranscript] = useState<string>(FALLBACK_PRESETS[0].transcript);
  const [challanImageDataUrl, setChallanImageDataUrl] = useState<string | null>(null);
  const [challanFileName, setChallanFileName] = useState<string | null>(null);
  const [role, setRole] = useState<"SITE_ENGINEER" | "DIRECTOR">("SITE_ENGINEER");
  const [pin, setPin] = useState<string>("1122");
  const [autoEvaluateOnDictate, setAutoEvaluateOnDictate] = useState<boolean>(true);
  const [dictationPulse, setDictationPulse] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechLang, setSpeechLang] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [loadingMode, setLoadingMode] = useState<"idle" | "evaluate" | "commit">("idle");
  const [result, setResult] = useState<GroundApiResponse | null>(null);
  const [bsaHeaderHash, setBsaHeaderHash] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionLog, setSessionLog] = useState<SessionEntry[]>([]);
  const [serviceInfo, setServiceInfo] = useState<{
    authMode: string;
    extractor: string;
  }>({ authMode: "Checking...", extractor: "Deterministic + Gemini" });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevLenRef = useRef<number>(FALLBACK_PRESETS[0].transcript.length);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/field/ground", { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (Array.isArray(data?.presets) && data.presets.length > 0) {
          const merged: VernacularPreset[] = [
            ...data.presets,
            FALLBACK_PRESETS[2],
          ];
          setPresets(merged);
        }
        setServiceInfo({
          authMode: data?.authPolicy?.strictSupabaseAuth
            ? "Strict Supabase JWT"
            : "Local Sandbox / Hybrid",
          extractor: data?.geminiConfigured
            ? `Gemini (${data?.model || "flash"}) + Deterministic`
            : "Deterministic Offline IFC Engine",
        });
      } catch {
        if (active) {
          setServiceInfo({
            authMode: "Local Sandbox",
            extractor: "Deterministic Offline IFC Engine",
          });
        }
      }
    })();

    // Auto-run initial evaluation so judges see live pipeline immediately
    runGrounding(FALLBACK_PRESETS[0].transcript, false);

    return () => {
      active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runGrounding(overrideTranscript?: string, commitToLedger = false) {
    const text = (overrideTranscript ?? transcript).trim();
    if (!text && !challanImageDataUrl) {
      setErrorMsg("Dictate via Wispr Flow or select a vernacular preset first.");
      return;
    }

    setErrorMsg(null);
    setLoadingMode(commitToLedger ? "commit" : "evaluate");
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (commitToLedger) {
        headers["x-operator-role"] = role;
        headers["x-operator-pin"] = pin;
      }

      const res = await fetch("/api/field/ground", {
        method: "POST",
        headers,
        body: JSON.stringify({
          projectId,
          transcript: text,
          challanImageDataUrl,
          commitToLedger,
          role,
          pin: commitToLedger ? pin : undefined,
          actor: "Wispr Flow Field Hub",
        }),
      });

      const bsaHash = res.headers.get("x-bsa-sec63-hash");
      const data: GroundApiResponse = await res.json();

      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ||
            `Request returned HTTP ${res.status}. In strict production mode, sign in or test in preview mode.`
        );
        if (data.grounded) setResult(data);
        return;
      }

      setResult(data);
      setBsaHeaderHash(bsaHash || data.ledgerReceipt?.chainHash || null);

      const g = data.grounded;
      const entry: SessionEntry = {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        transcript: text,
        language: g?.extraction?.detectedLanguage || "Vernacular",
        ifcClass: g?.ifcRecord?.ifcClass || "IfcBuildingElement",
        zoneId: g?.ifcRecord?.zoneId || "UNASSIGNED",
        httpStatus: g?.triangulation?.httpStatus ?? 200,
        holdInr: g?.triangulation?.recommendedEscrowHoldInr ?? 0,
        committed: Boolean(data.committed),
        chainHash: data.ledgerReceipt?.chainHash,
      };
      setSessionLog((prev) => [entry, ...prev].slice(0, 8));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error calling /api/field/ground");
    } finally {
      setLoadingMode("idle");
    }
  }

  function handleTranscriptChange(nextVal: string) {
    const delta = nextVal.length - prevLenRef.current;
    prevLenRef.current = nextVal.length;
    setTranscript(nextVal);

    // Detect Wispr Flow burst dictation injection (> 8 chars inserted at once)
    if (delta >= 8) {
      setDictationPulse(true);
      setTimeout(() => setDictationPulse(false), 1800);
      if (autoEvaluateOnDictate) {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          runGrounding(nextVal, false);
        }, 650);
      }
    }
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
      setErrorMsg(
        "Browser SpeechRecognition unavailable here—use your Wispr Flow desktop hotkey directly in the text box below."
      );
      textareaRef.current?.focus();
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
        prevLenRef.current = combined.trim().length;
      }
    };

    rec.onerror = () => {
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
      if (autoEvaluateOnDictate && textareaRef.current?.value.trim()) {
        runGrounding(textareaRef.current.value.trim(), false);
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  function handleChallanUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setChallanFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setChallanImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  const g = result?.grounded;
  const isHold = (g?.triangulation?.httpStatus ?? 200) === 422;
  const trustPct = g?.triangulation?.trustScorePct ?? 100;
  const holdInr = g?.triangulation?.recommendedEscrowHoldInr ?? 0;
  const clause42Inr = g?.triangulation?.recommendedClause42PenaltyInr ?? 0;
  const discrepancies = g?.triangulation?.discrepancies ?? [];
  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 md:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                <Sparkles className="w-3.5 h-3.5" />
                WISPR FLOW × QUADILLAR VOICE-TO-BIM HUB
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400">
                {serviceInfo.extractor}
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400">
                {serviceInfo.authMode}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              Speak in Hindi, Hinglish, or English — Enforce IFC BIM & Escrow Live
            </h1>
            <p className="text-sm text-zinc-400 max-w-3xl">
              Click inside the dictation canvas, hold your <strong className="text-zinc-200">Wispr Flow hotkey</strong>, and speak like an Indian site engineer. Quadillar grounds spoken challans directly to IFC structural elements, triggers HTTP 422 fraud holds, and seals BSA Section 63 proof.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="VANGUARD-LKO-01">VANGUARD-LKO-01 · Commercial Hub</option>
              <option value="SUMMIT-NOIDA-02">SUMMIT-NOIDA-02 · High-Rise Tower</option>
              <option value="HAZRATGANJ-03">HAZRATGANJ-03 · Metro Corridor</option>
            </select>
            <Link
              href="/closeout/verify-dossier"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-cyan-500 transition"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-cyan-400" />
              Offline BSA Sec 63 Verifier
              <ExternalLink className="w-3 h-3 opacity-60" />
            </Link>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Wispr Flow Dictation Canvas (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      dictationPulse || isListening
                        ? "bg-emerald-400 animate-ping"
                        : "bg-cyan-400"
                    }`}
                  />
                  <h2 className="text-sm font-semibold text-white">
                    Wispr Flow Dictation Canvas
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  {wordCount} words
                </span>
              </div>

              <div className="relative">
                <textarea
                  ref={textareaRef}
                  value={transcript}
                  onChange={(e) => handleTranscriptChange(e.target.value)}
                  rows={6}
                  placeholder="Click here, trigger Wispr Flow, and speak in Hindi, Hinglish, or English (e.g., 'Transfer girder BIT-4-TG03 mein 42 cum bill hua hai par batching plant se 30 cum aaya...')"
                  className={`w-full rounded-lg bg-zinc-950 border p-3.5 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none transition ${
                    dictationPulse
                      ? "border-emerald-500 ring-1 ring-emerald-500/40"
                      : "border-zinc-800 focus:border-cyan-500"
                  }`}
                />
                {dictationPulse && (
                  <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono border border-emerald-500/40">
                    Wispr Flow Input Detected · Grounding...
                  </span>
                )}
              </div>

              {/* Voice Controls & Browser Fallback */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleBrowserSpeech}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      isListening
                        ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                        : "bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-cyan-500"
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" /> Stop Mic
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-cyan-400" /> Browser Mic Fallback
                      </>
                    )}
                  </button>
                  <select
                    value={speechLang}
                    onChange={(e) => setSpeechLang(e.target.value as "hi-IN" | "en-IN")}
                    className="px-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-zinc-300"
                  >
                    <option value="hi-IN">hi-IN (Hindi/Hinglish)</option>
                    <option value="en-IN">en-IN (Indian English)</option>
                  </select>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoEvaluateOnDictate}
                    onChange={(e) => setAutoEvaluateOnDictate(e.target.checked)}
                    className="rounded border-zinc-700 bg-zinc-950"
                  />
                  Auto-run on Wispr paste
                </label>
              </div>

              {/* Optional Challan Photo Attachment */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 hover:text-white cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{challanFileName || "Attach site / challan photo (optional)"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleChallanUpload}
                    className="hidden"
                  />
                </label>
                {challanImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setChallanImageDataUrl(null);
                      setChallanFileName(null);
                    }}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* Primary Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => runGrounding(undefined, false)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {loadingMode === "evaluate" ? "Grounding..." : "Ground & Triangulate"}
                </button>
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => runGrounding(undefined, true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Lock className="w-4 h-4" />
                  {loadingMode === "commit" ? "Sealing..." : "Seal to BSA Sec 63 Ledger"}
                </button>
              </div>

              {/* Sandbox RBAC Controls for Sealing */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800/80 text-[11px]">
                <span className="text-zinc-500 font-mono">Seal Role:</span>
                <select
                  value={role}
                  onChange={(e) => {
                    const next = e.target.value as "SITE_ENGINEER" | "DIRECTOR";
                    setRole(next);
                    setPin(next === "DIRECTOR" ? "4220" : "1122");
                  }}
                  className="px-2 py-1 rounded bg-zinc-950 border border-zinc-800 font-mono text-zinc-300"
                >
                  <option value="SITE_ENGINEER">SITE_ENGINEER</option>
                  <option value="DIRECTOR">DIRECTOR</option>
                </select>
                <span className="text-zinc-500 font-mono">PIN:</span>
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="w-20 px-2 py-1 rounded bg-zinc-950 border border-zinc-800 font-mono text-zinc-200"
                  placeholder="PIN"
                />
                <button
                  type="button"
                  onClick={() => {
                    setTranscript("");
                    prevLenRef.current = 0;
                    textareaRef.current?.focus();
                  }}
                  className="ml-auto inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
                >
                  <RotateCcw className="w-3 h-3" /> Clear
                </button>
              </div>
            </div>

            {/* 1-Click Vernacular Presets */}
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                Instant Indian Site Presets (Click to Run)
              </div>
              <div className="grid grid-cols-1 gap-2">
                {presets.map((p) => (
                  <button
                    key={p.presetId}
                    type="button"
                    onClick={() => {
                      setTranscript(p.transcript);
                      prevLenRef.current = p.transcript.length;
                      runGrounding(p.transcript, false);
                    }}
                    className="text-left p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-cyan-500/50 transition group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-100 group-hover:text-cyan-300">
                        {p.label}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-cyan-400 shrink-0" />
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">
                      {p.transcript}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: 4-Stage Deterministic Output Pipeline (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {errorMsg && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3.5 text-xs text-rose-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Verdict Banner */}
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                isHold
                  ? "bg-rose-500/10 border-rose-500/40"
                  : "bg-emerald-500/10 border-emerald-500/40"
              }`}
            >
              <div className="flex items-start gap-3">
                {isHold ? (
                  <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                        isHold
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      HTTP {g?.triangulation?.httpStatus ?? 200} ·{" "}
                      {isHold ? "ESCROW HOLD ENFORCED" : "COMPLIANT POUR"}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">
                      Trust Score: <strong className="text-white">{trustPct}%</strong>
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-zinc-200">
                    {g?.extraction?.englishSummary ||
                      "Dictate a Hindi, Hinglish, or English site report to inspect IFC mapping and escrow enforcement."}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <div className="text-[10px] font-mono uppercase text-zinc-400">
                  Escrow Hold / Clause 42
                </div>
                <div
                  className={`text-lg font-mono font-bold ${
                    holdInr > 0 ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {formatInr(holdInr)}
                </div>
                {clause42Inr > 0 && (
                  <div className="text-[11px] font-mono text-amber-400">
                    Clause 42 Recovery: {formatInr(clause42Inr)}
                  </div>
                )}
              </div>
            </div>

            {/* Stage 1 & Stage 2 Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    1 · Vernacular Extraction
                  </span>
                  <span className="text-[11px] font-mono text-cyan-400">
                    {g?.extraction?.detectedLanguage || "—"}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">Challan No</dt>
                    <dd className="font-mono text-zinc-100 mt-0.5">
                      {g?.extraction?.challanNo || "Auto-assigned"}
                    </dd>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">Mix Grade</dt>
                    <dd className="font-mono text-zinc-100 mt-0.5">
                      {g?.extraction?.claimedGradeMpa ? `M${g.extraction.claimedGradeMpa}` : "—"}
                    </dd>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">Billed Vol</dt>
                    <dd className="font-mono text-zinc-100 mt-0.5">
                      {g?.extraction?.challanVolumeM3 ?? "—"} m³
                    </dd>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">Plant Slip</dt>
                    <dd className="font-mono text-zinc-100 mt-0.5">
                      {g?.extraction?.plcBatchVolumeM3 ?? "—"} m³
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    2 · IFC BIM Grounding
                  </span>
                  <Layers className="w-4 h-4 text-cyan-400" />
                </div>
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">IFC Class</dt>
                    <dd className="font-mono text-cyan-300 font-semibold mt-0.5">
                      {g?.ifcRecord?.ifcClass || "—"}
                    </dd>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">Zone ID</dt>
                    <dd className="font-mono text-zinc-100 mt-0.5">
                      {g?.ifcRecord?.zoneId || "—"}
                    </dd>
                  </div>
                  <div className="col-span-2 p-2 rounded bg-zinc-950 border border-zinc-800/80">
                    <dt className="text-[10px] text-zinc-500 uppercase">BIM GlobalId</dt>
                    <dd className="font-mono text-[11px] text-zinc-300 mt-0.5 truncate">
                      {g?.ifcRecord?.globalId || "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Stage 3: Discrepancy Flags */}
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  3 · 5-Way Triangulation Discrepancies ({discrepancies.length})
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  Engine: {g?.extractorMode || "deterministic"}
                </span>
              </div>

              {discrepancies.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-emerald-400 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4" />
                  Zero billing, volume, grade, or water-cement anomalies detected.
                </div>
              ) : (
                <div className="space-y-2">
                  {discrepancies.map((d, idx) => (
                    <div
                      key={`${d.code}-${idx}`}
                      className="p-2.5 rounded-lg bg-zinc-950 border border-rose-500/30 flex items-start justify-between gap-3"
                    >
                      <div>
                        <span className="text-[11px] font-mono font-bold text-rose-400">
                          {d.code}
                        </span>
                        {(d.explanation || d.observed) && (
                          <p className="text-xs text-zinc-300 mt-0.5">{d.explanation || d.observed}</p>
                        )}
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 shrink-0">
                        {d.severity || "CRITICAL"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Stage 4: BSA Section 63 Cryptographic Receipt */}
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  4 · BSA Section 63 Hash-Chained Proof
                </span>
                <span className="text-[11px] font-mono text-zinc-400">
                  {result?.ledgerReceipt
                    ? `SEQ #${result.ledgerReceipt.seq} · ${result.ledgerReceipt.storageMode}`
                    : "Preview Mode (Click 'Seal' to append to ledger)"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 font-mono text-[11px] text-zinc-300 break-all">
                {bsaHeaderHash ||
                  "Not yet sealed — click 'Seal to BSA Sec 63 Ledger' to mint an immutable SHA-256 chain hash."}
              </div>
            </div>

            {/* Session Log */}
            {sessionLog.length > 0 && (
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Live Voice Session Feed ({sessionLog.length})
                </div>
                <div className="divide-y divide-zinc-800/80">
                  {sessionLog.map((item) => (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-zinc-500">{item.timestamp}</span>
                          <span className="text-cyan-400">{item.ifcClass}</span>
                          <span className="text-zinc-400">{item.zoneId}</span>
                          {item.committed && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                              SEALED
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-300 truncate mt-0.5">{item.transcript}</p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold shrink-0 ${
                          item.httpStatus === 422 ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {item.httpStatus === 422
                          ? `HOLD ${formatInr(item.holdInr)}`
                          : "200 OK"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
