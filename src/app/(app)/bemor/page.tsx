import type { Metadata } from "next";
import { ExerciseSession } from "@/components/patient/exercise-session";
import { PageHeader } from "@/components/ui";
import { EXERCISES } from "@/db/seed";
import { getSttProvider } from "@/lib/speech/stt";

export const metadata: Metadata = { title: "Mashqlar" };

/** Today's set: the exercise list prescribed for the demo patient, in order. */
const TODAY_SET = [...EXERCISES].sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 8);

export default function PatientPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Bugungi mashgʻulot"
        description="Tinglang, ayting, natijani koʻring. Shoshilmang: har bir soʻz uchun vaqt yetarli."
      />
      <ExerciseSession exercises={TODAY_SET} sttReady={getSttProvider() !== null} />
    </div>
  );
}
