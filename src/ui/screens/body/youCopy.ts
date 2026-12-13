import type { BeyondDay } from "../../../domain/common/types";
import { describeLivedDay } from "../train/trainCopy";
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

export const clock24 = (iso: string): string => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** The strip under YOU's header: the night, then its shift when one is known. */
export function describeNightStrip(day: Pick<BeyondDay, "startedAt" | "workContext"> | null, context: { text: string; basis: "recorded" | "schedule" | null }): string {
  if (!day) return context.text;
  if (day.workContext === "OFF") return capital(describeLivedDay(day));
  if (day.workContext === "WORK") return /shift/i.test(context.text) ? `${capital(describeLivedDay(day))} · ${capital(context.text)}` : capital(describeLivedDay(day));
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
