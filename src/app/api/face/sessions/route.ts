import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { faceSessions, reports } from "@/db/schema";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import { signText } from "@/lib/ai/sign";
import { FACE_EXERCISES, faceSlotFor } from "@/lib/face/exercises";
import { getFaceOverview } from "@/lib/face/queries";
import {
  FACE_REPORT_INSTRUCTIONS,
  reportTitle,
  ruleBasedDoctorReport,
  ruleBasedPatientFeedback,
} from "@/lib/face/report";
import { summarize } from "@/lib/face/scoring";
import { getPatient } from "@/lib/queries";
import { sendTelegram } from "@/lib/notify/telegram";

const pct = z.number().int().min(0).max(100);

const Session = z.object({
  durationSec: z.number().int().min(10).max(3600),
  easyMode: z.boolean(),
  results: z
    .array(
      z.object({
        exerciseId: z.string().refine((id) => FACE_EXERCISES.some((e) => e.id === id)),
        repsDone: z.number().int().min(0).max(20),
        repsTarget: z.number().int().min(1).max(20),
        peak: pct,
        left: pct.nullable(),
        right: pct.nullable(),
        symmetry: pct.nullable(),
        score: pct,
      }),
    )
    .min(1)
    .max(FACE_EXERCISES.length),
});

const AiTexts = z.object({ patient: z.string().min(1).max(400), doctor: z.string().min(1).max(1500) });

async function aiTexts(data: unknown) {
  if (!isOpenAIConfigured()) return null;
  try {
    const raw = await generateText({ instructions: FACE_REPORT_INSTRUCTIONS, input: JSON.stringify(data) });
    const json = raw.replace(/^```(?:json)?\s*|\s*```$/g, "");
    return AiTexts.parse(JSON.parse(json));
  } catch (error) {
    console.error("Face report AI failed, using template", error);
    return null;
  }
}

/**
 * Saves one facial-exercise session, writes the doctor report (GPT, or the
 * template when GPT is unavailable), files it in the doctor inbox, forwards it
 * to Telegram when configured, and returns spoken feedback for the patient.
 */
export async function POST(request: Request) {
  const parsed = Session.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Notoʻgʻri maʼlumot." }, { status: 400 });
  }
  const { durationSec, easyMode, results } = parsed.data;
  const { score, symmetry } = summarize(results);
  const now = new Date();
  const slot = faceSlotFor(now);

  const db = await getDb();
  const [session] = await db
    .insert(faceSessions)
    .values({ patientId: DEMO_PATIENT_ID, slot, durationSec, score, symmetry, easyMode, results })
    .returning();

  const [patient, overview] = await Promise.all([getPatient(DEMO_PATIENT_ID), getFaceOverview(DEMO_PATIENT_ID)]);
  const patientName = (patient?.fullName ?? "Bemor").replace(" (namuna bemor)", "");
  const input = {
    patientName,
    slot,
    durationSec,
    score,
    symmetry,
    results,
    sessionsToday: overview.today.length,
    createdAt: now,
    previousSymmetry: overview.symmetryPrev7,
  };

  const ai = await aiTexts({
    sample: false,
    patient: patientName,
    slot,
    minutes: Math.round(durationSec / 60),
    easyMode,
    overallScore: score,
    symmetryPercent: symmetry,
    previous7DaysSymmetryPercent: overview.symmetryPrev7,
    sessionsToday: overview.today.length,
    sessionsPerDayPrescribed: 2,
    exercises: results.map((r) => ({
      name: FACE_EXERCISES.find((e) => e.id === r.exerciseId)?.title,
      reps: `${r.repsDone}/${r.repsTarget}`,
      score: r.score,
      symmetryPercent: r.symmetry,
      patientLeftSide: r.left,
      patientRightSide: r.right,
    })),
  });

  const title = reportTitle({ slot, createdAt: now });
  const body = ai?.doctor ?? ruleBasedDoctorReport(input);
  const feedback = ai?.patient ?? ruleBasedPatientFeedback(score);

  const [report] = await db
    .insert(reports)
    .values({
      patientId: DEMO_PATIENT_ID,
      kind: "face_session",
      title,
      body,
      author: ai ? "ai" : "rules",
      faceSessionId: session.id,
    })
    .returning();

  const delivered = await sendTelegram(`🩺 ${title}\n\n${body}`);
  if (delivered) {
    await db.update(reports).set({ deliveredVia: "telegram" }).where(eq(reports.id, report.id));
  }

  return Response.json({
    sessionId: session.id,
    score,
    symmetry,
    sessionsToday: overview.today.length,
    feedback: { text: feedback, token: signText(feedback) },
    report: { title, body, author: report.author, deliveredVia: delivered ? "telegram" : "inbox" },
  });
}
