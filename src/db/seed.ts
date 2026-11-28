import { and, eq } from "drizzle-orm";
import type { Db } from "./index";
import {
  attempts,
  exercises,
  faceSessions,
  patients,
  reports,
  type Exercise,
  type FaceExerciseResult,
  type FaceSlot,
  type Verdict,
} from "./schema";
import { FACE_EXERCISES } from "@/lib/face/exercises";
import { reportTitle, ruleBasedDoctorReport } from "@/lib/face/report";
import { summarize } from "@/lib/face/scoring";
import { verdictFromScore } from "@/lib/scoring";

export const DEMO_PATIENT_ID = "demo-patient";

const DEMO_PATIENT = {
  id: DEMO_PATIENT_ID,
  fullName: "Karim aka (namuna bemor)",
  age: 64,
  region: "Urganch shahri, Xorazm",
  strokeDate: "2026-09-14",
  condition: "Ishemik insultdan keyingi motor afaziya",
  caregiverName: "Dilnoza",
  caregiverRelation: "qizi",
};

export const EXERCISES: Exercise[] = [
  { id: "suv", kind: "naming", target: "suv", emoji: "💧", hint: "Chanqaganda ichamiz", difficulty: 1, sortOrder: 1 },
  { id: "non", kind: "naming", target: "non", emoji: "🍞", hint: "Dasturxonning boshida turadi", difficulty: 1, sortOrder: 2 },
  { id: "choy", kind: "naming", target: "choy", emoji: "🍵", hint: "Issiq ichimlik, piyolada", difficulty: 1, sortOrder: 3 },
  { id: "olma", kind: "naming", target: "olma", emoji: "🍎", hint: "Qizil yoki yashil meva", difficulty: 1, sortOrder: 4 },
  { id: "dori", kind: "naming", target: "dori", emoji: "💊", hint: "Shifokor yozib beradi", difficulty: 1, sortOrder: 5 },
  { id: "telefon", kind: "naming", target: "telefon", emoji: "📱", hint: "Qoʻngʻiroq qilamiz", difficulty: 2, sortOrder: 6 },
  { id: "kitob", kind: "naming", target: "kitob", emoji: "📖", hint: "Varaqlab oʻqiymiz", difficulty: 2, sortOrder: 7 },
  { id: "salom", kind: "repeat", target: "Assalomu alaykum", emoji: "👋", hint: "Salomlashamiz", difficulty: 2, sortOrder: 8 },
  { id: "rahmat", kind: "repeat", target: "Katta rahmat", emoji: "🙏", hint: "Minnatdorchilik bildiramiz", difficulty: 2, sortOrder: 9 },
  { id: "suv-ichaman", kind: "repeat", target: "Men suv ichaman", emoji: "🥛", hint: "Oddiy gap", difficulty: 3, sortOrder: 10 },
  { id: "havo", kind: "repeat", target: "Bugun havo yaxshi", emoji: "☀️", hint: "Ob-havo haqida", difficulty: 3, sortOrder: 11 },
];

/** Small deterministic PRNG so the sample history is identical on every machine. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic UUID-shaped id, so re-running the seed never duplicates rows. */
function sampleId(n: number) {
  const hex = n.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

const SAMPLE_DAYS = 12;

function buildSampleAttempts(now: Date) {
  const rand = mulberry32(2026);
  const rows: (typeof attempts.$inferInsert)[] = [];
  let n = 0;
  for (let day = SAMPLE_DAYS; day >= 1; day--) {
    // Two missed days, so adherence in the demo is realistic rather than perfect.
    if (day === 9 || day === 4) continue;
    const progress = (SAMPLE_DAYS - day) / SAMPLE_DAYS;
    const perDay = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < perDay; i++) {
      const exercise = EXERCISES[Math.floor(rand() * EXERCISES.length)];
      const base = 40 + progress * 46 - exercise.difficulty * 3;
      const score = Math.max(5, Math.min(100, Math.round(base + (rand() - 0.5) * 30)));
      const aiVerdict = verdictFromScore(score);
      // The family reviews most attempts and sometimes disagrees with the AI,
      // as they would with real speech recognition on impaired speech.
      const reviewRoll = rand();
      const familyVerdict: Verdict | null =
        reviewRoll < 0.55 ? aiVerdict : reviewRoll < 0.68 ? (aiVerdict === "missed" ? "partial" : "missed") : null;
      const createdAt = new Date(now);
      createdAt.setUTCDate(createdAt.getUTCDate() - day);
      createdAt.setUTCHours(4 + Math.floor(rand() * 10), Math.floor(rand() * 60), 0, 0);
      rows.push({
        id: sampleId(++n),
        patientId: DEMO_PATIENT_ID,
        exerciseId: exercise.id,
        transcript: null,
        score,
        aiVerdict,
        familyVerdict,
        sttProvider: "sample",
        isSample: true,
        createdAt,
      });
    }
  }
  return rows;
}

