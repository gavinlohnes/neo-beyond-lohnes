import { z } from "zod";
import { db } from "../persistence/db";
import { getReviewOverview } from "./reviewOverviewQueries";
import { byTimeThenSeq } from "./queries";
import {
  latestReviewWeek, rowsForReviewWeek, summarizeReviewWeek, countWeeklyFocus, goalFocusOptions, suggestWeeklyFocus,
  focusWeekCounts, type FocusTargets,
} from "../engine/weeklyReview";
import type { ReviewRow } from "../engine/reviewOverview";
import type { ReviewWeek, WeeklyFocus, WeeklyReviewRecord } from "../domain/review/types";
import { BRISK_GOAL_RANGE } from "../domain/health/briskMinutes";
import { getEffectiveProteinTargetG, getNutritionTargets } from "./nutritionTargetQueries";
import { getPartialDayIds } from "./foodDayMark";
import { getBriskWeek } from "./measuredQueries";
import { readBriskSettings } from "./briskPrefs";

const text = z.string().trim().max(1000);
/** GRAYSON-WEEKLY-ACTION-001: the focus he saved was the one suggested for his goal (the receipt says so). */
const suggested = z.literal(true).optional();
export const weeklyFocusSchema = z.union([
  z.object({ kind: z.enum(["WEIGHT_DAYS", "PROTEIN_DAYS", "PROTEIN_TARGET_DAYS"]), target: z.number().int().min(1).max(7), text: text.min(1), suggested }),
  z.object({ kind: z.literal("TRAINING_SESSIONS"), target: z.number().int().min(1).max(14), text: text.min(1), suggested }),
  z.object({ kind: z.literal("BRISK_DAYS"), target: z.number().int().min(1).max(7), goal: z.number().int().min(BRISK_GOAL_RANGE.min).max(BRISK_GOAL_RANGE.max), text: text.min(1), suggested }),
  z.object({ kind: z.literal("CUSTOM"), text: text.min(1) }),
]);
export const weeklyReviewPayloadSchema = z.object({
  weekStart: z.string().datetime(), weekEnd: z.string().datetime(), note: z.string().trim().max(4000),
  focus: weeklyFocusSchema.nullable(), supersedes: z.string().min(1).optional(),
}).refine((payload) => {
  const hours = (Date.parse(payload.weekEnd) - Date.parse(payload.weekStart)) / 3_600_000;
  return hours >= 166 && hours <= 170;
}, "A review must cover one calendar week.");
export async function getWeeklyReviewRecords(): Promise<WeeklyReviewRecord[]> {
  const events = await db.events.where("type").equals("WEEKLY_REVIEW_SAVED").toArray();
  return events.sort((a, b) => byTimeThenSeq(b.recordedAt, b.seq, a.recordedAt, a.seq) || a.id.localeCompare(b.id)).map((event) => {
    const parsed = weeklyReviewPayloadSchema.safeParse(event.payload);
    if (!parsed.success) throw new Error("A saved weekly review could not be read. Your records have not been changed.");
    const { supersedes, ...payload } = parsed.data;
    return { ...payload, ...(supersedes ? { supersedes } : {}), id: event.id, recordedAt: event.recordedAt, ...(event.seq !== undefined ? { seq: event.seq } : {}) };
  });
}
export function findWeekReview(records: readonly WeeklyReviewRecord[], week: ReviewWeek) {
  return records.find((record) => record.weekStart === week.start && record.weekEnd === week.end);
}
/** A cheap readiness read: no full-history ledger calculation on TODAY. */
export async function getWeeklyReviewReadiness(now = new Date()) {
  const week = latestReviewWeek(now);
  const [records, days] = await Promise.all([getWeeklyReviewRecords(), db.beyondDays.where("startedAt").between(week.start, week.end, true, false).toArray()]);
  return { week, saved: findWeekReview(records, week), ready: !findWeekReview(records, week) && days.some((day) => day.status === "ENDED") };
}
/**
 * GRAYSON-WEEKLY-ACTION-001: his targets for the focus options, and each row marked when its recorded protein reached
 * the target the food diary shows on a day not marked "Not fully logged".
 */
