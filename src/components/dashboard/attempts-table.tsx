"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { VerdictPill } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { AttemptRow } from "@/lib/queries";
import { normalizeUz } from "@/lib/scoring";

const PAGE_SIZE = 6;

const SOURCE: Record<string, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  aisha: "Aisha",
  manual: "Qoʻlda",
  sample: "Namuna",
};

/** Attempt log with search and pagination, styled like an order-status table. */
export function AttemptsTable({ attempts }: { attempts: AttemptRow[] }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = normalizeUz(query);
    if (!q) return attempts;
    return attempts.filter((a) => normalizeUz(`${a.target} ${a.transcript ?? ""}`).includes(q));
  }, [attempts, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  return (
    <div>
      <div className="flex justify-end">
        <label className="relative w-full sm:w-56">
          <span className="sr-only">Qidirish</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Soʻz boʻyicha qidirish"
            className="h-11 w-full rounded-lg border sm:h-9 border-border bg-surface pl-9 pr-3 text-sm outline-none placeholder:text-muted focus:border-primary"
          />
        </label>
      </div>

      {/* Phones: one card per attempt instead of a sideways-scrolling table. */}
      <ul className="mt-4 divide-y divide-border sm:hidden">
        {rows.map((a) => (
          <li key={a.id} className="flex items-start gap-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-xl" aria-hidden>{a.emoji}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold">{a.target}</span>
                <span className="shrink-0 font-semibold tabular-nums">{a.score ?? "—"}<span className="text-xs font-normal text-muted"> ball</span></span>
              </div>
              <div className="truncate text-xs text-muted">
                {formatDateTime(a.createdAt)} · {a.transcript ? `«${a.transcript}»` : SOURCE[a.sttProvider ?? ""] ?? "—"}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                <span className="flex items-center gap-1.5">AI: {a.aiVerdict ? <VerdictPill verdict={a.aiVerdict} /> : "—"}</span>
                <span className="flex items-center gap-1.5">Oila: <VerdictPill verdict={a.familyVerdict} /></span>
              </div>
            </div>
          </li>
        ))}
        {rows.length === 0 ? <li className="py-8 text-center text-sm text-muted">Hech narsa topilmadi.</li> : null}
      </ul>

      <div className="mt-4 hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="bg-ink text-xs uppercase tracking-wide text-on-ink">
              <th className="rounded-l-lg px-4 py-3 font-semibold">Vaqt</th>
              <th className="px-4 py-3 font-semibold">Mashq</th>
              <th className="px-4 py-3 font-semibold">Eshitildi</th>
              <th className="px-4 py-3 text-right font-semibold">Ball</th>
              <th className="px-4 py-3 font-semibold">AI bahosi</th>
              <th className="rounded-r-lg px-4 py-3 font-semibold">Oila bahosi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap px-4 py-3 text-muted tabular-nums">{formatDateTime(a.createdAt)}</td>
                <td className="px-4 py-3 font-medium">
                  <span className="mr-1.5" aria-hidden>{a.emoji}</span>
                  {a.target}
                </td>
                <td className="max-w-48 truncate px-4 py-3 text-muted">
                  {a.transcript ? `«${a.transcript}»` : SOURCE[a.sttProvider ?? ""] ?? "—"}
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{a.score ?? "—"}</td>
                <td className="px-4 py-3">{a.aiVerdict ? <VerdictPill verdict={a.aiVerdict} /> : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-3"><VerdictPill verdict={a.familyVerdict} /></td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">Hech narsa topilmadi.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <span>
          {filtered.length ? current * PAGE_SIZE + 1 : 0}–{Math.min(filtered.length, (current + 1) * PAGE_SIZE)} / {filtered.length} ta yozuv
        </span>
        <nav className="flex items-center gap-1" aria-label="Sahifalar">
          <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}
            className="grid size-8 place-items-center rounded-full hover:bg-surface-2 disabled:opacity-40" aria-label="Oldingi">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          {Array.from({ length: Math.min(pages, 6) }, (_, i) => (
            <button key={i} type="button" onClick={() => setPage(i)} aria-current={i === current ? "page" : undefined}
              className={cn("grid size-8 place-items-center rounded-full text-sm font-semibold tabular-nums",
                i === current ? "bg-grad-brand text-white" : "hover:bg-surface-2")}>
              {i + 1}
            </button>
          ))}
          <button type="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}
            className="grid size-8 place-items-center rounded-full hover:bg-surface-2 disabled:opacity-40" aria-label="Keyingi">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </nav>
      </div>
    </div>
  );
}
