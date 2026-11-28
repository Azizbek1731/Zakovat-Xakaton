import {
  ArrowRight,
  AudioLines,
  ClipboardCheck,
  Ear,
  HeartHandshake,
  Mic,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { Badge, buttonClass, Card } from "@/components/ui";

const ROLES = [
  {
    href: "/bemor",
    icon: Mic,
    title: "Bemor",
    text: "Har kuni 10–15 daqiqa: rasmga qarab soʻzni aytadi yoki iborani takrorlaydi. Muloqot kartalari orqali ehtiyojini ovoz chiqarib bildiradi.",
    cta: "Mashqni boshlash",
  },
  {
    href: "/oila",
    icon: HeartHandshake,
    title: "Oila",
    text: "Bugungi mashqlarni koʻradi, AI bahosini tasdiqlaydi yoki tuzatadi va bemor bilan qanday gaplashish boʻyicha maslahat oladi.",
    cta: "Oila sahifasi",
  },
  {
    href: "/vrach",
    icon: Stethoscope,
    title: "Vrach va logoped",
    text: "Qabullar orasida uyda nima boʻlayotganini koʻradi: kunlik ball, mashqqa rioya va qaysi soʻzlar qiyin kechayotgani.",
    cta: "Vrach paneli",
  },
] as const;

const STEPS = [
  { icon: Ear, title: "Tinglaydi", text: "Ilova soʻz yoki iborani sekin, aniq oʻzbek tilida aytib beradi." },
  { icon: Mic, title: "Aytadi", text: "Bemor mikrofon tugmasini bosib, soʻzni oʻzi aytadi." },
  { icon: AudioLines, title: "Baholanadi", text: "AI aytilganni matnga oʻgiradi va maqsadli soʻz bilan solishtirib ball beradi." },
  { icon: ClipboardCheck, title: "Tasdiqlanadi", text: "Oila bahoni tasdiqlaydi, natija vrach paneliga tushadi." },
] as const;

function HeroPreview() {
  return (
    <Card className="relative mx-auto w-full max-w-sm p-6" aria-hidden>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>3 / 8 mashq</span>
        <Badge tone="primary">Rasmni ayting</Badge>
      </div>
      <div className="mt-6 grid place-items-center rounded-3xl bg-surface-2 py-10 text-8xl">💧</div>
      <div className="mt-5 text-center text-2xl font-bold">Bu nima?</div>
      <div className="mt-5 flex items-center justify-center gap-3">
        <span className={buttonClass("secondary", "lg")}>Tinglash</span>
        <span className="grid size-16 place-items-center rounded-full bg-accent text-white shadow-lg ring-8 ring-accent-soft">
          <Mic className="size-7" />
        </span>
      </div>
      <div className="mt-5 flex items-center justify-between rounded-2xl bg-good-soft px-4 py-3 text-good">
        <span className="font-semibold">«suv» — toʻgʻri</span>
        <span className="text-xl font-bold tabular-nums">100</span>
      </div>
    </Card>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col gap-20">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <Badge tone="primary">1-yoʻnalish · Sogʻliq va farovonlik</Badge>
          <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Insultdan keyin nutqni <span className="text-primary">uyda, har kuni</span> tiklash
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            NeuroAI — afaziyali bemor uchun oʻzbek tilidagi ovozli mashq hamrohi. Bemor gapiradi,
            AI tinglab baholaydi, oila tasdiqlaydi, vrach esa qabullar orasidagi natijani koʻradi.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/bemor" className={buttonClass("primary", "lg")}>
              Mashqni boshlash <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link href="/vrach" className={buttonClass("secondary", "lg")}>
              Vrach paneli
            </Link>
          </div>
        </div>
        <HeroPreview />
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Uch ishtirokchi, bitta tizim</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {ROLES.map(({ href, icon: Icon, title, text, cta }) => (
            <Card key={href} className="flex flex-col p-6">
              <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-4 text-xl font-bold">{title}</h3>
              <p className="mt-2 flex-1 text-muted">{text}</p>
              <Link href={href} className="mt-5 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                {cta} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Bitta mashq qanday oʻtadi</h2>
        <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <Card className="h-full p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-surface-2 font-bold text-primary tabular-nums">
                    {i + 1}
                  </span>
                  <Icon className="size-5 text-muted" aria-hidden />
                </div>
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-1.5 text-muted">{text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="size-6 text-primary" aria-hidden />
            <h2 className="text-xl font-bold">Tibbiy chegaralar</h2>
          </div>
          <ul className="mt-4 space-y-2 text-muted">
            <li>Tashxis qoʻymaydi va davolashni oʻzgartirmaydi.</li>
            <li>Mashqlar roʻyxatini logoped yoki vrach belgilaydi, ilova faqat bajartiradi va oʻlchaydi.</li>
            <li>AI bahosi yakuniy emas: oila uni tasdiqlaydi yoki tuzatadi.</li>
          </ul>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <TrendingUp className="size-6 text-primary" aria-hidden />
            <h2 className="text-xl font-bold">Nima oʻlchanadi</h2>
          </div>
          <ul className="mt-4 space-y-2 text-muted">
            <li>Har bir urinish uchun 0–100 ball: aytilgan soʻz maqsadga qanchalik yaqin.</li>
            <li>Rioya: haftada necha kun mashq qilingani.</li>
            <li>Qaysi soʻz va iboralar qiyin kechayotgani.</li>
          </ul>
        </Card>
      </section>
    </div>
  );
}
