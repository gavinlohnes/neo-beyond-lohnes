import type { BeyondDay, DomainEvent, Recommendation, SchedulePattern, WorkoutSession } from "../domain/common/types";
import { yourNumberDef, yourNumberWords, type YourNumberId, type YourNumbers, type YourNumbersStore } from "../domain/yourNumbers";
import { isOperatorSavedSchedule, livedDayShiftWindow } from "../engine/scheduledContext";
import { traceShortSleepStreak } from "../engine/evaluate";
import { db } from "../persistence/db";
import { readRestMemory } from "../persistence/restMemory";
import { readTeachDefaults, writeTeachDefaults, type TeachDefaultsSettings } from "../persistence/teachDefaultsSettings";
import { effectiveLogTimes } from "./logTimes";
import { getSchedulePattern } from "./queries";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";
import { getExerciseNames } from "./exerciseLibraryQueries";
import { readYourNumbers, readYourNumbersSnapshot, restoreYourNumbersSnapshot, setYourNumber, yourNumberAt } from "./yourNumbers";

/**
 * GRAYSON-TEACH-DEFAULTS-001 (Gavin, 2026-11-24, backlog E10): after the same fix three times, Delta offers to change
 * the number behind it, once, with the dated fixes, and changes it only on his tap. Built from his own records, never
 * from Alfred; nothing changes by itself. Part 1: three kinds of fix, each tied to one number.
 * - AFTER SHIFT moved (`afterShiftLogMinutes`): a water, protein or meal log placed exactly at that day's shift end plus
 *   the number in force when he logged it, then moved with LOG_RETIMED. Offer: the median of the moved times, as
 *   minutes after the shift end, rounded to 15 and kept inside the number's range.
 * - The full workout after TRAIN offered the shorter one (`shortSleepNights`): that day's issued recommendation, the
 *   last before he started, had the short-sleep fact on GREEN, and the workout he finished was STANDARD. Offer: one
 *   more night, inside the range (none at its top).
 * - Rest settled away from the starting rest (`startingRestSeconds`): three or more exercises whose remembered rest sits
 *   30 s or more from it, all on the same side. Offer: their median, rounded to 15.
 * Three fixes within 30 days, each on a different lived day (rest memory has no dates: three exercises).
 */
export const TEACH_FIXES_NEEDED = 3;
export const TEACH_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;
const REST_AWAY_SECONDS = 30;
export const TEACH_EVENT_TYPES = ["WATER_LOGGED", "PROTEIN_LOGGED", "MEAL_LOGGED", "LOG_RETIMED"] as const;

export type TeachKind = "AFTER_SHIFT" | "FULL_WORKOUT" | "REST";
export interface TeachFix { at: string; dayLabel: string; detail?: string }
export interface TeachOffer {
  kind: TeachKind;
  numberId: YourNumberId;
  from: number;
  to: number;
  /** The fixes behind it, oldest first; the offer names them. */
  fixes: TeachFix[];
  /** The latest fix; NOT NOW keeps it. Rest: the exercise ids counted. */
  lastFixAt: string;
  restIds?: string[];
  sentence: string;
}

