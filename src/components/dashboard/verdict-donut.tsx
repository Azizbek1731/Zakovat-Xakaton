"use client";

import { Check, Minus, X } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Verdict } from "@/db/schema";
import { VERDICT_LABEL } from "@/lib/verdict";

const SLICES: { verdict: Verdict; color: string; icon: typeof Check }[] = [
  { verdict: "correct", color: "var(--good)", icon: Check },
  { verdict: "partial", color: "var(--warn)", icon: Minus },
  { verdict: "missed", color: "var(--bad)", icon: X },
];

/** Share of correct / partial / missed attempts; status colors always come with icon + label. */
export function VerdictDonut({ distribution }: { distribution: Record<Verdict, number> }) {
  const total = SLICES.reduce((sum, s) => sum + distribution[s.verdict], 0);
  const data = SLICES.map((s) => ({ ...s, name: VERDICT_LABEL[s.verdict], value: distribution[s.verdict] }));
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-52 w-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? data : [{ name: "—", value: 1, color: "var(--surface-2)" }]}
              dataKey="value" innerRadius="70%" outerRadius="100%" paddingAngle={total ? 2 : 0}
              stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
              {(total ? data : [{ color: "var(--surface-2)" }]).map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            {total ? (
              <Tooltip content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-card">
                    <b>{p.name}</b>: {p.value} ta ({pct(p.value)}%)
                  </div>
                );
              }} />
            ) : null}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-3xl font-bold tabular-nums">{total}</div>
            <div className="text-xs text-muted">urinish</div>
          </div>
        </div>
      </div>
      <ul className="mt-5 grid w-full grid-cols-3 gap-2">
        {data.map(({ verdict, name, value, color, icon: Icon }) => (
          <li key={verdict} className="text-center">
            <div className="text-2xl font-bold tabular-nums">
              {pct(value)}<sup className="text-xs font-semibold">%</sup>
            </div>
            <div className="mt-1 flex items-center justify-center gap-1 text-xs text-muted">
              <span className="grid size-4 place-items-center rounded-full text-white" style={{ background: color }}>
                <Icon className="size-3" aria-hidden />
              </span>
              {name}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
