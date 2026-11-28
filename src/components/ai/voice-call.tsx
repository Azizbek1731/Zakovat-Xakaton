"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import manifest from "@/lib/tts-manifest.json";
import { concatPcm, VoiceActivityRecorder, type Utterance } from "@/lib/audio/voice-activity";
import { pcmToWav16k } from "@/lib/audio/wav";
import { FEEDBACK } from "@/lib/phrases";

import {
  CallScreen,
  loadBargeIn,
  loadPatience,
  patienceMs,
  saveBargeIn,
  savePatience,
  type CallTurn as Turn,
  type PatienceId,
} from "./call-screen";
type CallState = "connecting" | "listening" | "hearing" | "transcribing" | "thinking" | "voicing" | "speaking" | "error";

const PRERENDERED = manifest as Record<string, string>;
const phraseUrl = (id: string) => PRERENDERED[id] ?? `/api/tts?id=${encodeURIComponent(id)}`;
const ACKS = ["call:ack1", "call:ack2"];
/** The acknowledgement waits this long, so a speaker who only paused is not talked over. */
const ACK_DELAY_MS = 900;

const STATUS: Record<CallState, string> = {
  connecting: "Ulanmoqda…",
  listening: "Tinglayapman — gapiring",
  hearing: "Eshityapman…",
  transcribing: "Eshitganimni yozyapman…",
  thinking: "Javob oʻylayapman…",
  voicing: "Javob ovozga aylantirilmoqda…",
  speaking: "Gapiryapti — gapini boʻlishingiz mumkin",
  error: "Ulanib boʻlmadi",
};

/**
 * Plays clips one after another; stop() interrupts the current clip.
 * Reports when our own audio starts and stops, because the microphone must
 * not mistake the companion's voice (echo from the speakers) for the patient.
 */
class Player {
  private audio: HTMLAudioElement | null = null;
  private finish: (() => void) | null = null;

  constructor(private readonly onPlayingChange: (playing: boolean) => void) {}

  play(src: string): Promise<"ended" | "stopped" | "failed"> {
    this.stop();
    return new Promise((resolve) => {
      const audio = new Audio(src);
      this.audio = audio;
      this.onPlayingChange(true);
      const done = (result: "ended" | "stopped" | "failed") => {
        if (this.audio === audio) {
          this.audio = null;
          this.finish = null;
          // A short tail, so the end of the clip still echoing in the room is not heard as speech.
          window.setTimeout(() => !this.audio && this.onPlayingChange(false), 250);
        }
        resolve(result);
      };
      this.finish = () => done("stopped");
      audio.onended = () => done("ended");
      audio.onerror = () => done("failed");
      audio.play().catch(() => done("failed"));
    });
  }

  stop() {
    this.audio?.pause();
    this.finish?.();
  }
}

async function synthesize(text: string, token: string): Promise<string | null> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, token }),
  }).catch(() => null);
  if (!response?.ok) return null;
  return URL.createObjectURL(await response.blob());
}

/**
 * Hands-free voice call with the companion, like a phone call: it listens,
 * notices when the patient stops talking, answers aloud (Gemini TTS or Navoiy) and
 * listens again.
 *
 * - A pause shorter than the chosen patience never ends the turn.
 * - Speaking again while the reply is being prepared continues the same
 *   sentence: both parts are stitched into one recording.
 * - The microphone is off while the companion's own audio plays, so its voice
 *   echoing from the speakers cannot interrupt it. With headphones, barge-in
 *   can be turned on to talk over it; the "interrupt" button always works.
 */
