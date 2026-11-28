/**
 * Deterministic Tashkent-time formatting (UTC+5, no daylight saving).
 * Intl output differs between Node and browsers, which breaks hydration of
 * client components, so dates are formatted by hand.
 */
const pad = (n: number) => String(n).padStart(2, "0");

function tashkent(date: Date | string) {
  const t = new Date(new Date(date).getTime() + 5 * 3600_000);
  return {
    day: pad(t.getUTCDate()),
    month: pad(t.getUTCMonth() + 1),
    hour: pad(t.getUTCHours()),
    minute: pad(t.getUTCMinutes()),
  };
}

/** "27.11 18:56" */
export function formatDateTime(date: Date | string): string {
  const t = tashkent(date);
  return `${t.day}.${t.month} ${t.hour}:${t.minute}`;
}

/** "18:56" */
export function formatTime(date: Date | string): string {
  const t = tashkent(date);
  return `${t.hour}:${t.minute}`;
}
