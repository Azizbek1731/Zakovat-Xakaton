import { Activity, CalendarCheck, Info, ShieldCheck, User } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AiSummary } from "@/components/ai/ai-summary";
import { AttemptsTable } from "@/components/dashboard/attempts-table";
import { GradientStat, MiniBars, MiniWave } from "@/components/dashboard/gradient-stat";
import { ProgressAreaChart } from "@/components/dashboard/progress-area-chart";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { cn } from "@/lib/cn";
import { FaceSection } from "@/components/doctor/face-section";
import { getFaceOverview, getReports } from "@/lib/face/queries";
import { getPatientOverview } from "@/lib/overview";
import { daysSince } from "@/lib/queries";

export const metadata: Metadata = { title: "Vrach paneli" };

function scoreTone(score: number | null) {
  if (score === null) return "bg-surface-2";
  if (score >= 85) return "bg-good";
  if (score >= 50) return "bg-warn";
  return "bg-bad";
}

async function Dashboard() {
  await connection();
  const [o, face, inbox] = await Promise.all([
    getPatientOverview(DEMO_PATIENT_ID),
    getFaceOverview(DEMO_PATIENT_ID),
    getReports(DEMO_PATIENT_ID, 20),
  ]);
  if (!o.patient) return <p>Bemor topilmadi.</p>;
  const last7 = o.daily.slice(-7);

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-full bg-grad-brand text-white">
            <User className="size-7" aria-hidden />
          </span>
          <div>
            <div className="text-lg font-bold">{o.patient.fullName}</div>
            <div className="text-sm text-muted">
              {o.patient.age} yosh · {o.patient.region} · {o.patient.condition}
            </div>
            <div className="text-sm text-muted">
              Insultdan beri {daysSince(o.patient.strokeDate)} kun · Parvarish: {o.patient.caregiverName} ({o.patient.caregiverRelation})
            </div>
          </div>
        </div>
        {o.hasSample ? (
          <Badge tone="warn" className="self-start sm:self-center">
            <Info className="size-3.5" aria-hidden /> Namuna maʼlumotlar bilan
          </Badge>
        ) : null}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
        <GradientStat tone="pink" label="7 kunlik oʻrtacha ball" value={o.avg7 ?? "—"}
          caption={o.avgPrev7 !== null ? `oldingi hafta: ${o.avgPrev7}` : undefined}
          graphic={<MiniWave values={o.daily.map((p) => p.avgScore)} filled />} />
        <GradientStat tone="violet" label="Rioya" value={`${o.activeDays7}/7`} caption="kun mashq qilingan"
          graphic={<MiniBars values={last7.map((p) => p.count)} />} />
        <GradientStat tone="sky" label="Urinishlar (7 kun)" value={o.attempts7}
          graphic={<Activity className="size-10 opacity-80" aria-hidden />} />
        <GradientStat tone="amber" label="AI va oila mosligi" value={o.agreement === null ? "—" : `${o.agreement}%`}
          caption={`${o.reviewedCount} ta tasdiqlangan`}
          graphic={<ShieldCheck className="size-10 opacity-80" aria-hidden />} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader title="Dinamika, 14 kun" subtitle="Uzilishlar — mashq qilinmagan kunlar" />
          <div className="mt-4">
            <ProgressAreaChart points={o.daily} />
          </div>
        </Card>
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <CardHeader title="Eʼtibor talab qiladi" />
            {o.alerts.length ? (
              <ul className="mt-4 space-y-2.5">
                {o.alerts.map((a) => (
                  <li key={a} className="flex gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-lg bg-good-soft p-3 text-sm text-good">Hozircha ogohlantirish yoʻq.</p>
            )}
          </Card>
          <AiSummary audience="doctor" title="Vrach uchun AI xulosa" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5">
          <CardHeader title="Mashqlar boʻyicha" subtitle="Urinishlar va oʻrtacha ball" />
          <ul className="mt-4 divide-y divide-border text-sm">
            {o.exercises.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5">
                <span aria-hidden>{e.emoji}</span>
                <span className="flex-1 truncate">{e.target}</span>
                <span className="w-6 text-right text-muted tabular-nums">{e.attempts}</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                  <div className={cn("h-full rounded-full", scoreTone(e.avgScore))} style={{ width: `${e.avgScore ?? 0}%` }} />
                </div>
                <span className="w-7 text-right font-semibold tabular-nums">{e.avgScore ?? "—"}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5 xl:col-span-2">
          <CardHeader title="Urinishlar jurnali" subtitle="Har bir urinish: eshitilgan soʻz, ball, AI va oila bahosi" />
          <div className="mt-4">
            <AttemptsTable attempts={o.recent.slice(0, 100)} />
          </div>
        </Card>
      </div>

      <FaceSection face={face} reports={inbox} />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <div className="h-24 animate-pulse rounded-xl bg-surface-2" />
      <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-2" />)}
      </div>
      <div className="h-80 animate-pulse rounded-xl bg-surface-2" />
    </div>
  );
}

export default function DoctorPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Vrach paneli"
        description="Qabullar orasida bemor qanchalik mashq qilgani, dinamika va qaysi soʻzlar qiyin kechayotgani."
        actions={<span className="inline-flex items-center gap-1.5 text-sm text-muted"><CalendarCheck className="size-4" aria-hidden /> Oxirgi 14 kun</span>}
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
