"use client";

import { GoogleGenAI, type LiveConnectConfig, type LiveServerMessage, type Session } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";
import manifest from "@/lib/tts-manifest.json";
import { hasRedFlag } from "@/lib/ai/companion";
import { int16ToBase64, MicStream } from "@/lib/audio/mic-stream";
import { PcmPlayer } from "@/lib/audio/pcm-player";
import { FEEDBACK } from "@/lib/phrases";
import {
  CallScreen,
  loadBargeIn,
  loadPatience,
  patienceMs,
  saveBargeIn,
  savePatience,
  type CallTurn,
  type PatienceId,
} from "./call-screen";

type LiveState = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "error";

const STATUS: Record<LiveState, string> = {
  connecting: "Ulanmoqda…",
  listening: "Tinglayapman — gapiring",
  hearing: "Eshityapman…",
  thinking: "Javob berilmoqda…",
  speaking: "Gapiryapti",
  error: "Ulanib boʻlmadi",
};

const GREETING_URL = (manifest as Record<string, string>)["fb:greeting"] ?? null;

/**
 * Real-time voice call over the Gemini Live API: microphone audio streams to
 * the model and spoken Uzbek streams back, ~1 s after the patient stops.
 * The server decides when a turn ends (with the chosen patience) and handles
 * interruptions; captions come from the model's own transcriptions.
 */
