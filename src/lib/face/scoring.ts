import type { FaceExerciseResult } from "@/db/schema";
import type { FaceExercise } from "./exercises";

export type Blendshapes = Record<string, number>;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function mean(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

/**
 * Activation of one blendshape relative to the patient's neutral face:
 * 0 at rest, 1 at the model's maximum. Removes faces that look "smiling" at rest.
 */
function relative(shapes: Blendshapes, baseline: Blendshapes, name: string) {
  const base = baseline[name] ?? 0;
  return clamp01(((shapes[name] ?? 0) - base) / Math.max(0.05, 1 - base));
}

export type FrameReading = {
  /** Overall activation used for repetitions: mean of both sides. */
  activation: number;
  left: number | null;
  right: number | null;
};

export function readFrame(ex: FaceExercise, shapes: Blendshapes, baseline: Blendshapes): FrameReading {
  if (ex.left && ex.right) {
    const left = mean(ex.left.map((n) => relative(shapes, baseline, n)));
    const right = mean(ex.right.map((n) => relative(shapes, baseline, n)));
    return { activation: (left + right) / 2, left, right };
  }
  return { activation: mean((ex.both ?? []).map((n) => relative(shapes, baseline, n))), left: null, right: null };
}

/**
 * Counts held repetitions: activation must stay above the threshold for the
 * hold time, then drop back to rest before the next repetition can start.
 */
export class RepCounter {
  reps = 0;
  phase: "rest" | "holding" | "release" = "rest";
  holdStart = 0;
  peak = 0;
  private leftSum = 0;
  private rightSum = 0;
  private sideFrames = 0;
  private symmetrySum = 0;
  private symmetryFrames = 0;

  constructor(
    private readonly threshold: number,
    private readonly holdMs: number,
    readonly target: number,
  ) {}

  /** Returns "rep" when a repetition completes, "relaxed" when the face returns to rest. */
  update(now: number, r: FrameReading): "rep" | "relaxed" | null {
    this.peak = Math.max(this.peak, r.activation);
    if (this.phase === "rest") {
      if (r.activation >= this.threshold) {
        this.phase = "holding";
        this.holdStart = now;
      }
      return null;
    }
    if (this.phase === "holding") {
      if (r.activation < this.threshold * 0.8) {
        this.phase = "rest";
        return null;
      }
      if (r.left !== null && r.right !== null) {
        this.leftSum += r.left;
        this.rightSum += r.right;
        this.sideFrames++;
        const hi = Math.max(r.left, r.right);
        if (hi > 0.1) {
          this.symmetrySum += Math.min(r.left, r.right) / hi;
          this.symmetryFrames++;
        }
      }
      if (now - this.holdStart >= this.holdMs) {
        this.reps++;
        this.phase = "release";
        return "rep";
      }
      return null;
    }
    if (r.activation <= this.threshold * 0.5) {
      this.phase = "rest";
      return "relaxed";
    }
    return null;
  }

  holdProgress(now: number) {
    return this.phase === "holding" ? clamp01((now - this.holdStart) / this.holdMs) : this.phase === "release" ? 1 : 0;
  }

  get done() {
    return this.reps >= this.target;
  }

  result(ex: FaceExercise): FaceExerciseResult {
    const sided = this.sideFrames > 0;
    const symmetry = this.symmetryFrames ? Math.round((this.symmetrySum / this.symmetryFrames) * 100) : null;
    const repsRatio = Math.min(1, this.reps / this.target);
    const peakScore = clamp01(this.peak / Math.min(1, this.threshold * 1.6));
    const score = Math.round(100 * (0.5 * repsRatio + 0.3 * peakScore + 0.2 * (symmetry !== null ? symmetry / 100 : repsRatio)));
    return {
      exerciseId: ex.id,
      repsDone: this.reps,
      repsTarget: this.target,
      peak: Math.round(this.peak * 100),
      left: sided ? Math.round((this.leftSum / this.sideFrames) * 100) : null,
      right: sided ? Math.round((this.rightSum / this.sideFrames) * 100) : null,
      symmetry,
      score,
    };
  }
}

/** Session totals: mean exercise score, and mean symmetry over sided exercises. */
export function summarize(results: FaceExerciseResult[]) {
  const score = Math.round(mean(results.map((r) => r.score)));
  const sym = results.map((r) => r.symmetry).filter((s): s is number => s !== null);
  return { score, symmetry: sym.length ? Math.round(mean(sym)) : null };
}

/** Which side moved less on average, if the gap is clinically noticeable (≥ 15 points). */
export function weakerSide(results: FaceExerciseResult[]): "chap" | "oʻng" | null {
  const sided = results.filter((r) => r.left !== null && r.right !== null);
  if (!sided.length) return null;
  const gap = mean(sided.map((r) => (r.left ?? 0) - (r.right ?? 0)));
  if (Math.abs(gap) < 15) return null;
  return gap < 0 ? "chap" : "oʻng";
}
