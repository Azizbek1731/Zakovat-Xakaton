import { GoogleGenAI } from "@google/genai";

export type SttProvider = "gemini" | "aisha";

/**
 * Which speech-to-text engine to use. STT_PROVIDER picks one explicitly;
 * otherwise Gemini is preferred because it scored best on conversational
 * Uzbek in the uzbek-stt-bench comparison, with Aisha as the local fallback.
 */
export function getSttProvider(): SttProvider | null {
  const preferred = process.env.STT_PROVIDER;
  if (preferred === "aisha" && process.env.AISHA_API_KEY) return "aisha";
  if (preferred === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.AISHA_API_KEY) return "aisha";
  return null;
}

// The target word is deliberately NOT given to the model: with it, the model
// tends to "hear" the right answer and the exercise score becomes meaningless.
const GEMINI_PROMPT = `Transcribe this short Uzbek audio clip verbatim in Uzbek Latin script.
The speaker is recovering from a stroke and may have a speech impairment.
Write exactly what was said, even if words are incomplete, wrong or mispronounced.
Do not correct, complete or guess intended words. Do not translate.
Output only the transcript. If nothing intelligible was said, output nothing.`;

async function transcribeWithGemini(wav: ArrayBuffer): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3-flash-preview",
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

export async function transcribe(
  wav: ArrayBuffer,
  provider: SttProvider,
): Promise<string> {
  return provider === "gemini" ? transcribeWithGemini(wav) : transcribeWithAisha(wav);
}
