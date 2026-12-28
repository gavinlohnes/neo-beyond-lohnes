import type { BeyondDay } from "../domain/common/types";
import { db } from "../persistence/db";
import { getFoodDiary } from "./foodDiaryQueries";
import { getMeasuredSnapshot } from "./measuredQueries";
import { getHydrationEntries, getLatestCheckIn, getWorkPeriodEnded, getWorkPeriodStarted } from "./queries";
import { getEffectiveSessionsOnDay } from "./effectiveSessions";

/**
 * DAY-MAP-001 (Gavin, 2026-11-13: "massive improvements… top tier"). The day-timeline pattern of Oura, Whoop and Rise,
 * on BEYOND's own lived day: what has already happened since 16:30 is drawn on TODAY's 16:30 → 16:30 bar, where the
 * schedule's phases already are, so the night reads as one picture. Recorded only: Garmin's main sleep, meals, water,
 * the check-in, the work marks and workouts. Read only, never an Engine input, no advice and nothing inferred.
 */
export type MapMarkKind = "SLEEP" | "WORK" | "WORKOUT" | "MEAL" | "WATER" | "CHECK_IN" | "NAP_PLAN" | "SLEEP_PLAN" | "DAYLIGHT_PLAN" | "TONIGHT_PLAN";
/** `planned`: slice 2's outlined blocks ahead of NOW, from ROUTE's shift sleep plan; never a record. */
/** `ref` (TIMELINE-EDIT-001): the log a meal or water mark came from, so it can open its edit sheet. */
/** `shift` (SHIFT-CORRECT-001): a work mark, so its EDIT opens the shift sheet (change a time, reopen). */
export interface MapMark { kind: MapMarkKind; at: string; until?: string; label: string; planned?: true; ref?: { beyondDayId: string; rootEventId: string }; shift?: { beyondDayId: string } }
export interface MapInput {
  sleep: { start: string; end: string } | null;
  meals: { at: string; name: string; ref?: MapMark["ref"] }[];
  water: { at: string; oz: number; ref?: MapMark["ref"] }[];
  checkIn: string | null;
  work: { start: string | null; end: string | null; dayId?: string; corrected?: boolean };
  workouts: { start: string; end: string | null }[];
}
/** `fresh`: recorded since the last look on this device (DAY-MAP-001, outlined). */
export interface PlacedMark extends MapMark { from: number; to: number | null; fresh?: true }

const DAY = 24 * 3_600_000;
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const hm = (ms: number) => `${Math.floor(ms / 3_600_000)}h ${String(Math.round((ms % 3_600_000) / 60_000)).padStart(2, "0")}m`;

