import { z } from "zod";
import { createLiveToken, isLiveConfigured, LIVE_MODEL, liveConfig } from "@/lib/ai/live";

const Request = z.object({
  silenceMs: z.number().int().min(500).max(5000).default(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(500) }))
    .max(12)
    .default([]),
});

/**
 * Mints a single-use Gemini Live token for one voice call. The API key never
 * reaches the browser, and the safety instructions are locked into the token.
 */
export async function POST(request: globalThis.Request) {
  if (!isLiveConfigured()) {
    return Response.json({ code: "live_not_configured", error: "Real vaqt rejimi uchun GEMINI_API_KEY kerak." }, { status: 503 });
  }
  const parsed = Request.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });

  const config = liveConfig(parsed.data.silenceMs, parsed.data.history);
  try {
    const token = await createLiveToken(config);
    return Response.json({ token, model: LIVE_MODEL, config }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Live token failed", error);
    return Response.json({ error: "Real vaqt ulanishini ochib boʻlmadi." }, { status: 502 });
  }
}
