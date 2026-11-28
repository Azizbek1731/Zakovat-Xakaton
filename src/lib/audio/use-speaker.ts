"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import manifest from "@/lib/tts-manifest.json";

/** Phrases pre-rendered (Gemini TTS, or Navoiy) into /public, so they play instantly and offline. */
const PRERENDERED = manifest as Record<string, string>;

export type SpeakerPhase = "loading" | "playing";

/**
 * Plays Uzbek speech:
 * - speak(phraseId): a known phrase, from the pre-rendered file or /api/tts.
 * - speakText(text, token): AI-generated text signed by our server.
 * Returns false when no TTS engine is available, so the UI keeps showing text.
 */
export function useSpeaker() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [active, setActive] = useState<{ id: string; phase: SpeakerPhase } | null>(null);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (id: string, src: string): Promise<boolean> => {
      const audio = new Audio(src);
      audioRef.current = audio;
      try {
        await new Promise<void>((resolve, reject) => {
          audio.onplaying = () => setActive({ id, phase: "playing" });
          audio.onended = () => resolve();
          audio.onerror = () => reject(new Error("audio"));
          audio.play().catch(reject);
        });
        return true;
      } catch {
        return false;
      } finally {
        setActive((current) => (current?.id === id ? null : current));
      }
    },
    [],
  );

  const speak = useCallback(
    async (phraseId: string) => {
      stop();
      setActive({ id: phraseId, phase: "loading" });
      return play(phraseId, PRERENDERED[phraseId] ?? `/api/tts?id=${encodeURIComponent(phraseId)}`);
    },
    [play, stop],
  );

  const speakText = useCallback(
    async (id: string, text: string, token: string) => {
      stop();
      setActive({ id, phase: "loading" });
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, token }),
      }).catch(() => null);
      if (!response?.ok) {
        setActive(null);
        return false;
      }
      const url = URL.createObjectURL(await response.blob());
      objectUrlRef.current = url;
      return play(id, url);
    },
    [play, stop],
  );

  return {
    speak,
    speakText,
    stop,
    /** Kept for components that only need the id being spoken. */
    speakingId: active?.id ?? null,
    active,
  };
}
