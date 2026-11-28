import type { Verdict } from "@/db/schema";

/**
 * Uzbek Latin text normalisation for comparing what the patient said with the
 * target word. Folds the many apostrophe variants used for oʻ / gʻ / ʼ,
 * lower-cases, and drops punctuation.
 */
export function normalizeUz(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ʻʼ‘’`´']/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}

/**
 * Score 0–100 for how close the transcript is to the target.
 * The patient may add filler words ("ha, suv... suv"), so the target is compared
 * against every window of the transcript with the same number of words, and the
 * best window wins.
 */
export function scoreAttempt(transcript: string, target: string): number {
  const said = normalizeUz(transcript).split(" ").filter(Boolean);
  const want = normalizeUz(target).split(" ").filter(Boolean);
  if (said.length === 0 || want.length === 0) return 0;

  const targetText = want.join(" ");
  let best = 0;
  for (let size = Math.max(1, want.length - 1); size <= want.length + 1; size++) {
    for (let start = 0; start + size <= said.length; start++) {
      best = Math.max(best, similarity(said.slice(start, start + size).join(" "), targetText));
    }
  }
  if (said.length < want.length - 1) {
    best = Math.max(best, similarity(said.join(" "), targetText));
  }
  // For phrases, also give credit per word: "men suv" for "Men suv ichaman"
  // is two of three words, which should count as partial rather than missed.
  if (want.length > 1) {
    const coverage =
      want.reduce((sum, w) => sum + Math.max(...said.map((s) => similarity(s, w))), 0) /
      want.length;
    best = Math.max(best, coverage);
  }
  return Math.round(best * 100);
}

export function verdictFromScore(score: number): Verdict {
  if (score >= 85) return "correct";
  if (score >= 50) return "partial";
  return "missed";
}
