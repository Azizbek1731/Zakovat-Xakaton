import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { DEMO_PATIENT_ID, EXERCISES } from "@/db/seed";
import { scoreAttempt, verdictFromScore } from "@/lib/scoring";
import { getSttProvider, transcribe } from "@/lib/speech/stt";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // ~60 s of 16 kHz mono WAV

/**
 * Receives one exercise attempt as WAV, transcribes it, scores it against the
 * exercise target and stores the attempt for the family and doctor views.
 */
export async function POST(request: Request) {
  const provider = getSttProvider();
  if (!provider) {
    return Response.json(
      {
        code: "stt_not_configured",
        error: "Ovozni tanish sozlanmagan. .env.local fayliga GEMINI_API_KEY yoki AISHA_API_KEY kiriting.",
      },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const audio = form.get("audio");
  const exercise = EXERCISES.find((e) => e.id === form.get("exerciseId"));
  if (!(audio instanceof File) || !exercise) {
    return Response.json({ error: "Audio yoki mashq topilmadi." }, { status: 400 });
  }
  if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "Yozuv boʻsh yoki juda uzun." }, { status: 413 });
  }

  let transcript: string;
  try {
    transcript = await transcribe(await audio.arrayBuffer(), provider);
  } catch (error) {
    console.error("STT failed", error);
    return Response.json(
      { error: "Ovozni tanib boʻlmadi. Qayta urinib koʻring yoki natijani qoʻlda belgilang." },
      { status: 502 },
    );
  }

  const score = scoreAttempt(transcript, exercise.target);
  const verdict = verdictFromScore(score);
  const db = await getDb();
  const [row] = await db
    .insert(attempts)
    .values({
      patientId: DEMO_PATIENT_ID,
      exerciseId: exercise.id,
      transcript,
      score,
      aiVerdict: verdict,
      sttProvider: provider,
    })
    .returning({ id: attempts.id });

  return Response.json({ attemptId: row.id, transcript, score, verdict, provider });
}
