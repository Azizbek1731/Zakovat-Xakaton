/**
 * Optional delivery of doctor reports to Telegram. Active only when both
 * TELEGRAM_BOT_TOKEN and TELEGRAM_DOCTOR_CHAT_ID are set; otherwise reports
 * stay in the in-app doctor inbox only.
 */
export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_DOCTOR_CHAT_ID);
}

export async function sendTelegram(text: string): Promise<boolean> {
  if (!isTelegramConfigured()) return false;
  try {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_DOCTOR_CHAT_ID, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8_000),
    });
    return response.ok;
  } catch (error) {
    console.error("Telegram delivery failed", error);
    return false;
  }
}