async function focusInputs(overviewRows: readonly ReviewRow[], sessionsPerWeek: number | undefined) {
  const [proteinTargetG, partial, targets] = await Promise.all([getEffectiveProteinTargetG(), getPartialDayIds(), getNutritionTargets()]);
  const rows = overviewRows.map((row) => ({
    ...row,
    proteinTargetMet: proteinTargetG !== undefined && row.protein !== undefined && row.protein >= proteinTargetG && !row.dayIds.some((id) => partial.has(id)),
  }));
  const focusTargets: FocusTargets = { sessionsPerWeek, proteinTargetG, goalWeightLbs: targets.goalWeightLbs };
  return { rows, focusTargets };
}
/** Brisk days that reached a goal in [from, to); null when Health Bridge counted no hour there (the option stays hidden). */
async function briskDaysBetween(from: string, to: string, goal?: number): Promise<number | null> {
  const settings = readBriskSettings();
  const week = await getBriskWeek(Date.parse(from), Date.parse(to), goal === undefined ? settings : { ...settings, goal }).catch(() => null);
  return week ? week.reached : null;
}
const briskGoalOf = (focus: WeeklyFocus | null | undefined) => (focus?.kind === "BRISK_DAYS" ? focus.goal : undefined);

export async function getWeeklyReviewState(now = new Date()) {
  const week = latestReviewWeek(now);
  const [overview, records] = await Promise.all([getReviewOverview(now), getWeeklyReviewRecords()]);
  const { rows: marked, focusTargets } = await focusInputs(overview.rows, overview.strengthSessionsTargetPerWeek);
  const rows = rowsForReviewWeek(marked, week);
  const previous = records.find((record) => record.weekEnd === week.start);
  const summary = summarizeReviewWeek(rows);
  const brisk = await briskDaysBetween(week.start, week.end);
  const targets: FocusTargets = { ...focusTargets, ...(brisk !== null ? { briskGoal: readBriskSettings().goal } : {}) };
  // A saved brisk focus counts against its own goal; read again only when that goal differs from today's.
  const previousGoal = briskGoalOf(previous?.focus);
  const previousBrisk = previousGoal !== undefined && previousGoal !== readBriskSettings().goal ? await briskDaysBetween(week.start, week.end, previousGoal) : brisk;
  return { week, rows, summary, saved: findWeekReview(records, week),
    /** Without his targets this is the old list; with them, the goal-tied list. */
    options: goalFocusOptions(rows, targets),
    suggestion: suggestWeeklyFocus(focusWeekCounts(rows, brisk), targets),
    previousFocus: previous?.focus ?? null,
    previousFocusCount: previous?.focus ? countWeeklyFocus(previous.focus, rows, previousBrisk) : undefined,
    history: records.filter((record, index) => records.findIndex((other) => other.weekStart === record.weekStart) === index),
  };
}
export type WeeklyReviewState = Awaited<ReturnType<typeof getWeeklyReviewState>>;

/**
 * GRAYSON-WEEKLY-ACTION-001: "This week's focus: Train 4 times. 2 so far." The focus saved in the latest review is
 * for the week after it; its count so far uses the same count the review uses next week, over the days recorded since.
 * Null when no focus is chosen. A written focus has no count.
 */
export async function getWeeklyFocusSoFar(now = new Date()): Promise<{ focus: WeeklyFocus; count: number | undefined } | null> {
  const reviewed = latestReviewWeek(now);
  const records = await getWeeklyReviewRecords();
  const focus = findWeekReview(records, reviewed)?.focus;
  if (!focus) return null;
  if (focus.kind === "CUSTOM") return { focus, count: undefined };
  const overview = await getReviewOverview(now);
  const { rows: marked } = await focusInputs(overview.rows, overview.strengthSessionsTargetPerWeek);
  const thisWeek = { start: reviewed.end, end: new Date(Date.parse(reviewed.end) + 8 * 86_400_000).toISOString() };
  const rows = rowsForReviewWeek(marked, thisWeek);
  const brisk = focus.kind === "BRISK_DAYS" ? await briskDaysBetween(reviewed.end, new Date(now).toISOString(), focus.goal) : null;
  return { focus, count: countWeeklyFocus(focus, rows, brisk) };
}
