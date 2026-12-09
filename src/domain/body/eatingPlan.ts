import type { EatingWindowSettings } from "../common/types";

/**
 * GRAYSON-DAILY-CHECKS-001 L16d · the fasting plan around the shift. Pure rules over his Eating Window settings: each
 * kind of lived day has its own opening and length (a flip day is a kind of its own), templates fill every kind, a
 * window never opens or closes inside his planned sleep, a lift day can open around the workout, he decides what
 * breaks a fast, and a pause keeps the plan exactly. Nothing here reads or writes storage.
 */

export type WindowKind = "WORK" | "RECOVERY" | "OFF" | "FLIP";
export const WINDOW_KINDS: readonly WindowKind[] = ["WORK", "RECOVERY", "OFF", "FLIP"];
export const WINDOW_KIND_LABEL: Record<WindowKind, string> = { WORK: "Work night", RECOVERY: "Recovery day", OFF: "Day off", FLIP: "Flip day" };

type Plan = Pick<EatingWindowSettings, "eatingHours" | "opensAt" | "hoursByKind">;

/** When eating opens on that kind. A setting saved before L16d has no flip-day time, so a flip day reads as a day off. */
export const opensFor = (s: Plan, kind: WindowKind): string => kind === "FLIP" ? s.opensAt.FLIP ?? s.opensAt.OFF : s.opensAt[kind];
/** How long the window is open on that kind. Before L16d there was one length for every kind. */
export const hoursFor = (s: Plan, kind: WindowKind): number =>
  s.hoursByKind?.[kind] ?? (kind === "FLIP" ? s.hoursByKind?.OFF : undefined) ?? s.eatingHours;
/** True when every kind has the same length (the card then names the preset, e.g. "14:10"). */
export const oneLength = (s: Plan): number | null => {
  const all = new Set(WINDOW_KINDS.map((k) => hoursFor(s, k)));
  return all.size === 1 ? [...all][0]! : null;
};

// ---- Templates (idea 8) -------------------------------------------------------------------------------------------

export type TemplateId = "14:10" | "16:8" | "18:6" | "NIGHT_SHIFT";
export const TEMPLATES: readonly { id: TemplateId; label: string; line: string }[] = [
  { id: "14:10", label: "14:10", line: "10 hours of eating on every kind of day. Opening times stay as they are." },
  { id: "16:8", label: "16:8", line: "8 hours of eating on every kind of day. Opening times stay as they are." },
  { id: "18:6", label: "18:6", line: "6 hours of eating on every kind of day. Opening times stay as they are." },
  { id: "NIGHT_SHIFT", label: "Night shift", line: "For an 18:00 to 06:00 shift: opens before the shift and closes before your first sleep after work." },
];
/** The Night shift template's times (the brief's defaults for his 1800-0600 shift). */
export const NIGHT_SHIFT_PLAN: Record<WindowKind, { opensAt: string; hours: number }> = {
  WORK: { opensAt: "16:00", hours: 10 }, RECOVERY: { opensAt: "14:00", hours: 10 }, OFF: { opensAt: "10:00", hours: 10 }, FLIP: { opensAt: "12:00", hours: 10 },
};

/** Pure. A template fills every kind; every field stays his to edit after. Never turns the window on. */
export function applyTemplate(s: Plan, id: TemplateId): Required<Plan> {
  if (id === "NIGHT_SHIFT") {
    const opensAt = { WORK: NIGHT_SHIFT_PLAN.WORK.opensAt, RECOVERY: NIGHT_SHIFT_PLAN.RECOVERY.opensAt, OFF: NIGHT_SHIFT_PLAN.OFF.opensAt, FLIP: NIGHT_SHIFT_PLAN.FLIP.opensAt };
    const hoursByKind = { WORK: NIGHT_SHIFT_PLAN.WORK.hours, RECOVERY: NIGHT_SHIFT_PLAN.RECOVERY.hours, OFF: NIGHT_SHIFT_PLAN.OFF.hours, FLIP: NIGHT_SHIFT_PLAN.FLIP.hours };
    return { eatingHours: hoursByKind.WORK, opensAt, hoursByKind };
  }
  const hours = id === "14:10" ? 10 : id === "16:8" ? 8 : 6;
  return {
    eatingHours: hours,
    opensAt: { WORK: s.opensAt.WORK, RECOVERY: s.opensAt.RECOVERY, OFF: s.opensAt.OFF, FLIP: opensFor(s, "FLIP") },
    hoursByKind: { WORK: hours, RECOVERY: hours, OFF: hours, FLIP: hours },
  };
}

// ---- Never over his sleep ------------------------------------------------------------------------------------------

