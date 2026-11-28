"use client";

import { LoaderCircle, Sparkles, Square, Volume2 } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { useSpeaker } from "@/lib/audio/use-speaker";

/**
 * "AI xulosa": GPT writes a short note from the real numbers, then it is read aloud
 * it aloud. Text stays on screen, so it is useful even without sound.
 */
export function AiSummary({ audience, title }: { audience: "family" | "doctor"; title: string }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<{ text: string; token: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState(false);
  const { speakText, stop, active } = useSpeaker();

  async function generate() {
    setState("loading");
    setError(null);
    setVoiceError(false);
    const response = await fetch("/api/ai/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ audience }),
    }).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (!response?.ok || !data?.text) {
      setError(data?.error ?? "Xulosa yaratib boʻlmadi.");
      setState("error");
      return;
    }
    setResult(data);
    setState("done");
    const ok = await speakText("summary", data.text, data.token);
    if (!ok) setVoiceError(true);
  }

  const voicing = active?.id === "summary";

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-grad-brand px-5 py-4 text-white">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-5" aria-hidden /> {title}
        </div>
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">GPT + ovoz</span>
      </div>
      <div className="p-5">
        {result ? (
          <p className="text-[15px] leading-relaxed" aria-live="polite">{result.text}</p>
        ) : (
          <p className="text-sm text-muted">
            AI bugungi va haftalik raqamlardan qisqa xulosa yozadi va uni oʻzbek tilida ovoz chiqarib oʻqiydi.
          </p>
        )}
        {error ? <p role="alert" className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p> : null}
        {voiceError ? (
          <p className="mt-3 text-xs text-muted">Ovoz servisi oʻchiq, xulosa faqat matn koʻrinishida.</p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={generate} disabled={state === "loading"}>
            {state === "loading" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            {result ? "Qayta yaratish" : "Xulosa yaratish"}
          </Button>
          {result ? (
            <Button variant="secondary" onClick={() => (voicing ? stop() : speakText("summary", result.text, result.token))}>
              {voicing && active?.phase === "loading" ? <LoaderCircle className="size-4 animate-spin" aria-hidden />
                : voicing ? <Square className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
              {voicing && active?.phase === "loading" ? "Ovoz tayyorlanmoqda…" : voicing ? "Toʻxtatish" : "Tinglash"}
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
