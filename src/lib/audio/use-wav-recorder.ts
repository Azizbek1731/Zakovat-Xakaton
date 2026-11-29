"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAudioContext } from "./audio-context";
import { toWav16k } from "./wav";

export type RecorderState = "idle" | "recording" | "encoding";

const MAX_SECONDS = 8;

/**
 * Microphone recording that returns 16 kHz WAV.
 * `level` (0–1) drives the live volume ring so the patient sees they are heard.
 * Recording stops by itself after MAX_SECONDS.
 */
export function useWavRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const resolveRef = useRef<((wav: Blob | null) => void) | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const meterRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    meterRef.current?.disconnect();
    timerRef.current = rafRef.current = null;
    streamRef.current = null;
    meterRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  /** Starts recording; the promise resolves with WAV when recording stops. */
  const start = useCallback(async (): Promise<Blob | null> => {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setError("Mikrofonga ruxsat berilmadi. Brauzer sozlamalarida mikrofonni yoqing.");
      return null;
    }
    streamRef.current = stream;

    // Level meter on the shared context (phones cap how many contexts a page may open).
    const meterCtx = getAudioContext();
    const analyser = meterCtx.createAnalyser();
    analyser.fftSize = 512;
    const meter = meterCtx.createMediaStreamSource(stream);
    meter.connect(analyser);
    meterRef.current = meter;
    const samples = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v - 128) / 128);
      setLevel(peak);
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();

    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };

    const done = new Promise<Blob | null>((resolve) => {
      resolveRef.current = resolve;
    });

    recorder.onstop = async () => {
      cleanup();
      setState("encoding");
      try {
        const recording = new Blob(chunksRef.current, { type: recorder.mimeType });
        resolveRef.current?.(await toWav16k(recording));
      } catch {
        setError("Yozuvni qayta ishlab boʻlmadi. Yana bir bor urinib koʻring.");
        resolveRef.current?.(null);
      } finally {
        setState("idle");
      }
    };

    recorder.start();
    setState("recording");
    timerRef.current = window.setTimeout(stop, MAX_SECONDS * 1000);
    return done;
  }, [cleanup, stop]);

  return { state, level, error, start, stop, maxSeconds: MAX_SECONDS };
}
