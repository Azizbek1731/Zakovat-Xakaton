import type { Metadata } from "next";
import { PatientWorkspace } from "@/components/patient/patient-workspace";
import { PageHeader } from "@/components/ui";
import { EXERCISES } from "@/db/seed";
import { COMM_CARDS } from "@/lib/phrases";
import { getSttProvider } from "@/lib/speech/stt";

export const metadata: Metadata = { title: "Bemor" };

/** Today's set: the exercise list prescribed for the demo patient, in order. */
const TODAY_SET = [...EXERCISES].sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 8);

export default function PatientPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Bemor"
        title="Bugungi mashgʻulot"
        description="Tinglang, ayting, natijani koʻring. Shoshilmang: har bir soʻz uchun vaqt yetarli."
      />
      <PatientWorkspace exercises={TODAY_SET} cards={COMM_CARDS} sttReady={getSttProvider() !== null} />
    </div>
  );
}
