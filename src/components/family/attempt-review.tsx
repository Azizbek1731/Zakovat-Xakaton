"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Verdict } from "@/db/schema";
import { VerdictBadge } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AttemptRow } from "@/lib/queries";
import { VERDICT_LABEL } from "@/lib/verdict";

const TIME = new Intl.DateTimeFormat("uz-UZ", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tashkent",
});

const OPTIONS: Verdict[] = ["correct", "partial", "missed"];

/** Today's attempts; the family confirms or corrects each AI verdict. */
export function AttemptReview({ attempts }: { attempts: AttemptRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState<string | null>(null);

  async function review(id: string, familyVerdict: Verdict) {
    setSaving(id);
    const response = await fetch(`/api/attempts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ familyVerdict }),
    }).catch(() => null);
    setSaving(null);
    if (response?.ok) startTransition(() => router.refresh());
  }

  return (
    <ul className="divide-y divide-border">
      {attempts.map((a) => {
        const current = a.familyVerdict;
        return (
          <li key={a.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-2 text-2xl" aria-hidden>
                {a.emoji}
              </span>
              <div className="min-w-0">
                <div className="font-semibold">
                  «{a.target}» <span className="font-normal text-muted">· {TIME.format(new Date(a.createdAt))}</span>
                </div>
                <div className="truncate text-sm text-muted">
                  {a.sttProvider === "manual"
                    ? "Oila qoʻlda belgilagan"
                    : `Eshitildi: «${a.transcript || "…"}»`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {a.aiVerdict ? (
                <div className="flex items-center gap-2 text-sm text-muted">
                  AI: <VerdictBadge verdict={a.aiVerdict} />
                  <span className="tabular-nums">{a.score}</span>
                </div>
              ) : null}
              <div className="flex gap-1" role="group" aria-label="Oila bahosi">
                {OPTIONS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={saving === a.id || pending}
                    onClick={() => review(a.id, v)}
                    aria-pressed={current === v}
                    className={cn(
                      "rounded-full border px-3 py-1 text-sm font-semibold transition-colors disabled:opacity-60",
                      current === v
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border text-muted hover:bg-surface-2",
                    )}
                  >
                    {VERDICT_LABEL[v]}
                  </button>
                ))}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
