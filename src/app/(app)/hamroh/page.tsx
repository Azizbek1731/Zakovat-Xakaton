import { AudioLines, Bot, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { CompanionChat } from "@/components/ai/companion-chat";
import { Card, CardHeader, IconChip, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "AI hamroh" };

const FLOW = [
  { icon: AudioLines, tone: "primary" as const, title: "Siz gapirasiz yoki yozasiz", text: "Mikrofon ovozingizni matnga oʻgiradi." },
  { icon: Sparkles, tone: "violet" as const, title: "GPT javob yozadi", text: "Qisqa, sodda oʻzbekcha jumlalar, 1–2 gap." },
  { icon: Bot, tone: "sky" as const, title: "Ovoz bilan oʻqiladi", text: "Gemini oʻzbekcha, sekin va aniq ovozda aytadi (lokal muqobil: Navoiy)." },
];

const RULES = [
  "Tashxis qoʻymaydi, dori va dozani maslahat bermaydi.",
  "Tibbiy savollarda vrach yoki logopedga yoʻnaltiradi.",
  "Insult belgilari, yiqilish yoki xavfli holatda 103 ga qoʻngʻiroq qilishni aytadi.",
  "Har bir javob qisqa: afaziyali bemor uchun tushunarli boʻlishi uchun.",
];

export default function CompanionPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="AI hamroh" description="24/7 sabrli suhbatdosh: bemor bilan oʻzbek tilida, qisqa va sekin gaplashadi." />
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[1fr_20rem]">
        <CompanionChat />
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <CardHeader title="Qanday ishlaydi" />
            <ol className="mt-4 space-y-4">
              {FLOW.map(({ icon: Icon, tone, title, text }) => (
                <li key={title} className="flex gap-3">
                  <IconChip tone={tone}><Icon className="size-4" aria-hidden /></IconChip>
                  <div>
                    <div className="text-sm font-semibold">{title}</div>
                    <div className="text-sm text-muted">{text}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-good" aria-hidden />
              <h2 className="font-semibold">Xavfsizlik qoidalari</h2>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {RULES.map((r) => <li key={r} className="flex gap-2"><span className="text-good">•</span>{r}</li>)}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
