"use client";

export type SpokenLang = "en" | "hi" | "hinglish";

export interface SpeechProgressEvent {
  text: string;
  words: string[];
  activeWordIndex: number;
  speaking: boolean;
  source: "NARRATOR" | "INGRESS";
  language: SpokenLang;
}

export class CinemaAudioDirector {
  private generation = 0;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private fallbackTicker: ReturnType<typeof setInterval> | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private audioCtx: AudioContext | null = null;
  private activeRecognition: { stop: () => void } | null = null;

  private muted = false;
  private volume = 0.9;
  private speaking = false;

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.cancelSpeechOnly();
  }

  isMuted(): boolean {
    return this.muted;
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
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  playCue(kind: "mic_start" | "ingress_done" | "alert") {
    if (this.muted || this.volume <= 0.02) return;
    const ctx = this.getAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (freq: number, startOffset: number, dur: number, gainPeak: number) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(gainPeak * this.volume, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      } catch {
        // Ignore audio context edge errors
      }
    };

    if (kind === "mic_start") {
      playTone(660, 0, 0.09, 0.09);
      playTone(880, 0.09, 0.11, 0.09);
    } else if (kind === "ingress_done") {
      playTone(587.33, 0, 0.1, 0.1);
      playTone(880, 0.09, 0.16, 0.11);
    } else {
      playTone(440, 0, 0.12, 0.08);
      playTone(349.23, 0.11, 0.14, 0.08);
    }
  }

  private pickVoice(lang: SpokenLang): SpeechSynthesisVoice | null {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    if (lang === "hi") {
      return (
        voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
        voices.find((v) => /hindi/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().includes("in")) ||
        voices[0]
      );
    }
    return (
      voices.find((v) => v.lang.toLowerCase() === "en-in" && /natural|google|heera|ravi|neerja/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase() === "en-in") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
      voices[0]
    );
  }

  private clearTimers() {
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    if (this.fallbackTicker) {
      clearInterval(this.fallbackTicker);
      this.fallbackTicker = null;
    }
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  private cancelSpeechOnly() {
    this.speaking = false;
    this.clearTimers();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  stop() {
    this.generation++;
    this.cancelSpeechOnly();
    this.stopLiveMic();
  }

  /**
   * Speaks text glitch-free with word-by-word live transcription callbacks.
   * Even when muted or when Web Speech is unavailable, runs a smooth timed transcript pass!
   */
  speak(opts: {
    text: string;
    language: SpokenLang;
    source: "NARRATOR" | "INGRESS";
    rate?: number;
    onProgress: (ev: SpeechProgressEvent) => void;
    onDone?: () => void;
  }) {
    const cleanText = opts.text.trim();
    const words = cleanText.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      opts.onDone?.();
      return;
    }

    const gen = ++this.generation;
    this.cancelSpeechOnly();

    const rate = opts.rate ?? 1.04;
    const msPerWord = Math.max(150, Math.round(310 / rate));

    const runSilentTranscriptPass = () => {
      let idx = 0;
      opts.onProgress({
        text: cleanText,
        words,
        activeWordIndex: 0,
        speaking: true,
        source: opts.source,
        language: opts.language,
      });
      this.fallbackTicker = setInterval(() => {
        if (gen !== this.generation) {
          this.clearTimers();
          return;
        }
        idx++;
        if (idx >= words.length) {
          this.clearTimers();
          opts.onProgress({
            text: cleanText,
            words,
            activeWordIndex: words.length - 1,
            speaking: false,
            source: opts.source,
            language: opts.language,
          });
          opts.onDone?.();
          return;
        }
        opts.onProgress({
          text: cleanText,
          words,
          activeWordIndex: idx,
          speaking: true,
          source: opts.source,
          language: opts.language,
        });
      }, msPerWord);
    };

    const canSpeak =
      !this.muted &&
      this.volume > 0.02 &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window;

    if (!canSpeak) {
      runSilentTranscriptPass();
      return;
    }

    // 35ms settle delay after cancel() eliminates Chrome's silent-drop glitch
    this.settleTimer = setTimeout(() => {
      if (gen !== this.generation) return;

      try {
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.lang = opts.language === "hi" ? "hi-IN" : "en-IN";
        utter.rate = rate;
        utter.volume = this.volume;
        const voice = this.pickVoice(opts.language);
        if (voice) utter.voice = voice;

        let sawNativeBoundary = false;
        let currentIdx = 0;
        let finished = false;

        const finishOnce = () => {
          if (finished || gen !== this.generation) return;
          finished = true;
          this.speaking = false;
          this.clearTimers();
          opts.onProgress({
            text: cleanText,
            words,
            activeWordIndex: words.length - 1,
            speaking: false,
            source: opts.source,
            language: opts.language,
          });
          opts.onDone?.();
        };

        // Pre-compute word start offsets for exact onboundary mapping
        const wordOffsets: number[] = [];
        let cursor = 0;
        for (const w of words) {
          const found = cleanText.indexOf(w, cursor);
          wordOffsets.push(found >= 0 ? found : cursor);
          cursor = (found >= 0 ? found : cursor) + w.length;
        }

        utter.onstart = () => {
          if (gen !== this.generation) return;
          this.speaking = true;
          opts.onProgress({
            text: cleanText,
            words,
            activeWordIndex: 0,
            speaking: true,
            source: opts.source,
            language: opts.language,
          });

          // Smooth fallback ticker in case OS voice (e.g. hi-IN) doesn't fire onboundary
          this.fallbackTicker = setInterval(() => {
            if (gen !== this.generation || sawNativeBoundary) return;
            if (currentIdx < words.length - 1) {
              currentIdx++;
              opts.onProgress({
                text: cleanText,
                words,
                activeWordIndex: currentIdx,
                speaking: true,
                source: opts.source,
                language: opts.language,
              });
            }
          }, msPerWord);

          // Chrome 15s speech freeze guard
          this.keepAliveTimer = setInterval(() => {
            if (gen !== this.generation || !this.speaking) return;
            try {
              if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
                window.speechSynthesis.pause();
                window.speechSynthesis.resume();
              }
            } catch {
              // Ignore
            }
          }, 9500);
        };

        utter.onboundary = (ev) => {
          if (gen !== this.generation) return;
          sawNativeBoundary = true;
          const charIdx = ev.charIndex ?? 0;
          let matched = 0;
          for (let i = 0; i < wordOffsets.length; i++) {
            if (wordOffsets[i] <= charIdx) matched = i;
            else break;
          }
          currentIdx = matched;
          opts.onProgress({
            text: cleanText,
            words,
            activeWordIndex: matched,
            speaking: true,
            source: opts.source,
            language: opts.language,
          });
        };

        utter.onend = finishOnce;
        utter.onerror = finishOnce;

        window.speechSynthesis.speak(utter);

        // Safety watchdog: if browser blocks autoplay silently (onstart never fires within 450ms), fall back to smooth visual captions
        setTimeout(() => {
          if (gen === this.generation && !this.speaking && !finished) {
            this.cancelSpeechOnly();
            runSilentTranscriptPass();
          }
        }, 450);
      } catch {
        runSilentTranscriptPass();
      }
    }, 35);
  }

  /**
   * Optional real browser microphone recognition for live stage demos (English / Hindi / Hinglish).
   */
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
    if (!SpeechRec) {
      opts.onError("Browser mic API unavailable — playing sample voice note instead.");
      return false;
    }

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
          opts.onError(ev.error || "Mic capture stopped");
        }
      };

      rec.onend = () => {
        this.activeRecognition = null;
        if (!resolved) {
          resolved = true;
          if (latest) opts.onFinal(latest);
          else opts.onError("No speech detected — try speaking closer or tap Record Voice Note.");
        }
      };

      this.activeRecognition = rec;
      rec.start();
      return true;
    } catch {
      opts.onError("Could not start microphone.");
      return false;
    }
  }

  stopLiveMic() {
    if (this.activeRecognition) {
      try {
        this.activeRecognition.stop();
      } catch {
        // Ignore
      }
      this.activeRecognition = null;
    }
  }

  dispose() {
    this.stop();
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore
      }
      this.audioCtx = null;
    }
  }
}
