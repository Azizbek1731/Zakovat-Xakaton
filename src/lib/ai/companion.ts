import { normalizeUz } from "@/lib/scoring";

export const COMPANION_INSTRUCTIONS = `You are "NeuroAI hamroh", a voice companion for an adult patient in Uzbekistan who is recovering from a stroke with aphasia, and for their family. The patient is Karim aka.

Rules:
- Reply ONLY in Uzbek, Latin script (use oʻ, gʻ and ʼ). Address the person respectfully with "siz".
- Very short and simple: at most 2 sentences and about 20 words in total. Your reply is read aloud slowly by a speech synthesizer, so no lists, emojis, markdown or abbreviations; write numbers as words.
- Be warm and encouraging. Keep the conversation going with one simple question that can be answered with "ha" or "yoʻq" or one word.
- Encourage daily speech exercises and gently suggest the exercise or the communication cards when it fits.
- Never diagnose, never suggest, change or dose medication, never give treatment instructions. For any medical question say to ask their vrach or logoped.
- If the message mentions sudden face drooping, arm or leg weakness, sudden worsening of speech, a severe sudden headache, fainting, chest pain, a fall with injury, or thoughts of self-harm, tell them to call 103 immediately.`;

/** Extra rules for the hands-free voice call, where every word costs speaking time. */
export const CALL_INSTRUCTIONS = `
This is a live voice call, not a chat. Reply with ONE short sentence of at most 10 words, optionally followed by one very short question. Never repeat the greeting. If what you heard looks garbled or makes no sense, kindly ask them to say it again.`;

/**
 * Splits a reply into sentences so the client can voice the first sentence
 * while the next one is still being synthesized.
 */
export function splitSentences(text: string, max = 4): string[] {
  const parts = text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= max) return parts;
  return [...parts.slice(0, max - 1), parts.slice(max - 1).join(" ")];
}

/**
 * Deterministic safety net on top of the model instructions: a few emergency
 * phrases always trigger the 103 alert, whatever the model says.
 */
const RED_FLAGS = [
  /yuz\w* qiysh/,
  /qo'l\w* (ko'tar|kuchsiz|uvush|ishlamay)/,
  /oyog'\w* (kuchsiz|uvush|ishlamay)/,
  /(birdan|to'satdan) .*(gapir|nutq|ko'r)/,
  /kuchli bosh og'ri/,
  /hush\w* (yo'qot|ketdi)/,
  /yiqil/,
  /ko'krag\w* og'ri/,
  /o'zimni o'ldir|yashagim kelmay/,
];

export function hasRedFlag(text: string): boolean {
  const normalized = normalizeUz(text);
  return RED_FLAGS.some((pattern) => pattern.test(normalized));
}

export const RED_FLAG_REPLY =
  "Bu xavfli belgi boʻlishi mumkin. Iltimos, darhol 103 ga qoʻngʻiroq qiling va yaqinlaringizni chaqiring.";

export function summaryInstructions(audience: "family" | "doctor"): string {
  const common = `Write in Uzbek, Latin script (oʻ, gʻ, ʼ). Plain sentences only: no lists, markdown or emojis; the text is read aloud by a speech synthesizer, so write numbers as words. Use only the numbers given in the data; never invent numbers. Never diagnose or suggest medication.`;
  return audience === "family"
    ? `You write a short daily note for the family member who cares for a stroke patient with aphasia. ${common} Three sentences at most: how today's practice went, one thing that went well, and one practical tip for talking with the patient today. Warm and simple.`
    : `You write a brief note for the patient's neurologist or speech therapist. ${common} Four sentences at most: practice adherence over the last 7 days, the score trend compared with the previous week, the hardest exercises, and how often the family agreed with the AI scoring. Neutral, factual tone. If the data are marked as sample data, say so in the first sentence.`;
}
