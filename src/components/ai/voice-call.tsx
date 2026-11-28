"use client";

import { Bot, Hand, LoaderCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import manifest from "@/lib/tts-manifest.json";
import { concatPcm, VoiceActivityRecorder, type Utterance } from "@/lib/audio/voice-activity";
import { pcmToWav16k } from "@/lib/audio/wav";
import { cn } from "@/lib/cn";
import { FEEDBACK } from "@/lib/phrases";

type Turn = { role: "user" | "assistant"; content: string };
type CallState = "connecting" | "listening" | "hearing" | "transcribing" | "thinking" | "voicing" | "speaking" | "error";

const PRERENDERED = manifest as Record<string, string>;
const phraseUrl = (id: string) => PRERENDERED[id] ?? `/api/tts?id=${encodeURIComponent(id)}`;
const ACKS = ["call:ack1", "call:ack2"];
/** The acknowledgement waits this long, so a speaker who only paused is not talked over. */
const ACK_DELAY_MS = 900;

/** How long a pause must last before the turn is considered finished. */
const PATIENCE = [
  { id: "short", label: "Qisqa", ms: 1500 },
  { id: "medium", label: "Oʻrtacha", ms: 2500 },
  { id: "long", label: "Uzoq", ms: 3500 },
] as const;
type PatienceId = (typeof PATIENCE)[number]["id"];
const PATIENCE_KEY = "neuroai.call.patience";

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

function loadPatience(): PatienceId {
  try {
    const saved = window.localStorage.getItem(PATIENCE_KEY);
    if (PATIENCE.some((p) => p.id === saved)) return saved as PatienceId;
  } catch {}
  return "medium";
}

/**
 * Hands-free voice call with the companion, like a phone call: it listens,
 * notices when the patient stops talking, answers aloud with Navoiy and
 * listens again.
 *
 * - A pause shorter than the chosen patience never ends the turn.
 * - Speaking again while the reply is being prepared continues the same
 *   sentence: both parts are stitched into one recording.
 * - Speaking while the companion talks interrupts it.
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
  const [patience, setPatience] = useState<PatienceId>(loadPatience);
  const [caption, setCaption] = useState<Turn | null>({ role: "assistant", content: FEEDBACK.greeting });
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);

  const stateRef = useRef<CallState>("connecting");
  const mutedRef = useRef(false);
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

  const player = useCallback(() => (playerRef.current ??= new Player()), []);

  const cancelAck = useCallback(() => {
    if (ackTimerRef.current) window.clearTimeout(ackTimerRef.current);
    ackTimerRef.current = null;
  }, []);

  const setState = useCallback((s: CallState) => {
    stateRef.current = s;
    setStateValue(s);
    // Full sensitivity while waiting for the patient, a milder bar while the reply is
    // prepared (they may continue the sentence), guarded while the companion talks.
    vadRef.current?.setMode(
      s === "listening" || s === "hearing" ? "normal" : s === "transcribing" || s === "thinking" ? "wary" : "guarded",
    );
  }, []);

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
      await speakReply(data.parts?.length ? data.parts : [{ text: data.reply, token: data.token }], turn);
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
      { silenceMs: PATIENCE.find((p) => p.id === loadPatience())!.ms },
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
      vad.setPaused(mutedRef.current);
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
    vadRef.current?.setPaused(muted);
  }, [muted]);

  useEffect(() => {
    vadRef.current?.setSilenceMs(PATIENCE.find((p) => p.id === patience)!.ms);
    try {
      window.localStorage.setItem(PATIENCE_KEY, patience);
    } catch {}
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
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div role="dialog" aria-modal aria-label="Ovozli qoʻngʻiroq"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-[linear-gradient(160deg,#2a1838_0%,#3b1d4e_45%,#1d1430_100%)] px-6 py-8 text-white">
      <div className="flex w-full max-w-xl flex-col items-center gap-4">
        <div className="text-center">
          <div className="text-sm font-medium text-white/70">NeuroAI hamroh · ovozli qoʻngʻiroq</div>
          <div className="mt-1 font-mono text-lg tabular-nums text-white/90">{time}</div>
        </div>
        <div className="flex items-center gap-2 text-xs text-white/70">
          <span>Kutish vaqti:</span>
          <div role="radiogroup" aria-label="Gap tugadi deb hisoblashdan oldin kutish" className="flex rounded-full bg-white/10 p-0.5">
            {PATIENCE.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={patience === p.id} onClick={() => setPatience(p.id)}
                className={cn("rounded-full px-3 py-1 font-semibold transition-colors", patience === p.id ? "bg-white text-[#2a1838]" : "text-white/80 hover:text-white")}>
                {p.label} <span className="font-normal opacity-70">{(p.ms / 1000).toLocaleString("uz")} s</span>
              </button>
            ))}
          </div>
        </div>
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
          {muted ? "Mikrofon oʻchirilgan" : STATUS[state]}
        </div>
        <div className="mt-3 w-56 opacity-0 transition-opacity" aria-hidden>
          <div className="text-center text-xs text-white/70">Davom etsangiz, tinglayman…</div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
            <div ref={pauseBarRef} className="h-full w-0 rounded-full bg-white/80" />
          </div>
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