/** Minutes after the lived day's 16:30 start. */
export const LIVED_START_MINUTES = 16 * 60 + 30;
export const toLivedMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return (((h * 60 + m - LIVED_START_MINUTES) % 1440) + 1440) % 1440;
};
export const fromLivedMinutes = (minutes: number): string => {
  const m = ((((minutes + LIVED_START_MINUTES) % 1440) + 1440) % 1440);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** His planned sleep on a kind of lived day, in minutes after that day's 16:30 start (the end may run past 1440). */
export interface SleepBlock { start: number; end: number; basis: string }

/** Pure. Whether lived-day minute `p` falls inside the sleep block of this lived day or a neighbour. Edges are outside. */
export function insideSleep(p: number, block: SleepBlock): boolean {
  return [-1440, 0, 1440].some((off) => p > block.start + off && p < block.end + off);
}
/** Pure. Whether a window from lived-day minute `open` to `close` runs over any part of his sleep. Touching an edge is fine. */
export function overlapsSleep(open: number, close: number, block: SleepBlock): boolean {
  return [-1440, 0, 1440].some((off) => open < block.end + off && close > block.start + off);
}

export type SleepClash = { at: "OPENS" | "CLOSES" | "SPANS"; time: string; fit: string | null };

/**
 * Pure. Whether this kind's window would run over his planned sleep (open inside it, close inside it, or span it), and
 * the nearest opening (in 15-minute steps, either way, up to 12 hours) whose whole window stays clear of it. Opening as
 * he wakes or closing as he goes to sleep is fine.
 */
export function sleepClash(opensAt: string, hours: number, block: SleepBlock | null): SleepClash | null {
  if (!block) return null;
  const open = toLivedMinutes(opensAt);
  const fits = (o: number) => !overlapsSleep(o, o + hours * 60, block);
  if (fits(open)) return null;
  const close = open + hours * 60;
  const at = insideSleep(open, block) || [-1440, 0, 1440].some((off) => open === block.start + off) ? "OPENS" as const
    : insideSleep(close, block) || [-1440, 0, 1440].some((off) => close === block.end + off) ? "CLOSES" as const : "SPANS" as const;
  const time = at === "CLOSES" ? fromLivedMinutes(close) : opensAt;
  for (let d = 15; d <= 720; d += 15) {
    for (const o of [open - d, open + d]) if (fits(o)) return { at, time, fit: fromLivedMinutes(o) };
  }
  return { at, time, fit: null };
}

/** One line for a clash, with the fix. */
export const sleepClashLine = (kind: WindowKind, c: SleepClash): string =>
  `${WINDOW_KIND_LABEL[kind]}: ${c.at === "SPANS" ? `a window opening at ${c.time} would run over your planned sleep` : `the window would ${c.at === "OPENS" ? "open" : "close"} at ${c.time}, inside your planned sleep`}.${c.fit ? ` Opening at ${c.fit} fits.` : " No opening time fits this length."}`;

// ---- Lift days -----------------------------------------------------------------------------------------------------

export interface LiftDayRule { on: boolean; beforeHours: number; afterHours: number }
export const DEFAULT_LIFT_RULE: LiftDayRule = { on: false, beforeHours: 2, afterHours: 2 };
export const LIFT_HOURS_MAX = 6;

/**
 * Pure. On a lift day the window opens `beforeHours` before the workout and stays open at least `afterHours` after it
 * (longer when the day's own length reaches further). Null when the rule is off or the workout time is unknown.
 */
export function liftWindow(rule: LiftDayRule | undefined, workoutAt: Date | null, hours: number): { open: Date; close: Date } | null {
  if (!rule?.on || !workoutAt) return null;
  const open = new Date(workoutAt.getTime() - rule.beforeHours * 3_600_000);
  const close = new Date(Math.max(open.getTime() + hours * 3_600_000, workoutAt.getTime() + rule.afterHours * 3_600_000));
  return { open, close };
}

// ---- What breaks a fast (idea 9) -----------------------------------------------------------------------------------

export type BreaksFastMode = "PRACTICAL" | "STRICT" | "CUSTOM";
export interface BreaksFastRule { mode: BreaksFastMode; allowed: string[] }
export const DEFAULT_BREAKS_FAST: BreaksFastRule = { mode: "PRACTICAL", allowed: [] };
export const ALLOWED_MAX = 30;
export const ALLOWED_NAME_MAX = 80;
export const BREAKS_FAST_LINES: Record<BreaksFastMode, string> = {
  PRACTICAL: "Water, black coffee, plain tea and diet drinks don't end a fast.",
  STRICT: "Only water doesn't end a fast.",
  CUSTOM: "Water and the items on your list don't end a fast.",
};
export const MEDICATION_FIRST = "Follow any medication directions first.";

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const WATER = /^(plain |still |sparkling |tap |bottled )?water\b/;
const BLACK_COFFEE = /^(black coffee|coffee,? black|espresso|americano)\b/;
const PLAIN_TEA = /^(plain |black |green |herbal |unsweetened )?tea\b/;
const DIET = /\b(diet|zero( sugar)?|sugar[- ]free)\b/;
const ADDED = /\b(milk|cream|creamer|sugar(?![- ]free)|syrup|honey|latte|oat|sweetened|with)\b/;

/**
 * Pure. Whether logging this item leaves a fast as it is. Practical: water, black coffee, plain tea and diet drinks
 * (named so, with nothing added). Strict: only water. Custom: water and his own list, matched by name.
 */
export function isAllowedItem(name: string, rule: BreaksFastRule | undefined): boolean {
  const n = norm(name);
  if (WATER.test(n) && !ADDED.test(n.replace(WATER, ""))) return true;
  const r = rule ?? DEFAULT_BREAKS_FAST;
  if (r.mode === "STRICT") return false;
  if (r.mode === "CUSTOM") return r.allowed.some((a) => norm(a) === n);
  if (ADDED.test(n.replace(/sugar[- ]free/g, ""))) return false;
  return BLACK_COFFEE.test(n) || PLAIN_TEA.test(n) || DIET.test(n);
}

// ---- Pause (idea 12) -----------------------------------------------------------------------------------------------

/** A paused span of lived days, by the local date each starts on (16:30). `until` null: until he resumes. */
export interface PauseSpan { from: string; until: string | null; setAt: string }
export const PAUSE_DAYS_MAX = 14;
export const isPausedOn = (pauses: readonly PauseSpan[] | undefined | null, date: string): boolean =>
  !!pauses?.some((p) => date >= p.from && (p.until === null || date <= p.until));
const covers = (p: PauseSpan, date: string) => p.from <= date && (p.until === null || p.until >= date);
/** The span covering `date` (the latest set, if several), else the next one to start; the one RESUME acts on. */
export const currentPause = (pauses: readonly PauseSpan[] | undefined | null, date: string): PauseSpan | null =>
  [...(pauses ?? [])].reverse().find((p) => covers(p, date))
  ?? [...(pauses ?? [])].filter((p) => p.from > date).sort((a, b) => a.from.localeCompare(b.from))[0] ?? null;
const shiftDate = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export { shiftDate };

/** Pure. Spans covering `today` end yesterday (or go, when they start today); every other span is kept as it is. */
function endCovering(pauses: readonly PauseSpan[] | undefined, today: string): PauseSpan[] {
  const yesterday = shiftDate(today, -1);
  return (pauses ?? []).flatMap((p) => !covers(p, today) ? [p] : p.from === today ? [] : [{ ...p, until: yesterday }]);
}
/**
 * Pure. PAUSE: for today (days 1), for 1 to 14 days, or until he resumes (days null), from today. A pause already
 * covering today is replaced from today on; earlier spans and pauses he set for later days (a rough week's) stay.
 */
export function withPause(pauses: readonly PauseSpan[] | undefined, today: string, days: number | null, setAt: string): PauseSpan[] {
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > PAUSE_DAYS_MAX)) throw new Error(`PAUSE_DAYS: 1 to ${PAUSE_DAYS_MAX} days.`);
  return [...endCovering(pauses, today), { from: today, until: days === null ? null : shiftDate(today, days - 1), setAt }].slice(-30);
}
/** Pure. A set span of days (a rough week's days, on his yes), beside any other pause. */
export function withPauseRange(pauses: readonly PauseSpan[] | undefined, from: string, until: string, setAt: string): PauseSpan[] {
  if (until < from) throw new Error("PAUSE_DAYS: the last day is before the first.");
  return [...(pauses ?? []), { from, until, setAt }].slice(-30);
}
/**
 * Pure. RESUME ends the pause he sees: the ones covering today end yesterday (days already paused stay paused in the
 * record); when none covers today, the next one to start is taken away. Any other later pause stays.
 */
export function endPauses(pauses: readonly PauseSpan[] | undefined, today: string): PauseSpan[] {
  if ((pauses ?? []).some((p) => covers(p, today))) return endCovering(pauses, today);
  const next = currentPause(pauses, today);
  return (pauses ?? []).filter((p) => p !== next);
}
/** Plain words for the pause covering or after `today`. */
export const pauseLine = (pause: PauseSpan, today: string): string => {
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  if (pause.until === null) return pause.from > today ? `Paused from ${day(pause.from)} until you resume.` : "Paused until you resume.";
  if (pause.from > today) return `Paused from ${day(pause.from)} to ${day(pause.until)}.`;
  return pause.until === today ? "Paused for today." : `Paused through ${day(pause.until)}.`;
};
