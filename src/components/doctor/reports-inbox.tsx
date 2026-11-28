"use client";

import { ChevronDown, Inbox, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Report } from "@/db/schema";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

/** The doctor's inbox of automatically generated session reports. */
export function ReportsInbox({ reports }: { reports: Report[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(reports[0]?.id ?? null);

  async function toggle(r: Report) {
    setOpen((current) => (current === r.id ? null : r.id));
    if (!r.readAt) {
      await fetch(`/api/reports/${r.id}`, { method: "PATCH" }).catch(() => null);
      router.refresh();
    }
  }

  if (!reports.length) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-muted">
        <Inbox className="size-8" aria-hidden />
        Hozircha hisobot yoʻq.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {reports.map((r) => {
        const expanded = open === r.id;
        return (
          <li key={r.id}>
            <button type="button" onClick={() => toggle(r)} aria-expanded={expanded}
              className="flex w-full items-center gap-3 py-3 text-left">
              <span className={cn("size-2 shrink-0 rounded-full", r.readAt ? "bg-transparent" : "bg-primary")} aria-label={r.readAt ? undefined : "yangi"} />
              <div className="min-w-0 flex-1">
                <div className={cn("truncate text-sm", !r.readAt && "font-semibold")}>{r.title}</div>
                <div className="text-xs text-muted tabular-nums">{formatDateTime(r.createdAt)}</div>
              </div>
              <Badge tone={r.author === "ai" ? "violet" : "neutral"}>{r.author === "ai" ? "AI" : "Shablon"}</Badge>
              {r.deliveredVia === "telegram" ? <Send className="size-4 text-sky" aria-label="Telegramga yuborilgan" /> : null}
              <ChevronDown className={cn("size-4 text-muted transition-transform", expanded && "rotate-180")} aria-hidden />
            </button>
            {expanded ? <p className="pb-4 pl-5 text-sm leading-relaxed">{r.body}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
