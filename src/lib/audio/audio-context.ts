"use client";

/**
 * One AudioContext for the whole app, unlocked on the first tap.
 *
 * Mobile browsers (iOS Safari above all) only let audio start from inside a
 * user gesture. A reply that arrives seconds later from the network is not a
 * gesture, so playing it with a fresh <audio> element or a new AudioContext
 * can be silently blocked. A single context resumed during the first tap stays
 * usable for the rest of the visit, for playback and for the microphone.
 */
let shared: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  shared ??= new AudioContext();
  // "suspended" after a page load, "interrupted" (Safari) after a phone call or the app switcher.
  if (shared.state !== "running") shared.resume().catch(() => {});
  return shared;
}

/** Call from a tap/click handler (or the global listener below). */
export function unlockAudio() {
  const ctx = getAudioContext();
  // A one-sample silent buffer is the documented way to fully unlock iOS audio.
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 1, 22_050);
  source.connect(ctx.destination);
  source.start(0);
}

/**
 * Unlocks audio on a touch or click anywhere on the page. It keeps listening,
 * because phones suspend the context again when the app goes to the background.
 */
export function installAudioUnlock(): () => void {
  const handler = () => {
    if (shared?.state !== "running") unlockAudio();
  };
  const remove = () => {
    window.removeEventListener("pointerdown", handler, true);
    window.removeEventListener("touchend", handler, true);
    window.removeEventListener("keydown", handler, true);
  };
  window.addEventListener("pointerdown", handler, true);
  window.addEventListener("touchend", handler, true);
  window.addEventListener("keydown", handler, true);
  return remove;
}

const workletModules = new WeakMap<AudioContext, Set<string>>();

/** Adds an inline AudioWorklet module once per context (re-adding the same processor throws). */
export async function ensureWorklet(ctx: AudioContext, name: string, source: string) {
  const loaded = workletModules.get(ctx) ?? new Set<string>();
  workletModules.set(ctx, loaded);
  if (loaded.has(name)) return;
  const url = URL.createObjectURL(new Blob([source], { type: "application/javascript" }));
  try {
    await ctx.audioWorklet.addModule(url);
    loaded.add(name);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type Playback = { done: Promise<"ended" | "stopped" | "failed">; stop: () => void };

const decoded = new Map<string, AudioBuffer>();

/**
 * Plays a WAV/MP3 URL (or blob: URL) through the shared, already unlocked
 * context. Pre-rendered phrases are decoded once and kept in memory.
 */
export function playUrl(src: string, onStart?: () => void): Playback {
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  let settle: (r: "ended" | "stopped" | "failed") => void = () => {};
  const done = new Promise<"ended" | "stopped" | "failed">((resolve) => (settle = resolve));

  (async () => {
    try {
      const ctx = getAudioContext();
      let buffer = decoded.get(src);
      if (!buffer) {
        const response = await fetch(src);
        if (!response.ok) throw new Error(`audio ${response.status}`);
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        if (!src.startsWith("blob:")) decoded.set(src, buffer);
      }
      if (stopped) return settle("stopped");
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => settle(stopped ? "stopped" : "ended");
      source.start();
      onStart?.();
    } catch {
      settle("failed");
    }
  })();

  return {
    done,
    stop: () => {
      stopped = true;
      try {
        source?.stop();
      } catch {}
      settle("stopped");
    },
  };
}
