"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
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
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

interface VernacularPreset {
  presetId: string;
  shortLabel: string;
  transcript: string;
}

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
      plcWaterCementRatio?: number;
      inSituEstimatedMpa?: number;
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
}

const PRESETS: VernacularPreset[] = [
  {
    presetId: "hinglish-fraud",
    shortLabel: "Hinglish Fraud · TG-03",
    transcript:
      "Sir Tower A transfer girder BIT-4-TG03 mein M40 pour chal raha tha, challan CH-4092 mein 42 cum bill kiya hai par batching plant se sirf 30 cum aaya, M30 mix lag raha hai, cement 310 kg per cum aur water cement ratio 0.56 hai.",
  },
  {
    presetId: "hindi-devanagari",
    shortLabel: "Hindi Devanagari · Raft",
    transcript:
      "राफ्ट फाउंडेशन RAFT-FND-01 पर चालान CH-8812 में M35 कंक्रीट के लिए 28 क्यूबिक मीटर बिल हुआ है, लेकिन प्लांट स्लिप 22 क्यूबिक मीटर की है और सीमेंट कम है।",
  },
  {
    presetId: "self-correction",
    shortLabel: "Self-Correction · Slab",
    transcript:
      "Arre bhaiya SLAB-L04-S02 pe pehle 12 cum bola tha, galat tha, asli challan CH-5120 mein 42 cum bill hai jabki plant se 34 cum nikla hai, M40 grade check karwana.",
  },
  {
    presetId: "clean-slab",
    shortLabel: "Clean Pour · HTTP 200",
    transcript:
      "Tower Slab pour complete on CHLN-CLEAN-108 vehicle UP32-AB-1102. Challan 38 m3 M50 with 320 bags cement. Weighbridge weight 91200 kg, PLC actual 16000 kg cement, w/c 0.40, rebound strength 52.4 MPa.",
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
  const [projectId, setProjectId] = useState<string>("VANGUARD-LKO-01");
  const [activePresetId, setActivePresetId] = useState<string>(PRESETS[0].presetId);
  const [transcript, setTranscript] = useState<string>(PRESETS[0].transcript);
  const [challanImageDataUrl, setChallanImageDataUrl] = useState<string | null>(null);
  const [challanFileName, setChallanFileName] = useState<string | null>(null);
  const [role, setRole] = useState<"SITE_ENGINEER" | "DIRECTOR">("SITE_ENGINEER");
  const [pin, setPin] = useState<string>("1122");
  const [autoEvaluate, setAutoEvaluate] = useState<boolean>(true);
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [dictationPulse, setDictationPulse] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechLang, setSpeechLang] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [loadingMode, setLoadingMode] = useState<"idle" | "evaluate" | "commit">("idle");
  const [result, setResult] = useState<GroundApiResponse | null>(null);
  const [bsaHeaderHash, setBsaHeaderHash] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionLog, setSessionLog] = useState<SessionEntry[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevLenRef = useRef<number>(PRESETS[0].transcript.length);

  useEffect(() => {
    runGrounding(PRESETS[0].transcript, false);
    return () => {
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
      setErrorMsg("Hold your Wispr Flow hotkey to dictate or pick a sample chip below.");
      return;
    }

    setErrorMsg(null);
    setLoadingMode(commitToLedger ? "commit" : "evaluate");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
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
            `HTTP ${res.status}: Sign in for strict production sealing, or run Ground & Triangulate in preview.`
        );
        if (data.grounded) setResult(data);
        return;
      }

      setResult(data);
      setBsaHeaderHash(bsaHash || data.ledgerReceipt?.chainHash || null);

      const g = data.grounded;
      setSessionLog((prev) =>
        [
          {
            id: `log-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            transcript: text,
            ifcClass: g?.ifcRecord?.ifcClass || "IfcElement",
            zoneId: g?.ifcRecord?.zoneId || "—",
            httpStatus: g?.triangulation?.httpStatus ?? 200,
            holdInr: g?.triangulation?.recommendedEscrowHoldInr ?? 0,
            committed: Boolean(data.committed),
          },
          ...prev,
        ].slice(0, 6)
      );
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
    setActivePresetId("");

    if (delta >= 8) {
      setDictationPulse(true);
      setTimeout(() => setDictationPulse(false), 1600);
      if (autoEvaluate) {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => runGrounding(nextVal, false), 600);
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
      setErrorMsg("Browser speech unavailable — focus the box and use your Wispr Flow hotkey.");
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
    rec.onerror = () => setIsListening(false);
    rec.onend = () => {
      setIsListening(false);
      if (autoEvaluate && textareaRef.current?.value.trim()) {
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
      if (typeof reader.result === "string") setChallanImageDataUrl(reader.result);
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
    <div className="min-h-[calc(100vh-5rem)] p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Compact 1-Row Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono tracking-wide text-cyan-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>WISPR FLOW · VERNACULAR VOICE-TO-BIM</span>
            </div>
            <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-white mt-0.5">
              Speak in Hindi, Hinglish, or English
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="VANGUARD-LKO-01">VANGUARD-LKO-01</option>
              <option value="SUMMIT-NOIDA-02">SUMMIT-NOIDA-02</option>
              <option value="HAZRATGANJ-03">HAZRATGANJ-03</option>
            </select>
            <Link
              href="/closeout/verify-dossier"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-cyan-500 transition"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-cyan-400" />
              Verify Proof
              <ExternalLink className="w-3 h-3 opacity-50" />
            </Link>
          </div>
        </div>

        {/* Clean 2-Pane Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT PANE: Quiet Dictation Surface (5 cols) */}
          <div className="lg:col-span-5 rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    dictationPulse || isListening ? "bg-emerald-400 animate-ping" : "bg-cyan-400"
                  }`}
                />
                <span className="text-xs font-medium text-zinc-200">
                  {dictationPulse ? "Wispr Flow Input Captured" : "Dictation Canvas"}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-500">
                <span>{wordCount}w</span>
                {transcript && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript("");
                      setActivePresetId("");
                      prevLenRef.current = 0;
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition"
                  >
                    <RotateCcw className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 space-y-4">
              <textarea
                ref={textareaRef}
                value={transcript}
                onChange={(e) => handleTranscriptChange(e.target.value)}
                rows={7}
                placeholder="Focus here, press your Wispr Flow hotkey, and speak naturally in Hindi, Hinglish, or English..."
                className="w-full bg-transparent text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none"
              />

              {/* Compact 1-Line Preset Chips */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-800/70">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Quick Site Samples
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => {
                    const active = activePresetId === p.presetId;
                    return (
                      <button
                        key={p.presetId}
                        type="button"
                        onClick={() => {
                          setActivePresetId(p.presetId);
                          setTranscript(p.transcript);
                          prevLenRef.current = p.transcript.length;
                          runGrounding(p.transcript, false);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                          active
                            ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                            : "bg-transparent text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700"
                        }`}
                      >
                        {p.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Action Row */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => runGrounding(undefined, false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {loadingMode === "evaluate" ? "Grounding..." : "Ground & Check"}
                </button>
                <button
                  type="button"
                  disabled={loadingMode !== "idle"}
                  onClick={() => runGrounding(undefined, true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {loadingMode === "commit" ? "Sealing..." : "Seal Proof"}
                </button>
              </div>
            </div>

            {/* Quiet Bottom Utility Strip (Progressive Disclosure) */}
            <div className="px-4 py-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleBrowserSpeech}
                  className={`inline-flex items-center gap-1 hover:text-zinc-100 transition ${
                    isListening ? "text-rose-400 font-medium" : ""
                  }`}
                >
                  {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {isListening ? "Stop Mic" : "Mic"}
                </button>

                <label className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer transition">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="max-w-[120px] truncate">{challanFileName || "Challan"}</span>
                  <input type="file" accept="image/*" onChange={handleChallanUpload} className="hidden" />
                </label>
                {challanImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setChallanImageDataUrl(null);
                      setChallanFileName(null);
                    }}
                    className="text-rose-400 hover:text-rose-300"
                    title="Remove attachment"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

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
              <div className="px-4 py-3 border-t border-zinc-800/70 grid grid-cols-2 gap-2.5 text-[11px] bg-zinc-950/40">
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">Seal Role</span>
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
                  <span className="text-zinc-500 font-mono">Operator PIN</span>
                  <input
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 font-mono">Mic Locale</span>
                  <select
                    value={speechLang}
                    onChange={(e) => setSpeechLang(e.target.value as "hi-IN" | "en-IN")}
                    className="w-full px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-200"
                  >
                    <option value="hi-IN">hi-IN (Hindi/Hinglish)</option>
                    <option value="en-IN">en-IN (English)</option>
                  </select>
                </label>
                <label className="flex items-end pb-1 gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEvaluate}
                    onChange={(e) => setAutoEvaluate(e.target.checked)}
                    className="rounded border-zinc-700"
                  />
                  Auto-run on paste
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

            <div className="rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden divide-y divide-zinc-800/80">
              {/* 1. Verdict & Financial Exposure */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  {isHold ? (
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md ${
                          isHold
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        HTTP {g?.triangulation?.httpStatus ?? 200} ·{" "}
                        {isHold ? "ESCROW HOLD" : "COMPLIANT"}
                      </span>
                      <span className="text-xs font-mono text-zinc-400">
                        Trust {trustPct}%
                      </span>
                      {g?.extraction?.detectedLanguage && (
                        <span className="text-[11px] font-mono text-zinc-500">
                          · {g.extraction.detectedLanguage}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-200 leading-snug">
                      {g?.extraction?.englishSummary ||
                        "Speak or select a site sample to ground telemetry against IFC BIM."}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Escrow Hold
                  </div>
                  <div
                    className={`text-2xl font-mono font-bold tracking-tight ${
                      holdInr > 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {formatInr(holdInr)}
                  </div>
                  {clause42Inr > 0 && (
                    <div className="text-[11px] font-mono text-amber-400 mt-0.5">
                      Clause 42: {formatInr(clause42Inr)}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Hairline Telemetry & IFC Strip (Zero Inner Boxes) */}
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
                  <span className="truncate max-w-[200px]">
                    BIM: {g?.ifcRecord?.globalId || "—"}
                  </span>
                </div>

                {discrepancies.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-400 py-1">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Volume, grade, cement dosage, and water-cement ratio verified compliant.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {discrepancies.map((d, idx) => (
                      <div key={`${d.code}-${idx}`} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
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

              {/* 4. BSA Section 63 Proof Footer */}
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] font-mono">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span className="text-zinc-500 shrink-0">BSA Sec 63:</span>
                  <span className="text-zinc-300 truncate">
                    {bsaHeaderHash || "Preview mode — click Seal Proof to mint SHA-256 hash"}
                  </span>
                </div>
                {result?.ledgerReceipt && (
                  <span className="text-emerald-400 shrink-0">
                    SEQ #{result.ledgerReceipt.seq} · SEALED
                  </span>
                )}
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
                  {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showHistory && (
                  <div className="px-4 pb-3 divide-y divide-zinc-800/70 border-t border-zinc-800/70">
                    {sessionLog.map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-[11px] text-zinc-500 shrink-0">{item.timestamp}</span>
                          <span className="font-mono text-[11px] text-cyan-400 shrink-0">{item.ifcClass}</span>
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
