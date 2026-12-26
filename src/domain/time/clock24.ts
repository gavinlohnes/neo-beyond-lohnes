/**
 * P-TIME A5 (Gavin, 2026-12-13): one clock everywhere, 24-hour ("18:00", never "6:00 PM"), in the phone's own time
 * zone. Pure, so the application layer's lines (backup times, the repeat ask, Health Bridge alerts) and the screens
 * share it. `src/ui/formatTime.ts` re-exports it beside `formatDate`.
 */
export function clock24(at: Date | string | number): string {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return "--:--";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** P-TIME A5: a moment as "Sat, Dec 12, 19:42" on the same 24-hour clock, with the year when it isn't this year. */
export function dateTime24(at: Date | string | number, now: Date = new Date()): string {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return "unknown time";
  const year = date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}${year}, ${clock24(date)}`;
}

/**
 * P-TIME FP-T1: what he typed in a time box, as "HH:MM", or null while it isn't a time yet. Four digits is the
 * main way ("0130"); "130", "1:30", "01:30" and "13.30" also work. 00:00 to 23:59.
 */
export function readTypedTime(text: string): string | null {
  const match = /^(\d{1,2})[:.]?(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * While he is still typing, only a complete time counts: four digits ("0130"), or hours, a colon or point and two
 * minutes ("1:30"). Three digits ("130") could be the start of "1300", so they count only when he leaves the box,
 * through `readTypedTime`. A screen that saves on every change never gets a time he hasn't finished.
 */
export function readTypingTime(text: string): string | null {
  const t = text.trim();
  return /^\d{4}$/.test(t) || /^\d{1,2}[:.]\d{2}$/.test(t) ? readTypedTime(t) : null;
}
