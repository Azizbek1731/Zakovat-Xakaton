"use client";

import { Bot, Hand, LoaderCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import manifest from "@/lib/tts-manifest.json";
import { VoiceActivityRecorder } from "@/lib/audio/voice-activity";
import { cn } from "@/lib/cn";
import { FEEDBACK } from "@/lib/phrases";

type Turn = { role: "user" | "assistant"; content: string };
type CallState = "connecting" | "listening" | "hearing" | "transcribing" | "thinking" | "voicing" | "speaking" | "error";

const PRERENDERED = manifest as Record<string, string>;
const phraseUrl = (id: string) => PRERENDERED[id] ?? `/api/tts?id=${encodeURIComponent(id)}`;
const ACKS = ["call:ack1", "call:ack2"];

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

/** Plays clips one after another; stop() interrupts the current clip. */
class Player {
  private audio: HTMLAudioElement | null = null;
  private finish: (() => void) | null = null;

  play(src: string): Promise<"ended" | "stopped" | "failed"> {
    this.stop();
    return new Promise((resolve) => {
      const audio = new Audio(src);
      this.audio = audio;
      const done = (result: "ended" | "stopped" | "failed") => {
        if (this.audio === audio) {
          this.audio = null;
          this.finish = null;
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
 * notices when the patient stops talking, answers aloud with Navoiy and
 * listens again. Speaking while it talks interrupts it.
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
  const [caption, setCaption] = useState<Turn | null>({ role: "assistant", content: FEEDBACK.greeting });
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);

  const stateRef = useRef<CallState>("connecting");
  const mutedRef = useRef(false);
  const historyRef = useRef<Turn[]>(history);
  const vadRef = useRef<VoiceActivityRecorder | null>(null);
  const playerRef = useRef(new Player());
  const turnRef = useRef(0);
  const ackRef = useRef(0);
  const ringRef = useRef<HTMLSpanElement>(null);
  const onTurnRef = useRef(onTurn);
  const onAlertRef = useRef(onAlert);

  useEffect(() => {
    onTurnRef.current = onTurn;
    onAlertRef.current = onAlert;
  }, [onTurn, onAlert]);

  const setState = useCallback((s: CallState) => {
    stateRef.current = s;
    setStateValue(s);
    const vad = vadRef.current;
    if (!vad) return;
    // Listen while idle or while the assistant talks (barge-in); not while a reply is prepared.
    vad.setMode(s === "speaking" || s === "voicing" ? "barge-in" : "normal");
    vad.setPaused(mutedRef.current || s === "transcribing" || s === "thinking");
  }, []);

  const remember = useCallback((turn: Turn) => {
    historyRef.current = [...historyRef.current, turn].slice(-12);
    setCaption(turn);
    onTurnRef.current(turn);
  }, []);

  /** Voices the reply sentence by sentence, preparing the next while the current one plays. */
  const speakReply = useCallback(
    async (parts: { text: string; token: string }[], turn: number) => {
      setState("voicing");
      const urls: Promise<string | null>[] = [];
      const prepare = (i: number) => (urls[i] ??= i < parts.length ? synthesize(parts[i].text, parts[i].token) : Promise.resolve(null));
      for (let i = 0; i < parts.length; i++) {
        const url = await prepare(i);
        prepare(i + 1);
        if (turnRef.current !== turn) return; // interrupted
        if (!url) continue;
        setState("speaking");
        const result = await playerRef.current.play(url);
        URL.revokeObjectURL(url);
        if (result === "stopped" || turnRef.current !== turn) return;
      }
      if (turnRef.current === turn) setState("listening");
    },
    [setState],
  );

  const handleUtterance = useCallback(
    async (wav: Blob) => {
      const turn = ++turnRef.current;
      setState("transcribing");
      // Acknowledge at once, so the line never goes silent while the reply is prepared.
      void playerRef.current.play(phraseUrl(ACKS[ackRef.current++ % ACKS.length]));

      const form = new FormData();
      form.append("audio", wav, "speech.wav");
      const heard = await fetch("/api/transcribe", { method: "POST", body: form })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (turnRef.current !== turn) return;
      const text: string = heard?.transcript?.trim() ?? "";
      if (!text) {
        await playerRef.current.play(phraseUrl("call:again"));
        if (turnRef.current === turn) setState("listening");
        return;
      }
      remember({ role: "user", content: text });

      setState("thinking");
      const data = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historyRef.current.slice(-10), mode: "call" }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (turnRef.current !== turn) return;
      if (!data?.reply) {
        setError("AI javob bera olmadi. Yana bir bor gapiring.");
        setState("listening");
        return;
      }
      setError(null);
      remember({ role: "assistant", content: data.reply });
      if (data.alert) {
        setAlert(true);
        onAlertRef.current();
      }
      await speakReply(data.parts?.length ? data.parts : [{ text: data.reply, token: data.token }], turn);
    },
    [remember, setState, speakReply],
  );

  useEffect(() => {
    let cancelled = false;
    const player = playerRef.current;
    const vad = new VoiceActivityRecorder({
      onSpeechStart: () => {
        if (stateRef.current === "speaking" || stateRef.current === "voicing") {
          turnRef.current++; // abandon the reply that is being spoken
          player.stop();
        }
        setState("hearing");
      },
      onSpeechEnd: (wav) => void handleUtterance(wav),
      onLevel: (level) => {
        if (ringRef.current) ringRef.current.style.transform = `scale(${1 + level * 0.6})`;
      },
    });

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
      await player.play(phraseUrl("fb:greeting"));
      if (!cancelled && stateRef.current === "speaking") setState("listening");
    })();

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      turnRef.current++;
      player.stop();
      vad.stop();
      vadRef.current = null;
    };
  }, [handleUtterance, setState]);

  useEffect(() => {
    mutedRef.current = muted;
    vadRef.current?.setPaused(muted || stateRef.current === "transcribing" || stateRef.current === "thinking");
  }, [muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function interrupt() {
    turnRef.current++;
    playerRef.current.stop();
    setState("listening");
  }

  const busy = state === "transcribing" || state === "thinking" || state === "voicing";
  const speaking = state === "speaking";
  const listening = state === "listening" || state === "hearing";
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div role="dialog" aria-modal aria-label="Ovozli qoʻngʻiroq"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[linear-gradient(160deg,#2a1838_0%,#3b1d4e_45%,#1d1430_100%)] px-6 py-10 text-white">
      <div className="text-center">
        <div className="text-sm font-medium text-white/70">NeuroAI hamroh · ovozli qoʻngʻiroq</div>
        <div className="mt-1 font-mono text-lg tabular-nums text-white/90">{time}</div>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative grid size-56 place-items-center">
          <span ref={ringRef} className={cn("absolute inset-6 rounded-full bg-[#e0457f]/25 transition-transform duration-75", !listening && "opacity-0")} aria-hidden />
          {speaking ? (
            <>
              <span className="absolute inset-4 animate-ping rounded-full bg-[#8a4fdc]/30" aria-hidden />
              <span className="absolute inset-10 animate-pulse rounded-full bg-[#8a4fdc]/40" aria-hidden />
            </>
          ) : null}
          <span className="relative grid size-32 place-items-center rounded-full bg-grad-brand shadow-[0_20px_60px_-15px_rgb(224_69_127/0.9)]">
            {busy ? <LoaderCircle className="size-12 animate-spin" aria-hidden /> : <Bot className="size-14" aria-hidden />}
          </span>
        </div>
        <div className="mt-6 text-xl font-semibold" aria-live="polite">
          {muted && listening ? "Mikrofon oʻchirilgan" : STATUS[state]}
        </div>
        {error ? <div role="alert" className="mt-2 text-sm text-[#ffb3c7]">{error}</div> : null}
      </div>

      <div className="w-full max-w-xl">
        {alert ? (
          <a href="tel:103" className="mb-4 flex items-center justify-between rounded-2xl bg-[#d42d55] px-5 py-4 font-semibold">
            Xavfli belgi boʻlishi mumkin — darhol 103 <Phone className="size-5" aria-hidden />
          </a>
        ) : null}
        <div className="min-h-24 rounded-2xl bg-white/10 px-5 py-4 text-center backdrop-blur" aria-live="polite">
          {caption ? (
            <>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/60">
                {caption.role === "user" ? "Siz" : "Hamroh"}
              </div>
              <div className="mt-1 text-xl leading-snug">{caption.content}</div>
            </>
          ) : null}
        </div>

        <div className="mt-8 flex items-center justify-center gap-6">
          <CallButton label={muted ? "Mikrofonni yoqish" : "Mikrofonni oʻchirish"} onClick={() => setMuted((m) => !m)} active={muted}>
            {muted ? <MicOff className="size-6" aria-hidden /> : <Mic className="size-6" aria-hidden />}
          </CallButton>
          <button type="button" onClick={onClose} aria-label="Qoʻngʻiroqni tugatish"
            className="grid size-20 place-items-center rounded-full bg-[#e5484d] shadow-lg transition-transform hover:bg-[#d93d42] active:scale-95">
            <PhoneOff className="size-8" aria-hidden />
          </button>
          <CallButton label="Gapini boʻlish" onClick={interrupt} disabled={!speaking && state !== "voicing"}>
            <Hand className="size-6" aria-hidden />
          </CallButton>
        </div>
      </div>
    </div>
  );
}

function CallButton({
  label,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
        className={cn("grid size-14 place-items-center rounded-full transition-colors disabled:opacity-35",
          active ? "bg-white text-[#2a1838]" : "bg-white/15 hover:bg-white/25")}>
        {children}
      </button>
      <span className="text-xs text-white/70">{label}</span>
    </div>
  );
}
