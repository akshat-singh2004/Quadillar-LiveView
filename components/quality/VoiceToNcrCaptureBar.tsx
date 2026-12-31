"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
} from "lucide-react";
import type { GroundedBimVoiceLog } from "@/lib/governance/sarvamVoiceToBim";
import type { VoiceNcrDraft } from "@/app/api/v2/voice-to-ncr/route";

interface VoiceToNcrCaptureBarProps {
  onApplyDraft: (draft: VoiceNcrDraft, grounded: GroundedBimVoiceLog) => void;
}

export function VoiceToNcrCaptureBar({ onApplyDraft }: VoiceToNcrCaptureBarProps) {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [transcript, setTranscript] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    grounded: GroundedBimVoiceLog;
    draft: VoiceNcrDraft;
  } | null>(null);

  const submitAudioBlob = async (blob: Blob, filename: string) => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("audio", blob, filename);
      fd.append("mode", "translate");
      const res = await fetch("/api/v2/voice-to-ncr", {
        method: "POST",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setError(json.error || "Sign in with a site engineering role to transcribe Hinglish voice notes.");
        return;
      }
      if (!res.ok || !json.ok || !json.ncrDraft || !json.grounded) {
        setError(json.error || "Could not transcribe voice note. You can also paste Hinglish text directly.");
        return;
      }
      setLastResult({ grounded: json.grounded, draft: json.ncrDraft });
      onApplyDraft(json.ncrDraft, json.grounded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error sending field voice note.");
    } finally {
      setBusy(false);
    }
  };

  const submitTextNote = async () => {
    if (!transcript.trim()) {
      setError("Dictate or type a Hinglish/English site observation first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/voice-to-ncr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: transcript.trim(), languageCode: "hi-en" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setError(json.error || "Sign in with a site engineering role to ground Hinglish field notes.");
        return;
      }
      if (!res.ok || !json.ok || !json.ncrDraft || !json.grounded) {
        setError(json.error || "Could not ground field observation.");
        return;
      }
      setLastResult({ grounded: json.grounded, draft: json.ncrDraft });
      onApplyDraft(json.ncrDraft, json.grounded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error grounding Hinglish field note.");
    } finally {
      setBusy(false);
    }
  };

  const toggleRecording = async () => {
    setError(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Browser microphone capture unavailable. Upload an audio clip or type the Hinglish note below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size > 0) {
          void submitAudioBlob(blob, "site-voice-note.webm");
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied. Upload an audio file or enter Hinglish text directly.");
    }
  };

  return (
    <section
      data-voice-to-ncr-bar="true"
      className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-4 space-y-3"
    >
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void submitAudioBlob(f, f.name);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10.5px] font-mono uppercase tracking-wider text-sky-400">
            Hinglish Voice-to-NCR Intake • Sarvam Saaras V4 + BIM Grounding
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Record or upload a site audio note (or type Hinglish) to auto-extract IFC element, grade, deviation, SHA-256 digest &amp; NCR draft.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleRecording()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
              recording
                ? "bg-red-600 hover:bg-red-500 text-white"
                : "border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200"
            }`}
          >
            {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {recording ? "Stop & Ground Audio" : "Record Voice Note"}
          </button>

          <button
            type="button"
            disabled={busy || recording}
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer transition"
          >
            <Upload className="w-3.5 h-3.5" /> Upload Audio
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submitTextNote();
            }
          }}
          placeholder='e.g. "Column C2 mein M30 honeycombing aur 18mm bulge hai, shuttering kholne ke baad mila"'
          className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/60"
        />
        <button
          type="button"
          disabled={busy || !transcript.trim()}
          onClick={() => void submitTextNote()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-4 py-2 text-xs font-semibold text-white cursor-pointer transition shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          Ground to NCR Draft
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {lastResult && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Grounded{" "}
            <strong className="font-mono">{lastResult.grounded.extracted.ifcType}</strong> ·{" "}
            <strong className="font-mono">{lastResult.grounded.extracted.defectCategory}</strong>
            {lastResult.grounded.extracted.measuredDeviationMm !== null
              ? ` (${lastResult.grounded.extracted.measuredDeviationMm} mm)`
              : ""}
            {" "}— NCR drawer pre-filled.
          </span>
          <span className="font-mono text-[10.5px] text-emerald-300">
            SHA-256 {lastResult.draft.evidenceSha256.slice(0, 12)}…
          </span>
        </div>
      )}
    </section>
  );
}
