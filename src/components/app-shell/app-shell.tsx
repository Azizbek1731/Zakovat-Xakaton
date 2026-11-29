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
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo, BrandMark } from "@/components/brand";
import { installAudioUnlock } from "@/lib/audio/audio-context";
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

/** The four things a patient does daily sit in the phone's bottom bar; the rest is under "Menyu". */
const TABS = [
  { href: "/panel", label: "Panel", icon: LayoutDashboard },
  { href: "/bemor", label: "Nutq", icon: Mic },
  { href: "/yuz", label: "Yuz", icon: ScanFace },
  { href: "/hamroh", label: "Hamroh", icon: Bot },
] as const;

function BottomTabs({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const inMenu = !TABS.some((t) => pathname.startsWith(t.href));
  const tab = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors";
  return (
    <nav
      aria-label="Asosiy menyu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="flex h-16">
        {TABS.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined}
                className={cn(tab, active ? "text-primary" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-primary-soft")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button type="button" onClick={onMenu} className={cn(tab, inMenu ? "text-primary" : "text-muted")}>
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", inMenu && "bg-primary-soft")}>
              <Menu className="size-5" aria-hidden />
            </span>
            Menyu
          </button>
        </li>
      </ul>
    </nav>
  );
}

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

  // Phones only allow sound after a tap: the first touch anywhere unlocks it for the visit.
  useEffect(() => installAudioUnlock(), []);

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border lg:block">
        <Sidebar />
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal aria-label="Menyu">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Menyuni yopish" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-surface shadow-2xl">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button type="button" onClick={() => setOpen(false)} aria-label="Yopish"
              className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] grid size-10 place-items-center rounded-lg text-white hover:bg-white/15">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4 sm:h-16 sm:px-6">
          <button type="button" onClick={() => setOpen(true)} aria-label="Menyuni ochish"
            className="hidden size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 sm:grid lg:hidden">
            <Menu className="size-5" aria-hidden />
          </button>
          <Link href="/panel" className="lg:hidden" aria-label="NeuroAI — boshqaruv paneli">
            <BrandLogo className="[&>span:first-child]:size-8" />
          </Link>
          <div className="flex-1" />
          <EngineStatus />
          <div className="flex items-center gap-2.5 sm:border-l sm:border-border sm:pl-3">
            <span className="grid size-9 place-items-center rounded-full bg-grad-violet text-sm font-bold text-white" aria-hidden>
              D
            </span>
            <div className="hidden text-sm leading-tight sm:block">
              <div className="font-semibold">Dilnoza</div>
              <div className="text-xs text-muted">Karim akaning qizi</div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-8 lg:pb-8">
        {children}
      </main>

      <BottomTabs onMenu={() => setOpen(true)} />
    </div>
  );
}
