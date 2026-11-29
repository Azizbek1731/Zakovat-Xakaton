import type { Metadata, Viewport } from "next";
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
  applicationName: "NeuroAI",
  appleWebApp: { capable: true, title: "NeuroAI", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

/** Phones: full width, content under the notch handled with safe-area padding, browser bar in the app's colors. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1b26" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className={`${inter.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
