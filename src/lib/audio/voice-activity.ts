"use client";

import { ensureWorklet, getAudioContext } from "./audio-context";
import { pcmToWav16k } from "./wav";

/**
 * Hands-free listening for the voice call: an AudioWorklet streams microphone
 * PCM, an energy detector with an adaptive noise floor finds where speech
 * starts and ends, and each finished utterance is handed over as 16 kHz WAV
 * together with its raw PCM (so a continued sentence can be stitched together).
 *
 * Tuned for aphasia: speech often comes slowly with long pauses, so an
 * utterance only ends after a generous, adjustable stretch of silence.
 */

export type VadOptions = {
  /** Silence that ends an utterance. */
  silenceMs?: number;
  /** Utterances shorter than this are treated as noise (coughs, clicks). */
  minSpeechMs?: number;
  /** Hard cap; the utterance is sent even if the speaker keeps going. */
  maxSpeechMs?: number;
  /** Audio kept from just before speech was detected, so the first syllable is not cut. */
  prerollMs?: number;
};

export type Utterance = { wav: Blob; pcm: Float32Array; sampleRate: number; durationMs: number };

export type VadEvents = {
  onSpeechStart?: () => void;
  onSpeechEnd?: (utterance: Utterance) => void;
  /** 0–1 input level, roughly 45 times per second, for the UI. */
  onLevel?: (level: number) => void;
  /** 0–1 share of the end-of-speech silence already elapsed; 0 when speech resumes. */
  onPause?: (fraction: number) => void;
  /** A detected sound was too short to be speech (cough, click); nothing will follow. */
  onDiscard?: () => void;
};

const WORKLET = `
class PcmTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("pcm-tap", PcmTap);
`;

export function concatPcm(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export class VoiceActivityRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  private noise = 0.004;
  private calibrateUntil = 0;
  private speaking = false;
  private lastVoiceAt = 0;
  private aboveFrames = 0;
  private silenceSince = 0;
  private speechStart = 0;
  private preroll: Float32Array[] = [];
  private chunks: Float32Array[] = [];
  private paused = false;
  /** Higher bar while the assistant talks or a reply is prepared, so echo does not trigger. */
  private sensitivity = 1;

  private readonly opts: Required<VadOptions>;

  constructor(
    private readonly events: VadEvents,
    options: VadOptions = {},
  ) {
    this.opts = { silenceMs: 2500, minSpeechMs: 400, maxSpeechMs: 25_000, prerollMs: 400, ...options };
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    // The shared, tap-unlocked context: on iOS a context created later stays suspended.
    this.ctx = getAudioContext();
    await ensureWorklet(this.ctx, "pcm-tap", WORKLET);
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "pcm-tap");
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onFrame(e.data);
    this.source.connect(this.node);
  }

  stop() {
    this.node?.port.close();
    this.source?.disconnect();
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node = null;
    this.source = null;
    this.stream = null;
    this.ctx = null;
    this.reset();
  }

  /** While paused nothing is detected (the microphone is muted). */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.reset();
  }

  /**
   * "guarded" raises the threshold while the assistant talks (its voice may echo);
   * "wary" is a milder bar while a reply is prepared, so a patient who continues
   * after a pause is still heard over a short acknowledgement.
   */
  setMode(mode: "normal" | "wary" | "guarded") {
    this.sensitivity = mode === "guarded" ? 2.5 : mode === "wary" ? 1.6 : 1;
  }

  setSilenceMs(ms: number) {
    this.opts.silenceMs = ms;
  }

  private reset() {
    this.speaking = false;
    this.aboveFrames = 0;
    this.silenceSince = 0;
    this.chunks = [];
    this.preroll = [];
  }

  private onFrame(frame: Float32Array) {
    const ctx = this.ctx;
    if (!ctx) return;
    let sum = 0;
    for (const v of frame) sum += v * v;
    const rms = Math.sqrt(sum / frame.length);
    this.events.onLevel?.(Math.min(1, rms * 12));
    if (this.paused) return;

    const now = performance.now();
    const frameMs = (frame.length / ctx.sampleRate) * 1000;

    // First second: only learn the room's background level (TV, fan), detect nothing.
    this.calibrateUntil ||= now + 1000;
    if (now < this.calibrateUntil) {
      this.noise = Math.max(0.002, this.noise * 0.8 + rms * 0.2);
      return;
    }
    const start = Math.max(0.012, this.noise * 3) * this.sensitivity;
    const end = Math.max(this.noise * 2, start * 0.45);

    if (!this.speaking) {
      // Adapt to the room only on quiet frames: learning from the first loud frames
      // of a word would raise the bar and the next utterance would never start.
      if (rms < start) {
        const rate = rms < this.noise ? 0.1 : 0.02; // fall fast, rise slowly
        this.noise = Math.max(0.002, this.noise * (1 - rate) + rms * rate);
      }
      this.preroll.push(frame);
      const keep = Math.ceil(this.opts.prerollMs / frameMs);
      if (this.preroll.length > keep) this.preroll.shift();

      this.aboveFrames = rms > start ? this.aboveFrames + 1 : 0;
      if (this.aboveFrames * frameMs >= 120) {
        this.speaking = true;
        this.speechStart = now - this.aboveFrames * frameMs;
        this.lastVoiceAt = now;
        this.silenceSince = 0;
        this.chunks = [...this.preroll];
        this.events.onSpeechStart?.();
      }
      return;
    }

    this.chunks.push(frame);
    // Silence must last the whole window without a break; any voiced frame (a dip
    // inside a word, a resumed sentence) resets the timer.
    if (rms < end) {
      if (!this.silenceSince) this.silenceSince = now;
      this.events.onPause?.(Math.min(1, (now - this.silenceSince) / this.opts.silenceMs));
    } else {
      this.lastVoiceAt = now;
      if (this.silenceSince) {
        this.silenceSince = 0;
        this.events.onPause?.(0);
      }
    }

    const duration = now - this.speechStart;
    const silent = this.silenceSince > 0 && now - this.silenceSince >= this.opts.silenceMs;
    if (silent || duration >= this.opts.maxSpeechMs) {
      const chunks = this.chunks;
      const spoken = this.lastVoiceAt - this.speechStart;
      this.reset();
      this.events.onPause?.(0);
      if (spoken < this.opts.minSpeechMs) {
        this.events.onDiscard?.();
        return;
      }
      // Trim most of the trailing silence; keep a little so the last word is not clipped.
      const tailFrames = Math.max(0, Math.floor((this.opts.silenceMs - 300) / frameMs));
      const pcm = concatPcm(silent ? chunks.slice(0, Math.max(1, chunks.length - tailFrames)) : chunks);
      const sampleRate = ctx.sampleRate;
      void pcmToWav16k(pcm, sampleRate).then((wav) =>
        this.events.onSpeechEnd?.({ wav, pcm, sampleRate, durationMs: spoken }),
      );
    }
  }
}
