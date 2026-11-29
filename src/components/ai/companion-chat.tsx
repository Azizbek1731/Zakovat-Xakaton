"use client";

import { Bot, LoaderCircle, Mic, Phone, Send, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@/components/ui";
import { unlockAudio } from "@/lib/audio/audio-context";
import { useSpeaker } from "@/lib/audio/use-speaker";
import { useWavRecorder } from "@/lib/audio/use-wav-recorder";
import { cn } from "@/lib/cn";
import { FEEDBACK } from "@/lib/phrases";
import { LiveCall } from "./live-call";
import { VoiceCall } from "./voice-call";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Server signature that lets this exact text be voiced by /api/tts. */
  token?: string;
  /** Pre-rendered phrase id, for the greeting. */
  phraseId?: string;
};

const QUICK_REPLIES = ["Ha", "Yoʻq", "Yaxshi", "Charchadim", "Mashq qilaylik", "Suv ichmoqchiman"];

const GREETING: Message = { id: "greeting", role: "assistant", content: FEEDBACK.greeting, phraseId: "fb:greeting" };

/**
 * Voice companion: GPT writes a short, simple Uzbek reply; it is read aloud
 * aloud. The patient can type, tap a quick reply or speak into the mic.
 */
export function CompanionChat() {
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState(false);
  /** "live": real-time Gemini call; "classic": transcribe → GPT → TTS fallback without a Gemini key. */
  const [calling, setCalling] = useState<"live" | "classic" | null>(null);
  const { speak, speakText, stop, active } = useSpeaker();
  const recorder = useWavRecorder();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  function voice(m: Message) {
    if (m.phraseId) return speak(m.phraseId);
    if (m.token) return speakText(m.id, m.content, m.token);
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || thinking) return;
    setError(null);
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content };
    const history = [...messages, userMessage];
    setMessages(history);
    setInput("");
    setThinking(true);

    const response = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: history.slice(-10).map(({ role, content }) => ({ role, content })),
      }),
    }).catch(() => null);
    const data = await response?.json().catch(() => null);
    setThinking(false);

    if (!response?.ok || !data?.reply) {
      setError(data?.error ?? "AI javob bera olmadi.");
      return;
    }
    const reply: Message = { id: crypto.randomUUID(), role: "assistant", content: data.reply, token: data.token };
    setMessages((m) => [...m, reply]);
    if (data.alert) setAlert(true);
    void voice(reply);
  }

  async function dictate() {
    if (recorder.state === "recording") return recorder.stop();
    setError(null);
    const wav = await recorder.start();
    if (!wav) return;
    const form = new FormData();
    form.append("audio", wav, "speech.wav");
    const response = await fetch("/api/transcribe", { method: "POST", body: form }).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (!response?.ok) {
      setError(data?.error ?? "Ovozni tanib boʻlmadi.");
      return;
    }
    if (data.transcript) void send(data.transcript);
    else setError("Hech narsa eshitilmadi. Yana bir bor ayting.");
  }

  const recording = recorder.state === "recording";

  return (
    // On phones the chat fills the screen between the header and the bottom tab bar.
    <Card className="flex h-[calc(100dvh-16.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[26rem] flex-col overflow-hidden sm:h-[min(78vh,760px)]">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5 sm:py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-grad-brand text-white">
          <Bot className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">NeuroAI hamroh</div>
          <div className="hidden truncate text-xs text-muted sm:block">GPT matn yozadi, AI oʻzbekcha ovozda oʻqib beradi</div>
        </div>
        <Button
          onClick={() => {
            // Inside the tap, so the phone lets the call's audio play later.
            unlockAudio();
            stop();
            setCalling("live");
          }}
          aria-label="Ovozli qoʻngʻiroqni boshlash"
        >
          <Phone className="size-4" aria-hidden />
          <span className="sm:hidden">Qoʻngʻiroq</span>
          <span className="hidden sm:inline">Ovozli qoʻngʻiroq</span>
        </Button>
      </div>

      {calling === "live" ? (
        <LiveCall
          history={messages.map(({ role, content }) => ({ role, content }))}
          onTurn={(turn) => setMessages((m) => [...m, { id: crypto.randomUUID(), ...turn }])}
          onAlert={() => setAlert(true)}
          onClose={() => setCalling(null)}
          onFallback={() => setCalling("classic")}
        />
      ) : null}
      {calling === "classic" ? (
        <VoiceCall
          history={messages.map(({ role, content }) => ({ role, content }))}
          onTurn={(turn) => setMessages((m) => [...m, { id: crypto.randomUUID(), ...turn }])}
          onAlert={() => setAlert(true)}
          onClose={() => setCalling(null)}
        />
      ) : null}

      {alert ? (
        <div role="alert" className="flex items-center justify-between gap-3 bg-bad px-5 py-3 text-white dark:text-[#11121a]">
          <span className="font-semibold">Xavfli belgi boʻlishi mumkin — darhol 103 ga qoʻngʻiroq qiling.</span>
          <a href="tel:103" className={buttonLike}>
            <Phone className="size-4" aria-hidden /> 103
          </a>
        </div>
      ) : null}

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-surface-2/50 px-4 py-4 sm:px-5 sm:py-5" aria-live="polite">
        {messages.map((m) => {
          const speaking = active?.id === (m.phraseId ?? m.id);
          return (
            <div key={m.id} className={cn("flex gap-2.5", m.role === "user" && "justify-end")}>
              {m.role === "assistant" ? (
                <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-grad-brand text-white">
                  <Bot className="size-4" aria-hidden />
                </span>
              ) : null}
              <div className={cn("max-w-[85%] rounded-2xl sm:max-w-[80%] px-4 py-3 text-[17px] leading-snug",
                m.role === "user" ? "rounded-br-md bg-grad-violet text-white" : "rounded-bl-md border border-border bg-surface")}>
                {m.content}
                {m.role === "assistant" && (m.token || m.phraseId) ? (
                  <button type="button" onClick={() => (speaking ? stop() : voice(m))}
                    className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                    {speaking && active?.phase === "loading" ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                      : speaking ? <Square className="size-3.5" aria-hidden /> : <Volume2 className="size-3.5" aria-hidden />}
                    {speaking && active?.phase === "loading" ? "Ovoz tayyorlanmoqda…" : speaking ? "Toʻxtatish" : "Tinglash"}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
        {thinking ? (
          <div className="flex items-center gap-2 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden /> Hamroh oʻylayapti…
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <div className="border-t border-border p-3 sm:p-4">
        {/* One swipeable row on phones, so the messages keep the space. */}
        <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {QUICK_REPLIES.map((q) => (
            <button key={q} type="button" onClick={() => send(q)} disabled={thinking}
              className="shrink-0 whitespace-nowrap rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium hover:border-primary hover:text-primary disabled:opacity-50 sm:py-1.5">
              {q}
            </button>
          ))}
        </div>
        {error || recorder.error ? (
          <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{recorder.error ?? error}</p>
        ) : null}
        <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex items-center gap-2">
          <button type="button" onClick={dictate} disabled={thinking || recorder.state === "encoding"}
            aria-label={recording ? "Yozishni toʻxtatish" : "Ovoz bilan yozish"}
            className={cn("grid size-12 shrink-0 place-items-center rounded-full text-white transition-transform active:scale-95 disabled:opacity-50",
              recording ? "bg-bad" : "bg-grad-pink")}>
            {recording ? <Square className="size-5 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
          </button>
          <label className="flex-1">
            <span className="sr-only">Xabar</span>
            <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={500}
              placeholder={recording ? "Gapiring…" : "Xabar yozing…"}
              className="h-12 w-full rounded-xl border border-border bg-surface px-4 text-base outline-none placeholder:text-muted focus:border-primary" />
          </label>
          <Button type="submit" size="lg" disabled={thinking || !input.trim()} aria-label="Yuborish">
            <Send className="size-5" aria-hidden />
          </Button>
        </form>
      </div>
    </Card>
  );
}

const buttonLike =
  "inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-bold text-bad";
