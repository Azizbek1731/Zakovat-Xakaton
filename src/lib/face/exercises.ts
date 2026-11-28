/**
 * Facial exercises for post-stroke facial weakness, measured with MediaPipe
 * face blendshapes (ARKit-style names). Blendshape "Left"/"Right" refer to the
 * patient's own anatomical side, not the side of the image.
 *
 * The list is a demo prescription; in real use a neurologist or therapist
 * chooses the exercises, repetitions and hold time.
 */
export type FaceExercise = {
  id: string;
  title: string;
  /** Spoken by the voice guide and shown in large print. */
  instruction: string;
  emoji: string;
  muscles: string;
  /** Blendshapes for the patient's left and right side (averaged per side). */
  left?: string[];
  right?: string[];
  /** Blendshapes for movements without a side (pucker, cheek puff). */
  both?: string[];
  /** Activation above the neutral face (0–1) that counts as a repetition. */
  threshold: number;
  reps: number;
  holdMs: number;
};

export const FACE_EXERCISES: FaceExercise[] = [
  {
    id: "brows",
    title: "Qoshlarni koʻtarish",
    instruction: "Qoshlaringizni yuqoriga koʻtaring va ushlab turing.",
    emoji: "🤨",
    muscles: "Peshona mushagi",
    left: ["browOuterUpLeft"],
    right: ["browOuterUpRight"],
    threshold: 0.3,
    reps: 3,
    holdMs: 2000,
  },
  {
    id: "eyes",
    title: "Koʻzlarni yumish",
    instruction: "Koʻzlaringizni ohista yuming. Signal eshitilganda oching.",
    emoji: "😌",
    muscles: "Koʻz atrofidagi aylana mushak",
    left: ["eyeBlinkLeft"],
    right: ["eyeBlinkRight"],
    threshold: 0.5,
    reps: 3,
    holdMs: 2000,
  },
  {
    id: "smile",
    title: "Lab yopiq tabassum",
    instruction: "Lablaringizni yopib, keng tabassum qiling.",
    emoji: "🙂",
    muscles: "Katta yonoq mushagi",
    left: ["mouthSmileLeft"],
    right: ["mouthSmileRight"],
    threshold: 0.4,
    reps: 3,
    holdMs: 2000,
  },
  {
    id: "teeth",
    title: "Tishlarni koʻrsatish",
    instruction: "Tishlaringizni koʻrsatib, keng jilmaying.",
    emoji: "😁",
    muscles: "Yuqori lab va yonoq mushaklari",
    left: ["mouthSmileLeft", "mouthUpperUpLeft"],
    right: ["mouthSmileRight", "mouthUpperUpRight"],
    threshold: 0.35,
    reps: 3,
    holdMs: 2000,
  },
  {
    id: "pucker",
    title: "Lablarni choʻchchaytirish",
    instruction: "Lablaringizni oldinga choʻzib, «u» deganday qiling.",
    emoji: "😗",
    muscles: "Ogʻiz atrofidagi aylana mushak",
    both: ["mouthPucker"],
    threshold: 0.45,
    reps: 3,
    holdMs: 2000,
  },
  // Cheek puffing was dropped: MediaPipe's cheekPuff blendshape stayed at 0 for a
  // real user in both test sessions, so the exercise could never be completed.
  {
    id: "nose",
    title: "Burunni jiyirish",
    instruction: "Burningizni jiyiring, xuddi yoqimsiz hid sezgandek.",
    emoji: "😖",
    muscles: "Burun mushaklari",
    left: ["noseSneerLeft"],
    right: ["noseSneerRight"],
    threshold: 0.25,
    reps: 3,
    holdMs: 2000,
  },
];

export const SESSIONS_PER_DAY = 2;

/** Easy mode lowers every threshold for patients with marked weakness. */
export const EASY_MODE_FACTOR = 0.6;

/** Voice-guide cues; pre-rendered like every other fixed phrase (scripts/pregen-tts.mts). */
export const FACE_CUES = {
  calibrate: "Kameraga toʻgʻri qarang va yuzingizni boʻshashtiring.",
  hold: "Ushlab turing.",
  relax: "Boʻshashtiring.",
  good: "Barakalla!",
  next: "Keyingi mashq.",
  done: "Yuz mashqlari tugadi. Natijalar vrachga yuborildi.",
} as const;

/** Sessions before 14:00 Tashkent time count as morning, the rest as evening. */
export function faceSlotFor(date: Date): "ertalab" | "kechqurun" {
  const hour = new Date(date.getTime() + 5 * 3600_000).getUTCHours();
  return hour < 14 ? "ertalab" : "kechqurun";
}
