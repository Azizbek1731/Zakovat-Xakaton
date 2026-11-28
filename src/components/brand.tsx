import { Brain } from "lucide-react";
import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-xl bg-white/20 text-white", className)}>
      <Brain className="size-5" aria-hidden />
    </span>
  );
}

/** Logo for light backgrounds: gradient chip + wordmark. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-bold tracking-tight", className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-grad-brand text-white shadow-[0_6px_16px_-8px_rgb(224_69_127/0.8)]">
        <Brain className="size-5" aria-hidden />
      </span>
      <span className="text-lg">
        Neuro<span className="text-grad-brand">AI</span>
      </span>
    </span>
  );
}
