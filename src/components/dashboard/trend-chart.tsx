"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type TrendPoint = { day: string; value: number | null; count: number };

function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}.${month}`;
}

/** Single-metric daily trend (0–100) with gaps on days without data. */
export function TrendChart({
  points,
  label,
  unit = "",
  countLabel,
  color = "var(--chart-2)",
  height = 220,
}: {
  points: TrendPoint[];
  label: string;
  unit?: string;
  countLabel: string;
  color?: string;
  height?: number;
}) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <div>
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }} minTickGap={18} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickLine={false} axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }} />
            <Tooltip
              cursor={{ stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as TrendPoint | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-card">
                    <div className="font-semibold">{shortDay(p.day)}</div>
                    {p.count ? (
                      <>
                        <div>{label}: <b className="tabular-nums">{p.value ?? "—"}{unit}</b></div>
                        <div className="text-muted">{p.count} {countLabel}</div>
                      </>
                    ) : (
                      <div className="text-muted">Maʼlumot yoʻq</div>
                    )}
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${gradientId})`}
              dot={{ r: 3.5, fill: color, stroke: "var(--surface)", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: color, stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{label}, kunlar boʻyicha</caption>
        <thead><tr><th>Kun</th><th>{label}</th><th>Soni</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.day}><td>{p.day}</td><td>{p.value ?? "—"}</td><td>{p.count}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
