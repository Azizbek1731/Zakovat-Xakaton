"use client";

import {
  Bot,
  HeartHandshake,
  House,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Mic,
  ScanFace,
  Stethoscope,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand";
import { cn } from "@/lib/cn";
import { EngineStatus } from "./engine-status";

const NAV = [
  { href: "/panel", label: "Boshqaruv paneli", icon: LayoutDashboard },
  { href: "/bemor", label: "Nutq mashqlari", icon: Mic },
  { href: "/yuz", label: "Yuz mashqlari", icon: ScanFace },
  { href: "/kartalar", label: "Muloqot kartalari", icon: MessageSquareText },
  { href: "/hamroh", label: "AI hamroh", icon: Bot },
  { href: "/oila", label: "Oila", icon: HeartHandshake },
  { href: "/vrach", label: "Vrach paneli", icon: Stethoscope },
] as const;

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col bg-surface">
      <Link href="/" onClick={onNavigate} className="flex h-16 shrink-0 items-center gap-2.5 bg-grad-brand px-5 font-bold text-white">
        <BrandMark />
        <span className="text-lg tracking-tight">NeuroAI</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Asosiy menyu">
        <ul className="flex flex-col gap-0.5">
          {NAV.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                    active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                >
                  <Icon className="size-[18px]" aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 border-t border-border pt-4">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text"
          >
            <House className="size-[18px]" aria-hidden />
            Bosh sahifa
          </Link>
        </div>
      </nav>
      <div className="m-3 rounded-xl bg-grad-brand p-4 text-white">
        <div className="text-sm font-semibold">Vrach oʻrnini bosmaydi</div>
        <p className="mt-1 text-xs text-white/90">Tashxis qoʻymaydi va davolashni oʻzgartirmaydi.</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border lg:block">
        <Sidebar />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal aria-label="Menyu">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Menyuni yopish" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button type="button" onClick={() => setOpen(false)} aria-label="Yopish"
              className="absolute right-3 top-4 grid size-8 place-items-center rounded-lg text-white hover:bg-white/15">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
        <button type="button" onClick={() => setOpen(true)} aria-label="Menyuni ochish"
          className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 lg:hidden">
          <Menu className="size-5" aria-hidden />
        </button>
        <div className="flex-1" />
        <EngineStatus />
        <div className="flex items-center gap-2.5 border-l border-border pl-3">
          <span className="grid size-9 place-items-center rounded-full bg-grad-violet text-sm font-bold text-white" aria-hidden>
            D
          </span>
          <div className="hidden text-sm leading-tight sm:block">
            <div className="font-semibold">Dilnoza</div>
            <div className="text-xs text-muted">Karim akaning qizi</div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
