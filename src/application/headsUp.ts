/**
 * GRAYSON-HEADS-UP-001 (DN-4; Gavin, 2026-12-28 "Queue the Delta builds": "Delta sees problems first"). Pure: no I/O, no
 * clock. Looks at the next 7 days for three cases, from his records only, and returns the nearest one as a line of
 * facts with the records behind it. No advice, no score, no count of misses; nothing is written. Never an Engine input.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** His to change (a later Your numbers row): a run this close counts… */
export const HEADS_UP_RUN_WITHIN_DAYS = 2;
/** …when it is at least this many work nights. */
export const HEADS_UP_RUN_NIGHTS = 3;
/** How far ahead the heads-up looks. */
export const HEADS_UP_DAYS = 7;

export interface HeadsUpSleep { livedDayStart: string; sleptMinutes: number; usualMinutes: number | undefined }
/** One of the next days: its date (YYYY-MM-DD), work or off, and on a work day its shift and the sleep after it. */
export interface HeadsUpDay { date: string; work: boolean; shift: { start: number; end: number } | null; sleep: { start: number; end: number } | null; travelMinutes: number; getReadyMinutes: number }
export interface HeadsUpItem { id: string; title: string; dueAt: string; remindAt?: string | undefined }
export interface HeadsUpWorkout { date: string; name: string; minutes: number }
export interface HeadsUpInput {
  now: number;
  /** Newest first: his last main sleeps and his usual for that kind of day (undefined while still learning). */
  sleeps: readonly HeadsUpSleep[];
  /** Yesterday first, then today and the next days. */
  days: readonly HeadsUpDay[];
  items: readonly HeadsUpItem[];
  workouts: readonly HeadsUpWorkout[];
}

export type HeadsUpKind = "SHORT_SLEEP" | "DUE_ON_WORK" | "NO_ROOM";
export interface HeadsUp {
  kind: HeadsUpKind;
  /** Stays closed once he taps GOT IT. */
  key: string;
  /** When it happens (for "the nearest wins"). */
  at: number;
  line: string;
  /** The records behind it, one plain line each. */
  records: string[];
}

const weekday = (ms: number) => new Date(ms).toLocaleDateString("en-US", { weekday: "long" });
const shortDay = (ms: number) => new Date(ms).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h${String(Math.round(minutes % 60)).padStart(2, "0")}`;
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const noonOf = (date: string) => { const [y, m, d] = date.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d, 12).getTime(); };
const atOn = (date: string, time: string) => { const [y, m, d] = date.split("-").map(Number) as [number, number, number]; const [h, min] = time.split(":").map(Number) as [number, number]; return new Date(y, m - 1, d, h, min).getTime(); };

/** Short sleep into a run: his last two main sleeps both under his usual, and 3+ work nights start within 2 days. */
function shortSleep(input: HeadsUpInput, closed: ReadonlySet<string>): HeadsUp | null {
  const [a, b] = input.sleeps;
  if (!a || !b || a.usualMinutes === undefined || b.usualMinutes === undefined) return null;
  if (a.sleptMinutes >= a.usualMinutes || b.sleptMinutes >= b.usualMinutes) return null;
  // The next run of work nights that starts from tonight on; days[0] is yesterday, so a run already under way isn't one.
  const days = input.days;
  for (let i = 1; i < days.length; i++) {
    if (!days[i]!.work || days[i - 1]!.work) continue;
    let n = 0;
    while (i + n < days.length && days[i + n]!.work) n++;
    const start = days[i]!.shift?.start ?? noonOf(days[i]!.date);
    if (start - input.now > HEADS_UP_RUN_WITHIN_DAYS * DAY) return null;
    if (n < HEADS_UP_RUN_NIGHTS || start < input.now - DAY || closed.has(`sleep:${days[i]!.date}`)) continue;
    return {
      kind: "SHORT_SLEEP", key: `sleep:${days[i]!.date}`, at: start,
      line: `Two short sleeps before ${weekday(start)}'s ${n}-night run.`,
      records: [
        ...[a, b].map((s) => `${shortDay(Date.parse(s.livedDayStart))}: slept ${hm(s.sleptMinutes)}; your usual is ${hm(s.usualMinutes!)}.`),
        `Work nights from ${shortDay(start)}: ${n} in a row.`,
      ],
    };
  }
  return null;
}

