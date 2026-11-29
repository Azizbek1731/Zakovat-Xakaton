import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  pink: "bg-grad-pink",
  violet: "bg-grad-violet",
  sky: "bg-grad-sky",
  amber: "bg-grad-amber",
} as const;

/** Colored KPI tile with a small decorative trend graphic, as in the reference design. */
export function GradientStat({
  tone,
  label,
  value,
  caption,
  graphic,
}: {
  tone: keyof typeof TONES;
  label: string;
  value: ReactNode;
  caption?: string;
  graphic?: ReactNode;
}) {
  return (
    <div className={cn("relative min-w-0 overflow-hidden rounded-xl p-4 text-white shadow-card sm:p-5", TONES[tone])}>
      <div className="text-sm font-semibold leading-tight">{label}</div>
      <div className="mt-3 flex items-end justify-between gap-3 sm:mt-6">
        {/* Two tiles share a phone's width: the decorative graphic only shows from sm up. */}
        <div className="hidden min-h-12 flex-1 sm:block">{graphic}</div>
        <div className="sm:text-right">
          <div className="text-2xl font-bold leading-none tabular-nums sm:text-3xl">{value}</div>
          {caption ? <div className="mt-1.5 text-xs text-white/90">{caption}</div> : null}
        </div>
      </div>
    </div>
  );
}

/** Thin white bars, one per value (0–max), anchored to the baseline. */
export function MiniBars({ values, max }: { values: number[]; max?: number }) {
  const top = max ?? Math.max(1, ...values);
  const barW = 5;
  const gap = 4;
  const width = values.length * (barW + gap) - gap;
  return (
    <svg viewBox={`0 0 ${width} 48`} className="h-12 w-auto" aria-hidden>
      {values.map((v, i) => {
        const h = Math.max(2, (v / top) * 46);
        return <rect key={i} x={i * (barW + gap)} y={48 - h} width={barW} height={h} rx={1.5} fill="white" opacity={v ? 0.95 : 0.35} />;
      })}
    </svg>
  );
}

/** Smooth white line through the values, for trends. */
export function MiniWave({ values, max = 100, filled = false }: { values: (number | null)[]; max?: number; filled?: boolean }) {
  const pts = values
    .map((v, i) => (v === null ? null : [(i / Math.max(1, values.length - 1)) * 120, 44 - (v / max) * 40] as const))
    .filter((p): p is readonly [number, number] => p !== null);
  if (pts.length < 2) return null;
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 120 48" className="h-12 w-full max-w-36" preserveAspectRatio="none" aria-hidden>
      {filled ? <path d={`${line} L${pts.at(-1)![0]},48 L${pts[0][0]},48 Z`} fill="white" opacity={0.25} /> : null}
      <path d={line} fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
