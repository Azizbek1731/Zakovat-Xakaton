"use client";

import { MessageSquareText, Mic } from "lucide-react";
import { useState } from "react";
import type { Exercise } from "@/db/schema";
import { cn } from "@/lib/cn";
import type { CommCard } from "@/lib/phrases";
import { CommBoard } from "./comm-board";
import { ExerciseSession } from "./exercise-session";

const TABS = [
  { id: "exercise", label: "Mashq", icon: Mic },
  { id: "cards", label: "Muloqot kartalari", icon: MessageSquareText },
] as const;

type Tab = (typeof TABS)[number]["id"];

export function PatientWorkspace({
  exercises,
  cards,
  sttReady,
}: {
  exercises: Exercise[];
  cards: CommCard[];
  sttReady: boolean;
}) {
  const [tab, setTab] = useState<Tab>("exercise");

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Bemor rejimi" className="mx-auto inline-flex rounded-2xl border border-border bg-surface p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex h-12 items-center gap-2 rounded-xl px-5 text-base font-semibold transition-colors",
              tab === id ? "bg-primary text-on-primary" : "text-muted hover:text-text",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {/* Both stay mounted so switching tabs never loses the exercise in progress. */}
      <div hidden={tab !== "exercise"}>
        <ExerciseSession exercises={exercises} sttReady={sttReady} />
      </div>
      <div hidden={tab !== "cards"}>
        <CommBoard cards={cards} />
      </div>
    </div>
  );
}
