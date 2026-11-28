import { z } from "zod";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import { COMPANION_INSTRUCTIONS, hasRedFlag, RED_FLAG_REPLY } from "@/lib/ai/companion";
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
});

/** Companion reply: GPT writes the text, the client then voices it with Navoiy. */
export async function POST(request: Request) {
  const parsed = Chat.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") {
    return Response.json({ error: "Notoʻgʻri soʻrov." }, { status: 400 });
  }
  const { messages } = parsed.data;
  const alert = hasRedFlag(messages.at(-1)!.content);

  if (alert) {
    return Response.json({ reply: RED_FLAG_REPLY, token: signText(RED_FLAG_REPLY), alert: true });
  }
  if (!isOpenAIConfigured()) {
    return Response.json(
      { code: "llm_not_configured", error: "AI matn generatsiyasi sozlanmagan (OPENAI_API_KEY)." },
      { status: 503 },
    );
  }

  try {
    const reply = await generateText({ instructions: COMPANION_INSTRUCTIONS, input: messages });
    if (!reply) throw new Error("empty reply");
    return Response.json({ reply, token: signText(reply), alert: hasRedFlag(reply) });
  } catch (error) {
    console.error("AI chat failed", error);
    return Response.json({ error: "AI javob bera olmadi. Birozdan keyin urinib koʻring." }, { status: 502 });
  }
}
