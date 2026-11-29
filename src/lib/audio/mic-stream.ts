"use client";

import { ensureWorklet, getAudioContext } from "./audio-context";

/**
 * Streams the microphone as 16 kHz mono 16-bit PCM in ~100 ms chunks, the
 * input format of the Gemini Live API.
 */

const WORKLET = `
class MicTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("mic-tap", MicTap);
`;

const TARGET_RATE = 16_000;
const CHUNK = 1600; // 100 ms at 16 kHz

export class MicStream {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private pending: number[] = [];
  private phase = 0;

  constructor(
    private readonly onChunk: (pcm: Int16Array) => void,
    private readonly onLevel?: (level: number) => void,
  ) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    // The shared context: on iOS a context created outside a tap stays suspended and hears nothing.
    this.ctx = getAudioContext();
    await ensureWorklet(this.ctx, "mic-tap", WORKLET);
    this.node = new AudioWorkletNode(this.ctx, "mic-tap");
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.onFrame(e.data);
    this.source = this.ctx.createMediaStreamSource(this.stream);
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
  }

  /** Linear-interpolation resampling to 16 kHz, carried across frames. */
  private onFrame(frame: Float32Array) {
    const rate = this.ctx?.sampleRate ?? 48_000;
    let sum = 0;
    for (const v of frame) sum += v * v;
    this.onLevel?.(Math.min(1, Math.sqrt(sum / frame.length) * 12));

    const step = rate / TARGET_RATE;
    let pos = this.phase;
    while (pos < frame.length - 1) {
      const i = Math.floor(pos);
      const f = pos - i;
      const v = frame[i] * (1 - f) + frame[i + 1] * f;
      const s = Math.max(-1, Math.min(1, v));
      this.pending.push(s < 0 ? s * 0x8000 : s * 0x7fff);
      pos += step;
    }
    this.phase = pos - (frame.length - 1);

    while (this.pending.length >= CHUNK) {
      this.onChunk(Int16Array.from(this.pending.splice(0, CHUNK)));
    }
  }
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
