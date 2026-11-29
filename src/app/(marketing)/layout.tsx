import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import { buttonClass } from "@/components/ui";

const LINKS = [
  { href: "#muammo", label: "Muammo" },
  { href: "#yechim", label: "Yechim" },
  { href: "#qanday", label: "Qanday ishlaydi" },
  { href: "#texnologiya", label: "Texnologiya" },
];

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/85 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          <Link href="/" aria-label="NeuroAI bosh sahifa">
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted md:flex" aria-label="Boʻlimlar">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} className="hover:text-text">{l.label}</a>
            ))}
          </nav>
          <Link href="/panel" className={buttonClass("primary")}>Demo’ni ochish</Link>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-bg">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <BrandLogo />
            <p className="mt-3 max-w-sm text-sm text-muted">
              Insultdan keyingi afaziyali bemorlar uchun oʻzbek tilidagi AI reabilitatsiya hamrohi. Urganch, Xorazm.
            </p>
          </div>
          <div>
            <div className="text-sm font-semibold">Mahsulot</div>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><Link href="/panel" className="hover:text-text">Boshqaruv paneli</Link></li>
              <li><Link href="/bemor" className="hover:text-text">Mashqlar</Link></li>
              <li><Link href="/hamroh" className="hover:text-text">AI hamroh</Link></li>
              <li><Link href="/vrach" className="hover:text-text">Vrach paneli</Link></li>
            </ul>
          </div>
          <div>
            <div className="text-sm font-semibold">Muhim</div>
            <p className="mt-3 text-sm text-muted">
              NeuroAI vrach oʻrnini bosmaydi: tashxis qoʻymaydi va davolashni oʻzgartirmaydi. Shoshilinch holatda 103 ga qoʻngʻiroq qiling.
            </p>
          </div>
        </div>
        <div className="border-t border-border py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-center text-xs text-muted">
          NeuroAI · Zakovat Hackaton 2026 · MVP
        </div>
      </footer>
    </div>
  );
}
