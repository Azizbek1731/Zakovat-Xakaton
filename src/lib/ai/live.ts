import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  type LiveConnectConfig,
} from "@google/genai";
import { COMPANION_INSTRUCTIONS } from "./companion";
import { FEEDBACK } from "@/lib/phrases";

/**
 * Real-time voice call through the Gemini Live API: the browser streams
 * microphone audio and gets spoken Uzbek back in ~1 s, instead of the
 * transcribe → GPT → TTS chain (~10 s per turn).
 */
export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live";
const VOICE = process.env.GEMINI_TTS_VOICE || "Achernar";

export function isLiveConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/** Words the caption recognizer should expect; without them it sometimes hears Turkish. */
const UZBEK_VOCABULARY = [
  "Karim aka", "Dilnoza", "mashq", "mashqlar", "charchadim", "lekin", "qilmoqchiman", "bugun", "biroz",
  "ogʻriyapti", "boshim", "suv", "dori", "non", "choy", "rahmat", "yaxshi", "yomon", "yoʻq", "ha",
  "vrach", "shifokor", "logoped", "hamshira", "uyqu", "ovqat", "qizim", "oʻgʻlim", "nevaram",
];

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * The whole session configuration. It is locked into the ephemeral token, so a
 * browser cannot swap the safety instructions or the voice.
 */
export function liveConfig(silenceMs: number, history: Turn[]): LiveConnectConfig {
  const recent = history
    .slice(-6)
    .map((t) => `${t.role === "user" ? "Patient" : "You"}: ${t.content}`)
    .join("\n");
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: `${COMPANION_INSTRUCTIONS}

This is a live phone-like voice call. The patient speaks Uzbek; always answer in Uzbek (uz-UZ).
Reply with one short sentence, optionally followed by one very short yes/no question. Speak slowly and clearly.
If the patient says something unclear, kindly ask them to repeat. Never answer in another language.
You have already greeted the patient with: "${FEEDBACK.greeting}". Do not greet again.${
      recent ? `\n\nEarlier in this conversation:\n${recent}` : ""
    }`,
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
    inputAudioTranscription: { languageCodes: ["uz-UZ"], customVocabulary: UZBEK_VOCABULARY },
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        // Stroke patients pause mid-sentence: do not end the turn eagerly.
        startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
        endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
        prefixPaddingMs: 300,
        silenceDurationMs: silenceMs,
      },
    },
  };
}

/** A single-use token, valid to open one session within a minute, locked to `config`. */
export async function createLiveToken(config: LiveConnectConfig): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { apiVersion: "v1beta" } });
  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(Date.now() + 30 * 60_000).toISOString(),
      newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
      liveConnectConstraints: { model: LIVE_MODEL, config },
    },
  });
  if (!token.name) throw new Error("Gemini returned no ephemeral token");
  return token.name;
}
