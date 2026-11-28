import { Brain } from "lucide-react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: {
    default: "NeuroAI — insultdan keyingi nutq mashqlari",
    template: "%s · NeuroAI",
  },
  description:
    "Afaziyali bemorlar uchun oʻzbek tilidagi ovozli mashq hamrohi: bemor gapiradi, AI baholaydi, oila tasdiqlaydi, vrach natijani koʻradi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className={`${inter.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
              <span className="grid size-9 place-items-center rounded-xl bg-primary text-on-primary">
                <Brain className="size-5" aria-hidden />
              </span>
              <span className="text-lg">NeuroAI</span>
            </Link>
            <SiteNav />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
            <span>NeuroAI · Zakovat Hackaton 2026 · MVP</span>
            <span>Vrach oʻrnini bosmaydi: tashxis qoʻymaydi, davolashni oʻzgartirmaydi.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
