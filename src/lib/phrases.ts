import { EXERCISES } from "@/db/seed";
import { FACE_CUES, FACE_EXERCISES } from "@/lib/face/exercises";

export type CommCard = { id: string; emoji: string; text: string };

/** Cards the patient taps so the app says the need aloud for the family. */
export const COMM_CARDS: CommCard[] = [
  { id: "suv", emoji: "💧", text: "Suv ichmoqchiman" },
  { id: "ovqat", emoji: "🍲", text: "Qornim och" },
  { id: "hojat", emoji: "🚻", text: "Hojatxonaga bormoqchiman" },
  { id: "ogriq", emoji: "🤕", text: "Ogʻriyapti" },
  { id: "sovuq", emoji: "🥶", text: "Sovqotyapman" },
  { id: "issiq", emoji: "🥵", text: "Issiq boʻlyapti" },
  { id: "dam", emoji: "🛏️", text: "Dam olmoqchiman" },
  { id: "dori", emoji: "💊", text: "Dori ichish vaqti boʻldi" },
  { id: "qongiroq", emoji: "📞", text: "Farzandimga qoʻngʻiroq qiling" },
  { id: "ha", emoji: "✅", text: "Ha" },
  { id: "yoq", emoji: "❌", text: "Yoʻq" },
  { id: "rahmat", emoji: "🙏", text: "Rahmat" },
];

export const FEEDBACK = {
  greeting: "Assalomu alaykum, Karim aka! Bugun oʻzingizni qanday his qilyapsiz?",
  askNaming: "Rasmga qarang. Bu nima? Ayting.",
  askRepeat: "Diqqat bilan tinglang va takrorlang.",
  correct: "Barakalla! Juda yaxshi.",
  partial: "Yaxshi, yana bir bor urinib koʻramiz.",
  missed: "Hechqisi yoʻq. Keling, birga aytamiz.",
} as const;

/**
 * The TTS endpoint only speaks phrases listed here, never arbitrary text,
 * so the public demo cannot be used as a free speech API on our key.
 */
export function resolvePhrase(id: string): string | null {
  const [kind, key] = id.split(":", 2);
  if (!key) return null;
  if (kind === "ex") return EXERCISES.find((e) => e.id === key)?.target ?? null;
  if (kind === "card") return COMM_CARDS.find((c) => c.id === key)?.text ?? null;
  if (kind === "fb") return FEEDBACK[key as keyof typeof FEEDBACK] ?? null;
  if (kind === "face") return FACE_EXERCISES.find((e) => e.id === key)?.instruction ?? null;
  if (kind === "fc") return FACE_CUES[key as keyof typeof FACE_CUES] ?? null;
  return null;
}
