import { GoogleGenAI } from "@google/genai";

/**
 * Uzbek text-to-speech with three engines:
 * 1. Gemini TTS (gemini-3.8-flash-lite-tts, voice "Achernar"): hosted, ~3 s per
 *    sentence, clearest Uzbek in our round-trip checks. Default when GEMINI_API_KEY is set.
 * 2. Navoiy TTS: the open model in our own speech-service (speech-service/),
 *    at SPEECH_SERVICE_URL. Fully local, but 6–14 s per sentence on a laptop CPU.
 * 3. Aisha's hosted API (Gulnoza voice) when AISHA_API_KEY is set.
 * TTS_PROVIDER (gemini | navoiy | aisha) forces one engine.
 */

const AISHA_BASE = "https://back.aisha.group";
const SPEECH_SERVICE_URL = process.env.SPEECH_SERVICE_URL || "http://127.0.0.1:8008";
const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE || "Achernar";

export type TtsEngine = "gemini" | "navoiy" | "aisha";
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
  const preferred = process.env.TTS_PROVIDER as TtsEngine | undefined;
  if (preferred === "navoiy" && (await isNavoiyAvailable())) return "navoiy";
  if (preferred === "aisha" && process.env.AISHA_API_KEY) return "aisha";
  if (preferred === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (await isNavoiyAvailable()) return "navoiy";
  if (process.env.AISHA_API_KEY) return "aisha";
  return null;
}

/** Gemini takes a delivery style in words instead of emotion presets and a speed number. */
const GEMINI_STYLE: Record<string, string> = {
  warm: "warm, calm, slow and very clear Uzbek, like a kind nurse talking to an elderly patient",
  calm: "calm, steady, slow and very clear Uzbek",
  happy: "cheerful and encouraging, slow and very clear Uzbek",
};

let gemini: GoogleGenAI | null = null;

async function synthesizeGemini(text: string, emotion: string): Promise<ArrayBuffer> {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { apiVersion: "v1beta" } });
  const interaction = await gemini.interactions.create(
    {
      model: GEMINI_TTS_MODEL,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text,
              annotations: [{ type: "speech_metadata", style: GEMINI_STYLE[emotion] ?? GEMINI_STYLE.warm }],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice: GEMINI_TTS_VOICE }] },
    },
    { timeout: 30_000 },
  );
  const data = interaction.output_audio?.data;
  if (!data) throw new Error("Gemini TTS returned no audio");
  const bytes = Buffer.from(data, "base64"); // WAV (RIFF), 24 kHz mono
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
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

/** Synthesize with a specific engine (used by the pre-render script). */
export async function synthesizeWith(
  engine: TtsEngine,
  text: string,
  { emotion = "warm", speed = 0.9 }: { emotion?: string; speed?: number } = {},
): Promise<ArrayBuffer> {
  if (engine === "gemini") return synthesizeGemini(text, emotion);
  if (engine === "navoiy") return synthesizeNavoiy(text, emotion, speed);
  return synthesizeAisha(text, speed);
}

const cache = new Map<string, TtsResult>();
const MAX_CACHE = 300;

/** Speech slightly slower than normal is easier to follow for patients with aphasia. */
export async function synthesize(
  text: string,
  { emotion = "warm", speed = 0.9 }: { emotion?: string; speed?: number } = {},
): Promise<TtsResult> {
  const engine = await ttsEngine();
  if (!engine) throw new TtsUnavailableError();
  const key = `${engine}|${emotion}|${speed}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const result = { audio: await synthesizeWith(engine, text, { emotion, speed }), engine };
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

export class TtsUnavailableError extends Error {
  constructor() {
    super("No TTS engine available");
  }
}
