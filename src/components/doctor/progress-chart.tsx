"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { DailyPoint } from "@/lib/queries";

function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}.${month}`;
}

function ChartTooltip({
  active,
  payload,
}: Pick<TooltipContentProps, "active"> & { payload?: readonly { payload?: unknown }[] }) {
  const point = payload?.[0]?.payload as DailyPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-card">
      <div className="font-semibold">{shortDay(point.day)}</div>
      {point.count > 0 ? (
        <>
          <div className="text-text">
            Oʻrtacha ball: <span className="font-semibold tabular-nums">{point.avgScore ?? "—"}</span>
          </div>
          <div className="text-muted">{point.count} ta urinish</div>
        </>
      ) : (
        <div className="text-muted">Mashq qilinmagan</div>
      )}
    </div>
  );
}

/**
 * Single series: daily average score (0–100). Days without practice stay as
 * gaps in the line, which is itself the adherence signal.
 */
export function ProgressChart({ points }: { points: DailyPoint[] }) {
  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="day"
              tickFormatter={shortDay}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
            />
            <Tooltip
              content={ChartTooltip}
              cursor={{ stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "3 3" }}
            />
            <Line
              type="monotone"
              dataKey="avgScore"
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--surface)", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: "var(--chart-1)", stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Kunlik oʻrtacha ball</caption>
        <thead>
          <tr>
            <th>Kun</th>
            <th>Oʻrtacha ball</th>
            <th>Urinishlar</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <td>{p.day}</td>
              <td>{p.avgScore ?? "—"}</td>
              <td>{p.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
