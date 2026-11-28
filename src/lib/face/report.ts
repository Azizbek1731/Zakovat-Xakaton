import type { FaceExerciseResult, FaceSlot } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { FACE_EXERCISES, SESSIONS_PER_DAY } from "./exercises";
import { weakerSide } from "./scoring";

export type FaceReportInput = {
  patientName: string;
  slot: FaceSlot;
  durationSec: number;
  score: number;
  symmetry: number | null;
  results: FaceExerciseResult[];
  sessionsToday: number;
  createdAt: Date;
  /** Average symmetry over the previous 7 days, for the trend sentence. */
  previousSymmetry: number | null;
};

const title = (id: string) => FACE_EXERCISES.find((e) => e.id === id)?.title ?? id;

export function reportTitle(input: Pick<FaceReportInput, "slot" | "createdAt">) {
  const slot = input.slot === "ertalab" ? "ertalabki" : "kechki";
  return `Yuz mashqlari · ${slot} seans · ${formatDateTime(input.createdAt)}`;
}

/** Template report: always available, also the fallback when GPT is not configured. */
export function ruleBasedDoctorReport(i: FaceReportInput): string {
  const sorted = [...i.results].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const hardest = sorted.at(-1);
  const incomplete = i.results.filter((r) => r.repsDone < r.repsTarget);
  const side = weakerSide(i.results);
  const minutes = Math.max(1, Math.round(i.durationSec / 60));

  const lines = [
    `${i.patientName} ${i.slot === "ertalab" ? "ertalabki" : "kechki"} yuz mashqlarini bajardi: ${i.results.length} ta mashq, ${minutes} daqiqa.`,
    `Umumiy ball ${i.score}/100${i.symmetry !== null ? `, oʻrtacha simmetriya ${i.symmetry}%` : ""}${
      i.symmetry !== null && i.previousSymmetry !== null ? ` (oldingi 7 kunda ${i.previousSymmetry}%)` : ""
    }.`,
  ];
  if (best && hardest && best !== hardest) {
    lines.push(
      `Eng yaxshi: ${title(best.exerciseId)} (${best.score}). Eng qiyin: ${title(hardest.exerciseId)} (${hardest.score}${
        hardest.symmetry !== null ? `, simmetriya ${hardest.symmetry}%` : ""
      }).`,
    );
  }
  if (side) lines.push(`Harakat bemorning ${side} tomonida sezilarli kuchsizroq.`);
  if (incomplete.length) {
    lines.push(
      `Toʻliq bajarilmagan: ${incomplete.map((r) => `${title(r.exerciseId)} (${r.repsDone}/${r.repsTarget})`).join(", ")}.`,
    );
  }
  lines.push(`Bugun ${i.sessionsToday}/${SESSIONS_PER_DAY} seans bajarildi.`);
  return lines.join(" ");
}

export function ruleBasedPatientFeedback(score: number): string {
  if (score >= 75) return "Barakalla! Yuz mashqlari juda yaxshi bajarildi.";
  if (score >= 50) return "Yaxshi ish! Har kuni davom etsak, natija yanada yaxshilanadi.";
  return "Hechqisi yoʻq, har kungi mashq yordam beradi. Keyingi safar yana urinamiz.";
}

export const FACE_REPORT_INSTRUCTIONS = `You write two short texts in Uzbek (Latin script: oʻ, gʻ, ʼ) about one facial-exercise session of a stroke patient with facial weakness. The data is JSON measured by an on-device face tracker. Use only numbers present in the data; never invent numbers. Never diagnose or suggest medication. No markdown, lists or emojis. Write every word in Uzbek: say "ball" (never "score"), write symmetry and side values as percentages with "%", and translate data field names instead of copying them.

Return ONLY a JSON object: {"patient": string, "doctor": string}
- "patient": one or two warm, very simple sentences addressed to the patient with "siz", read aloud by a speech synthesizer. Praise effort; at most one number, written as words.
- "doctor": three to five factual sentences for the neurologist: completion, overall score and symmetry with the trend versus previous days, the strongest and the hardest exercise, which side of the patient's face moved less if the data shows it, and incomplete repetitions. If "sample" is true, say in the first sentence that this is sample data.`;
