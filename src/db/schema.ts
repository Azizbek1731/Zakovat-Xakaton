import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const patients = pgTable("patients", {
  id: text("id").primaryKey(),
  fullName: text("full_name").notNull(),
  age: integer("age").notNull(),
  region: text("region").notNull(),
  strokeDate: date("stroke_date").notNull(),
  condition: text("condition").notNull(),
  caregiverName: text("caregiver_name").notNull(),
  caregiverRelation: text("caregiver_relation").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** naming: picture → say the word. repeat: listen → repeat the phrase. */
export type ExerciseKind = "naming" | "repeat";

export const exercises = pgTable("exercises", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<ExerciseKind>().notNull(),
  target: text("target").notNull(),
  emoji: text("emoji").notNull(),
  hint: text("hint").notNull(),
  difficulty: integer("difficulty").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

export type Verdict = "correct" | "partial" | "missed";

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercises.id),
    transcript: text("transcript"),
    score: integer("score"),
    aiVerdict: text("ai_verdict").$type<Verdict>(),
    familyVerdict: text("family_verdict").$type<Verdict>(),
    sttProvider: text("stt_provider"),
    /** Seeded sample history for the demo, never real patient data. */
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attempts_patient_created_idx").on(t.patientId, t.createdAt)],
);

/** Morning or evening facial-exercise session; the prescription is twice a day. */
export type FaceSlot = "ertalab" | "kechqurun";

/** Per-exercise outcome of one facial session, measured on-device with MediaPipe. */
export type FaceExerciseResult = {
  exerciseId: string;
  repsDone: number;
  repsTarget: number;
  /** Highest activation reached, 0–100, relative to the patient's neutral face. */
  peak: number;
  /** Mean activation of the patient's left / right side during holds, 0–100. */
  left: number | null;
  right: number | null;
  /** min(left, right) / max(left, right) during holds, 0–100. */
  symmetry: number | null;
  score: number;
};

export const faceSessions = pgTable(
  "face_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    slot: text("slot").$type<FaceSlot>().notNull(),
    durationSec: integer("duration_sec").notNull(),
    score: integer("score").notNull(),
    symmetry: integer("symmetry"),
    easyMode: boolean("easy_mode").notNull().default(false),
    results: jsonb("results").$type<FaceExerciseResult[]>().notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("face_sessions_patient_created_idx").on(t.patientId, t.createdAt)],
);

export type ReportKind = "face_session";

/** Reports delivered to the doctor's inbox (and to Telegram when configured). */
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    kind: text("kind").$type<ReportKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** "ai" when GPT wrote the narrative, "rules" for the template fallback. */
    author: text("author").notNull(),
    faceSessionId: uuid("face_session_id").references(() => faceSessions.id, { onDelete: "cascade" }),
    deliveredVia: text("delivered_via"),
    readAt: timestamp("read_at", { withTimezone: true }),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reports_patient_created_idx").on(t.patientId, t.createdAt)],
);

export type FaceSession = typeof faceSessions.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
