"use client";

import { HeartHandshake, Mic, Stethoscope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/bemor", label: "Bemor", icon: Mic },
  { href: "/oila", label: "Oila", icon: HeartHandshake },
  { href: "/vrach", label: "Vrach", icon: Stethoscope },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1" aria-label="Asosiy boʻlimlar">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors",
              active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-text",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