export function LiveCall({
  history,
  onTurn,
  onAlert,
  onClose,
  onFallback,
}: {
  history: CallTurn[];
  onTurn: (turn: CallTurn) => void;
  onAlert: () => void;
  onClose: () => void;
  /** Called when real-time mode is unavailable (no Gemini key), to use the classic call. */
  onFallback: () => void;
}) {
  const [state, setStateValue] = useState<LiveState>("connecting");
  const [muted, setMuted] = useState(false);
  const [bargeIn, setBargeIn] = useState(loadBargeIn);
  const [patience, setPatience] = useState<PatienceId>(loadPatience);
  const [caption, setCaption] = useState<CallTurn | null>({ role: "assistant", content: FEEDBACK.greeting });
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);
  /** Bumped to reconnect, e.g. after the patience setting changed (it is locked into the session). */
  const [session, setSessionKey] = useState(0);

  const stateRef = useRef<LiveState>("connecting");
  const mutedRef = useRef(false);
  const bargeInRef = useRef(bargeIn);
  const historyRef = useRef<CallTurn[]>(history);
  const greetingRef = useRef<HTMLAudioElement | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const userTextRef = useRef("");
  const assistantTextRef = useRef("");
  /** After a manual interrupt, the rest of that reply's audio is dropped. */
  const dropAudioRef = useRef(false);
  const greetedRef = useRef(false);
  const ringRef = useRef<HTMLSpanElement>(null);
  const callbacksRef = useRef({ onTurn, onAlert, onFallback });

  useEffect(() => {
    callbacksRef.current = { onTurn, onAlert, onFallback };
  }, [onTurn, onAlert, onFallback]);

  const setState = useCallback((s: LiveState) => {
    stateRef.current = s;
    setStateValue(s);
  }, []);

  const commitTurn = useCallback(() => {
    const user = userTextRef.current.trim();
    const assistant = assistantTextRef.current.trim();
    userTextRef.current = "";
    assistantTextRef.current = "";
    const turns: CallTurn[] = [];
    if (user) turns.push({ role: "user", content: user });
    if (assistant) turns.push({ role: "assistant", content: assistant });
    historyRef.current = [...historyRef.current, ...turns].slice(-12);
    turns.forEach((t) => callbacksRef.current.onTurn(t));
  }, []);

  useEffect(() => {
    let closed = false;
    let live: Session | null = null;
    const player = new PcmPlayer(24_000, () => {
      if (!closed && stateRef.current === "speaking") setState("listening");
    });
    playerRef.current = player;

    // While our own voice plays through the speakers, send silence instead of
    // the microphone, so the echo is not taken for the patient (unless headphones).
    const ownAudioPlaying = () =>
      player.isPlaying() || Boolean(greetingRef.current && !greetingRef.current.paused);
    const mic = new MicStream(
      (pcm) => {
        if (!live) return;
        const silent = mutedRef.current || (!bargeInRef.current && ownAudioPlaying());
        const data = int16ToBase64(silent ? new Int16Array(pcm.length) : pcm);
        live.sendRealtimeInput({ audio: { data, mimeType: "audio/pcm;rate=16000" } });
      },
      (level) => {
        if (ringRef.current) ringRef.current.style.transform = `scale(${1 + level * 0.6})`;
      },
    );

    const onMessage = (message: LiveServerMessage) => {
      const sc = message.serverContent;
      if (!sc) {
        if (message.goAway) setError("Ulanish vaqti tugayapti — qoʻngʻiroqni qayta boshlang.");
        return;
      }
      if (sc.interrupted) {
        player.stop();
        dropAudioRef.current = false;
        setState("hearing");
      }
      if (sc.inputTranscription?.text) {
        userTextRef.current += sc.inputTranscription.text;
        setCaption({ role: "user", content: userTextRef.current.trim() });
        if (stateRef.current === "listening") setState("hearing");
        if (hasRedFlag(userTextRef.current)) {
          setAlert(true);
          callbacksRef.current.onAlert();
        }
      }
      for (const part of sc.modelTurn?.parts ?? []) {
        const audio = part.inlineData?.data;
        if (!audio || dropAudioRef.current) continue;
        player.enqueueBase64(audio);
        if (stateRef.current !== "speaking") setState("speaking");
      }
      if (sc.outputTranscription?.text && !dropAudioRef.current) {
        assistantTextRef.current += sc.outputTranscription.text;
        setCaption({ role: "assistant", content: assistantTextRef.current.trim() });
      }
      if (sc.generationComplete && stateRef.current === "hearing") setState("thinking");
      if (sc.turnComplete) {
        dropAudioRef.current = false;
        commitTurn();
        if (!player.isPlaying(0)) setState("listening");
      }
    };

    (async () => {
      setState("connecting");
      setError(null);
      const response = await fetch("/api/live/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ silenceMs: patienceMs(loadPatience()), history: historyRef.current.slice(-6) }),
      }).catch(() => null);
      if (closed) return;
      if (response?.status === 503) return callbacksRef.current.onFallback();
      const token = await response?.json().catch(() => null);
      if (!response?.ok || !token?.token) {
        setError(token?.error ?? "Real vaqt ulanishini ochib boʻlmadi.");
        return setState("error");
      }

      try {
        await mic.start();
      } catch {
        setError("Mikrofonga ruxsat berilmadi. Brauzer sozlamalarida mikrofonni yoqing.");
        return setState("error");
      }
      if (closed) return mic.stop();

      const ai = new GoogleGenAI({ apiKey: token.token, httpOptions: { apiVersion: "v1beta" } });
      try {
        live = await ai.live.connect({
          model: token.model,
          config: token.config as LiveConnectConfig,
          callbacks: {
            onmessage: onMessage,
            onerror: () => {
              if (!closed) {
                setError("Ulanishda xatolik. Qoʻngʻiroqni qayta boshlang.");
                setState("error");
              }
            },
            onclose: () => {
              if (!closed && stateRef.current !== "error") {
                setError("Ulanish yopildi. Qoʻngʻiroqni qayta boshlang.");
                setState("error");
              }
            },
          },
        });
      } catch {
        if (!closed) {
          setError("Real vaqt ulanishini ochib boʻlmadi.");
          setState("error");
        }
        return mic.stop();
      }
      if (closed) return live.close();

      // Greet once per call with the pre-rendered phrase (same voice), then listen.
      if (!greetedRef.current && GREETING_URL) {
        greetedRef.current = true;
        const greeting = new Audio(GREETING_URL);
        greetingRef.current = greeting;
        setState("speaking");
        await greeting.play().catch(() => {});
        await new Promise<void>((resolve) => {
          greeting.onended = () => resolve();
          greeting.onerror = () => resolve();
          if (greeting.ended || greeting.paused) resolve();
        });
        greetingRef.current = null;
      }
      if (!closed && stateRef.current === "speaking") setState("listening");
      if (!closed && stateRef.current === "connecting") setState("listening");
    })();

    return () => {
      closed = true;
      greetingRef.current?.pause();
      greetingRef.current = null;
      mic.stop();
      live?.close();
      player.close();
      playerRef.current = null;
    };
  }, [session, commitTurn, setState]);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    bargeInRef.current = bargeIn;
    saveBargeIn(bargeIn);
  }, [bargeIn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function changePatience(id: PatienceId) {
    setPatience(id);
    savePatience(id);
    // The turn-end silence is part of the locked session config: reconnect to apply it.
    setSessionKey((k) => k + 1);
  }

  function interrupt() {
    greetingRef.current?.pause();
    playerRef.current?.stop();
    dropAudioRef.current = true;
    setState("listening");
  }

  const speaking = state === "speaking";
  return (
    <CallScreen
      mode="real vaqtli qoʻngʻiroq"
      seconds={seconds}
      status={state === "error" && error ? STATUS.error : speaking && !bargeIn ? "Gapiryapti — tugashini kuting" : STATUS[state]}
      visual={state === "connecting" || state === "thinking" ? "busy" : speaking ? "speaking" : state === "error" ? "idle" : "listening"}
      ringRef={ringRef}
      error={error}
      alert={alert}
      caption={caption}
      muted={muted}
      onToggleMute={() => setMuted((m) => !m)}
      bargeIn={bargeIn}
      onToggleBargeIn={setBargeIn}
      patience={patience}
      onPatience={changePatience}
      canInterrupt={speaking}
      onInterrupt={interrupt}
      onClose={onClose}
    />
  );
}
