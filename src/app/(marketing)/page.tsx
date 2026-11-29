import {
  ArrowRight,
  AudioLines,
  Bot,
  ChartNoAxesCombined,
  Check,
  ClipboardCheck,
  Ear,
  EyeOff,
  HeartHandshake,
  Languages,
  MessageSquareText,
  Mic,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Timer,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { buttonClass, IconChip } from "@/components/ui";

const TRUST = [
  { icon: Languages, label: "Oʻzbek tilida" },
  { icon: AudioLines, label: "Oʻzbekcha AI ovoz" },
  { icon: Stethoscope, label: "Vrach nazoratida" },
  { icon: UserCheck, label: "Roʻyxatdan oʻtishsiz demo" },
];

const PROBLEMS = [
  {
    icon: Timer,
    title: "Mashq yetarli emas",
    text: "Logoped bilan mashgʻulot haftada bir-ikki marta boʻladi. Nutqning tiklanishi esa har kungi takrorlashga bogʻliq.",
  },
  {
    icon: Users,
    title: "Oila tushunmaydi",
    text: "Bemor kerakli soʻzni topolmaydi, oila taxmin qilib charchaydi. Ikki tomon ham asabiylashadi.",
  },
  {
    icon: EyeOff,
    title: "Vrach koʻrmaydi",
    text: "Qabullar orasida uyda nima boʻlayotgani — mashq qilindimi, natija bormi — vrachga nomaʼlum.",
  },
];

const FEATURES = [
  { icon: Mic, tone: "primary" as const, title: "Ovozli mashqlar", text: "Rasmga qarab soʻzni aytish va iborani takrorlash. Katta tugmalar, sekin ovoz.", href: "/bemor" },
  { icon: Sparkles, tone: "violet" as const, title: "AI baholash", text: "Aytilgan soʻz matnga oʻgiriladi va maqsad bilan solishtirilib 0–100 ball beriladi.", href: "/bemor" },
  { icon: MessageSquareText, tone: "sky" as const, title: "Muloqot kartalari", text: "«Suv ichmoqchiman», «Ogʻriyapti»: bitta bosish bilan ehtiyoj ovoz chiqarib aytiladi.", href: "/kartalar" },
  { icon: Bot, tone: "amber" as const, title: "AI hamroh", text: "Telefondagidek qoʻlsiz qoʻngʻiroq: GPT qisqa javob yozadi, AI uni oʻzbekcha oʻqiydi. 24/7.", href: "/hamroh" },
  { icon: HeartHandshake, tone: "primary" as const, title: "Oila paneli", text: "Bugungi natijalar, AI bahosini tasdiqlash va muloqot boʻyicha maslahatlar.", href: "/oila" },
  { icon: ChartNoAxesCombined, tone: "violet" as const, title: "Vrach paneli", text: "Dinamika grafigi, rioya, qiyin soʻzlar va AI yozgan qisqa xulosa.", href: "/vrach" },
];

const STEPS = [
  { icon: Ear, title: "Tinglaydi", text: "Ilova soʻzni sekin va aniq oʻzbek tilida aytib beradi." },
  { icon: Mic, title: "Aytadi", text: "Bemor mikrofon tugmasini bosib, soʻzni oʻzi aytadi." },
  { icon: Sparkles, title: "Baholanadi", text: "AI aytilganni tanib, maqsadli soʻz bilan solishtiradi." },
  { icon: ClipboardCheck, title: "Tasdiqlanadi", text: "Oila bahoni tasdiqlaydi, natija vrach paneliga tushadi." },
];

const STACK = [
  { name: "Oʻzbekcha ovoz", text: "Gemini TTS (~3 s); toʻliq lokal muqobil — ochiq Navoiy TTS modeli." },
  { name: "OpenAI GPT", text: "Hamroh javoblari va kunlik xulosalar matni." },
  { name: "Nutqni tanish", text: "Gemini, OpenAI yoki Aisha: qaysi biri ulangan boʻlsa." },
  { name: "PostgreSQL", text: "Mashqlar, urinishlar va oila tasdiqlari." },
];

const SAFETY = [
  { icon: ShieldCheck, title: "Tashxis qoʻymaydi", text: "Dori va dozani maslahat bermaydi. Mashqlar roʻyxatini mutaxassis belgilaydi." },
  { icon: UserCheck, title: "Odam nazoratida", text: "AI bahosi yakuniy emas: oila uni tasdiqlaydi yoki tuzatadi, vrach koʻradi." },
  { icon: PhoneCall, title: "Xavfli belgida — 103", text: "Hamroh insult belgilari yoki yiqilish haqida eshitsa, darhol 103 ga qoʻngʻiroq qilishni aytadi." },
];

function HeroPreview() {
  return (
    <div className="relative" aria-hidden>
      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_40px_80px_-30px_rgb(91_75_216/0.45)]">
        <div className="flex items-center gap-1.5 border-b border-border bg-surface-2 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 h-5 flex-1 rounded-md bg-surface text-[10px] leading-5 text-muted">&nbsp;&nbsp;neuroai.uz/panel</span>
        </div>
        <div className="grid grid-cols-[3.25rem_1fr]">
          <div className="flex flex-col items-center gap-3 bg-grad-brand py-3">
            <BrandMark className="size-7 rounded-lg" />
            {[0, 1, 2, 3].map((i) => <span key={i} className="size-5 rounded-md bg-white/25" />)}
          </div>
          <div className="space-y-3 bg-bg p-3">
            <div className="grid grid-cols-4 gap-2">
              {["bg-grad-pink", "bg-grad-violet", "bg-grad-sky", "bg-grad-amber"].map((g, i) => (
                <div key={g} className={`${g} rounded-lg p-2 text-white`}>
                  <div className="text-[9px] font-semibold opacity-90">{["Rioya", "Ball", "Bugun", "Moslik"][i]}</div>
                  <div className="mt-2 text-right text-sm font-bold">{["5/7", "59", "8", "85%"][i]}</div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-[10px] font-semibold">Kunlik oʻrtacha ball</div>
              <svg viewBox="0 0 300 90" className="mt-2 h-24 w-full">
                <defs>
                  <linearGradient id="hero-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[20, 45, 70].map((y) => <line key={y} x1="0" x2="300" y1={y} y2={y} stroke="var(--chart-grid)" />)}
                <path d="M0,62 C30,60 45,66 70,58 S110,50 130,52 S170,40 190,42 S230,30 250,28 S285,24 300,22 L300,90 L0,90 Z" fill="url(#hero-area)" />
                <path d="M0,62 C30,60 45,66 70,58 S110,50 130,52 S170,40 190,42 S230,30 250,28 S285,24 300,22" fill="none" stroke="var(--chart-1)" strokeWidth="2" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -bottom-6 -left-2 w-56 rounded-xl border border-border bg-surface p-3 shadow-card sm:-left-8">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="text-xl">💧</span> Mashq · «Bu nima?»
        </div>
        <div className="mt-2 flex items-center justify-between rounded-lg bg-good-soft px-3 py-2 text-good">
          <span className="text-sm font-semibold">«suv» — toʻgʻri</span>
          <span className="font-bold tabular-nums">100</span>
        </div>
      </div>

      {/* On phones it would cover the text above, so it only floats from sm up. */}
      <div className="absolute -right-3 -top-20 hidden w-60 rounded-xl border border-border bg-surface p-3 shadow-card sm:block sm:-right-6">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full bg-grad-brand text-white"><Bot className="size-3.5" /></span>
          <span className="text-xs font-semibold">AI hamroh</span>
          <span className="ml-auto flex items-end gap-0.5">
            {[6, 10, 7, 12, 8].map((h, i) => <span key={i} className="w-0.5 rounded-full bg-primary" style={{ height: h }} />)}
          </span>
        </div>
        <p className="mt-2 text-sm leading-snug">Barakalla, Karim aka! Bugun yana bitta soʻzni mashq qilamizmi?</p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -left-40 -top-40 size-[34rem] rounded-full bg-[#e0457f]/15 blur-3xl" />
          <div className="absolute -right-40 top-10 size-[30rem] rounded-full bg-[#8a4fdc]/15 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:gap-16 sm:px-6 sm:pb-24 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-muted shadow-card">
              <span className="size-1.5 rounded-full bg-grad-brand" /> Zakovat Hackaton 2026 · Sogʻliq va farovonlik
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
              Insultdan keyin nutqni <span className="text-grad-brand">uyda, har kuni</span> tiklash
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              NeuroAI — afaziyali bemor uchun oʻzbek tilidagi AI reabilitatsiya hamrohi. Bemor gapiradi, AI tinglab
              baholaydi, oila tasdiqlaydi, vrach esa qabullar orasidagi natijani koʻradi.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/panel" className={buttonClass("primary", "lg")}>
                Demo’ni ochish <ArrowRight className="size-5" aria-hidden />
              </Link>
              <Link href="/bemor" className={buttonClass("secondary", "lg")}>
                <Mic className="size-5" aria-hidden /> Mashqni sinash
              </Link>
            </div>
            <ul className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-3 text-sm font-medium">
              {TRUST.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-2">
                  <Icon className="size-4 text-primary" aria-hidden /> {label}
                </li>
              ))}
            </ul>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section className="border-y border-border bg-bg">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
          {[
            ["11", "nutq mashqi"],
            ["12", "muloqot kartasi"],
            ["3", "rol: bemor, oila, vrach"],
            ["24/7", "AI hamroh"],
          ].map(([value, label]) => (
            <div key={label} className="text-center">
              <dt className="sr-only">{label}</dt>
              <dd className="text-4xl font-extrabold text-grad-brand">{value}</dd>
              <dd className="mt-1 text-sm text-muted">{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="muammo" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
        <SectionTitle eyebrow="Muammo" title="Tiklanish uyda boʻlishi kerak — lekin uyda bemor yolgʻiz qoladi" />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PROBLEMS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-7 shadow-card">
              <span className="grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
                <Icon className="size-6" aria-hidden />
              </span>
              <h3 className="mt-5 text-lg font-bold">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="yechim" className="scroll-mt-20 bg-bg py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="Yechim" title="Bemor, oila va vrach — bitta tizimda" />
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, tone, title, text, href }) => (
              <Link key={title} href={href} className="group rounded-2xl border border-border bg-surface p-7 shadow-card transition-transform hover:-translate-y-1">
                <IconChip tone={tone} className="size-12"><Icon className="size-5" aria-hidden /></IconChip>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{text}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Koʻrish <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="qanday" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
        <SectionTitle eyebrow="Qanday ishlaydi" title="Bitta mashq — toʻrt qadam" />
        <ol className="relative mt-14 grid gap-10 md:grid-cols-4">
          <span className="absolute left-0 right-0 top-6 hidden h-0.5 bg-grad-brand opacity-30 md:block" aria-hidden />
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative">
              <span className="relative grid size-12 place-items-center rounded-full bg-grad-brand text-lg font-bold text-white shadow-card">
                {i + 1}
              </span>
              <h3 className="mt-5 flex items-center gap-2 text-lg font-bold">
                <Icon className="size-5 text-primary" aria-hidden /> {title}
              </h3>
              <p className="mt-2 leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="texnologiya" className="scroll-mt-20 bg-bg py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <SectionTitle eyebrow="Texnologiya" title="Aniq oʻzbek ovozi — tez va lokal variantda" align="left" />
            <p className="mt-5 leading-relaxed text-muted">
              Ovozni Gemini TTS yaratadi: bitta gap ~3 soniyada, oʻzbekcha talaffuz aniq. Maʼlumot klinikadan chiqmasligi
              kerak boʻlsa, xuddi shu ishni ochiq Navoiy TTS modeli klinika serverida bajaradi. Hamroh javoblarini GPT yozadi,
              nutqni Gemini taniydi.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {STACK.map(({ name, text }) => (
                <li key={name} className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-center gap-2 font-semibold">
                    <Check className="size-4 text-good" aria-hidden /> {name}
                  </div>
                  <p className="mt-1 text-sm text-muted">{text}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
            <div className="text-sm font-semibold text-muted">Maʼlumot oqimi</div>
            <ol className="mt-5 space-y-3">
              {[
                ["Bemor ovozi", "Mikrofon → 16 kHz WAV", "primary"],
                ["Nutqni tanish", "Soʻz matnga oʻgiriladi", "violet"],
                ["Ball", "Maqsadli soʻz bilan solishtirish, 0–100", "sky"],
                ["Oila tasdigʻi", "AI bahosi tasdiqlanadi yoki tuzatiladi", "amber"],
                ["Vrach paneli", "Dinamika, rioya, AI xulosa", "primary"],
              ].map(([title, text, tone], i, all) => (
                <li key={title} className="relative flex gap-4">
                  <IconChip tone={tone as "primary"}>{i + 1}</IconChip>
                  {i < all.length - 1 ? <span className="absolute left-[1.1rem] top-10 h-3 w-px bg-border" aria-hidden /> : null}
                  <div>
                    <div className="font-semibold">{title}</div>
                    <div className="text-sm text-muted">{text}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionTitle eyebrow="Xavfsizlik" title="Vrachning oʻrnini bosmaydi — qoʻlini uzaytiradi" />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {SAFETY.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-7 shadow-card">
              <Icon className="size-7 text-good" aria-hidden />
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="px-4 pb-24 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-grad-brand px-8 py-14 text-center text-white sm:px-16">
          <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-white/10" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-white/10" aria-hidden />
          <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">Demo’ni hoziroq sinab koʻring</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-white/90">
            Roʻyxatdan oʻtish shart emas. Mashqni bajaring, AI hamroh bilan gaplashing va natijani vrach panelida koʻring.
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/panel" className={buttonClass("white", "lg")}>
              Boshqaruv paneli <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link href="/hamroh" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/50 px-6 font-semibold text-white hover:bg-white/10">
              <Bot className="size-5" aria-hidden /> AI hamroh
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionTitle({ eyebrow, title, align = "center" }: { eyebrow: string; title: string; align?: "center" | "left" }) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : ""}>
      <div className="text-sm font-bold uppercase tracking-widest text-primary">{eyebrow}</div>
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
    </div>
  );
}
