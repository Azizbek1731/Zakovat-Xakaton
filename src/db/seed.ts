import { eq } from "drizzle-orm";
import type { Db } from "./index";
import { attempts, exercises, patients, type Exercise, type Verdict } from "./schema";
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
      const base = 42 + progress * 34 - exercise.difficulty * 4;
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
}
