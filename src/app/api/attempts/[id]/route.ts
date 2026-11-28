import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { DEMO_PATIENT_ID } from "@/db/seed";

const Review = z.object({
  familyVerdict: z.enum(["correct", "partial", "missed"]),
});

/** The family member confirms or corrects the AI verdict for one attempt. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/attempts/[id]">) {
  const { id } = await ctx.params;
  const parsed = Review.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !parsed.success) {
    return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });
  }
  const db = await getDb();
  const updated = await db
    .update(attempts)
    .set({ familyVerdict: parsed.data.familyVerdict })
    .where(and(eq(attempts.id, id), eq(attempts.patientId, DEMO_PATIENT_ID)))
    .returning({ id: attempts.id });
  if (updated.length === 0) {
    return Response.json({ error: "Urinish topilmadi." }, { status: 404 });
  }
  return Response.json({ ok: true });
}