export interface TeachInput {
  now: Date;
  values: Readonly<YourNumbers>;
  numbersStore: YourNumbersStore;
  settings: TeachDefaultsSettings;
  pattern: SchedulePattern | null;
  days: readonly BeyondDay[];
  events: readonly DomainEvent[];
  recommendations: readonly Recommendation[];
  sessions: readonly WorkoutSession[];
  restMemory: Readonly<Record<string, number>>;
  exerciseNames: Readonly<Record<string, string>>;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const median = (xs: readonly number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const inRange = (id: YourNumberId, v: number) => { const d = yourNumberDef(id); return Math.min(d.max, Math.max(d.min, Math.round(v / d.step) * d.step)); };
const list = (xs: readonly string[]) => xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;

/** Per lived day, the latest fix; then those after NOT NOW and inside the window. Ready at three or more. */
function ready(fixes: readonly (TeachFix & { dayId: string })[], id: YourNumberId, input: TeachInput): TeachFix[] | null {
  const from = input.now.getTime() - TEACH_WINDOW_DAYS * DAY_MS;
  const after = input.settings.notNow[id];
  const byDay = new Map<string, TeachFix & { dayId: string }>();
  for (const f of fixes) {
    if (Date.parse(f.at) < from || Date.parse(f.at) > input.now.getTime() || (after && f.at <= after)) continue;
    const kept = byDay.get(f.dayId);
    if (!kept || f.at > kept.at) byDay.set(f.dayId, f);
  }
  const out = [...byDay.values()].sort((a, b) => a.at.localeCompare(b.at)).map(({ dayId: _d, ...f }) => f);
  return out.length >= TEACH_FIXES_NEEDED ? out : null;
}

function afterShiftOffer(input: TeachInput): TeachOffer | null {
  const id: YourNumberId = "afterShiftLogMinutes";
  if (!input.pattern || !isOperatorSavedSchedule(input.pattern)) return null;
  const byId = new Map(input.events.map((e) => [e.id, e]));
  const days = new Map(input.days.map((d) => [d.id, d]));
  const times = effectiveLogTimes(input.events);
  const fixes: (TeachFix & { dayId: string; minutes: number })[] = [];
  const seen = new Set<string>();
  for (const e of [...input.events].filter((x) => x.type === "LOG_RETIMED").sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
    const rootId = (e.payload as { rootEventId?: unknown } | null)?.rootEventId;
    if (typeof rootId !== "string" || seen.has(rootId)) continue;
    seen.add(rootId);
    const root = byId.get(rootId);
    const day = root?.beyondDayId ? days.get(root.beyondDayId) : undefined;
    if (!root || !day || day.workContext === "OFF") continue;
    const shift = livedDayShiftWindow(new Date(day.startedAt), input.pattern);
    if (!shift) continue;
    const after = yourNumberAt(id, root.recordedAt, input.numbersStore);
    if (Date.parse(root.occurredAt) !== shift.end.getTime() + after * 60_000) continue;
    const moved = times.get(rootId);
    if (!moved || moved === root.occurredAt) continue;
    const minutes = (Date.parse(moved) - shift.end.getTime()) / 60_000;
    fixes.push({ at: e.occurredAt, dayId: day.id, dayLabel: shortDate(day.startedAt), minutes });
  }
  const chosen = ready(fixes, id, input);
  if (!chosen) return null;
  const minutesOf = new Map(fixes.map((f) => [f.at, f.minutes]));
  const to = inRange(id, median(chosen.map((f) => minutesOf.get(f.at)!)));
  const from = input.values[id];
  if (to === from) return null;
  return {
    kind: "AFTER_SHIFT", numberId: id, from, to, fixes: chosen, lastFixAt: chosen.at(-1)!.at,
    sentence: `You moved AFTER SHIFT ${to > from ? "later" : "earlier"} on ${list(chosen.map((f) => f.dayLabel))}, to about ${yourNumberWords(id, to)} after your shift. Change AFTER SHIFT from ${yourNumberWords(id, from)} to ${yourNumberWords(id, to)}?`,
  };
}

function fullWorkoutOffer(input: TeachInput): TeachOffer | null {
  const id: YourNumberId = "shortSleepNights";
  const from = input.values[id];
  if (from + 1 > yourNumberDef(id).max) return null;
  const days = new Map(input.days.map((d) => [d.id, d]));
  const fixes: (TeachFix & { dayId: string })[] = [];
  for (const s of input.sessions) {
    if (s.sessionType !== "STANDARD" || (s.status !== "COMPLETED" && s.status !== "PARTIAL")) continue;
    const day = days.get(s.beyondDayId);
    if (!day) continue;
    const issued = input.recommendations.filter((r) => r.beyondDayId === s.beyondDayId && r.issuedAt <= s.startedAt).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))[0];
    if (!issued || !traceShortSleepStreak(issued.trace)) continue;
    // Only a day TRAIN judged with the number he has now says anything about it: after 2 → 3, the 2-night days are spent.
    if (yourNumberAt(id, issued.issuedAt, input.numbersStore) !== from) continue;
    if (issued.trace.derived.find((d) => d.key === "capacity")?.value !== "GREEN") continue;
    fixes.push({ at: s.endedAt ?? s.startedAt, dayId: day.id, dayLabel: shortDate(day.startedAt) });
  }
  const chosen = ready(fixes, id, input);
  if (!chosen) return null;
  const to = from + 1;
  return {
    kind: "FULL_WORKOUT", numberId: id, from, to, fixes: chosen, lastFixAt: chosen.at(-1)!.at,
    sentence: `You did the full workout after TRAIN offered the shorter one for short sleep on ${list(chosen.map((f) => f.dayLabel))}. Change short nights in a row from ${yourNumberWords(id, from)} to ${yourNumberWords(id, to)}?`,
  };
}

