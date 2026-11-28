import type { Metadata } from "next";
import { CommBoard } from "@/components/patient/comm-board";
import { PageHeader } from "@/components/ui";
import { COMM_CARDS } from "@/lib/phrases";

export const metadata: Metadata = { title: "Muloqot kartalari" };

export default function CardsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Muloqot kartalari"
        description="Bemor kerakli kartani bosadi, ilova uni ovoz chiqarib aytadi va katta harflarda koʻrsatadi."
      />
      <CommBoard cards={COMM_CARDS} />
    </div>
  );
}
