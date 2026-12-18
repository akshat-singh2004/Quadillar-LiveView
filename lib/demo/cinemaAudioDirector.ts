"use client";

export type SpokenLang = "en" | "hi" | "hinglish";

export interface SpeechProgressEvent {
  text: string;
  words: string[];
  activeWordIndex: number;
  speaking: boolean;
  source: "NARRATOR" | "INGRESS" | "QUADMAX_Q" | "QUADMAX_A";
  language: SpokenLang;
}

export function sanitizeForSpeech(raw: string): string {
  return raw
    .replace(/→|->|=>/g, " to ")
    .replace(/[•·✓✔●]/g, ", ")
    .replace(/₹\s*([0-9.,]+)\s*Cr\b/gi, "$1 crore rupees")
    .replace(/₹\s*([0-9.,]+)\s*L\b/gi, "$1 lakh rupees")
    .replace(/₹\s*([0-9.,]+)\s*K\b/gi, "$1 thousand rupees")
    .replace(/₹\s*([0-9,]+)/g, "$1 rupees")
    .replace(/\bm³\b/g, " cubic meters")
    .replace(/\bm\/s\b/gi, " meters per second")
    .replace(/\bkm\/s\b/gi, " kilometers per second")
    .replace(/(\d+)\s*mm\b/gi, "$1 millimeters")
    .replace(/(\d+)\s*kg\b/gi, "$1 kilograms")
    .replace(/\bTC-01\b/g, "T C 0 1")
    .replace(/\bWB-0608\b/g, "W B 0 6 0 8")
    .replace(/\bRA-BILL-06\b/gi, "R A Bill 0 6")
    .replace(/\bRA Bill 06\b/gi, "R A Bill 0 6")
    .replace(/\bQCT-HQ-01\b/g, "Q C T H Q 0 1")
    .replace(/\b3DCP\b/g, "3D printed")
    .replace(/\bB1\b/g, "B 1")
    .replace(/\bB2\b/g, "B 2")
    .replace(/\bA-1\b/g, "A 1")
    .replace(/\bC-3\b/g, "C 3")
    .replace(/\bL5\b/g, "Floor 5")
    .replace(/\s+/g, " ")
    .trim();
}

export class CinemaAudioDirector {
  private generation = 0;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private fallbackTicker: ReturnType<typeof setInterval> | null = null;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private audioCtx: AudioContext | null = null;
  private activeRecognition: { stop: () => void } | null = null;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesBound = false;

  private muted = false;
  private volume = 0.92;
  private speaking = false;

  constructor() {
    this.bindVoices();
  }

