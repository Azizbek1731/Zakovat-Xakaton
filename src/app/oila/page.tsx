import { ArrowRight, CalendarCheck, ClipboardCheck, Hand, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AttemptReview } from "@/components/family/attempt-review";
import { buttonClass, Card, PageHeader, Stat } from "@/components/ui";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { getPatient, getTodayAttempts } from "@/lib/queries";

export const metadata: Metadata = { title: "Oila" };

const TIPS = [
  "Sekin, qisqa va oddiy jumlalarda gapiring.",
  "«Ha» yoki «yoʻq» bilan javob beriladigan savollar bering.",
  "Javob uchun vaqt bering: gapini boʻlmang va uning oʻrniga aytib qoʻymang.",
  "Imo-ishora, rasm va yozuvdan foydalaning, muloqot kartalarini yonida tuting.",
  "Gaplashayotganda televizor va boshqa shovqinni oʻchiring.",
  "Toʻgʻri aytilgan har bir soʻzni maqtang: kayfiyat tiklanishga taʼsir qiladi.",
];

async function TodaySummary() {
  await connection();
  const [patient, attempts] = await Promise.all([
    getPatient(DEMO_PATIENT_ID),
    getTodayAttempts(DEMO_PATIENT_ID),
  ]);
  const scored = attempts.filter((a) => a.score !== null);
  const avg = scored.length
    ? Math.round(scored.reduce((sum, a) => sum + (a.score ?? 0), 0) / scored.length)
    : null;
  const correct = attempts.filter((a) => (a.familyVerdict ?? a.aiVerdict) === "correct").length;
  const unreviewed = attempts.filter((a) => !a.familyVerdict).length;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-lg text-muted">
        {patient?.fullName} · {patient?.caregiverRelation}: {patient?.caregiverName}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bugungi urinishlar" value={attempts.length} icon={<CalendarCheck className="size-5" aria-hidden />} />
        <Stat label="Toʻgʻri aytilgan" value={correct} icon={<Hand className="size-5" aria-hidden />} />
        <Stat label="Oʻrtacha ball" value={avg ?? "—"} icon={<TrendingUp className="size-5" aria-hidden />} />
        <Stat
          label="Tasdiqlash kutilmoqda"
          value={unreviewed}
          hint={unreviewed ? "Pastda belgilang" : "Hammasi koʻrib chiqilgan"}
          icon={<ClipboardCheck className="size-5" aria-hidden />}
        />
      </div>

      <Card className="p-6">
        <h2 className="text-xl font-bold">Bugungi mashqlar</h2>
        <p className="mt-1 text-muted">
          AI bahosiga qoʻshilsangiz yoki uni tuzatsangiz, vrach aniqroq natijani koʻradi.
        </p>
        {attempts.length ? (
          <div className="mt-2">
            <AttemptReview attempts={attempts} />
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-4 rounded-3xl bg-surface-2 p-8 text-center">
            <p className="text-lg">Bugun hali mashq qilinmagan.</p>
            <Link href="/bemor" className={buttonClass("primary", "lg")}>
              Mashqni boshlash <ArrowRight className="size-5" aria-hidden />
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-3xl bg-surface-2" />
      ))}
    </div>
  );
}

export default function FamilyPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Oila"
        title="Bugun qanday oʻtdi"
        description="Mashqlar natijasi, AI bahosini tasdiqlash va bemor bilan muloqot boʻyicha maslahatlar."
      />
      <Suspense fallback={<SummarySkeleton />}>
        <TodaySummary />
      </Suspense>
      <Card className="p-6">
        <h2 className="text-xl font-bold">Bemor bilan qanday gaplashish kerak</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {TIPS.map((tip, i) => (
            <li key={tip} className="flex gap-3 rounded-2xl bg-surface-2 p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary tabular-nums">
                {i + 1}
              </span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