/** Due on a work night: a dated item due inside a shift or the sleep after it (at its reminder time, else midday). */
function dueOnWork(input: HeadsUpInput, closed: ReadonlySet<string>): HeadsUp | null {
  let best: HeadsUp | null = null;
  for (const item of input.items) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.dueAt)) continue;
    const at = item.remindAt && /^\d{2}:\d{2}$/.test(item.remindAt) ? atOn(item.dueAt, item.remindAt) : noonOf(item.dueAt);
    if (at < input.now || at - input.now > HEADS_UP_DAYS * DAY) continue;
    const day = input.days.find((d) => (d.shift && at >= d.shift.start && at < d.shift.end) || (d.sleep && at >= d.sleep.start && at < d.sleep.end));
    if (!day) continue;
    const inShift = day.shift !== null && at >= day.shift.start && at < day.shift.end;
    const block = inShift ? day.shift! : day.sleep!;
    const found: HeadsUp = {
      kind: "DUE_ON_WORK", key: `due:${item.id}:${item.dueAt}`, at,
      line: `"${item.title}" is due ${inShift ? "during" : "in your sleep after"} ${weekday(day.shift?.start ?? at)}'s shift.`,
      records: [`Due ${shortDay(at)}${item.remindAt ? ` at ${item.remindAt}` : ""}.`, `${inShift ? "Shift" : "Sleep"} ${clock(block.start)}–${clock(block.end)}.`],
    };
    // Review of #1119: GOT IT hides that item only; the next one of the same kind still shows.
    if (closed.has(found.key)) continue;
    if (!best || found.at < best.at) best = found;
  }
  return best;
}

/** The longest free stretch of a lived day outside its shift (with travel and get ready before it) and its sleep. */
export function longestFree(day: HeadsUpDay, dayStart: number): number {
  const busy = [
    ...(day.shift ? [{ start: day.shift.start - (day.travelMinutes + day.getReadyMinutes) * MINUTE, end: day.shift.end + day.travelMinutes * MINUTE }] : []),
    ...(day.sleep ? [day.sleep] : []),
  ].sort((x, y) => x.start - y.start);
  let cursor = dayStart, longest = 0;
  for (const b of busy) { longest = Math.max(longest, b.start - cursor); cursor = Math.max(cursor, b.end); }
  longest = Math.max(longest, dayStart + DAY - cursor);
  return Math.max(0, Math.floor(longest / MINUTE));
}

/** A workout with no room: a planned workout's day has no free stretch that long outside shift, travel and sleep. */
function noRoom(input: HeadsUpInput, closed: ReadonlySet<string>, dayStartOf: (date: string) => number): HeadsUp | null {
  for (const w of [...input.workouts].sort((x, y) => x.date.localeCompare(y.date))) {
    const day = input.days.find((d) => d.date === w.date);
    if (!day || !day.work) continue;
    const start = dayStartOf(w.date);
    if (start + DAY < input.now || start - input.now > HEADS_UP_DAYS * DAY) continue;
    const free = longestFree(day, start);
    if (free >= w.minutes || closed.has(`room:${w.date}:${w.name}`)) continue;
    return {
      kind: "NO_ROOM", key: `room:${w.date}:${w.name}`, at: start,
      line: `${w.name} on ${weekday(noonOf(w.date))} has no ${w.minutes}-minute gap outside your shift and sleep.`,
      records: [`${shortDay(noonOf(w.date))}: ${w.name}, about ${w.minutes} minutes.`,
        ...(day.shift ? [`Shift ${clock(day.shift.start)}–${clock(day.shift.end)}, with ${day.getReadyMinutes + day.travelMinutes} minutes to get ready and travel.`] : []),
        ...(day.sleep ? [`Sleep ${clock(day.sleep.start)}–${clock(day.sleep.end)}.`] : []),
        `Longest free stretch: ${free} minutes.`],
    };
  }
  return null;
}

/** The nearest case of the three, not closed with GOT IT; null in a clean week. */
export function headsUp(input: HeadsUpInput, closed: ReadonlySet<string>, dayStartOf: (date: string) => number): HeadsUp | null {
  const cases = [shortSleep(input, closed), dueOnWork(input, closed), noRoom(input, closed, dayStartOf)].filter((c): c is HeadsUp => c !== null);
  return cases.sort((x, y) => x.at - y.at)[0] ?? null;
}