  private bindVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) this.cachedVoices = list;
    };
    load();
    if (!this.voicesBound) {
      this.voicesBound = true;
      window.speechSynthesis.addEventListener?.("voiceschanged", load);
    }
  }

  hasHindiVoice(): boolean {
    this.bindVoices();
    return this.cachedVoices.some(
      (v) => v.lang.toLowerCase().startsWith("hi") || /hindi|swara|madhur/i.test(v.name)
    );
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.cancelSpeechOnly();
  }

  isSpeaking(): boolean {
    return this.speaking;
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

  playCue(kind: "mic_start" | "ingress_done" | "alert" | "quadmax") {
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
      playTone(620, 0, 0.09, 0.08);
      playTone(840, 0.09, 0.11, 0.08);
    } else if (kind === "ingress_done") {
      playTone(587.33, 0, 0.09, 0.09);
      playTone(880, 0.09, 0.16, 0.1);
    } else if (kind === "quadmax") {
      playTone(523.25, 0, 0.08, 0.08);
      playTone(659.25, 0.08, 0.08, 0.08);
      playTone(783.99, 0.16, 0.14, 0.09);
    } else {
      playTone(440, 0, 0.11, 0.08);
      playTone(349.23, 0.11, 0.14, 0.08);
    }
  }

  private pickVoice(lang: SpokenLang, source: SpeechProgressEvent["source"]): SpeechSynthesisVoice | null {
    this.bindVoices();
    const voices = this.cachedVoices;
    if (!voices || voices.length === 0) return null;

    if (lang === "hi") {
      return (
        voices.find((v) => /swara|madhur|hemant|kalpana/i.test(v.name) && v.lang.toLowerCase().startsWith("hi")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
        voices.find((v) => /hindi/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase() === "en-in") ||
        voices[0]
      );
    }

    // Prioritize natural Indian English voices so tempo & cadence feel grounded in India
    const preferFemale = source === "QUADMAX_A";
    const enInVoices = voices.filter(
      (v) => v.lang.toLowerCase() === "en-in" || /india/i.test(v.name)
    );
    if (enInVoices.length > 0) {
      if (preferFemale) {
        return (
          enInVoices.find((v) => /neerja|heera|veena|google/i.test(v.name)) ||
          enInVoices[0]
        );
      }
      return (
        enInVoices.find((v) => /prabhat|ravi|rishi|neerja|heera|google/i.test(v.name)) ||
        enInVoices[0]
      );
    }

    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("en-us") && /natural|google|aria|guy/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
      voices[0]
    );
  }

  private clearTimers() {
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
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
   * Speaks cleanly with Indian-accent voice priority, calm tempo, and live word-by-word captions.
   * Never cuts itself off prematurely; runs calibrated visual captions when muted.
   */
  speak(opts: {
    displayText: string;
    spokenText?: string;
    language: SpokenLang;
    source: SpeechProgressEvent["source"];
    rate?: number;
    pitch?: number;
    onProgress: (ev: SpeechProgressEvent) => void;
    onDone?: () => void;
  }) {
    const cleanDisplay = opts.displayText.trim();
    const speechBody = sanitizeForSpeech(opts.spokenText || cleanDisplay);
    const words = cleanDisplay.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      opts.onDone?.();
      return;
    }

    const gen = ++this.generation;
    this.cancelSpeechOnly();

    const rate = opts.rate ?? 0.88;
    const msPerWord = Math.max(210, Math.round(355 / rate));

    const runSilentTranscriptPass = () => {
      let idx = 0;
      this.speaking = true;
      opts.onProgress({
        text: cleanDisplay,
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
          this.speaking = false;
          this.clearTimers();
          opts.onProgress({
            text: cleanDisplay,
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
          text: cleanDisplay,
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

    this.speaking = true;

    this.settleTimer = setTimeout(() => {
      if (gen !== this.generation) return;

      try {
        const utter = new SpeechSynthesisUtterance(speechBody);
        utter.lang = opts.language === "hi" ? "hi-IN" : "en-IN";
        utter.rate = rate;
        utter.pitch = opts.pitch ?? 1.0;
        utter.volume = this.volume;
        const voice = this.pickVoice(opts.language, opts.source);
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        }

        let started = false;
        let finished = false;
        let currentIdx = 0;

        const finishOnce = () => {
          if (finished || gen !== this.generation) return;
          finished = true;
          this.speaking = false;
          this.clearTimers();
          opts.onProgress({
            text: cleanDisplay,
            words,
            activeWordIndex: words.length - 1,
            speaking: false,
            source: opts.source,
            language: opts.language,
          });
          opts.onDone?.();
        };

        utter.onstart = () => {
          if (gen !== this.generation) return;
          started = true;
          this.speaking = true;
          if (this.watchdogTimer) {
            clearTimeout(this.watchdogTimer);
            this.watchdogTimer = null;
          }

          opts.onProgress({
            text: cleanDisplay,
            words,
            activeWordIndex: 0,
            speaking: true,
            source: opts.source,
            language: opts.language,
          });

          // Smooth word-march ticker synced to calm rate across all OS voices (including hi-IN & Hinglish)
          this.fallbackTicker = setInterval(() => {
            if (gen !== this.generation || finished) return;
            if (currentIdx < words.length - 1) {
              currentIdx++;
              opts.onProgress({
                text: cleanDisplay,
                words,
                activeWordIndex: currentIdx,
                speaking: true,
                source: opts.source,
                language: opts.language,
              });
            }
          }, msPerWord);

          // Chrome/Edge long-utterance keepalive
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

        utter.onend = finishOnce;
        utter.onerror = (ev) => {
          // Ignore intentional cancellations from a newer generation
          if (gen !== this.generation) return;
          if (ev.error === "interrupted" || ev.error === "canceled") return;
          finishOnce();
        };

        window.speechSynthesis.speak(utter);

        // Generous 2200ms watchdog: ONLY falls back if browser truly blocked autoplay and speechSynthesis isn't speaking
        this.watchdogTimer = setTimeout(() => {
          if (
            gen === this.generation &&
            !started &&
            !finished &&
            !window.speechSynthesis.speaking
          ) {
            this.cancelSpeechOnly();
            runSilentTranscriptPass();
          }
        }, 2200);
      } catch {
        runSilentTranscriptPass();
      }
    }, 60);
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
    if (!SpeechRec) {
      opts.onError("Mic API unavailable");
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
      opts.onError("Mic start error");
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
