import type { Verdict } from "@/db/schema";

/** Score stored for family-rated attempts, so they appear on the same 0–100 chart. */
export const VERDICT_SCORE: Record<Verdict, number> = {
  correct: 100,
  partial: 60,
  missed: 0,
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  correct: "Toʻgʻri",
  partial: "Qisman",
  missed: "Aytolmadi",
};
