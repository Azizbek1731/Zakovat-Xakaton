import type { NextRequest } from "next/server";
import { z } from "zod";
import { verifyText } from "@/lib/ai/sign";
import { resolvePhrase } from "@/lib/phrases";
import { synthesize, TtsUnavailableError } from "@/lib/speech/tts";

async function speak(text: string, emotion?: string, cacheable = true) {
  try {
    const { audio, engine } = await synthesize(text, { emotion });
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/wav",
        "X-TTS-Engine": engine,
        "Cache-Control": cacheable ? "public, max-age=31536000, immutable" : "no-store",
      },
    });
  } catch (error) {
    if (error instanceof TtsUnavailableError) {
      return Response.json(
        { code: "tts_not_configured", error: "Ovoz sintezi ishlamayapti: GEMINI_API_KEY yoki Navoiy servisi kerak." },
        { status: 503 },
      );
    }
    console.error("TTS failed", error);
    return Response.json({ error: "Ovoz yaratib boʻlmadi." }, { status: 502 });
  }
}

/** GET /api/tts?id=ex:suv → speech for one known phrase (exercise, card, feedback). */
export async function GET(request: NextRequest) {
  const text = resolvePhrase(request.nextUrl.searchParams.get("id") ?? "");
  if (!text) return Response.json({ error: "Nomaʼlum ibora." }, { status: 404 });
  return speak(text);
}

const SignedText = z.object({
  text: z.string().min(1).max(400),
  token: z.string().min(10),
  emotion: z.enum(["warm", "calm", "happy"]).optional(),
});

/** POST /api/tts {text, token} → speech for text our own AI endpoints produced and signed. */
export async function POST(request: Request) {
  const parsed = SignedText.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !verifyText(parsed.data.text, parsed.data.token)) {
    return Response.json({ error: "Imzosiz matnni ovozlashtirib boʻlmaydi." }, { status: 403 });
  }
  return speak(parsed.data.text, parsed.data.emotion, false);
}
