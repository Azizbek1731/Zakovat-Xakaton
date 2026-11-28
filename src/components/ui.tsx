import type { ComponentProps, ReactNode } from "react";
import type { Verdict } from "@/db/schema";
import { cn } from "@/lib/cn";
import { VERDICT_LABEL } from "@/lib/verdict";

type ButtonVariant = "primary" | "secondary" | "ghost" | "accent" | "white";
type ButtonSize = "sm" | "md" | "lg" | "xl";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-grad-brand text-white shadow-[0_8px_20px_-10px_rgb(224_69_127/0.7)] hover:brightness-110",
  secondary: "bg-surface text-text border border-border hover:bg-surface-2",
  ghost: "text-text hover:bg-surface-2",
  accent: "bg-accent text-white hover:brightness-110",
  white: "bg-white text-[#2b2f3f] hover:bg-white/90",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-12 px-6 text-base gap-2.5 rounded-xl",
  xl: "h-16 px-8 text-lg gap-3 rounded-2xl",
};

/** Shared by <button> and <Link> so both look identical. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return cn(
    "inline-flex items-center justify-center font-semibold transition-all disabled:opacity-50 disabled:pointer-events-none select-none",
    VARIANT[variant],
    SIZE[size],
  );
}

export function Button({
  variant,
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={cn(buttonClass(variant, size), className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface shadow-card", className)} {...props} />
  );
}

export function CardHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions}
    </div>
  );
}

type Tone = "neutral" | "primary" | "violet" | "sky" | "amber" | "good" | "warn" | "bad";

const TONE: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  primary: "bg-primary-soft text-primary",
  violet: "bg-violet-soft text-violet",
  sky: "bg-sky-soft text-sky",
  amber: "bg-amber-soft text-amber",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const VERDICT_TONE: Record<Verdict, Tone> = {
  correct: "good",
  partial: "warn",
  missed: "bad",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return <Badge tone={VERDICT_TONE[verdict]}>{VERDICT_LABEL[verdict]}</Badge>;
}

/** Solid status pill, like the status column of an order table. */
export function VerdictPill({ verdict }: { verdict: Verdict | null }) {
  if (!verdict) {
    return <span className="inline-flex rounded-md bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted">Kutilmoqda</span>;
  }
  const solid = { correct: "bg-good", partial: "bg-warn", missed: "bg-bad" }[verdict];
  return (
    <span className={cn("inline-flex rounded-md px-2.5 py-1 text-xs font-semibold text-white dark:text-[#11121a]", solid)}>
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

type IconTone = "primary" | "violet" | "sky" | "amber" | "good";

const ICON_TONE: Record<IconTone, string> = {
  primary: "bg-grad-pink",
  violet: "bg-grad-violet",
  sky: "bg-grad-sky",
  amber: "bg-grad-amber",
  good: "bg-good",
};

/** Round gradient icon chip, the dashboard's recurring motif. */
export function IconChip({ tone = "primary", children, className }: { tone?: IconTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-white", ICON_TONE[tone], className)}>
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-sm font-medium text-muted">
        {label}
        {icon}
      </div>
      <div className="mt-2 text-3xl font-bold tracking-tight tabular-nums">{value}</div>
      {hint ? <div className="mt-1 text-sm text-muted">{hint}</div> : null}
    </Card>
  );
}
