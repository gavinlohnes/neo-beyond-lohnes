import type { ReviewWeek, WeeklyCountFocus, WeeklyFocus } from "../domain/review/types";
import type { ReviewRow } from "./reviewOverview";
import { reviewMean } from "./reviewOverview";
import { mostRecentBoundaryAtOrBefore } from "./dayRollover";
import { livedDayBoundary } from "./livedDaySeries";

/** Latest fully closed Monday–Sunday lived-day week; never a rolling 7-day window. */
export function latestReviewWeek(now: Date): ReviewWeek {
  const boundary = mostRecentBoundaryAtOrBefore(now);
  const monday = livedDayBoundary(boundary, (boundary.getDay() + 6) % 7);
  return { start: livedDayBoundary(monday, 7).toISOString(), end: monday.toISOString() };
}
export function rowsForReviewWeek(rows: readonly ReviewRow[], week: ReviewWeek): ReviewRow[] {
  const start = Date.parse(week.start), end = Date.parse(week.end);
  return rows.filter((row) => Date.parse(row.start) >= start && Date.parse(row.start) < end);
}
export function summarizeReviewWeek(rows: readonly ReviewRow[]) {
  const known = (key: "weight" | "protein" | "calories" | "sleepHours") => rows.flatMap((row) => row[key] === undefined ? [] : [row[key]!]);
  const weights = known("weight"), protein = known("protein"), calories = known("calories"), sleep = known("sleepHours");
  return { recordedDays: rows.filter((row) => row.dayIds.length > 0).length,
    weightDays: weights.length, weightMean: reviewMean(weights), proteinDays: protein.length, proteinMean: reviewMean(protein),
    mealDays: calories.length, calorieMean: reviewMean(calories), sleepDays: sleep.length, sleepMean: reviewMean(sleep),
    sessions: rows.reduce((n, row) => n + row.sessions, 0),
  };
}
/** Options restate this week's counts only. No automatic plan change or escalating target. */
export function weeklyFocusOptions(rows: readonly ReviewRow[]): WeeklyFocus[] {
  const summary = summarizeReviewWeek(rows);
  const result: WeeklyFocus[] = [];
  if (summary.weightDays > 0) result.push({ kind: "WEIGHT_DAYS", target: summary.weightDays, text: `Log weight on ${summary.weightDays} ${summary.weightDays === 1 ? "day" : "days"}` });
  if (summary.proteinDays > 0) result.push({ kind: "PROTEIN_DAYS", target: summary.proteinDays, text: `Record protein on ${summary.proteinDays} ${summary.proteinDays === 1 ? "day" : "days"}` });
  if (summary.sessions > 0 && summary.sessions <= 14) result.push({ kind: "TRAINING_SESSIONS", target: summary.sessions, text: `Train ${summary.sessions} ${summary.sessions === 1 ? "time" : "times"}` });
  return result;
}
/**
 * A count, never success/failure, compliance scoring or an inferred outcome for a written focus. Protein target days
 * read each row's `proteinTargetMet`; brisk days come from the caller (Health Bridge's hours), undefined when unknown.
 */
export function countWeeklyFocus(focus: WeeklyFocus, rows: readonly ReviewRow[], briskDays?: number | null): number | undefined {
  const summary = summarizeReviewWeek(rows);
  switch (focus.kind) {
    case "WEIGHT_DAYS": return summary.weightDays;
    case "PROTEIN_DAYS": return summary.proteinDays;
    case "TRAINING_SESSIONS": return summary.sessions;
    case "PROTEIN_TARGET_DAYS": return rows.filter((r) => r.proteinTargetMet === true).length;
    case "BRISK_DAYS": return typeof briskDays === "number" ? briskDays : undefined;
    case "CUSTOM": return undefined;
  }
}

/**
 * GRAYSON-WEEKLY-ACTION-001 (Gavin 2026-11-25): focus options tied to his own targets, and at most one marked
 * "Suggested for your goal". Each is still a count (REVIEW-001's "logging or consistency" kind), never advice, and
 * nothing is chosen for him.
 */
export interface FocusTargets {
  /** His strength sessions a week (Nutrition targets), if set. */
  sessionsPerWeek?: number | undefined;
  /** The protein target the food diary shows, if known. */
  proteinTargetG?: number | undefined;
  /** His brisk goal in minutes, only when any brisk data exists (else the option stays hidden). */
  briskGoal?: number | undefined;
  /** His goal weight, for the protein line's why. */
  goalWeightLbs?: number | undefined;
}
export const DEFAULT_WEIGH_IN_DAYS = 4;
export const DEFAULT_PROTEIN_TARGET_DAYS = 5;
export const DEFAULT_BRISK_DAYS = 5;
/** Day counts run 1 to 7; sessions 1 to 14 (the saved schema's bounds). */
export const focusRange = (kind: WeeklyFocus["kind"]) => (kind === "TRAINING_SESSIONS" ? { min: 1, max: 14 } : { min: 1, max: 7 });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The words of a count focus at his number. */
export function focusText(focus: Pick<WeeklyCountFocus, "kind" | "target"> & { goal?: number }): string {
  switch (focus.kind) {
    case "WEIGHT_DAYS": return `Log weight on ${plural(focus.target, "day", "days")}`;
    case "PROTEIN_DAYS": return `Record protein on ${plural(focus.target, "day", "days")}`;
    case "TRAINING_SESSIONS": return `Train ${plural(focus.target, "time", "times")}`;
    case "PROTEIN_TARGET_DAYS": return `Reach your protein target on ${plural(focus.target, "day", "days")}`;
    case "BRISK_DAYS": return `Reach brisk ${focus.goal ?? 10} on ${plural(focus.target, "day", "days")}`;
  }
}
/** The same focus at another number (his stepper). */
export function withTarget(focus: WeeklyCountFocus, target: number): WeeklyCountFocus {
  const { min, max } = focusRange(focus.kind);
  const t = Math.min(max, Math.max(min, Math.round(target)));
  return { ...focus, target: t, text: focusText({ ...focus, target: t }) } as WeeklyCountFocus;
}

