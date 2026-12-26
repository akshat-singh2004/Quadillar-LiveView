"use client";

export type SpokenLang = "en" | "hi" | "hinglish";
export type NarratorLang = "en" | "hinglish";

export interface SpeechProgressEvent {
  text: string;
  words: string[];
  activeWordIndex: number;
  speaking: boolean;
  progress01: number;
  source: "NARRATOR" | "INGRESS" | "QUADMAX_Q" | "QUADMAX_A";
  language: SpokenLang;
}

interface ClipTimingEntry {
  sentences?: Array<{ offsetSec: number; durationSec: number; text: string }>;
}

let timingsPromise: Promise<Record<string, ClipTimingEntry>> | null = null;
let timingsMap: Record<string, ClipTimingEntry> | null = null;

function loadClipTimings(): Promise<Record<string, ClipTimingEntry>> {
  if (timingsMap) return Promise.resolve(timingsMap);
  if (typeof window === "undefined") return Promise.resolve({});
  if (!timingsPromise) {
    timingsPromise = fetch("/audio/cinema/timings.json", { cache: "force-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, ClipTimingEntry>>) : {}))
      .then((data) => {
        timingsMap = data || {};
        return timingsMap;
      })
      .catch(() => {
        timingsMap = {};
        return {};
      });
  }
  return timingsPromise;
}

export class CinemaAudioDirector {
  private generation = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private rafId = 0;
  private audioCtx: AudioContext | null = null;

  private muted = false;
  private volume = 0.95;
  private speaking = false;
  private autoplayBlocked = false;
  private onAutoplayBlockedCb?: (blocked: boolean) => void;

  setAutoplayBlockedListener(cb: (blocked: boolean) => void) {
    this.onAutoplayBlockedCb = cb;
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.activeAudio) this.activeAudio.volume = this.muted ? 0 : this.volume;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.activeAudio) {
      this.activeAudio.muted = muted;
      this.activeAudio.volume = muted ? 0 : this.volume;
    }
  }

  setPlaybackRate(rate: number) {
    if (this.activeAudio) this.activeAudio.playbackRate = Math.max(0.75, Math.min(1.5, rate));
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  isAutoplayBlocked(): boolean {
    return this.autoplayBlocked;
  }

  unlockFromUserGesture() {
    this.getAudioCtx();
    if (this.activeAudio && this.autoplayBlocked && !this.muted) {
      this.activeAudio
        .play()
        .then(() => {
          this.autoplayBlocked = false;
          this.onAutoplayBlockedCb?.(false);
        })
        .catch(() => {});
    }
  }

  private getAudioCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.audioCtx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) this.audioCtx = new Ctor();
      }
      if (this.audioCtx && this.audioCtx.state === "suspended") void this.audioCtx.resume();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  playCue(kind: "mic_start" | "ingress_done" | "alert" | "quadmax") {
    if (this.muted || this.volume <= 0.02) return;
    const ctx = this.getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tone = (freq: number, offset: number, dur: number, peak: number) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(peak * this.volume, now + offset + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      } catch {}
    };
    if (kind === "mic_start") {
      tone(620, 0, 0.07, 0.055);
      tone(840, 0.07, 0.09, 0.055);
    } else if (kind === "ingress_done") {
      tone(587.33, 0, 0.07, 0.06);
      tone(880, 0.07, 0.12, 0.065);
    } else if (kind === "quadmax") {
      tone(523.25, 0, 0.06, 0.055);
      tone(659.25, 0.06, 0.06, 0.055);
      tone(783.99, 0.12, 0.1, 0.06);
    } else {
      tone(440, 0, 0.09, 0.055);
      tone(349.23, 0.09, 0.11, 0.055);
    }
  }

  private clearActive() {
    this.speaking = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.src = "";
      } catch {}
      this.activeAudio = null;
    }
  }

  stop() {
    this.generation++;
    this.clearActive();
  }

  playClip(opts: {
    audioUrl: string;
    displayText: string;
    language: SpokenLang;
    source: SpeechProgressEvent["source"];
    rate?: number;
    onClock?: (progress01: number) => void;
    onProgress: (ev: SpeechProgressEvent) => void;
    onDone?: () => void;
  }) {
    const cleanDisplay = opts.displayText.trim();
    const words = cleanDisplay.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      opts.onClock?.(1);
      opts.onDone?.();
      return;
    }

    const gen = ++this.generation;
    this.clearActive();
    const rate = Math.max(0.75, Math.min(1.5, opts.rate ?? 1.0));

    const weights = words.map((w) => {
      let base = Math.max(2.6, w.length + 1);
      if (/[.!?]$/.test(w)) base += 5.5;
      else if (/[,;:—–-]$/.test(w)) base += 3.0;
      return base;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    const cumThresholds: number[] = [];
    let acc = 0;
    for (const w of weights) {
      acc += w;
      cumThresholds.push(acc / totalW);
    }
    const indexForProgress = (p: number) => {
      for (let i = 0; i < cumThresholds.length; i++) if (p <= cumThresholds[i]) return i;
      return words.length - 1;
    };

    let lastWordIdx = -1;
    let lastSpeaking: boolean | null = null;
    const emitIfChanged = (p: number, isSpeaking: boolean, force = false) => {
      opts.onClock?.(p);
      const wordIdx = indexForProgress(p);
      if (force || wordIdx !== lastWordIdx || isSpeaking !== lastSpeaking) {
        lastWordIdx = wordIdx;
        lastSpeaking = isSpeaking;
        opts.onProgress({
          text: cleanDisplay,
          words,
          activeWordIndex: wordIdx,
          speaking: isSpeaking,
          progress01: p,
          source: opts.source,
          language: opts.language,
        });
      }
    };

    const runSilentCaptions = () => {
      const estDurationMs = Math.max(2400, Math.round((words.length * 320) / rate));
      const t0 = performance.now();
      this.speaking = true;
      emitIfChanged(0, true, true);
      const step = () => {
        if (gen !== this.generation) return;
        const p = Math.min(1, (performance.now() - t0) / estDurationMs);
        emitIfChanged(p, p < 1);
        if (p >= 1) {
          this.speaking = false;
          opts.onDone?.();
          return;
        }
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    };

    if (typeof window === "undefined" || this.muted || this.volume <= 0.02) {
      runSilentCaptions();
      return;
    }

    const relKey = opts.audioUrl.replace(/^\/audio\/cinema\//, "");
    void loadClipTimings().then((map) => {
      if (gen !== this.generation) return;
      const entry = map[relKey];
      const sents = Array.isArray(entry?.sentences) ? entry.sentences : [];

      const audio = new Audio(opts.audioUrl);
      audio.preload = "auto";
      audio.volume = this.volume;
      audio.muted = this.muted;
      audio.playbackRate = rate;
      (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      this.activeAudio = audio;
      this.speaking = true;

      let finished = false;
      const finishOnce = () => {
        if (finished || gen !== this.generation) return;
        finished = true;
        this.speaking = false;
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        }
        emitIfChanged(1, false, true);
        opts.onDone?.();
      };

      const computeProgress = (curSec: number, durSec: number): number => {
        const linearP = durSec > 0 ? Math.min(1, curSec / durSec) : 0;
        if (sents.length === 0 || durSec <= 0) return linearP;
        const last = sents[sents.length - 1];
        const totalSentSpan = Math.max(0.01, (last.offsetSec || 0) + (last.durationSec || 0));
        if (curSec >= totalSentSpan) return Math.max(linearP, 0.96);
        let activeIdx = 0;
        for (let i = 0; i < sents.length; i++) {
          if (curSec >= sents[i].offsetSec) activeIdx = i;
        }
        const s = sents[activeIdx];
        const sDur = Math.max(0.25, s.durationSec || 1);
        const within = clamp01Safe((curSec - s.offsetSec) / sDur);
        const startRatio = clamp01Safe(activeIdx / sents.length);
        const endRatio = clamp01Safe((activeIdx + 1) / sents.length);
        const sentP = startRatio + within * (endRatio - startRatio);
        return Math.min(1, sentP * 0.72 + linearP * 0.28);
      };

      const syncLoop = () => {
        if (finished || gen !== this.generation) return;
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        const linearClock = dur > 0 ? Math.min(1, audio.currentTime / dur) : 0;
        const p = sents.length > 0 ? computeProgress(audio.currentTime, dur) : linearClock;
        emitIfChanged(p, !audio.paused && !audio.ended);
        this.rafId = requestAnimationFrame(syncLoop);
      };

      audio.onended = finishOnce;
      audio.onerror = () => {
        if (gen !== this.generation) return;
        this.clearActive();
        runSilentCaptions();
      };

      emitIfChanged(0, true, true);
      audio
        .play()
        .then(() => {
          if (gen !== this.generation) {
            audio.pause();
            return;
          }
          this.autoplayBlocked = false;
          this.onAutoplayBlockedCb?.(false);
          this.rafId = requestAnimationFrame(syncLoop);
        })
        .catch(() => {
          if (gen !== this.generation) return;
          this.autoplayBlocked = true;
          this.onAutoplayBlockedCb?.(true);
          runSilentCaptions();
        });
    });
  }

  dispose() {
    this.stop();
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
  }
}

function clamp01Safe(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
