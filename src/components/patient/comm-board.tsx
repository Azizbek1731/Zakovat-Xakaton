"use client";

import { Volume2, X } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { useSpeaker } from "@/lib/audio/use-speaker";
import { cn } from "@/lib/cn";
import type { CommCard } from "@/lib/phrases";

/**
 * Picture cards the patient taps to say a need aloud. The phrase is also shown
 * in large print, so the family understands even if sound is off or TTS fails.
 */
export function CommBoard({ cards }: { cards: CommCard[] }) {
  const [shown, setShown] = useState<CommCard | null>(null);
  const { speak, speakingId } = useSpeaker();

  function choose(card: CommCard) {
    setShown(card);
    void speak(`card:${card.id}`);
  }

  return (
    <div className="flex flex-col gap-5">
      <div aria-live="assertive">
        {shown ? (
          <Card className="flex items-center gap-5 border-primary bg-primary-soft p-6">
            <span className="text-6xl" aria-hidden>{shown.emoji}</span>
            <div className="flex-1">
              <div className="text-sm font-semibold uppercase tracking-wider text-primary">Bemor aytmoqchi</div>
              <div className="mt-1 text-3xl font-bold sm:text-4xl">{shown.text}</div>
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="secondary" onClick={() => speak(`card:${shown.id}`)} aria-label="Yana eshittirish">
                <Volume2 className="size-5" aria-hidden />
              </Button>
              <Button variant="ghost" onClick={() => setShown(null)} aria-label="Yopish">
                <X className="size-5" aria-hidden />
              </Button>
            </div>
          </Card>
        ) : (
          <p className="text-center text-lg text-muted">
            Kerakli kartani bosing — ilova uni ovoz chiqarib aytadi.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => choose(card)}
            className={cn(
              "flex min-h-36 flex-col items-center justify-center gap-3 rounded-3xl border border-border bg-surface p-4 text-center shadow-card transition-all hover:border-primary active:scale-[0.97]",
              shown?.id === card.id && "border-primary ring-4 ring-primary-soft",
              speakingId === `card:${card.id}` && "animate-pulse",
            )}
          >
            <span className="text-5xl" aria-hidden>{card.emoji}</span>
            <span className="text-lg font-semibold leading-tight">{card.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