/** His goal-tied options. Without targets (old callers) this is the old list, restating the week. */
export function goalFocusOptions(rows: readonly ReviewRow[], targets: FocusTargets): WeeklyCountFocus[] {
  const summary = summarizeReviewWeek(rows);
  const out: WeeklyCountFocus[] = [];
  const train = targets.sessionsPerWeek ?? (summary.sessions > 0 && summary.sessions <= 14 ? summary.sessions : undefined);
  if (train !== undefined) out.push({ kind: "TRAINING_SESSIONS", target: train, text: focusText({ kind: "TRAINING_SESSIONS", target: train }) });
  if (targets.proteinTargetG !== undefined) out.push({ kind: "PROTEIN_TARGET_DAYS", target: DEFAULT_PROTEIN_TARGET_DAYS, text: focusText({ kind: "PROTEIN_TARGET_DAYS", target: DEFAULT_PROTEIN_TARGET_DAYS }) });
  out.push({ kind: "WEIGHT_DAYS", target: DEFAULT_WEIGH_IN_DAYS, text: focusText({ kind: "WEIGHT_DAYS", target: DEFAULT_WEIGH_IN_DAYS }) });
  if (targets.briskGoal !== undefined) out.push({ kind: "BRISK_DAYS", target: DEFAULT_BRISK_DAYS, goal: targets.briskGoal, text: focusText({ kind: "BRISK_DAYS", target: DEFAULT_BRISK_DAYS, goal: targets.briskGoal }) });
  // The old "Record protein" stays, so old focuses still read.
  if (summary.proteinDays > 0) out.push({ kind: "PROTEIN_DAYS", target: summary.proteinDays, text: focusText({ kind: "PROTEIN_DAYS", target: summary.proteinDays }) });
  return out;
}

export interface FocusSuggestion { focus: WeeklyCountFocus; why: string }
/** The week's counts the suggestion reads. */
export interface FocusWeekCounts { weightDays: number; sessions: number; proteinTargetDays?: number | undefined; briskDays?: number | null | undefined }
export function focusWeekCounts(rows: readonly ReviewRow[], briskDays?: number | null): FocusWeekCounts {
  const s = summarizeReviewWeek(rows);
  return { weightDays: s.weightDays, sessions: s.sessions, proteinTargetDays: rows.filter((r) => r.proteinTargetMet === true).length, briskDays };
}

/**
 * At most one suggestion, in the Mission review's order: weigh-ins, sessions against his plan, protein target days,
 * brisk days. None when every count is met. Pure.
 */
export function suggestWeeklyFocus(counts: FocusWeekCounts, targets: FocusTargets): FocusSuggestion | null {
  const make = (focus: WeeklyCountFocus, why: string): FocusSuggestion => ({ focus: { ...focus, suggested: true }, why });
  if (counts.weightDays < DEFAULT_WEIGH_IN_DAYS) {
    return make({ kind: "WEIGHT_DAYS", target: DEFAULT_WEIGH_IN_DAYS, text: focusText({ kind: "WEIGHT_DAYS", target: DEFAULT_WEIGH_IN_DAYS }) },
      `Your weight trend needs 8 weigh-ins over 14 days; you logged weight on ${plural(counts.weightDays, "day", "days")}.`);
  }
  const plan = targets.sessionsPerWeek;
  if (plan !== undefined && counts.sessions < plan) {
    return make({ kind: "TRAINING_SESSIONS", target: plan, text: focusText({ kind: "TRAINING_SESSIONS", target: plan }) },
      `Your plan is ${plan} a week; you did ${counts.sessions}.`);
  }
  if (targets.proteinTargetG !== undefined && counts.proteinTargetDays !== undefined && counts.proteinTargetDays < DEFAULT_PROTEIN_TARGET_DAYS) {
    const goal = targets.goalWeightLbs !== undefined ? ` It helps keep muscle on the way to ${Math.round(targets.goalWeightLbs)} lb.` : "";
    return make({ kind: "PROTEIN_TARGET_DAYS", target: DEFAULT_PROTEIN_TARGET_DAYS, text: focusText({ kind: "PROTEIN_TARGET_DAYS", target: DEFAULT_PROTEIN_TARGET_DAYS }) },
      `You reached it on ${plural(counts.proteinTargetDays, "day", "days")}.${goal}`);
  }
  if (targets.briskGoal !== undefined && typeof counts.briskDays === "number" && counts.briskDays < DEFAULT_BRISK_DAYS) {
    return make({ kind: "BRISK_DAYS", target: DEFAULT_BRISK_DAYS, goal: targets.briskGoal, text: focusText({ kind: "BRISK_DAYS", target: DEFAULT_BRISK_DAYS, goal: targets.briskGoal }) },
      `You reached it on ${plural(counts.briskDays, "day", "days")}.`);
  }
  return null;
}
