import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { reports } from "@/db/schema";
import { DEMO_PATIENT_ID } from "@/db/seed";

/** The doctor marks a report as read. */
export async function PATCH(_request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });
  }
  const db = await getDb();
  await db
    .update(reports)
    .set({ readAt: new Date() })
    .where(and(eq(reports.id, id), eq(reports.patientId, DEMO_PATIENT_ID), isNull(reports.readAt)));
  return Response.json({ ok: true });
}