function restOffer(input: TeachInput): TeachOffer | null {
  const id: YourNumberId = "startingRestSeconds";
  const from = input.values[id];
  const skip = new Set(input.settings.restNotNow);
  const away = Object.entries(input.restMemory).filter(([ex, s]) => !skip.has(ex) && Number.isFinite(s) && Math.abs(s - from) >= REST_AWAY_SECONDS);
  if (away.length < TEACH_FIXES_NEEDED) return null;
  const above = away.filter(([, s]) => s > from).length;
  if (above !== 0 && above !== away.length) return null;
  const to = inRange(id, median(away.map(([, s]) => s)));
  if (to === from) return null;
  const names = away.map(([ex]) => input.exerciseNames[ex]).filter((x): x is string => !!x);
  const named = names.slice(0, 3);
  const rest = away.length - named.length;
  const shown = named.length ? (rest ? [...named, `${rest} more`] : named) : [`${away.length} exercises`];
  return {
    kind: "REST", numberId: id, from, to, lastFixAt: "", restIds: away.map(([ex]) => ex),
    fixes: away.map(([ex]) => ({ at: "", dayLabel: input.exerciseNames[ex] ?? "an exercise" })),
    sentence: `Your rest settled ${to > from ? "longer" : "shorter"} on ${list(shown)}, at about ${yourNumberWords(id, to)}. Change the starting rest from ${yourNumberWords(id, from)} to ${yourNumberWords(id, to)}?`,
  };
}

/** Every ready offer, at most one per number, the one with the most recent fix first. Pure. */
export function findTeachOffers(input: TeachInput): TeachOffer[] {
  if (!input.settings.on) return [];
  return [afterShiftOffer(input), fullWorkoutOffer(input), restOffer(input)]
    .filter((o): o is TeachOffer => !!o && !input.settings.never.includes(o.numberId))
    .sort((a, b) => b.lastFixAt.localeCompare(a.lastFixAt));
}

export async function getTeachOffers(now = new Date()): Promise<TeachOffer[]> {
  const settings = readTeachDefaults();
  if (!settings.on) return [];
  const since = new Date(now.getTime() - (TEACH_WINDOW_DAYS + 2) * DAY_MS).toISOString();
  const [pattern, days, events, recommendations, sessions, exerciseNames] = await Promise.all([
    getSchedulePattern(),
    db.beyondDays.where("startedAt").above(since).toArray(),
    db.events.where("type").anyOf([...TEACH_EVENT_TYPES]).filter((e) => e.occurredAt > since || e.recordedAt > since).toArray(),
    db.recommendations.where("issuedAt").above(since).toArray(),
    getEffectiveWorkoutSessions().then((all) => all.filter((s) => s.startedAt > since)),
    getExerciseNames(),
  ]);
  return findTeachOffers({
    now, values: readYourNumbers(), numbersStore: readYourNumbersSnapshot(), settings, pattern: pattern ?? null,
    days, events: events as DomainEvent[], recommendations, sessions, restMemory: readRestMemory(), exerciseNames,
  });
}

/**
 * CHANGE TO: one change-log entry marked "Delta suggested". The fixes behind the offer are spent, the same way NOT NOW
 * spends them, so the same evidence never offers a second step (for rest, every rest remembered so far was settled
 * against the old starting rest). Returns UNDO (his numbers and these settings exactly as they were), or null.
 */
export function takeTeachOffer(offer: TeachOffer, now = new Date()): (() => boolean) | null {
  const before = readYourNumbersSnapshot();
  const settingsBefore = readTeachDefaults();
  if (readYourNumbers()[offer.numberId] !== offer.from) return null;
  if (!setYourNumber(offer.numberId, offer.to, now, "DELTA")) return null;
  change((s) => offer.kind === "REST"
    ? { ...s, restNotNow: [...new Set([...s.restNotNow, ...(offer.restIds ?? []), ...Object.keys(readRestMemory())])] }
    : { ...s, notNow: { ...s.notNow, [offer.numberId]: offer.lastFixAt } });
  return () => { writeTeachDefaults(settingsBefore); return restoreYourNumbersSnapshot(before); };
}

const change = (edit: (s: TeachDefaultsSettings) => TeachDefaultsSettings) => writeTeachDefaults(edit(readTeachDefaults()));
/** NOT NOW: hidden until three more of the same fix land after these. */
export const notNowTeachOffer = (offer: TeachOffer) => change((s) => offer.kind === "REST"
  ? { ...s, restNotNow: [...new Set([...s.restNotNow, ...(offer.restIds ?? [])])] }
  : { ...s, notNow: { ...s.notNow, [offer.numberId]: offer.lastFixAt } });
/** DON'T ASK ABOUT THIS: no offers for that number until ASK AGAIN. */
export const neverTeachOffer = (id: YourNumberId) => change((s) => ({ ...s, never: [...new Set([...s.never, id])] }));
export const askAgainTeachOffer = (id: YourNumberId) => change((s) => ({ ...s, never: s.never.filter((x) => x !== id) }));
export const setTeachDefaultsOn = (on: boolean) => change((s) => ({ ...s, on }));
export const getTeachDefaultsSettings = readTeachDefaults;

