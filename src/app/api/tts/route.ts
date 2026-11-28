import type { NextRequest } from "next/server";
import { resolvePhrase } from "@/lib/phrases";
import { isTtsConfigured, synthesize } from "@/lib/speech/tts";

/** GET /api/tts?id=ex:suv → Uzbek speech (WAV) for one known phrase. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const text = resolvePhrase(id);
  if (!text) {
    return Response.json({ error: "Nomaʼlum ibora." }, { status: 404 });
  }
  if (!isTtsConfigured()) {
    return Response.json(
      { code: "tts_not_configured", error: "Ovoz sintezi sozlanmagan (AISHA_API_KEY)." },
      { status: 503 },
    );
  }
  try {
    const audio = await synthesize(text);
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("TTS failed", error);
    return Response.json({ error: "Ovoz yaratib boʻlmadi." }, { status: 502 });
  }
}
