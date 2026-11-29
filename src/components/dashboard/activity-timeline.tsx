import { Check, Mic, Minus, UserCheck, X } from "lucide-react";
import { IconChip } from "@/components/ui";
import type { AttemptRow } from "@/lib/queries";
import { VERDICT_LABEL } from "@/lib/verdict";

const AGO = new Intl.RelativeTimeFormat("uz", { numeric: "auto" });

function ago(date: Date, now: number) {
  const minutes = Math.round((date.getTime() - now) / 60_000);
  if (Math.abs(minutes) < 60) return AGO.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return AGO.format(hours, "hour");
  return AGO.format(Math.round(hours / 24), "day");
}

/** Latest attempts as a vertical timeline with a colored icon per outcome. */
export function ActivityTimeline({ attempts, now }: { attempts: AttemptRow[]; now: number }) {
  return (
    <ol className="relative">
      {attempts.map((a, i) => {
        const verdict = a.familyVerdict ?? a.aiVerdict;
        const tone = verdict === "correct" ? "good" : verdict === "partial" ? "amber" : verdict === "missed" ? "primary" : "violet";
        const Icon = verdict === "correct" ? Check : verdict === "partial" ? Minus : verdict === "missed" ? X : Mic;
        return (
          <li key={a.id} className="relative grid grid-cols-[4.5rem_auto_minmax(0,1fr)] items-start gap-2.5 pb-5 last:pb-0 sm:grid-cols-[5.5rem_auto_minmax(0,1fr)] sm:gap-3">
            <span className="pt-2 text-right text-xs leading-tight text-muted">{ago(new Date(a.createdAt), now)}</span>
            <span className="relative flex flex-col items-center">
              <IconChip tone={tone}>
                <Icon className="size-4" aria-hidden />
              </IconChip>
              {i < attempts.length - 1 ? <span className="absolute top-9 h-[calc(100%+0.25rem)] w-px bg-border" aria-hidden /> : null}
            </span>
            <div className="min-w-0 pt-1">
              <div className="break-words font-semibold">
                «{a.target}» {verdict ? `— ${VERDICT_LABEL[verdict].toLowerCase()}` : ""}
              </div>
              <div className="flex min-w-0 items-center gap-1 text-xs text-muted">
                {a.familyVerdict ? <UserCheck className="size-3.5 shrink-0" aria-hidden /> : null}
                <span className="truncate">
                  {a.familyVerdict ? "Oila tasdiqlagan" : a.sttProvider === "manual" ? "Oila belgilagan" : a.isSample ? "Namuna maʼlumot" : `Eshitildi: «${a.transcript || "…"}»`}
                  {a.score !== null ? ` · ${a.score} ball` : ""}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
