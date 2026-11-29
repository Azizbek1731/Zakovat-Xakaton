import { Check, Moon, Sun } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FaceSession } from "@/components/face/face-session";
import { Card, PageHeader } from "@/components/ui";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { cn } from "@/lib/cn";
import { getFaceOverview } from "@/lib/face/queries";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Yuz mashqlari" };

async function TodayPlan() {
  await connection();
  const o = await getFaceOverview(DEMO_PATIENT_ID);
  const slots = [
    { slot: "ertalab" as const, label: "Ertalabki seans", hint: "14:00 gacha", icon: Sun },
    { slot: "kechqurun" as const, label: "Kechki seans", hint: "14:00 dan keyin", icon: Moon },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1fr_1fr_1.4fr]">
      {slots.map(({ slot, label, hint, icon: Icon }) => {
        const done = o.doneSlots.has(slot);
        return (
          <Card key={slot} className={cn("flex items-center gap-3 p-3.5 sm:gap-4 sm:p-5", done && "border-good/40")}>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-white sm:size-12", done ? "bg-good" : "bg-grad-brand")}>
              {done ? <Check className="size-6" aria-hidden /> : <Icon className="size-6" aria-hidden />}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight sm:text-base">{label}</div>
              <div className="text-sm text-muted">{done ? "Bajarildi" : hint}</div>
            </div>
          </Card>
        );
      })}
      <Card className="col-span-2 p-4 sm:p-5 lg:col-span-1">
        <div className="text-sm font-semibold">Oxirgi seanslar</div>
        <ul className="mt-2 space-y-1.5 text-sm">
          {o.sessions.slice(0, 3).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3">
              <span className="text-muted tabular-nums">{formatDateTime(s.createdAt)}</span>
              <span className="tabular-nums">sim. {s.symmetry ?? "—"}%</span>
              <span className="font-semibold tabular-nums">{s.score} ball</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export default function FacePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Yuz mashqlari"
        description="Kuniga 2 marta: ertalab va kechqurun. Kamera yuz harakatini oʻlchaydi, ovozli yoʻriqnoma boshqaradi, natija vrachga yuboriladi."
      />
      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-surface-2" />}>
        <TodayPlan />
      </Suspense>
      <FaceSession />
    </div>
  );
}
