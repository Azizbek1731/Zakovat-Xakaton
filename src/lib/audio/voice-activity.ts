"use client";

import { pcmToWav16k } from "./wav";

/**
 * Hands-free listening for the voice call: an AudioWorklet streams microphone
 * PCM, an energy detector with an adaptive noise floor finds where speech
 * starts and ends, and each finished utterance is handed over as 16 kHz WAV.
 *
 * Tuned for aphasia: speech often comes slowly with long pauses, so an
 * utterance only ends after a generous stretch of silence.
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

export type VadEvents = {
  onSpeechStart?: () => void;
  onSpeechEnd?: (wav: Blob, durationMs: number) => void;
  /** 0–1 input level, roughly 30 times per second, for the UI. */
  onLevel?: (level: number) => void;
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

export class VoiceActivityRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;

  private noise = 0.004;
  private speaking = false;
  private aboveFrames = 0;
  private silenceSince = 0;
  private speechStart = 0;
  private preroll: Float32Array[] = [];
  private chunks: Float32Array[] = [];
  private paused = false;
  /** Higher bar while the assistant is talking, so its own voice (echo) does not trigger. */
  private sensitivity = 1;

  private readonly opts: Required<VadOptions>;

  constructor(
    private readonly events: VadEvents,
    options: VadOptions = {},
  ) {
    this.opts = { silenceMs: 1400, minSpeechMs: 400, maxSpeechMs: 15_000, prerollMs: 400, ...options };
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.ctx = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    try {
      await this.ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "pcm-tap");
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onFrame(e.data);
    source.connect(this.node);
  }

  stop() {
    this.node?.port.close();
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.node = null;
    this.stream = null;
    this.ctx = null;
    this.reset();
  }

  /** While paused nothing is detected (e.g. muted, or a reply is being prepared). */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.reset();
  }

  /** "barge-in" raises the threshold while the assistant speaks; "normal" otherwise. */
  setMode(mode: "normal" | "barge-in") {
    this.sensitivity = mode === "barge-in" ? 2.5 : 1;
  }

  get isSpeaking() {
    return this.speaking;
  }

  private reset() {
    this.speaking = false;
    this.aboveFrames = 0;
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
    const start = Math.max(0.012, this.noise * 3) * this.sensitivity;
    const end = start * 0.6;

    if (!this.speaking) {
      // Adapt to the room while nobody is talking.
      this.noise = Math.max(0.002, this.noise * 0.95 + rms * 0.05);
      this.preroll.push(frame);
      const keep = Math.ceil(this.opts.prerollMs / frameMs);
      if (this.preroll.length > keep) this.preroll.shift();

      this.aboveFrames = rms > start ? this.aboveFrames + 1 : 0;
      if (this.aboveFrames * frameMs >= 120) {
        this.speaking = true;
        this.speechStart = now - this.aboveFrames * frameMs;
        this.silenceSince = 0;
        this.chunks = [...this.preroll];
        this.events.onSpeechStart?.();
      }
      return;
    }

    this.chunks.push(frame);
    if (rms < end) {
      this.silenceSince ||= now;
    } else {
      this.silenceSince = 0;
    }
    const duration = now - this.speechStart;
    const silent = this.silenceSince && now - this.silenceSince >= this.opts.silenceMs;
    if (silent || duration >= this.opts.maxSpeechMs) {
      const chunks = this.chunks;
      const spoken = duration - (silent ? this.opts.silenceMs : 0);
      this.reset();
      if (spoken < this.opts.minSpeechMs) return;
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const pcm = new Float32Array(total);
      let offset = 0;
      for (const c of chunks) {
        pcm.set(c, offset);
        offset += c.length;
      }
      void pcmToWav16k(pcm, ctx.sampleRate).then((wav) => this.events.onSpeechEnd?.(wav, spoken));
    }
  }
}
