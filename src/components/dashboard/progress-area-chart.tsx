"use client";

import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/cn";
import type { DailyPoint } from "@/lib/queries";

type Metric = "score" | "count";

const METRICS: { id: Metric; label: string; color: string }[] = [
  { id: "score", label: "Oʻrtacha ball", color: "var(--chart-1)" },
  { id: "count", label: "Urinishlar", color: "var(--chart-2)" },
];

function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}.${month}`;
}

/**
 * One metric at a time (never two y-scales): the tabs switch between the daily
 * average score and the number of attempts. Days without practice are gaps.
 */
export function ProgressAreaChart({ points, height = 260 }: { points: DailyPoint[]; height?: number }) {
  const [metric, setMetric] = useState<Metric>("score");
  const gradientId = useId().replace(/:/g, "");
  const current = METRICS.find((m) => m.id === metric)!;
  const data = points.map((p) => ({
    day: p.day,
    value: metric === "score" ? p.avgScore : p.count || null,
    count: p.count,
    avgScore: p.avgScore,
  }));

  return (
    <div>
      <div role="tablist" aria-label="Koʻrsatkich" className="flex gap-5 border-b border-border text-sm">
        {METRICS.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={metric === m.id}
            onClick={() => setMetric(m.id)}
            className={cn(
              "-mb-px border-b-2 pb-2 font-semibold uppercase tracking-wide transition-colors",
              metric === m.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-text",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="mt-4 w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={current.color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={current.color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }} minTickGap={18} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false}
              domain={metric === "score" ? [0, 100] : [0, "auto"]}
              tick={{ fill: "var(--muted)", fontSize: 12 }} />
            <Tooltip
              cursor={{ stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-card">
                    <div className="font-semibold">{shortDay(p.day)}</div>
                    {p.count ? (
                      <>
                        <div>Oʻrtacha ball: <b className="tabular-nums">{p.avgScore ?? "—"}</b></div>
                        <div className="text-muted">{p.count} ta urinish</div>
                      </>
                    ) : (
                      <div className="text-muted">Mashq qilinmagan</div>
                    )}
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={current.color}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={{ r: 3.5, fill: current.color, stroke: "var(--surface)", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: current.color, stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{current.label}, kunlar boʻyicha</caption>
        <thead><tr><th>Kun</th><th>Oʻrtacha ball</th><th>Urinishlar</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}><td>{p.day}</td><td>{p.avgScore ?? "—"}</td><td>{p.count}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
