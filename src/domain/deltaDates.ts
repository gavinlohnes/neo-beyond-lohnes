export const DAY_WORDS = /\b(?:the day after tomorrow|day after tomorrow|today|tonight|tomorrow|in \d+ days?|(?:(?:this|next) )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))\b/i;

export interface DeltaDateContext {
  now: Date;
  timeZone?: string;
  livedDayStart?: string | undefined;
  workNight?: boolean | undefined;
  nextCalendarDay?: boolean | undefined;
}

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const iso = (day: Date) => day.toISOString().slice(0, 10);
const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return iso(day);
};
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const named = (date: string) => `${weekdays[weekday(date)]?.slice(0, 3)} ${date}`;

function local(at: Date, timeZone?: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const part = (type: string) => parts.find((entry) => entry.type === type)!.value;
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

export function resolveDeltaDate(words: string, context: DeltaDateContext): string | null {
  const { date, time } = local(context.now, context.timeZone);
  const lived = context.livedDayStart ? local(new Date(context.livedDayStart), context.timeZone).date : date;
  const base = context.workNight && !context.nextCalendarDay && lived === addDays(date, -1) ? lived : date;
  const word = words.toLowerCase().trim().replace(/\s+/g, " ");
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(word)) return word > time ? date : addDays(date, 1);
  if (word === "today") return base;
  if (word === "tonight") return date;
  if (word === "tomorrow") return addDays(base, 1);
  if (/^(?:the )?day after tomorrow$/.test(word)) return addDays(base, 2);
  const relative = /^in (\d+) days?$/.exec(word);
  if (relative) {
    const days = Number(relative[1]);
    return days <= 36_500 ? addDays(base, days) : null;
  }
  const target = weekdays.findIndex((day) => word.replace(/^(?:this|next) /, "") === day.toLowerCase());
  if (target < 0) return null;
  return addDays(base, ((target - weekday(base) + 7) % 7 || 7) + (word.startsWith("next ") ? 7 : 0));
}

export function describeDeltaNow(context: DeltaDateContext): string {
  const { date, time } = local(context.now, context.timeZone);
  const lived = context.livedDayStart ? local(new Date(context.livedDayStart), context.timeZone).date : date;
  const zone = context.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const words = ["today", "tonight", "tomorrow", "the day after tomorrow"];
  const base = resolveDeltaDate("today", context)!;
  const next = Array.from({ length: 7 }, (_, i) => named(addDays(base, i + 1))).join(", ");
  return `NOW: ${named(date)} ${time} (${zone}). Lived day: ${named(lived)}. Day words: ${words.map((word) => `${word} = ${named(resolveDeltaDate(word, context)!)}`).join(", ")}. Next 7 days: ${next}.`;
}
