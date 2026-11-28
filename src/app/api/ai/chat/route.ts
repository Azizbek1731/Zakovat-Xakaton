import { z } from "zod";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import {
  CALL_INSTRUCTIONS,
  COMPANION_INSTRUCTIONS,
  hasRedFlag,
  RED_FLAG_REPLY,
  splitSentences,
} from "@/lib/ai/companion";
import { signText } from "@/lib/ai/sign";

const Chat = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(500),
      }),
    )
    .min(1)
    .max(12),
  /** "call": hands-free voice call, replies are kept to one short sentence. */
  mode: z.enum(["chat", "call"]).default("chat"),
});

/** Every sentence is signed separately, so the client can voice them one by one. */
function reply(text: string, alert: boolean) {
  return Response.json({
    reply: text,
    token: signText(text),
    parts: splitSentences(text).map((part) => ({ text: part, token: signText(part) })),
    alert,
  });
}

/** Companion reply: GPT writes the text, the client then voices it (Gemini TTS or Navoiy). */
export async function POST(request: Request) {
  const parsed = Chat.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") {
    return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });
  }
  const { messages, mode } = parsed.data;

  if (hasRedFlag(messages.at(-1)!.content)) return reply(RED_FLAG_REPLY, true);
  if (!isOpenAIConfigured()) {
    return Response.json(
      { code: "llm_not_configured", error: "AI matn generatsiyasi sozlanmagan (OPENAI_API_KEY)." },
      { status: 503 },
    );
  }

  try {
    const text = await generateText({
      instructions: mode === "call" ? COMPANION_INSTRUCTIONS + CALL_INSTRUCTIONS : COMPANION_INSTRUCTIONS,
      input: messages,
    });
    if (!text) throw new Error("empty reply");
    return reply(text, hasRedFlag(text));
  } catch (error) {
    console.error("AI chat failed", error);
    return Response.json({ error: "AI javob bera olmadi. Birozdan keyin urinib koʻring." }, { status: 502 });
  }
}
