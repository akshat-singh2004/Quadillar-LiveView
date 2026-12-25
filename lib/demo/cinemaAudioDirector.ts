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

export class CinemaAudioDirector {
  private generation = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private rafId = 0;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private startGuardTimer: ReturnType<typeof setTimeout> | null = null;
  private audioCtx: AudioContext | null = null;
  private activeRecognition: { stop: () => void } | null = null;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private onVoicesChangedBound: (() => void) | null = null;

  private muted = false;
  private volume = 0.95;
  private speaking = false;
  private autoplayBlocked = false;
  private onAutoplayBlockedCb?: (blocked: boolean) => void;

  constructor() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const refresh = () => {
        try {
          this.cachedVoices = window.speechSynthesis.getVoices() || [];
        } catch {}
      };
      refresh();
      this.onVoicesChangedBound = refresh;
      try {
        window.speechSynthesis.addEventListener?.("voiceschanged", refresh);
      } catch {}
    }
  }

  setAutoplayBlockedListener(cb: (blocked: boolean) => void) {
    this.onAutoplayBlockedCb = cb;
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.activeAudio) this.activeAudio.volume = this.muted ? 0 : this.volume;
    if (this.volume <= 0.02 && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.activeAudio) {
      this.activeAudio.muted = muted;
      this.activeAudio.volume = muted ? 0 : this.volume;
    }
    if (muted && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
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

  private pickVoice(language: SpokenLang): SpeechSynthesisVoice | null {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    const voices =
      this.cachedVoices.length > 0
        ? this.cachedVoices
        : (window.speechSynthesis.getVoices?.() || []);
    if (voices.length === 0) return null;

    const targetLang = language === "en" ? "en-in" : "hi-in";
    const prefix = language === "en" ? "en" : "hi";
    // Prefer natural / neural / Google / Microsoft Indian voices over robotic fallbacks
    const scored = voices
      .filter((v) => v.lang.toLowerCase().startsWith(prefix) || v.lang.toLowerCase().startsWith("en"))
      .map((v) => {
        const langL = v.lang.toLowerCase();
        const nameL = v.name.toLowerCase();
        let score = 0;
        if (langL === targetLang) score += 50;
        else if (langL.startsWith(prefix)) score += 30;
        else if (langL === "en-gb" || langL === "en-us") score += 15;
        if (/(natural|neural|google|aria|neerja|prabhat|swara|madhur|rishi|samantha)/i.test(nameL)) {
          score += 25;
        }
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);
    return scored[0]?.v ?? null;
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
      tone(620, 0, 0.08, 0.07);
      tone(840, 0.08, 0.1, 0.07);
    } else if (kind === "ingress_done") {
      tone(587.33, 0, 0.08, 0.08);
      tone(880, 0.08, 0.14, 0.09);
    } else if (kind === "quadmax") {
      tone(523.25, 0, 0.07, 0.07);
      tone(659.25, 0.07, 0.07, 0.07);
      tone(783.99, 0.14, 0.12, 0.08);
    } else {
      tone(440, 0, 0.1, 0.07);
      tone(349.23, 0.1, 0.13, 0.07);
    }
  }

  private clearActive() {
    this.speaking = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.startGuardTimer) {
      clearTimeout(this.startGuardTimer);
      this.startGuardTimer = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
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
    this.stopLiveMic();
  }

  playClip(opts: {
    audioUrl: string;
    displayText: string;
    language: SpokenLang;
    source: SpeechProgressEvent["source"];
    rate?: number;
    preferStudioMp3?: boolean;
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

    // Punctuation-weighted word durations so karaoke captions breathe naturally at clauses/sentences
    const weights = words.map((w) => {
      let base = Math.max(2.5, w.length + 1);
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

    const runTimedCaptions = () => {
      const estDurationMs = Math.max(2600, Math.round((words.length * 335) / rate));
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
      runTimedCaptions();
      return;
    }

    // Verbatim speech synthesis for NARRATOR beats prevents stale pre-recorded MP3s
    // from contradicting updated engineering-truth captions.
    if (opts.source === "NARRATOR" && !opts.preferStudioMp3) {
      const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
      const UtterCtor =
        typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null;
      if (!synth || !UtterCtor) {
        runTimedCaptions();
        return;
      }

      try {
        synth.cancel();
        const utter = new UtterCtor(cleanDisplay);
        utter.lang = opts.language === "en" ? "en-IN" : "hi-IN";
        utter.rate = Math.max(0.75, Math.min(1.5, rate * 0.96));
        utter.volume = this.volume;

        const preferred = this.pickVoice(opts.language);
        if (preferred) utter.voice = preferred;

        const estDurationMs = Math.max(2600, Math.round((words.length * 345) / rate));
        const t0 = performance.now();
        let boundaryP = 0;
        let synthStarted = false;
        let finished = false;
        this.speaking = true;

        const finishSynthOnce = () => {
          if (finished || gen !== this.generation) return;
          finished = true;
          this.speaking = false;
          if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
          if (this.keepAliveTimer) {
            clearInterval(this.keepAliveTimer);
            this.keepAliveTimer = null;
          }
          if (this.startGuardTimer) {
            clearTimeout(this.startGuardTimer);
            this.startGuardTimer = null;
          }
          emitIfChanged(1, false, true);
          opts.onDone?.();
        };

        utter.onstart = () => {
          synthStarted = true;
          if (this.startGuardTimer) {
            clearTimeout(this.startGuardTimer);
            this.startGuardTimer = null;
          }
        };

        utter.onboundary = (ev) => {
          synthStarted = true;
          if (finished || gen !== this.generation) return;
          if (typeof ev.charIndex === "number" && cleanDisplay.length > 0) {
            boundaryP = Math.max(boundaryP, Math.min(0.98, ev.charIndex / cleanDisplay.length));
          }
        };

        utter.onend = finishSynthOnce;
        utter.onerror = () => {
          if (finished || gen !== this.generation) return;
          finished = true;
          this.clearActive();
          runTimedCaptions();
        };

        // Chrome/Edge 15-second speechSynthesis keep-alive prevents long clips from stalling silently
        this.keepAliveTimer = setInterval(() => {
          if (finished || gen !== this.generation) return;
          try {
            if (synth.speaking && !synth.paused) {
              synth.pause();
              synth.resume();
            }
          } catch {}
        }, 9000);

        // If browser silently blocks/ignores speechSynthesis without firing onstart/onerror, fall back cleanly
        this.startGuardTimer = setTimeout(() => {
          if (finished || gen !== this.generation || synthStarted || synth.speaking) return;
          finished = true;
          this.clearActive();
          runTimedCaptions();
        }, 950);

        const tickSynth = () => {
          if (finished || gen !== this.generation) return;
          const elapsed = performance.now() - t0;
          const timeP = Math.min(0.98, elapsed / estDurationMs);
          const p = Math.max(timeP, boundaryP);
          emitIfChanged(p, true);
          if (elapsed > estDurationMs * 1.9) {
            finishSynthOnce();
            return;
          }
          this.rafId = requestAnimationFrame(tickSynth);
        };

        emitIfChanged(0, true, true);
        synth.speak(utter);
        this.rafId = requestAnimationFrame(tickSynth);
        return;
      } catch {
        runTimedCaptions();
        return;
      }
    }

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

    const syncLoop = () => {
      if (finished || gen !== this.generation) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const p = dur > 0 ? Math.min(1, audio.currentTime / dur) : 0;
      emitIfChanged(p, !audio.paused && !audio.ended);
      this.rafId = requestAnimationFrame(syncLoop);
    };

    audio.onended = finishOnce;
    audio.onerror = () => {
      if (gen !== this.generation) return;
      this.clearActive();
      runTimedCaptions();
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
        runTimedCaptions();
      });
  }

  startLiveMic(opts: {
    language: SpokenLang;
    onInterim: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (reason: string) => void;
  }): boolean {
    if (typeof window === "undefined") return false;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return false;
    this.stop();
    this.playCue("mic_start");
    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      rec.lang = opts.language === "en" ? "en-IN" : "hi-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      let latest = "";
      let resolved = false;
      rec.onresult = (ev) => {
        let combined = "";
        let isFinal = false;
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i][0]?.transcript || "";
          if (ev.results[i].isFinal) isFinal = true;
        }
        latest = combined.trim();
        if (latest) opts.onInterim(latest);
        if (isFinal && latest && !resolved) {
          resolved = true;
          this.activeRecognition = null;
          opts.onFinal(latest);
        }
      };
      rec.onerror = (ev) => {
        this.activeRecognition = null;
        if (!resolved) {
          resolved = true;
          opts.onError(ev.error || "Mic stopped");
        }
      };
      rec.onend = () => {
        this.activeRecognition = null;
        if (!resolved) {
          resolved = true;
          if (latest) opts.onFinal(latest);
          else opts.onError("No speech detected");
        }
      };
      this.activeRecognition = rec;
      rec.start();
      return true;
    } catch {
      return false;
    }
  }

  stopLiveMic() {
    if (this.activeRecognition) {
      try {
        this.activeRecognition.stop();
      } catch {}
      this.activeRecognition = null;
    }
  }

  dispose() {
    this.stop();
    if (this.onVoicesChangedBound && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.removeEventListener?.("voiceschanged", this.onVoicesChangedBound);
      } catch {}
      this.onVoicesChangedBound = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
  }
}
