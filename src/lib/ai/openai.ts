import OpenAI from "openai";

let client: OpenAI | null = null;

export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function getOpenAI(): OpenAI {
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

/**
 * Text model for companion replies and summaries; override with OPENAI_MODEL.
 * gpt-5.4 gave the fastest and most natural short Uzbek replies of the models
 * available to the team's key (compared against gpt-5.6-luna/terra, gpt-4o-mini).
 */
export const TEXT_MODEL = process.env.OPENAI_MODEL || "gpt-5.4";

/** One-shot text generation through the Responses API. */
export async function generateText({
  instructions,
  input,
}: {
  instructions: string;
  input: string | { role: "user" | "assistant"; content: string }[];
}): Promise<string> {
  const response = await getOpenAI().responses.create(
    { model: TEXT_MODEL, instructions, input },
    { timeout: 30_000 },
  );
  return response.output_text.trim();
}