/** Twelve days of morning/evening facial sessions with slowly improving symmetry. */
function buildSampleFaceSessions(now: Date) {
  const rand = mulberry32(1986);
  const sessions: (typeof faceSessions.$inferInsert)[] = [];
  let n = 0;
  for (let day = SAMPLE_DAYS; day >= 1; day--) {
    if (day === 7) continue; // one missed day
    const progress = (SAMPLE_DAYS - day) / SAMPLE_DAYS;
    const slots: FaceSlot[] = day % 4 === 0 ? ["ertalab"] : ["ertalab", "kechqurun"];
    for (const slot of slots) {
      const results: FaceExerciseResult[] = FACE_EXERCISES.map((ex) => {
        const strong = 30 + progress * 22 + (rand() - 0.5) * 12;
        const symmetry = Math.min(98, Math.round(55 + progress * 24 + (rand() - 0.5) * 14));
        const sided = Boolean(ex.left);
        // The patient's left side is the weaker one in this sample.
        const right = sided ? Math.round(strong) : null;
        const left = sided ? Math.round(strong * (symmetry / 100)) : null;
        const repRoll = rand();
        const repsDone = repRoll < 0.1 + (1 - progress) * 0.15 ? 1 : repRoll < 0.3 + (1 - progress) * 0.3 ? 2 : 3;
        const peak = Math.round(Math.min(95, strong + rand() * 10));
        const sym = sided ? symmetry : null;
        const score = Math.round(
          100 * (0.5 * (repsDone / 3) + 0.3 * Math.min(1, peak / 100 / Math.min(1, ex.threshold * 1.6)) + 0.2 * (sym !== null ? sym / 100 : repsDone / 3)),
        );
        return { exerciseId: ex.id, repsDone, repsTarget: ex.reps, peak, left, right, symmetry: sym, score };
      });
      const { score, symmetry } = summarize(results);
      const createdAt = new Date(now);
      createdAt.setUTCDate(createdAt.getUTCDate() - day);
      createdAt.setUTCHours(slot === "ertalab" ? 3 + Math.floor(rand() * 3) : 12 + Math.floor(rand() * 4), Math.floor(rand() * 60), 0, 0);
      sessions.push({
        id: sampleId(10_000 + ++n),
        patientId: DEMO_PATIENT_ID,
        slot,
        durationSec: 220 + Math.floor(rand() * 100),
        score,
        symmetry,
        results,
        isSample: true,
        createdAt,
      });
    }
  }
  return sessions;
}

export async function seedIfEmpty(db: Db) {
  await db.insert(patients).values(DEMO_PATIENT).onConflictDoNothing();
  await db.insert(exercises).values(EXERCISES).onConflictDoNothing();

  const existing = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(eq(attempts.patientId, DEMO_PATIENT_ID))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(attempts).values(buildSampleAttempts(new Date())).onConflictDoNothing();
  }

  // Only sample sessions count here, so real sessions never block re-seeding the samples.
  const existingFace = await db
    .select({ id: faceSessions.id })
    .from(faceSessions)
    .where(and(eq(faceSessions.patientId, DEMO_PATIENT_ID), eq(faceSessions.isSample, true)))
    .limit(1);
  if (existingFace.length === 0) {
    const sessions = buildSampleFaceSessions(new Date());
    await db.insert(faceSessions).values(sessions).onConflictDoNothing();
    // Reports for the three most recent sample sessions, so the doctor inbox is not empty.
    const recent = sessions.slice(-3);
    await db
      .insert(reports)
      .values(
        recent.map((s, i) => {
          const sameDay = sessions.filter((x) => x.createdAt!.toDateString() === s.createdAt!.toDateString());
          return {
            id: sampleId(20_000 + i),
            patientId: DEMO_PATIENT_ID,
            kind: "face_session" as const,
            title: reportTitle({ slot: s.slot, createdAt: s.createdAt! }),
            body: `Namuna maʼlumot. ${ruleBasedDoctorReport({
              patientName: DEMO_PATIENT.fullName.replace(" (namuna bemor)", ""),
              slot: s.slot,
              durationSec: s.durationSec,
              score: s.score,
              symmetry: s.symmetry ?? null,
              results: s.results,
              sessionsToday: sameDay.indexOf(s) + 1,
              createdAt: s.createdAt!,
              previousSymmetry: null,
            })}`,
            author: "rules",
            faceSessionId: s.id,
            isSample: true,
            readAt: i < 2 ? s.createdAt : null,
            createdAt: s.createdAt,
          };
        }),
      )
      .onConflictDoNothing();
  }
}
