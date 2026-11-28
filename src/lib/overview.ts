import type { Verdict } from "@/db/schema";
import {
  getDailyProgress,
  getExerciseStats,
  getPatient,
  getRecentAttempts,
  hasSampleData,
  tashkentDayKey,
  type AttemptRow,
  type DailyPoint,
} from "@/lib/queries";

function weightedAverage(points: DailyPoint[]): number | null {
  const total = points.reduce((sum, p) => sum + p.count, 0);
  if (!total) return null;
  return Math.round(points.reduce((sum, p) => sum + (p.avgScore ?? 0) * p.count, 0) / total);
}

/** The verdict that counts: the family's when they reviewed it, else the AI's. */
export function finalVerdict(a: Pick<AttemptRow, "familyVerdict" | "aiVerdict">): Verdict | null {
  return a.familyVerdict ?? a.aiVerdict;
}

/**
 * Everything the dashboard, doctor panel and AI summaries show, computed once
 * from the database so all three agree on the numbers.
 */
export async function getPatientOverview(patientId: string) {
  const [patient, daily, exercises, recent, hasSample] = await Promise.all([
    getPatient(patientId),
    getDailyProgress(patientId, 14),
    getExerciseStats(patientId),
    getRecentAttempts(patientId, 400),
    hasSampleData(patientId),
  ]);

  const todayKey = tashkentDayKey(new Date());
  const today = recent.filter((a) => tashkentDayKey(a.createdAt) === todayKey);
  const todayScored = today.filter((a) => a.score !== null);
  const todayAverage = todayScored.length
    ? Math.round(todayScored.reduce((sum, a) => sum + (a.score ?? 0), 0) / todayScored.length)
    : null;

  const last7 = daily.slice(-7);
  const prev7 = daily.slice(0, 7);
  const avg7 = weightedAverage(last7);
  const avgPrev7 = weightedAverage(prev7);
  const activeDays7 = last7.filter((p) => p.count > 0).length;
  const attempts7 = last7.reduce((sum, p) => sum + p.count, 0);

  const weekStart = last7[0]?.day ?? todayKey;
  const week = recent.filter((a) => tashkentDayKey(a.createdAt) >= weekStart);
  const distribution: Record<Verdict, number> = { correct: 0, partial: 0, missed: 0 };
  for (const a of week) {
    const v = finalVerdict(a);
    if (v) distribution[v]++;
  }

  const reviewed = recent.filter((a) => a.aiVerdict && a.familyVerdict);
  const agreement = reviewed.length
    ? Math.round((reviewed.filter((a) => a.aiVerdict === a.familyVerdict).length / reviewed.length) * 100)
    : null;

  // Only the two hardest exercises, so the list stays a short to-do, not noise.
  const hardest = exercises
    .filter((e) => e.attempts >= 3 && e.avgScore !== null && e.avgScore < 50)
    .sort((a, b) => (a.avgScore ?? 0) - (b.avgScore ?? 0))
    .slice(0, 2);

  // Simple rule-based flags for the clinician; they inform, never diagnose.
  const alerts: string[] = [];
  if (daily.slice(-3).every((p) => p.count === 0)) alerts.push("Oxirgi 3 kunda mashq qilinmagan.");
  if (avg7 !== null && avgPrev7 !== null && avg7 < avgPrev7 - 10) {
    alerts.push(`Haftalik oʻrtacha ball ${avgPrev7} dan ${avg7} ga tushgan.`);
  }
  for (const e of hardest) {
    alerts.push(`«${e.target}» qiyin kechmoqda: ${e.attempts} urinish, oʻrtacha ${e.avgScore}.`);
  }
  if (agreement !== null && reviewed.length >= 5 && agreement < 70) {
    alerts.push(`AI va oila bahosi ${agreement}% hollarda mos: ovoz tanish sozlamasini tekshiring.`);
  }

  return {
    patient,
    hasSample,
    daily,
    exercises,
    recent,
    today,
    todayAverage,
    avg7,
    avgPrev7,
    activeDays7,
    attempts7,
    distribution,
    agreement,
    reviewedCount: reviewed.length,
    hardest,
    alerts,
  };
}

export type PatientOverview = Awaited<ReturnType<typeof getPatientOverview>>;
