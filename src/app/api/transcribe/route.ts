import { getSttProvider, transcribe } from "@/lib/speech/stt";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

/** Speech → text for the AI companion. Nothing is stored. */
export async function POST(request: Request) {
  const provider = getSttProvider();
  if (!provider) {
    return Response.json(
      { code: "stt_not_configured", error: "Ovozni tanish sozlanmagan (OPENAI_API_KEY yoki GEMINI_API_KEY)." },
      { status: 503 },
    );
  }
  const audio = (await request.formData()).get("audio");
  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "Yozuv boʻsh yoki juda uzun." }, { status: 400 });
  }
  try {
    const transcript = await transcribe(await audio.arrayBuffer(), provider);
    return Response.json({ transcript, provider });
  } catch (error) {
    console.error("Transcribe failed", error);
    return Response.json({ error: "Ovozni tanib boʻlmadi." }, { status: 502 });
  }
}
