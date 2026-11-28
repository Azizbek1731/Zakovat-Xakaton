import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: {
    default: "NeuroAI — insultdan keyingi nutqni uyda tiklash",
    template: "%s · NeuroAI",
  },
  description:
    "Afaziyali bemorlar uchun oʻzbek tilidagi AI reabilitatsiya hamrohi: ovozli mashqlar, yuz mashqlari, oʻzbekcha AI ovoz, GPT hamroh, oila va vrach paneli.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className={`${inter.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
