import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { faceSessions, reports } from "@/db/schema";
import { tashkentDayKey } from "@/lib/queries";
import { FACE_EXERCISES, SESSIONS_PER_DAY } from "./exercises";

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

export async function getFaceSessions(patientId: string, days = 14) {
  const db = await getDb();
  return db
    .select()
    .from(faceSessions)
    .where(and(eq(faceSessions.patientId, patientId), gte(faceSessions.createdAt, daysAgo(days))))
    .orderBy(desc(faceSessions.createdAt));
}

export async function getReports(patientId: string, limit = 20) {
  const db = await getDb();
  return db
    .select()
    .from(reports)
    .where(eq(reports.patientId, patientId))
    .orderBy(desc(reports.createdAt))
    .limit(limit);
}

const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/**
 * Facial-exercise picture for the patient page, the doctor panel and the
 * report: today's slots, adherence, symmetry trend and per-exercise averages.
 */
export async function getFaceOverview(patientId: string) {
  const sessions = await getFaceSessions(patientId, 14);
  const todayKey = tashkentDayKey(new Date());
  const today = sessions.filter((s) => tashkentDayKey(s.createdAt) === todayKey);

  const days: { day: string; value: number | null; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const day = tashkentDayKey(daysAgo(i));
    const onDay = sessions.filter((s) => tashkentDayKey(s.createdAt) === day);
    days.push({
      day,
      value: mean(onDay.map((s) => s.symmetry).filter((v): v is number => v !== null)),
      count: onDay.length,
    });
  }

  const last7 = days.slice(-7);
  const prev7 = days.slice(0, 7);
  const weekSessions = last7.reduce((sum, d) => sum + d.count, 0);
  const symmetry7 = mean(last7.map((d) => d.value).filter((v): v is number => v !== null));
  const symmetryPrev7 = mean(prev7.map((d) => d.value).filter((v): v is number => v !== null));

  const weekStart = last7[0].day;
  const week = sessions.filter((s) => tashkentDayKey(s.createdAt) >= weekStart);
  const perExercise = FACE_EXERCISES.map((ex) => {
    const rows = week.flatMap((s) => s.results.filter((r) => r.exerciseId === ex.id));
    return {
      id: ex.id,
      title: ex.title,
      emoji: ex.emoji,
      score: mean(rows.map((r) => r.score)),
      symmetry: mean(rows.map((r) => r.symmetry).filter((v): v is number => v !== null)),
      left: mean(rows.map((r) => r.left).filter((v): v is number => v !== null)),
      right: mean(rows.map((r) => r.right).filter((v): v is number => v !== null)),
    };
  });

  return {
    sessions,
    today,
    doneSlots: new Set(today.map((s) => s.slot)),
    days,
    weekSessions,
    weekTarget: 7 * SESSIONS_PER_DAY,
    symmetry7,
    symmetryPrev7,
    latest: sessions[0] ?? null,
    perExercise,
    hasSample: sessions.some((s) => s.isSample),
  };
}

export type FaceOverview = Awaited<ReturnType<typeof getFaceOverview>>;