export function VoiceCall({
  history,
  onTurn,
  onAlert,
  onClose,
}: {
  history: Turn[];
  onTurn: (turn: Turn) => void;
  onAlert: () => void;
  onClose: () => void;
}) {
  const [state, setStateValue] = useState<CallState>("connecting");
  const [muted, setMuted] = useState(false);
  const [bargeIn, setBargeIn] = useState(loadBargeIn);
  const [patience, setPatience] = useState<PatienceId>(loadPatience);
  const [caption, setCaption] = useState<Turn | null>({ role: "assistant", content: FEEDBACK.greeting });
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);

  const stateRef = useRef<CallState>("connecting");
  const mutedRef = useRef(false);
  const playingRef = useRef(false);
  const bargeInRef = useRef(false);
  const historyRef = useRef<Turn[]>(history);
  const vadRef = useRef<VoiceActivityRecorder | null>(null);
  const playerRef = useRef<Player | null>(null);
  const turnRef = useRef(0);
  const ackRef = useRef(0);
  const ackTimerRef = useRef<number | null>(null);
  /** Audio of the utterance being processed, kept so a continuation can be appended to it. */
  const pendingRef = useRef<Utterance | null>(null);
  const continuingRef = useRef(false);
  const ringRef = useRef<HTMLSpanElement>(null);
  const pauseBarRef = useRef<HTMLDivElement>(null);
  const onTurnRef = useRef(onTurn);
  const onAlertRef = useRef(onAlert);

  useEffect(() => {
    onTurnRef.current = onTurn;
    onAlertRef.current = onAlert;
  }, [onTurn, onAlert]);

  /**
   * One place decides how the microphone listens:
   * - muted → off;
   * - our own audio playing → off, unless barge-in is enabled (headphones), then guarded;
   * - reply being prepared → "wary", so a patient who continues after a pause is heard;
   * - otherwise full sensitivity.
   */
  const syncVad = useCallback(() => {
    const vad = vadRef.current;
    if (!vad) return;
    const s = stateRef.current;
    const playing = playingRef.current;
    vad.setPaused(mutedRef.current || (playing && !bargeInRef.current));
    vad.setMode(playing ? "guarded" : s === "transcribing" || s === "thinking" ? "wary" : "normal");
  }, []);

  const player = useCallback(
    () =>
      (playerRef.current ??= new Player((playing) => {
        playingRef.current = playing;
        syncVad();
      })),
    [syncVad],
  );

  const cancelAck = useCallback(() => {
    if (ackTimerRef.current) window.clearTimeout(ackTimerRef.current);
    ackTimerRef.current = null;
  }, []);

  const setState = useCallback(
    (s: CallState) => {
      stateRef.current = s;
      setStateValue(s);
      syncVad();
    },
    [syncVad],
  );

  /** Voices the reply sentence by sentence, preparing the next while the current one plays. */
  const speakReply = useCallback(
    async (parts: { text: string; token: string }[], turn: number) => {
      setState("voicing");
      const urls: Promise<string | null>[] = [];
      const prepare = (i: number) =>
        (urls[i] ??= i < parts.length ? synthesize(parts[i].text, parts[i].token) : Promise.resolve(null));
      for (let i = 0; i < parts.length; i++) {
        const url = await prepare(i);
        prepare(i + 1);
        if (turnRef.current !== turn) return; // interrupted
        if (!url) continue;
        setState("speaking");
        const result = await player().play(url);
        URL.revokeObjectURL(url);
        if (result === "stopped" || turnRef.current !== turn) return;
      }
      if (turnRef.current === turn) setState("listening");
    },
    [player, setState],
  );

  const handleUtterance = useCallback(
    async (utterance: Utterance) => {
      const turn = ++turnRef.current;
      setState("transcribing");
      cancelAck();
      ackTimerRef.current = window.setTimeout(() => {
        if (turnRef.current === turn) void player().play(phraseUrl(ACKS[ackRef.current++ % ACKS.length]));
      }, ACK_DELAY_MS);

      const form = new FormData();
      form.append("audio", utterance.wav, "speech.wav");
      const heard = await fetch("/api/transcribe", { method: "POST", body: form })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (turnRef.current !== turn) return;
      const text: string = heard?.transcript?.trim() ?? "";
      if (!text) {
        cancelAck();
        pendingRef.current = null;
        await player().play(phraseUrl("call:again"));
        if (turnRef.current === turn) setState("listening");
        return;
      }
      const userTurn: Turn = { role: "user", content: text };
      setCaption(userTurn);

      setState("thinking");
      const data = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...historyRef.current, userTurn].slice(-10), mode: "call" }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (turnRef.current !== turn) return;
      // From here the turn is final: a later utterance starts a new one.
      pendingRef.current = null;
      if (!data?.reply) {
        setError("AI javob bera olmadi. Yana bir bor gapiring.");
        setState("listening");
        return;
      }
      setError(null);
      const assistantTurn: Turn = { role: "assistant", content: data.reply };
      historyRef.current = [...historyRef.current, userTurn, assistantTurn].slice(-12);
      onTurnRef.current(userTurn);
      onTurnRef.current(assistantTurn);
      setCaption(assistantTurn);
      if (data.alert) {
        setAlert(true);
        onAlertRef.current();
      }
      // One synthesis for the whole (one-sentence) reply: voicing it in pieces left a
      // gap of several seconds mid-reply while Navoiy prepared the next piece on CPU.
      await speakReply([{ text: data.reply, token: data.token }], turn);
    },
    [cancelAck, player, setState, speakReply],
  );

  useEffect(() => {
    let cancelled = false;
    const vad = new VoiceActivityRecorder(
      {
        onSpeechStart: () => {
          const s = stateRef.current;
          if (s === "transcribing" || s === "thinking") {
            // The patient only paused: drop the half-finished turn and keep listening to the same sentence.
            continuingRef.current = pendingRef.current !== null;
            turnRef.current++;
            cancelAck();
            playerRef.current?.stop();
          } else if (s === "speaking" || s === "voicing") {
            turnRef.current++; // barge-in: abandon the reply that is being spoken
            playerRef.current?.stop();
          }
          setState("hearing");
        },
        onSpeechEnd: (utterance) => {
          const previous = continuingRef.current ? pendingRef.current : null;
          continuingRef.current = false;
          if (!previous) {
            pendingRef.current = utterance;
            void handleUtterance(utterance);
            return;
          }
          // Stitch "first part … pause … second part" into one recording.
          const gap = new Float32Array(Math.round(previous.sampleRate * 0.3));
          const pcm = concatPcm([previous.pcm, gap, utterance.pcm]);
          void pcmToWav16k(pcm, previous.sampleRate).then((wav) => {
            const merged: Utterance = {
              wav,
              pcm,
              sampleRate: previous.sampleRate,
              durationMs: previous.durationMs + utterance.durationMs,
            };
            pendingRef.current = merged;
            void handleUtterance(merged);
          });
        },
        onDiscard: () => {
          // A cough or click: if it had interrupted a half-processed turn, resume that turn.
          const pending = continuingRef.current ? pendingRef.current : null;
          continuingRef.current = false;
          if (pending) void handleUtterance(pending);
          else setState("listening");
        },
        onLevel: (level) => {
          if (ringRef.current) ringRef.current.style.transform = `scale(${1 + level * 0.6})`;
        },
        onPause: (fraction) => {
          if (pauseBarRef.current) {
            pauseBarRef.current.style.width = `${fraction * 100}%`;
            pauseBarRef.current.parentElement!.style.opacity = fraction > 0 ? "1" : "0";
          }
        },
      },
      { silenceMs: patienceMs(loadPatience()) },
    );

    (async () => {
      try {
        await vad.start();
      } catch {
        if (!cancelled) {
          setError("Mikrofonga ruxsat berilmadi. Brauzer sozlamalarida mikrofonni yoqing.");
          setState("error");
        }
        return;
      }
      if (cancelled) return vad.stop();
      vadRef.current = vad;
      setState("speaking");
      await player().play(phraseUrl("fb:greeting"));
      if (!cancelled && stateRef.current === "speaking") setState("listening");
    })();

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      cancelAck();
      turnRef.current += 1;
      playerRef.current?.stop();
      vad.stop();
      vadRef.current = null;
    };
  }, [cancelAck, handleUtterance, player, setState]);

  useEffect(() => {
    mutedRef.current = muted;
    bargeInRef.current = bargeIn;
    syncVad();
    saveBargeIn(bargeIn);
  }, [muted, bargeIn, syncVad]);

  useEffect(() => {
    vadRef.current?.setSilenceMs(patienceMs(patience));
    savePatience(patience);
  }, [patience]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function interrupt() {
    turnRef.current++;
    cancelAck();
    playerRef.current?.stop();
    setState("listening");
  }

  const busy = state === "transcribing" || state === "thinking" || state === "voicing";
  const speaking = state === "speaking";
  const listening = state === "listening" || state === "hearing";
  return (
    <CallScreen
      mode="ovozli qoʻngʻiroq"
      seconds={seconds}
      status={speaking && !bargeIn ? "Gapiryapti — tugashini kuting" : STATUS[state]}
      visual={busy ? "busy" : speaking ? "speaking" : listening ? "listening" : "idle"}
      ringRef={ringRef}
      pauseBarRef={pauseBarRef}
      error={error}
      alert={alert}
      caption={caption}
      muted={muted}
      onToggleMute={() => setMuted((m) => !m)}
      bargeIn={bargeIn}
      onToggleBargeIn={setBargeIn}
      patience={patience}
      onPatience={setPatience}
      canInterrupt={speaking || state === "voicing"}
      onInterrupt={interrupt}
      onClose={onClose}
    />
  );
}