/** The recorded marks of one lived day, in time order. Spans still open (work, a workout) run to now. */
export function deriveMapMarks(input: MapInput, now: Date): MapMark[] {
  const marks: MapMark[] = [];
  if (input.sleep) marks.push({ kind: "SLEEP", at: input.sleep.start, until: input.sleep.end, label: `Sleep ${hhmm(input.sleep.start)}–${hhmm(input.sleep.end)} (Garmin, ${hm(Date.parse(input.sleep.end) - Date.parse(input.sleep.start))})` });
  // SHIFT-CORRECT-001: the work marks as they stand after any explicit correction; an end with no recorded start is
  // still shown, so it can be corrected or reopened from the timeline.
  const shift = input.work.dayId ? { shift: { beyondDayId: input.work.dayId } } : {};
  const corrected = input.work.corrected ? " (corrected)" : "";
  if (input.work.start) marks.push({ kind: "WORK", at: input.work.start, until: input.work.end ?? now.toISOString(), label: input.work.end ? `Worked ${hhmm(input.work.start)}–${hhmm(input.work.end)}${corrected}` : `At work since ${hhmm(input.work.start)}${corrected}`, ...shift });
  else if (input.work.end) marks.push({ kind: "WORK", at: input.work.end, label: `Work ended at ${hhmm(input.work.end)}${corrected}`, ...shift });
  for (const w of input.workouts) marks.push({ kind: "WORKOUT", at: w.start, until: w.end ?? now.toISOString(), label: w.end ? `Workout ${hhmm(w.start)}–${hhmm(w.end)}` : `Workout since ${hhmm(w.start)}` });
  for (const m of input.meals) marks.push({ kind: "MEAL", at: m.at, label: `${m.name} at ${hhmm(m.at)}`, ...(m.ref ? { ref: m.ref } : {}) });
  for (const w of input.water) marks.push({ kind: "WATER", at: w.at, label: `Water ${Math.round(w.oz)} oz at ${hhmm(w.at)}`, ...(w.ref ? { ref: w.ref } : {}) });
  if (input.checkIn) marks.push({ kind: "CHECK_IN", at: input.checkIn, label: `Checked in at ${hhmm(input.checkIn)}` });
  return marks.sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * DAY-MAP-001 slice 2 (Gavin, 2026-11-13, "A", amending SHIFT-SLEEP-PLAN-001's "Not on TODAY" for the bar only): the
 * shift sleep plan's nap and sleep windows, as outlined blocks, while they are still ahead (end after now). No advice
 * text: the cards, their sources and SAVE/SKIP stay in ROUTE, one tap away.
 */
export function plannedMarks(windows: readonly { kind: "NAP" | "SLEEP" | "DAYLIGHT"; start: string; end: string; basis?: "RHYTHM" | "PAST_RUNS" | "FLIP" }[], now: Date): MapMark[] {
  return windows.filter((w) => Date.parse(w.end) > now.getTime()).map((w) => ({
    kind: w.kind === "NAP" ? "NAP_PLAN" : w.kind === "DAYLIGHT" ? "DAYLIGHT_PLAN" : "SLEEP_PLAN", at: w.start, until: w.end, planned: true,
    // GRAYSON-FLIP-PLAN-001: the flip plan's short sleep and afternoon daylight.
    label: w.kind === "DAYLIGHT" ? `Daylight ${hhmm(w.start)}–${hhmm(w.end)} (flip plan)`
      : w.basis === "FLIP" ? `Short sleep ${hhmm(w.start)}–${hhmm(w.end)}, then up (flip plan)`
      : w.kind === "NAP" ? `Nap window ${hhmm(w.start)}–${hhmm(w.end)} (sleep plan)`
      : w.basis === "PAST_RUNS" ? `First sleep after the run, usually ${hhmm(w.start)}–${hhmm(w.end)} (sleep plan, your past runs)`
      : `Usual sleep ${hhmm(w.start)}–${hhmm(w.end)} (sleep plan, your Garmin rhythm)`,
  }));
}

/**
 * GRAYSON-NIGHTPLAN-001 Part 1.6: the blocks of tonight's plan he added (meals, the workout, tasks…) as outlined marks on
 * the same bar, while they are still ahead. The shift and sleep are already on the bar, so only his own blocks are drawn.
 */
export function nightPlanMarks(blocks: readonly { kind: string; name: string; start: string; minutes: number; fixed: boolean }[], now: Date): MapMark[] {
  return blocks.filter((b) => !b.fixed).flatMap((b) => {
    const end = new Date(Date.parse(b.start) + b.minutes * 60_000).toISOString();
    return Date.parse(end) > now.getTime() ? [{ kind: "TONIGHT_PLAN" as const, at: b.start, until: end, planned: true as const, label: `${b.name} ${hhmm(b.start)}–${hhmm(end)} (tonight's plan)` }] : [];
  });
}

/** Where each mark sits on the lived day's bar (0 = 16:30, 1 = 16:30 next day); marks outside it are left out. */
export function placeMarks(marks: readonly MapMark[], dayStart: Date): PlacedMark[] {
  const start = dayStart.getTime();
  const frac = (iso: string) => (Date.parse(iso) - start) / DAY;
  return marks.flatMap((m) => {
    const from = frac(m.at), to = m.until ? frac(m.until) : null;
    if (to === null ? from < 0 || from > 1 : to < 0 || from > 1) return [];
    return [{ ...m, from: Math.max(0, from), to: to === null ? null : Math.min(1, to) }];
  });
}

/** One plain sentence of what's on the map, for screen readers and Alfred. */
export function describeMap(marks: readonly (MapMark & { fresh?: true })[]): string {
  const recorded = marks.filter((m) => !m.planned), planned = marks.filter((m) => m.planned);
  const done = recorded.length ? `Recorded since the day started: ${recorded.map((m) => m.label).join("; ")}.` : "Nothing recorded on this lived day yet.";
  const fresh = recorded.filter((m) => m.fresh);
  const withFresh = fresh.length ? `${done} New since you last looked: ${fresh.map((m) => m.label).join("; ")}.` : done;
  return planned.length ? `${withFresh} Planned: ${planned.map((m) => m.label).join("; ")}.` : withFresh;
}

/** Read only: the recorded inputs of a lived day, from the existing queries. */
export async function getLivedDayMap(day: BeyondDay, now: Date = new Date()): Promise<MapMark[]> {
  const [diary, water, checkIn, started, ended, workouts, measured] = await Promise.all([
    getFoodDiary(day.id), getHydrationEntries(day.id), getLatestCheckIn(day.id), getWorkPeriodStarted(day.id), getWorkPeriodEnded(day.id),
    getEffectiveSessionsOnDay(day.id), getMeasuredSnapshot(now.getTime()).catch(() => null),
  ]);
  return deriveMapMarks({
    sleep: measured?.lastNight ? { start: measured.lastNight.startTime, end: measured.lastNight.endTime } : null,
    meals: diary.entries.map((e) => ({ at: e.at, name: e.name, ref: { beyondDayId: day.id, rootEventId: e.rootEventId } })),
    water: water.map((w) => ({ at: w.at, oz: w.effectiveAmountOz, ref: { beyondDayId: day.id, rootEventId: w.rootEventId } })).filter((w) => w.oz > 0),
    checkIn: checkIn?.recordedAt ?? null,
    work: { start: started?.occurredAt ?? null, end: ended?.occurredAt ?? null, dayId: day.id, corrected: !!(started?.retimed || ended?.retimed) },
    workouts: workouts.filter((w) => w.status !== "ABANDONED").map((w) => ({ start: w.startedAt, end: w.endedAt ?? null })),
  }, now);
}
