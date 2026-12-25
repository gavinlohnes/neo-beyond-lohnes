import type { BeyondDay } from "../../../domain/common/types";
import { describeLivedDay } from "../../livedDay";
import { clock24 as sharedClock24 } from "../../../domain/time/clock24";
import { mostRecentBoundaryAtOrBefore } from "../../../engine/dayRollover";

/**
 * YOU Layout A (Gavin, 2026-12-13, "option 1"): YOU says when something happened by his night, with the clock time
 * beside it (the same rule TRAIN's History uses): "Work night Sun, Dec 13 · Night shift 18:00–06:00",
 * "Day off Sat, Dec 12 · 16:05". His days run 1630 to 1630, so a 0200 weigh-in belongs to the night before.
 */
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The year shows only when it isn't this year, so an old weigh-in never reads as this week's. */
const shortDate = (iso: string, now = new Date()) => new Date(iso).toLocaleDateString("en-US", {
  weekday: "short", month: "short", day: "numeric", ...(new Date(iso).getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
});

/** P-TIME A5: YOU's clock is the app's one 24-hour clock. */
export const clock24 = (iso: string): string => sharedClock24(iso);

/**
 * The strip under YOU's header: the night, then its shift when one is known. With no shift to show (a day off, or a
 * work night with no shift saved) the clock time is when this lived day started, so the strip always carries one.
 */
export function describeNightStrip(day: Pick<BeyondDay, "startedAt" | "workContext"> | null, context: { text: string; basis: "recorded" | "schedule" | null }): string {
  if (!day) return context.text;
  const started = `${capital(describeLivedDay(day))} · Started ${clock24(day.startedAt)}`;
  if (day.workContext === "OFF") return started;
  if (day.workContext === "WORK") return /shift/i.test(context.text) ? `${capital(describeLivedDay(day))} · ${capital(context.text)}` : started;
  return `${shortDate(day.startedAt)} · ${context.text}${context.basis === "schedule" ? " (schedule)" : ""}`;
}

/** A night named from what that lived day was: "Work night Sun, Dec 13", "Day off Sat, Dec 12", or just the date. */
export function describeNightOf(livedDayStart: string, kind: "WORK" | "OFF" | "RECOVERY" | null | undefined): string {
  const date = shortDate(livedDayStart);
  return kind === "WORK" ? `Work night ${date}` : kind === "OFF" || kind === "RECOVERY" ? `Day off ${date}` : date;
}

/** "Work night Sun, Dec 13" for a day with its work context; the date alone when it has none. */
export function describeNightOfDay(day: Pick<BeyondDay, "startedAt" | "workContext">): string {
  return capital(describeLivedDay(day));
}

/** The 16:30 that began the lived day a moment belongs to. */
export const livedDayStartFor = (iso: string): string => mostRecentBoundaryAtOrBefore(new Date(iso)).toISOString();

/**
 * The weight card's change, said plainly. The card is "LAST 2 WEEKS", so a change from a weigh-in about two weeks back
 * reads "in 2 weeks"; when he skipped weighing then, it names the weigh-in it measures from ("since Tue, Dec 8")
 * rather than an odd count like "16 days". The date is his night's, like every YOU moment, so 02:00 on Dec 10 is Dec 9.
 */
export function describeWeightSpan(change: { days: number; since: string }, now = new Date()): string {
  return change.days >= 13 && change.days <= 15 ? "in 2 weeks" : `since ${shortDate(livedDayStartFor(change.since), now)}`;
}
