import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { DEMO_PATIENT_ID, EXERCISES } from "@/db/seed";
import { VERDICT_SCORE } from "@/lib/verdict";

const ManualAttempt = z.object({
  exerciseId: z.string().refine((id) => EXERCISES.some((e) => e.id === id)),
  verdict: z.enum(["correct", "partial", "missed"]),
});

/** An attempt rated by the family member, used when speech recognition is unavailable. */
export async function POST(request: Request) {
  const parsed = ManualAttempt.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });
  }
  const { exerciseId, verdict } = parsed.data;
  const db = await getDb();
  const [row] = await db
    .insert(attempts)
    .values({
      patientId: DEMO_PATIENT_ID,
      exerciseId,
      score: VERDICT_SCORE[verdict],
      familyVerdict: verdict,
      sttProvider: "manual",
    })
    .returning({ id: attempts.id });
  return Response.json({ attemptId: row.id });
}
