import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Free-text TTS is only allowed for text our own server produced (AI replies
 * and summaries). The server signs that text; /api/tts verifies the signature,
 * so the public demo cannot be used as a free speech API.
 */
function secret(): string {
  if (process.env.TTS_SIGNING_SECRET) return process.env.TTS_SIGNING_SECRET;
  // Stable across serverless instances without extra configuration.
  const material = [process.env.OPENAI_API_KEY, process.env.AISHA_API_KEY, "neuroai"].join("|");
  return createHash("sha256").update(material).digest("hex");
}

export function signText(text: string): string {
  return createHmac("sha256", secret()).update(text).digest("base64url");
}

export function verifyText(text: string, token: string): boolean {
  const expected = Buffer.from(signText(text));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
