import {
  boolean,
  date,
  index,
  integer,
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

export type Patient = typeof patients.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
