/**
 * Round-trip quality check for the pre-rendered Navoiy phrases: each WAV in
 * src/lib/tts-manifest.json is transcribed back to text (speech-to-text) and
 * compared with the phrase it should say. Low scores point at phrases worth
 * listening to by ear. It does not replace listening; it finds where to listen.
 *
 * Usage: npm run tts:check   (needs OPENAI_API_KEY or GEMINI_API_KEY in .env.local)
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });

const { resolvePhrase } = await import("@/lib/phrases");
const { scoreAttempt } = await import("@/lib/scoring");
const { getSttProvider, transcribe } = await import("@/lib/speech/stt");

const manifest = JSON.parse(await readFile(path.join(process.cwd(), "src/lib/tts-manifest.json"), "utf8")) as Record<string, string>;
const provider = getSttProvider();
if (!provider) {
  console.error("No speech-to-text key configured.");
  process.exit(1);
}

const rows: { id: string; score: number; expected: string; heard: string }[] = [];
for (const [id, url] of Object.entries(manifest)) {
  const expected = resolvePhrase(id) ?? "";
  const wav = await readFile(path.join(process.cwd(), "public", url));
  const heard = await transcribe(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength) as ArrayBuffer, provider).catch(
    (e: Error) => `ERROR ${e.message}`,
  );
  const score = scoreAttempt(heard, expected);
  rows.push({ id, score, expected, heard });
  console.log(`${String(score).padStart(3)}  ${id.padEnd(18)} «${expected}» → «${heard}»`);
}

const weak = rows.filter((r) => r.score < 75);
const avg = Math.round(rows.reduce((s, r) => s + r.score, 0) / Math.max(1, rows.length));
console.log(`\n${rows.length} phrases, average ${avg}, ${weak.length} below 75 (listen to these): ${weak.map((r) => r.id).join(", ") || "none"}`);
