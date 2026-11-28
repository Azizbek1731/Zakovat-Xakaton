/**
 * Pre-renders every fixed phrase (exercises, communication cards, feedback,
 * facial-exercise cues, call phrases) into public/audio/tts/ and writes
 * src/lib/tts-manifest.json, so the app plays them as static files: instant,
 * cacheable, and working on a deployment without any TTS key or service.
 *
 * Usage:
 *   npm run tts:pregen                       # missing phrases, engine from .env.local
 *   npm run tts:pregen -- --force            # redo everything
 *   npm run tts:pregen -- --engine=navoiy    # gemini | navoiy | aisha
 */
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });

const { EXERCISES } = await import("@/db/seed");
const { FACE_CUES, FACE_EXERCISES } = await import("@/lib/face/exercises");
const { CALL_PHRASES, COMM_CARDS, FEEDBACK } = await import("@/lib/phrases");
const { synthesizeWith, ttsEngine } = await import("@/lib/speech/tts");
type Engine = "gemini" | "navoiy" | "aisha";

const OUT_DIR = path.join(process.cwd(), "public", "audio", "tts");
const MANIFEST = path.join(process.cwd(), "src", "lib", "tts-manifest.json");
const force = process.argv.includes("--force");
const engineArg = process.argv.find((a) => a.startsWith("--engine="))?.split("=")[1] as Engine | undefined;
const engine = engineArg ?? (await ttsEngine());
if (!engine) {
  console.error("No TTS engine available: set GEMINI_API_KEY, start speech-service, or set AISHA_API_KEY.");
  process.exit(1);
}

const phrases: { id: string; file: string; text: string }[] = [
  ...EXERCISES.map((e) => ({ id: `ex:${e.id}`, file: `ex-${e.id}.wav`, text: e.target })),
  ...COMM_CARDS.map((c) => ({ id: `card:${c.id}`, file: `card-${c.id}.wav`, text: c.text })),
  ...Object.entries(FEEDBACK).map(([key, text]) => ({ id: `fb:${key}`, file: `fb-${key}.wav`, text })),
  ...Object.entries(CALL_PHRASES).map(([key, text]) => ({ id: `call:${key}`, file: `call-${key}.wav`, text })),
  ...FACE_EXERCISES.map((e) => ({ id: `face:${e.id}`, file: `face-${e.id}.wav`, text: e.instruction })),
  ...Object.entries(FACE_CUES).map(([key, text]) => ({ id: `fc:${key}`, file: `fc-${key}.wav`, text })),
];

const exists = (p: string) => access(p).then(() => true, () => false);

await mkdir(OUT_DIR, { recursive: true });
const manifest: Record<string, string> = {};
console.log(`engine: ${engine}`);

for (const [i, p] of phrases.entries()) {
  const target = path.join(OUT_DIR, p.file);
  const url = `/audio/tts/${p.file}`;
  if (!force && (await exists(target))) {
    manifest[p.id] = url;
    console.log(`[${i + 1}/${phrases.length}] skip  ${p.id}`);
    continue;
  }
  const started = Date.now();
  try {
    const audio = await synthesizeWith(engine, p.text);
    await writeFile(target, Buffer.from(audio));
    manifest[p.id] = url;
    console.log(`[${i + 1}/${phrases.length}] ok    ${p.id}  (${((Date.now() - started) / 1000).toFixed(1)} s)  «${p.text}»`);
  } catch (error) {
    console.error(`[${i + 1}/${phrases.length}] FAIL  ${p.id}: ${(error as Error).message}`);
    if (await exists(target)) manifest[p.id] = url; // keep the previous recording
  }
}

await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest).length}/${phrases.length} phrases in ${path.relative(process.cwd(), MANIFEST)}`);
