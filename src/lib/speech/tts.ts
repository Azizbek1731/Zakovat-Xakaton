/**
 * Uzbek text-to-speech with two engines:
 * 1. Navoiy TTS: the open model running in our own speech-service (see
 *    speech-service/), reached at SPEECH_SERVICE_URL. Preferred.
 * 2. Aisha's hosted API (Gulnoza voice) when AISHA_API_KEY is set.
 */

const AISHA_BASE = "https://back.aisha.group";
const SPEECH_SERVICE_URL = process.env.SPEECH_SERVICE_URL || "http://127.0.0.1:8008";

export type TtsEngine = "navoiy" | "aisha";
export type TtsResult = { audio: ArrayBuffer; engine: TtsEngine };

let navoiyHealth: { ok: boolean; checkedAt: number } | null = null;

/** Cached for 30 s so a stopped speech-service is not hit on every request. */
export async function isNavoiyAvailable(): Promise<boolean> {
  if (navoiyHealth && Date.now() - navoiyHealth.checkedAt < 30_000) return navoiyHealth.ok;
  let ok = false;
  try {
    const response = await fetch(`${SPEECH_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(1_500),
      cache: "no-store",
    });
    ok = response.ok;
  } catch {
    ok = false;
  }
  navoiyHealth = { ok, checkedAt: Date.now() };
  return ok;
}

export async function ttsEngine(): Promise<TtsEngine | null> {
  if (await isNavoiyAvailable()) return "navoiy";
  if (process.env.AISHA_API_KEY) return "aisha";
  return null;
}

async function synthesizeNavoiy(text: string, emotion: string, speed: number): Promise<ArrayBuffer> {
  const response = await fetch(`${SPEECH_SERVICE_URL}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, emotion, speed }),
    // CPU synthesis on a laptop can take several seconds for a sentence.
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Navoiy TTS ${response.status}: ${await response.text()}`);
  return response.arrayBuffer();
}

async function synthesizeAisha(text: string, speed: number): Promise<ArrayBuffer> {
  const form = new FormData();
  form.append("transcript", text);
  form.append("language", "uz");
  form.append("model", "Gulnoza");
  form.append("mood", "Neutral");
  form.append("speed", String(speed));
  const response = await fetch(`${AISHA_BASE}/api/v1/tts/post/`, {
    method: "POST",
    headers: { "X-Api-Key": process.env.AISHA_API_KEY!, "Accept-Language": "uz" },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Aisha TTS ${response.status}: ${await response.text()}`);
  const { audio_path } = (await response.json()) as { audio_path?: string };
  if (!audio_path) throw new Error("Aisha TTS returned no audio_path");
  const audio = await fetch(new URL(audio_path, AISHA_BASE), { signal: AbortSignal.timeout(20_000) });
  if (!audio.ok) throw new Error(`Aisha TTS audio ${audio.status}`);
  return audio.arrayBuffer();
}

const cache = new Map<string, TtsResult>();
const MAX_CACHE = 300;

/** Speech slightly slower than normal is easier to follow for patients with aphasia. */
export async function synthesize(
  text: string,
  { emotion = "warm", speed = 0.9 }: { emotion?: string; speed?: number } = {},
): Promise<TtsResult> {
  const key = `${emotion}|${speed}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const engine = await ttsEngine();
  if (!engine) throw new TtsUnavailableError();
  const audio =
    engine === "navoiy" ? await synthesizeNavoiy(text, emotion, speed) : await synthesizeAisha(text, speed);

  const result = { audio, engine };
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

export class TtsUnavailableError extends Error {
  constructor() {
    super("No TTS engine available");
  }
}
