import { CalendarCheck, Clock, ScanFace, Scale } from "lucide-react";
import type { Report } from "@/db/schema";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { Badge, Card, CardHeader, IconChip } from "@/components/ui";
import type { FaceOverview } from "@/lib/face/queries";
import { formatDateTime } from "@/lib/format";
import { ReportsInbox } from "./reports-inbox";

/** Facial-exercise block of the doctor panel: adherence, symmetry trend, per-exercise sides, report inbox. */
export function FaceSection({ face, reports }: { face: FaceOverview; reports: Report[] }) {
  const unread = reports.filter((r) => !r.readAt).length;
  const weak = face.perExercise
    .filter((e) => e.left !== null && e.right !== null)
    .reduce((gap, e) => gap + ((e.left ?? 0) - (e.right ?? 0)), 0);
  const sidedCount = face.perExercise.filter((e) => e.left !== null).length;
  const meanGap = sidedCount ? weak / sidedCount : 0;
  const weakerSide = Math.abs(meanGap) < 10 ? "Sezilarli farq yoʻq" : meanGap < 0 ? "Chap tomon kuchsizroq" : "Oʻng tomon kuchsizroq";

  const stats = [
    { icon: CalendarCheck, tone: "primary" as const, label: "Rioya (7 kun)", value: `${face.weekSessions}/${face.weekTarget}`, hint: "seans, kuniga 2 tadan" },
    { icon: Scale, tone: "violet" as const, label: "Oʻrtacha simmetriya", value: face.symmetry7 === null ? "—" : `${face.symmetry7}%`, hint: face.symmetryPrev7 !== null ? `oldingi hafta: ${face.symmetryPrev7}%` : undefined },
    { icon: Clock, tone: "sky" as const, label: "Oxirgi seans", value: face.latest ? `${face.latest.score} ball` : "—", hint: face.latest ? formatDateTime(face.latest.createdAt) : undefined },
    { icon: ScanFace, tone: "amber" as const, label: "Yuz tomonlari", value: weakerSide, hint: "bemorning oʻz tomoni boʻyicha" },
  ];

  return (
    <section id="yuz" className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Yuz mashqlari</h2>
        {face.hasSample ? <Badge tone="warn">Namuna maʼlumotlar bilan</Badge> : null}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map(({ icon: Icon, tone, label, value, hint }) => (
          <Card key={label} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <IconChip tone={tone} className="size-10 sm:size-11"><Icon className="size-5" aria-hidden /></IconChip>
            <div className="w-full min-w-0">
              <div className="text-sm leading-tight text-muted">{label}</div>
              <div className="truncate text-lg font-bold tabular-nums">{value}</div>
              {hint ? <div className="truncate text-xs text-muted">{hint}</div> : null}
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <CardHeader title="Yuz simmetriyasi, 14 kun" subtitle="Chap va oʻng tomon harakati nisbati; 100% — toʻliq simmetrik" />
          <div className="mt-4">
            <TrendChart points={face.days} label="Simmetriya" unit="%" countLabel="ta seans" />
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title="Hisobotlar" subtitle="Har bir seansdan keyin avtomatik"
            actions={unread ? <Badge tone="primary">{unread} ta yangi</Badge> : null} />
          <div className="mt-2 max-h-80 overflow-y-auto">
            <ReportsInbox reports={reports} />
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <CardHeader title="Mashqlar boʻyicha, 7 kun" subtitle="Bemorning chap va oʻng tomoni harakat kuchi (0–100)" />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="bg-ink text-xs uppercase tracking-wide text-on-ink">
                <th className="rounded-l-lg px-4 py-3 font-semibold">Mashq</th>
                <th className="px-4 py-3 font-semibold">Chap</th>
                <th className="px-4 py-3 font-semibold">Oʻng</th>
                <th className="px-4 py-3 text-right font-semibold">Simmetriya</th>
                <th className="rounded-r-lg px-4 py-3 text-right font-semibold">Ball</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {face.perExercise.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-medium"><span className="mr-2" aria-hidden>{e.emoji}</span>{e.title}</td>
                  {[e.left, e.right].map((v, i) => (
                    <td key={i} className="px-4 py-3">
                      {v === null ? <span className="text-muted">—</span> : (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                            <div className="h-full rounded-full bg-grad-violet" style={{ width: `${v}%` }} />
                          </div>
                          <span className="tabular-nums">{v}</span>
                        </div>
                      )}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right tabular-nums">{e.symmetry === null ? "—" : `${e.symmetry}%`}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{e.score ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
