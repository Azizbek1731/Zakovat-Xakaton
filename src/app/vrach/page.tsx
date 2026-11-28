import { Activity, CalendarCheck, Info, ShieldCheck, TrendingUp, Users } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProgressChart } from "@/components/doctor/progress-chart";
import { Badge, Card, PageHeader, Stat, VerdictBadge } from "@/components/ui";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { cn } from "@/lib/cn";
import {
  daysSince,
  getDailyProgress,
  getExerciseStats,
  getPatient,
  getRecentAttempts,
  hasSampleData,
  type DailyPoint,
} from "@/lib/queries";

export const metadata: Metadata = { title: "Vrach paneli" };

const DATE = new Intl.DateTimeFormat("uz-UZ", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tashkent",
});

function weightedAverage(points: DailyPoint[]): number | null {
  const total = points.reduce((sum, p) => sum + p.count, 0);
  if (!total) return null;
  return Math.round(points.reduce((sum, p) => sum + (p.avgScore ?? 0) * p.count, 0) / total);
}

function scoreTone(score: number | null) {
  if (score === null) return "bg-surface-2";
  if (score >= 85) return "bg-good";
  if (score >= 50) return "bg-warn";
  return "bg-bad";
}

async function Dashboard() {
  await connection();
  const [patient, daily, exercises, recent, sample] = await Promise.all([
    getPatient(DEMO_PATIENT_ID),
    getDailyProgress(DEMO_PATIENT_ID, 14),
    getExerciseStats(DEMO_PATIENT_ID),
    getRecentAttempts(DEMO_PATIENT_ID, 200),
    hasSampleData(DEMO_PATIENT_ID),
  ]);
  if (!patient) return <p>Bemor topilmadi.</p>;

  const last7 = daily.slice(-7);
  const prev7 = daily.slice(0, 7);
  const avg7 = weightedAverage(last7);
  const avgPrev = weightedAverage(prev7);
  const activeDays = last7.filter((p) => p.count > 0).length;
  const reviewed = recent.filter((a) => a.aiVerdict && a.familyVerdict);
  const agreement = reviewed.length
    ? Math.round((reviewed.filter((a) => a.aiVerdict === a.familyVerdict).length / reviewed.length) * 100)
    : null;

  // Simple rule-based flags for the clinician; they inform, never diagnose.
  const alerts: string[] = [];
  const lastThree = daily.slice(-3);
  if (lastThree.every((p) => p.count === 0)) alerts.push("Oxirgi 3 kunda mashq qilinmagan.");
  if (avg7 !== null && avgPrev !== null && avg7 < avgPrev - 10) {
    alerts.push(`Haftalik oʻrtacha ball ${avgPrev} dan ${avg7} ga tushgan.`);
  }
  // Only the two hardest exercises, so the list stays a short to-do, not noise.
  exercises
    .filter((e) => e.attempts >= 3 && e.avgScore !== null && e.avgScore < 50)
    .sort((a, b) => (a.avgScore ?? 0) - (b.avgScore ?? 0))
    .slice(0, 2)
    .forEach((e) =>
      alerts.push(`«${e.target}» qiyin kechmoqda: ${e.attempts} urinish, oʻrtacha ${e.avgScore}.`),
    );
  if (agreement !== null && reviewed.length >= 5 && agreement < 70) {
    alerts.push(`AI va oila bahosi ${agreement}% hollarda mos: ovoz tanish sozlamasini tekshiring.`);
  }

  const strokeDays = daysSince(patient.strokeDate);

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
            <Users className="size-7" aria-hidden />
          </span>
          <div>
            <div className="text-xl font-bold">{patient.fullName}</div>
            <div className="text-muted">
              {patient.age} yosh · {patient.region} · {patient.condition}
            </div>
            <div className="text-sm text-muted">
              Insultdan beri {strokeDays} kun · Parvarish: {patient.caregiverName} ({patient.caregiverRelation})
            </div>
          </div>
        </div>
        {sample ? (
          <Badge tone="warn" className="self-start sm:self-center">
            <Info className="size-3.5" aria-hidden /> Namuna maʼlumotlar bilan
          </Badge>
        ) : null}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="7 kunlik oʻrtacha ball"
          value={avg7 ?? "—"}
          hint={avg7 !== null && avgPrev !== null ? `Oldingi hafta: ${avgPrev}` : undefined}
          icon={<TrendingUp className="size-5" aria-hidden />}
        />
        <Stat
          label="Rioya"
          value={`${activeDays} / 7`}
          hint="kun mashq qilingan"
          icon={<CalendarCheck className="size-5" aria-hidden />}
        />
        <Stat
          label="Urinishlar (7 kun)"
          value={last7.reduce((sum, p) => sum + p.count, 0)}
          icon={<Activity className="size-5" aria-hidden />}
        />
        <Stat
          label="AI va oila mosligi"
          value={agreement === null ? "—" : `${agreement}%`}
          hint={`${reviewed.length} ta tasdiqlangan urinish`}
          icon={<ShieldCheck className="size-5" aria-hidden />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="p-6">
          <h2 className="text-lg font-bold">Kunlik oʻrtacha ball, 14 kun</h2>
          <p className="text-sm text-muted">Uzilishlar — mashq qilinmagan kunlar.</p>
          <div className="mt-4">
            <ProgressChart points={daily} />
          </div>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-bold">Eʼtibor talab qiladi</h2>
          {alerts.length ? (
            <ul className="mt-4 space-y-3">
              {alerts.map((a) => (
                <li key={a} className="flex gap-3 rounded-2xl bg-warn-soft p-3 text-sm text-warn">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-2xl bg-good-soft p-3 text-sm text-good">Hozircha ogohlantirish yoʻq.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-bold">Mashqlar boʻyicha</h2>
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="pb-2 font-medium">Soʻz yoki ibora</th>
                <th className="pb-2 text-right font-medium">Urinish</th>
                <th className="pb-2 pl-4 font-medium">Oʻrtacha ball</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {exercises.map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5">
                    <span className="mr-2" aria-hidden>{e.emoji}</span>
                    {e.target}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{e.attempts}</td>
                  <td className="py-2.5 pl-4">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-surface-2">
                        <div className={cn("h-full rounded-full", scoreTone(e.avgScore))}
                          style={{ width: `${e.avgScore ?? 0}%` }} />
                      </div>
                      <span className="tabular-nums">{e.avgScore ?? "—"}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-bold">Oxirgi urinishlar</h2>
          <ul className="mt-2 divide-y divide-border text-sm">
            {recent.slice(0, 10).map((a) => {
              const verdict = a.familyVerdict ?? a.aiVerdict;
              return (
                <li key={a.id} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden>{a.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">«{a.target}»</div>
                    <div className="truncate text-muted">
                      {DATE.format(new Date(a.createdAt))}
                      {a.isSample ? " · namuna" : a.transcript ? ` · «${a.transcript}»` : ""}
                    </div>
                  </div>
                  {verdict ? <VerdictBadge verdict={verdict} /> : null}
                  <span className="w-8 text-right tabular-nums">{a.score ?? "—"}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <div className="h-28 animate-pulse rounded-3xl bg-surface-2" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-3xl bg-surface-2" />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-3xl bg-surface-2" />
    </div>
  );
}

export default function DoctorPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Vrach paneli"
        title="Uydagi reabilitatsiya natijalari"
        description="Qabullar orasida bemor qanchalik mashq qilgani va qaysi soʻzlar qiyin kechayotgani."
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
