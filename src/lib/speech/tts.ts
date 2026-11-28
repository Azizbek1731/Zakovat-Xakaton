const AISHA_BASE = "https://back.aisha.group";

export function isTtsConfigured(): boolean {
  return Boolean(process.env.AISHA_API_KEY);
}

// Each phrase is generated once per server instance; the HTTP response is also
// marked immutable so the CDN keeps it after that.
const cache = new Map<string, ArrayBuffer>();
const MAX_CACHE = 200;

/**
 * Uzbek speech from Aisha's built-in Gulnoza voice.
 * speed below 1.0 is easier to follow for patients with aphasia.
 */
export async function synthesize(text: string, speed = 0.85): Promise<ArrayBuffer> {
  const key = `${speed}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;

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
  if (!response.ok) {
    throw new Error(`Aisha TTS ${response.status}: ${await response.text()}`);
  }
  const { audio_path } = (await response.json()) as { audio_path?: string };
  if (!audio_path) throw new Error("Aisha TTS returned no audio_path");

  const audio = await fetch(new URL(audio_path, AISHA_BASE), {
    signal: AbortSignal.timeout(20_000),
  });
  if (!audio.ok) throw new Error(`Aisha TTS audio ${audio.status}`);
  const bytes = await audio.arrayBuffer();

  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, bytes);
  return bytes;
}
