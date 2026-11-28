"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays a known phrase through /api/tts (Aisha, Uzbek voice).
 * If TTS is not configured or fails, it returns false so the UI can show the
 * text in large print instead — the card is still useful without sound.
 */
export function useSpeaker() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => () => audioRef.current?.pause(), []);

  const speak = useCallback(async (phraseId: string): Promise<boolean> => {
    audioRef.current?.pause();
    const audio = new Audio(`/api/tts?id=${encodeURIComponent(phraseId)}`);
    audioRef.current = audio;
    setSpeakingId(phraseId);
    try {
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error("tts"));
        audio.play().catch(reject);
      });
      return true;
    } catch {
      return false;
    } finally {
      setSpeakingId((current) => (current === phraseId ? null : current));
    }
  }, []);

  return { speak, speakingId };
}
