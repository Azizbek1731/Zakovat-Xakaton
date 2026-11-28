/**
 * Pre-renders every fixed phrase (exercises, communication cards, feedback)
 * with the local Navoiy speech-service into public/audio/tts/, and writes
 * src/lib/tts-manifest.json so the app plays them as static files: instant,
 * cacheable, and working on a deployment that has no speech-service.
 *
 * Usage: start speech-service, then `npm run tts:pregen` (add -- --force to redo all).
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { EXERCISES } from "@/db/seed";
import { FACE_CUES, FACE_EXERCISES } from "@/lib/face/exercises";
import { CALL_PHRASES, COMM_CARDS, FEEDBACK } from "@/lib/phrases";

const SERVICE = process.env.SPEECH_SERVICE_URL || "http://127.0.0.1:8008";
const OUT_DIR = path.join(process.cwd(), "public", "audio", "tts");
const MANIFEST = path.join(process.cwd(), "src", "lib", "tts-manifest.json");
const force = process.argv.includes("--force");

const phrases: { id: string; file: string; text: string }[] = [
  ...EXERCISES.map((e) => ({ id: `ex:${e.id}`, file: `ex-${e.id}.wav`, text: e.target })),
  ...COMM_CARDS.map((c) => ({ id: `card:${c.id}`, file: `card-${c.id}.wav`, text: c.text })),
  ...Object.entries(FEEDBACK).map(([key, text]) => ({ id: `fb:${key}`, file: `fb-${key}.wav`, text })),
  ...Object.entries(CALL_PHRASES).map(([key, text]) => ({ id: `call:${key}`, file: `call-${key}.wav`, text })),
  ...FACE_EXERCISES.map((e) => ({ id: `face:${e.id}`, file: `face-${e.id}.wav`, text: e.instruction })),
  ...Object.entries(FACE_CUES).map(([key, text]) => ({ id: `fc:${key}`, file: `fc-${key}.wav`, text })),
];

const exists = (p: string) => access(p).then(() => true, () => false);

const health = await fetch(`${SERVICE}/health`).catch(() => null);
if (!health?.ok) {
  console.error(`Navoiy speech-service is not reachable at ${SERVICE}. Start it first (speech-service/start.sh).`);
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });
const manifest: Record<string, string> = {};

for (const [i, p] of phrases.entries()) {
  const target = path.join(OUT_DIR, p.file);
  const url = `/audio/tts/${p.file}`;
  if (!force && (await exists(target))) {
    manifest[p.id] = url;
    console.log(`[${i + 1}/${phrases.length}] skip  ${p.id}`);
    continue;
  }
  const started = Date.now();
  const response = await fetch(`${SERVICE}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: p.text, emotion: "warm", speed: 0.9 }),
  });
  if (!response.ok) {
    console.error(`[${i + 1}/${phrases.length}] FAIL  ${p.id}: ${response.status} ${await response.text()}`);
    continue;
  }
  await writeFile(target, Buffer.from(await response.arrayBuffer()));
  manifest[p.id] = url;
  console.log(`[${i + 1}/${phrases.length}] ok    ${p.id}  (${((Date.now() - started) / 1000).toFixed(1)} s)  «${p.text}»`);
}

await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest).length}/${phrases.length} phrases in ${path.relative(process.cwd(), MANIFEST)}`);
