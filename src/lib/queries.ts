import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { attempts, exercises, patients, type Verdict } from "@/db/schema";

/** Uzbekistan is UTC+5 all year (no daylight saving), so a fixed offset is exact. */
const LOCAL_DAY = sql<string>`to_char((${attempts.createdAt} at time zone 'UTC') + interval '5 hours', 'YYYY-MM-DD')`;

export function tashkentDayKey(date: Date): string {
  return new Date(date.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

/** Whole days from a YYYY-MM-DD date until now. Call only in request-time code. */
export function daysSince(isoDate: string): number {
  return Math.floor((Date.now() - new Date(isoDate).getTime()) / 86_400_000);
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

export async function getPatient(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(patients).where(eq(patients.id, id));
  return row ?? null;
}

export type AttemptRow = {
  id: string;
  exerciseId: string;
  target: string;
  emoji: string;
  transcript: string | null;
  score: number | null;
  aiVerdict: Verdict | null;
  familyVerdict: Verdict | null;
  sttProvider: string | null;
  isSample: boolean;
  createdAt: Date;
};

export async function getRecentAttempts(patientId: string, limit = 20): Promise<AttemptRow[]> {
  const db = await getDb();
  return db
    .select({
      id: attempts.id,
      exerciseId: attempts.exerciseId,
      target: exercises.target,
      emoji: exercises.emoji,
      transcript: attempts.transcript,
      score: attempts.score,
      aiVerdict: attempts.aiVerdict,
      familyVerdict: attempts.familyVerdict,
      sttProvider: attempts.sttProvider,
      isSample: attempts.isSample,
      createdAt: attempts.createdAt,
    })
    .from(attempts)
    .innerJoin(exercises, eq(exercises.id, attempts.exerciseId))
    .where(eq(attempts.patientId, patientId))
    .orderBy(desc(attempts.createdAt))
    .limit(limit);
}

export async function getTodayAttempts(patientId: string): Promise<AttemptRow[]> {
  const today = tashkentDayKey(new Date());
  const rows = await getRecentAttempts(patientId, 100);
  return rows.filter((r) => tashkentDayKey(r.createdAt) === today);
}

export type DailyPoint = { day: string; avgScore: number | null; count: number };

/** One point per calendar day (Tashkent time) for the last `days` days, gaps included. */
export async function getDailyProgress(patientId: string, days = 14): Promise<DailyPoint[]> {
  const db = await getDb();
  const rows = await db
    .select({
      day: LOCAL_DAY,
      avgScore: sql<number | null>`round(avg(${attempts.score}))::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(attempts)
    .where(and(eq(attempts.patientId, patientId), gte(attempts.createdAt, daysAgo(days))))
    .groupBy(LOCAL_DAY);

  const byDay = new Map(rows.map((r) => [r.day, r]));
  const points: DailyPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = tashkentDayKey(daysAgo(i));
    const row = byDay.get(day);
    points.push({ day, avgScore: row?.avgScore ?? null, count: row?.count ?? 0 });
  }
  return points;
}

export type ExerciseStat = {
  id: string;
  target: string;
  emoji: string;
  kind: string;
  attempts: number;
  avgScore: number | null;
  /** ISO timestamp string: raw SQL aggregates are not mapped to Date by the driver. */
  lastAt: string | null;
};

export async function getExerciseStats(patientId: string): Promise<ExerciseStat[]> {
  const db = await getDb();
  return db
    .select({
      id: exercises.id,
      target: exercises.target,
      emoji: exercises.emoji,
      kind: exercises.kind,
      attempts: sql<number>`count(${attempts.id})::int`,
      avgScore: sql<number | null>`round(avg(${attempts.score}))::int`,
      lastAt: sql<string | null>`max(${attempts.createdAt})::text`,
    })
    .from(exercises)
    .leftJoin(
      attempts,
      and(eq(attempts.exerciseId, exercises.id), eq(attempts.patientId, patientId)),
    )
    .groupBy(exercises.id)
    .orderBy(exercises.sortOrder);
}

export async function hasSampleData(patientId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(and(eq(attempts.patientId, patientId), eq(attempts.isSample, true)))
    .limit(1);
  return Boolean(row);
}
