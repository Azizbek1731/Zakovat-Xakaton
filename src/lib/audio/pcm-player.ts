"use client";

import { getAudioContext } from "./audio-context";

/**
 * Gapless playback of streamed 24 kHz 16-bit PCM chunks (Gemini Live output):
 * each chunk is scheduled right after the previous one, so speech starts with
 * the first chunk instead of waiting for the whole reply.
 */
export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();

  constructor(
    private readonly sampleRate = 24_000,
    private readonly onIdle?: () => void,
  ) {}

  private context() {
    // The shared context was unlocked by the tap that opened the call (needed on iOS).
    this.ctx ??= getAudioContext();
    return this.ctx;
  }

  enqueueBase64(data: string) {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const pcm = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const ctx = this.context();
    const buffer = ctx.createBuffer(1, pcm.length, this.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const start = Math.max(ctx.currentTime + 0.05, this.nextTime);
    source.start(start);
    this.nextTime = start + buffer.duration;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      if (this.sources.size === 0) this.onIdle?.();
    };
  }

  /** True while audio is playing, plus a short tail for the room's echo to fade. */
  isPlaying(tailSeconds = 0.3): boolean {
    return Boolean(this.ctx) && this.ctx!.currentTime < this.nextTime + tailSeconds;
  }

  stop() {
    for (const s of this.sources) {
      s.onended = null;
      try {
        s.stop();
      } catch {}
    }
    this.sources.clear();
    this.nextTime = 0;
  }

  /** Stops playback; the shared context stays open for the rest of the visit. */
  close() {
    this.stop();
    this.ctx = null;
  }
}
