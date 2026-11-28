import { GoogleGenAI } from "@google/genai";
import { toFile } from "openai";
import { getOpenAI } from "@/lib/ai/openai";

export type SttProvider = "gemini" | "openai" | "aisha";

const CONFIGURED: Record<SttProvider, () => boolean> = {
  gemini: () => Boolean(process.env.GEMINI_API_KEY),
  openai: () => Boolean(process.env.OPENAI_API_KEY),
  aisha: () => Boolean(process.env.AISHA_API_KEY),
};

/**
 * Which speech-to-text engine to use. STT_PROVIDER picks one explicitly;
 * otherwise Gemini (best on conversational Uzbek in uzbek-stt-bench and in our
 * own clips), then OpenAI gpt-4o-transcribe, then Aisha.
 */
export function getSttProvider(): SttProvider | null {
  const preferred = process.env.STT_PROVIDER as SttProvider | undefined;
  if (preferred && CONFIGURED[preferred]?.()) return preferred;
  return (["gemini", "openai", "aisha"] as const).find((p) => CONFIGURED[p]()) ?? null;
}

// The target word is deliberately NOT given to any engine: with it, the model
// tends to "hear" the right answer and the exercise score becomes meaningless.
const GEMINI_PROMPT = `Transcribe this short Uzbek audio clip verbatim in Uzbek Latin script.
The speaker is recovering from a stroke and may have a speech impairment.
Write exactly what was said, even if words are incomplete, wrong or mispronounced.
Do not correct, complete or guess intended words. Do not translate.
Output only the transcript. If nothing intelligible was said, output nothing.`;

async function transcribeWithGemini(wav: ArrayBuffer): Promise<string> {
  // The current Gemini models are served on v1beta; the SDK default (v1) returns 404 for them.
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { apiVersion: "v1beta" } });
  const response = await ai.models.generateContent({
    // gemini-3.5-flash-lite: 94/100 on our Uzbek clips in 1.3 s; gemini-3-flash-preview
    // scored 97 but took 3.7 s, too slow for a voice call.
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    contents: [
      {
        role: "user",
        parts: [
          { text: GEMINI_PROMPT },
          { inlineData: { mimeType: "audio/wav", data: Buffer.from(wav).toString("base64") } },
        ],
      },
    ],
    config: { temperature: 0 },
  });
  return (response.text ?? "").trim();
}

async function transcribeWithOpenAI(wav: ArrayBuffer): Promise<string> {
  const file = await toFile(Buffer.from(wav), "attempt.wav", { type: "audio/wav" });
  const model = process.env.OPENAI_STT_MODEL || "gpt-4o-transcribe";
  // gpt-transcribe accepts a list of language hints. The gpt-4o transcribe family
  // rejects the "uz" code, so the language is named in the prompt instead
  // (the prompt never contains the exercise's target word).
  const languageHint = model.startsWith("gpt-transcribe")
    ? { languages: ["uz"] }
    : { prompt: "Oʻzbek tilidagi nutq. Lotin yozuvida, aytilganidek yozing." };
  const result = await getOpenAI().audio.transcriptions.create(
    { model, file, ...languageHint },
    { timeout: 30_000 },
  );
  return (result.text ?? "").trim();
}

async function transcribeWithAisha(wav: ArrayBuffer): Promise<string> {
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "attempt.wav");
  form.append("language", "uz");
  const response = await fetch("https://back.aisha.group/api/v1/stt/post/", {
    method: "POST",
    headers: { "X-Api-Key": process.env.AISHA_API_KEY!, "Accept-Language": "uz" },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Aisha STT ${response.status}: ${await response.text()}`);
  }
  const data = (await response.json()) as { transcript?: string };
  return (data.transcript ?? "").trim();
}

export async function transcribe(wav: ArrayBuffer, provider: SttProvider): Promise<string> {
  if (provider === "gemini") return transcribeWithGemini(wav);
  if (provider === "openai") return transcribeWithOpenAI(wav);
  return transcribeWithAisha(wav);
}
