import type { BeyondDay } from "../domain/common/types";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatDate } from "./formatDate";

/**
 * P-TIME A3 (his pick, 2026-12-13): one day label everywhere on night shift. A lived day runs 16:30 to 16:30, so a
 * day opened at 02:00 Sunday, or a log at 01:30, belongs to the night that started Saturday and reads "Sat, Dec 12"
 * on every tab, as TODAY's header already does (his day rule, "Go with that"). Copied from TRAIN's
 * `describeLivedDay` in `trainCopy.ts` (sprint rule S6), which TRAIN's builder then points at this file; this copy
 * also settles a start time onto its night first, so a day that opened after midnight can't name the next date.
 * Only the words change: no record moves to another day.
 */
export function livedDayDate(startedAt: string | Date): string {
  const night = mostRecentBoundaryAtOrBefore(startedAt instanceof Date ? startedAt : new Date(startedAt));
  return formatDate(night, "en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** The lived day as he knows it: "work night Sat, Dec 12", "day off Sun, Dec 13", or just "Mon, Dec 14". */
export function describeLivedDay(day: Pick<BeyondDay, "startedAt" | "workContext">): string {
  return `${day.workContext === "WORK" ? "work night " : day.workContext === "OFF" ? "day off " : ""}${livedDayDate(day.startedAt)}`;
}
