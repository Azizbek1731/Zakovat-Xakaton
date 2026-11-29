"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Status = { tts: string | null; stt: string | null; llm: string | null };

const LABEL: Record<string, string> = {
  navoiy: "Navoiy",
  aisha: "Aisha",
  gemini: "Gemini",
  openai: "OpenAI",
};

function Chip({ name, value }: { name: string; value: string | null | undefined }) {
  const on = Boolean(value);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        on ? "border-good/30 bg-good-soft text-good" : "border-border bg-surface-2 text-muted",
      )}
      title={on ? `${name}: ${value}` : `${name}: oʻchiq`}
    >
      <span className={cn("size-1.5 rounded-full", on ? "bg-good" : "bg-muted/50")} aria-hidden />
      {name}
      <span className="hidden font-semibold md:inline">{on ? (LABEL[value!] ?? value) : "oʻchiq"}</span>
    </span>
  );
}

/** Live status of the speech and text engines, so a demo never fails silently. */
export function EngineStatus() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch("/api/status")
        .then((r) => r.json())
        .then((s: Status) => !cancelled && setStatus(s))
        .catch(() => {});
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const engines = [status?.tts, status?.stt, status?.llm];
  const ready = engines.filter(Boolean).length;
  return (
    <>
      {/* Phones: one compact pill, a dot per engine. */}
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold sm:hidden",
          ready === 3 ? "border-good/30 bg-good-soft text-good" : "border-border bg-surface-2 text-muted",
        )}
        aria-label={`AI xizmatlari: ${ready} / 3 ishlayapti`}
      >
        {engines.map((on, i) => (
          <span key={i} className={cn("size-1.5 rounded-full", on ? "bg-good" : "bg-muted/50")} aria-hidden />
        ))}
        AI
      </span>
      <div className="hidden items-center gap-1.5 sm:flex" aria-label="AI xizmatlari holati">
        <Chip name="Ovoz" value={status?.tts} />
        <Chip name="Tanish" value={status?.stt} />
        <Chip name="GPT" value={status?.llm ? "openai" : null} />
      </div>
    </>
  );
}
