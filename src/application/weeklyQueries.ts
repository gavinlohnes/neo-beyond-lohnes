import { db } from "../persistence/db";
import type { PerformedSet } from "../domain/workout/types";
import { WORKOUT_TEMPLATES } from "../domain/workout/types";
import { fixedExerciseNames } from "../domain/workout/routineEdit";
import { getUndoneSetIds } from "./trainQueries";
import { byLoggedOrder, findSessionRecords, type PersonalRecord } from "./personalRecordQueries";
import { getBodyweightHistory, projectGoalDate, type GoalProjection } from "./bodyTrendQueries";
import { getEffectiveProteinTargetG, getNutritionTargets } from "./nutritionTargetQueries";
import { getQuitHabit } from "./quitQueries";
import { getDayProteinTotalG, getSchedulePattern } from "./queries";
import { getCustomExercises, getExerciseNames } from "./exerciseLibraryQueries";
import { getDaySummaries } from "./dayLedgerQueries";
import { summarizeBurden, type BurdenSummary } from "../engine/dayLedger";
import { projectRibbon, type RibbonDay } from "../engine/ribbon";
import { projectFindings, type FindingsResult } from "../engine/findings";
import { lightWeekSessionIds } from "./trainingBlockState";
import { getAnsweredDayIds, getPartialDayIds } from "./foodDayMark";
import { projectExpenditure, type ExpenditureReadout } from "../engine/expenditure";
import { proposeCalorieTarget, WEIGHT_MAX_AGE_DAYS, type CalorieProposal, type CurrentWeight } from "./targetProposal";
import { projectPersonalBaselines, type PersonalBaseline } from "../engine/personalBaselines";
import { getCustomTemplates } from "./customTemplateQueries";
import { burnedByPeriod, recentPeriods } from "../domain/health/measuredSeries";

import { finishedLivedDays, groupLivedDays, inLivedDayWindow } from "../engine/livedDaySeries";
import { SHORT_DAY_SHARE, usualDayMedian, type ShortDay } from "../engine/monthlyReview";
import { getStrengthGuardrail, type StrengthGuardrail } from "./strengthGuardrailQueries";
import { getEffectiveWorkoutSessions, shiftMovedSets } from "./effectiveSessions";
import { getWeeklyShots, type WeeklyShots } from "./shotLogInsights";

export function weeklyLogging(summaries: Parameters<typeof groupLivedDays>[0], partial: ReadonlySet<string>, answered: ReadonlySet<string>, now: Date) {
  const week = finishedLivedDays(now, 0, 7);
  const month = finishedLivedDays(now, 0, 28);
  const eligible = [...groupLivedDays(summaries).values()].filter((day) => inLivedDayWindow(day.livedDayStart, month) &&
    day.records.some((row) => row.kcal !== undefined) && day.records.every((row) => !partial.has(row.beyondDayId)));
  const totals = eligible.map((day) => ({ livedDayStart: day.livedDayStart, kcal: day.records.reduce((sum, row) => sum + (row.kcal ?? 0), 0) }));
  const recorded = eligible.filter((day) => inLivedDayWindow(day.livedDayStart, week));
  const usual = usualDayMedian(totals);
  const short = usual === undefined ? [] : recorded.flatMap((day) => {
    const kcal = day.records.reduce((sum, row) => sum + (row.kcal ?? 0), 0);
    if (kcal >= usual * SHORT_DAY_SHARE) return [];
    return day.records.flatMap((row) => row.kcal !== undefined && !answered.has(row.beyondDayId)
      ? [{ beyondDayId: row.beyondDayId, livedDayStart: day.livedDayStart, kcal: row.kcal }] : []);
  }).sort((a, b) => a.livedDayStart.localeCompare(b.livedDayStart));
  return { logged: recorded.length, enough: recorded.length >= 5 && new Set(short.map((day) => day.livedDayStart)).size < 2, short };
}

/**
 * Drop 7 (weekly check-in, owner approval 2026-10-01). One read-only summary
 * of the last 7 days (rolling, which fits shift work better than Mon–Sun),
 * derived entirely from what's already logged: nothing stored, nothing fed
 * to the Engine. Adherence-neutral: every section reports facts, and a
 * section with too little data says so instead of grading anything.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WeeklySummary {
  weight: {
    avgLbs?: number;
    /** This week's average minus last week's, when both weeks have weigh-ins. */
    changeLbs?: number;
    weighIns: number;
    goalWeightLbs?: number;
    projection: GoalProjection;
  };
  training: {
    workouts: number;
    records: { exerciseName: string; record: PersonalRecord }[];
  };
  quit?: {
    habitName: string;
    cleanDays: number;
    savedUsd?: number;
  };
  /** GRAYSON-SHOT-LOG-001 L15b: only while Shot log is on. Read-only, no grade. */
  shots?: WeeklyShots;
  protein: {
    /** Average over days in the window that logged any protein. */
    avgGrams?: number;
    daysLogged: number;
    targetGrams?: number;
  };
  /** Burden Meter (Drop 1): what BEYOND asked for this week, from the Day Ledger. */
  burden: BurdenSummary;
  /**
   * The Ribbon (2026-10-03): the last 28 lived days from the Day Ledger, with
   * the display name for each workout template that appears, and the protein
   * target the Ribbon's protein row is drawn against (today's, labelled).
   */
  ribbon: { days: RibbonDay[]; templateLabels: Record<string, string>; proteinTargetG?: number };
  /**
   * Read-only findings (2026-10-03): counts over the Day Ledger and logged
   * sets, with each exercise's display name. Nothing stored, nothing fed to
   * the Engine.
   */
  findings: FindingsResult & { exerciseNames: Record<string, string> };
  /**
   * Expenditure readout (Drop 6, 2026-10-03): a read-only estimated range
   * from logged meals and the weight trend over the last 28 days — or what
   * it's still waiting for. Feeds nothing.
   */
  expenditure: ExpenditureReadout;
  /**
   * GARMIN-005: Garmin's average total burned per finished lived day over the same 28 days, shown
   * beside the weight-trend estimate so the two can be compared. Null without Garmin calories.
   */
  garminBurned: { averageKcal: number; days: number } | null;
  /**
   * TARGET-PROPOSAL-001: the calorie target BEYOND offers this week from the estimate above and your goal weight and
   * weekly rate, or what it's waiting for. Saving it is the operator's own edit; nothing here writes.
   */
  calorieProposal: CalorieProposal;
  logging: { logged: number; enough: boolean; short: ShortDay[] };
  strengthGuardrail: StrengthGuardrail | null;
  /**
   * YOUR USUAL (FOUNDATION-A-F1, 2026-10-04): the last 7 finished lived days
   * against Gavin's own usual range for main sleep, water and protein, per
   * work day / day off — or what each is still learning. Feeds nothing.
   */
  baselines: PersonalBaseline[];
}

function inWindow(iso: string | undefined, start: number, end: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t > start && t <= end;
}

function average(values: number[]): number | undefined {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

export async function getWeeklySummary(now: Date = new Date()): Promise<WeeklySummary> {
  const end = now.getTime();
  const start = end - 7 * DAY_MS;
  const prevStart = start - 7 * DAY_MS;

  // Weight
  const history = await getBodyweightHistory();
  const thisWeek = history.filter((w) => inWindow(w.recordedAt, start, end)).map((w) => w.weightLbs);
  const lastWeek = history.filter((w) => inWindow(w.recordedAt, prevStart, start)).map((w) => w.weightLbs);
  const avgLbs = average(thisWeek);
  const prevAvg = average(lastWeek);
  const targets = await getNutritionTargets();
  const goalWeightLbs = targets.goalWeightLbs;

  // Training: sessions finished in the window, and the records they set,
  // judged against everything logged in earlier sessions only.
  const allSessions = await getEffectiveWorkoutSessions();
  const sessions = allSessions
    .filter((s) => s.status === "COMPLETED" || s.status === "PARTIAL")
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const undone = await getUndoneSetIds();
  const allSets = await shiftMovedSets(((await db.performedSets.toArray()) as unknown as PerformedSet[]).filter((s) => !undone.has(s.id) && s.setKind !== "WARMUP"));
  const setsBySession = new Map<string, PerformedSet[]>();
  for (const set of allSets) {
    const list = setsBySession.get(set.sessionId) ?? [];
    list.push(set);
    setsBySession.set(set.sessionId, list);
  }
  // GRAYSON-ROUTINE-EDIT-001: A, B and C, then the bundled library (a routine can hold either).
  const names = fixedExerciseNames();
  for (const ex of await getCustomExercises({ includeArchived: true })) names.set(ex.id, ex.name);
  // GRAYSON-OPEN-LIBRARY-001 (review of #750): an open exercise is named by the routine or workout that held it.
  for (const [id, name] of Object.entries(await getExerciseNames())) if (!names.has(id)) names.set(id, name);
  const priorSets: PerformedSet[] = [];
  let workouts = 0;
  const records: WeeklySummary["training"]["records"] = [];
  for (const session of sessions) {
    const sets = setsBySession.get(session.id) ?? [];
    if (inWindow(session.endedAt ?? session.startedAt, start, end)) {
      workouts += 1;
      const found = findSessionRecords(priorSets, sets);
      for (const set of [...sets].sort(byLoggedOrder)) {
        const record = found.get(set.id);
        if (record) records.push({ exerciseName: names.get(set.exerciseId) ?? set.exerciseId, record });
      }
    }
    priorSets.push(...sets);
  }
  // One line per exercise: each later record beats the earlier ones, so the latest is the week's best.
  const bestPerExercise = new Map<string, WeeklySummary["training"]["records"][number]>();
  for (const r of records) {
    bestPerExercise.delete(r.exerciseName);
    bestPerExercise.set(r.exerciseName, r);
  }

  // Quit tracker
  const habit = await getQuitHabit();
  let quit: WeeklySummary["quit"];
  if (habit) {
    const cleanEvents = await db.events.where("type").equals("CLEAN_DAY_LOGGED").toArray();
    const dayIds = [...new Set(cleanEvents.flatMap((e) => (e.beyondDayId ? [e.beyondDayId] : [])))];
    const days = await db.beyondDays.bulkGet(dayIds);
    const cleanDays = days.filter((d) => d && inWindow(d.startedAt, start, end)).length;
    quit = {
      habitName: habit.name,
      cleanDays,
      ...(habit.dailyCostUsd !== undefined ? { savedUsd: habit.dailyCostUsd * cleanDays } : {}),
    };
  }

  // Protein: protein-only logs plus meal protein, per BeyondDay begun in the window.
  const windowDays = (await db.beyondDays.toArray()).filter((d) => inWindow(d.startedAt, start, end));
  const dailyProtein: number[] = [];
  for (const day of windowDays) {
    const grams = await getDayProteinTotalG(day.id);
    if (grams > 0) dailyProtein.push(grams);
  }
  const avgGrams = average(dailyProtein);
  const targetGrams = await getEffectiveProteinTargetG();

  // Burden Meter: the same BeyondDays begun in the window, read from the Day Ledger.
  const daySummaries = await getDaySummaries();
  const burden = summarizeBurden(daySummaries.filter((d) => inWindow(d.startedAt, start, end)));

  // The Ribbon: built-in templates show as A/B/C, custom ones by their own name.
  const ribbonDays = projectRibbon(daySummaries, now);
  const templateLabels: Record<string, string> = {};
  for (const id of Object.keys(WORKOUT_TEMPLATES)) templateLabels[id] = id;
  for (const t of await getCustomTemplates({ includeArchived: true })) templateLabels[t.id] = t.name;

  // Read-only findings: the same ledger, plus every logged set (undone ones removed).
  // GRAYSON-BLOCK-CYCLE-001: a light week's sets (fewer by plan) aren't evidence of a stall.
  const lightIds = await lightWeekSessionIds();
  const findings = projectFindings({ summaries: daySummaries, sets: allSets.filter((s) => !lightIds.has(s.sessionId)), schedule: await getSchedulePattern(), now });
  const exerciseNames: Record<string, string> = {};
  for (const f of findings.findings) {
    if (f.kind === "STALL" || f.kind === "EXERCISE_STORY") exerciseNames[f.exerciseId] = names.get(f.exerciseId) ?? f.exerciseId;
  }

  // GRAYSON-MISSION-REVIEW-001 slice A: days he marked not fully logged leave the burn estimate's intake.
  const [partial, answered, strengthGuardrail] = await Promise.all([getPartialDayIds(), getAnsweredDayIds(), getStrengthGuardrail(now, history, targets, allSessions, allSets)]);
  const expenditure = projectExpenditure(daySummaries, history, now, partial);
  const shots = await getWeeklyShots(now).catch(() => null);
  return {
    weight: {
      ...(avgLbs !== undefined ? { avgLbs } : {}),
      ...(avgLbs !== undefined && prevAvg !== undefined ? { changeLbs: avgLbs - prevAvg } : {}),
      weighIns: thisWeek.length,
      ...(goalWeightLbs !== undefined ? { goalWeightLbs } : {}),
      projection: projectGoalDate(history, goalWeightLbs),
    },
    training: { workouts, records: [...bestPerExercise.values()] },
    ...(quit ? { quit } : {}),
    ...(shots ? { shots } : {}),
    protein: {
      ...(avgGrams !== undefined ? { avgGrams } : {}),
      daysLogged: dailyProtein.length,
      ...(targetGrams !== undefined ? { targetGrams } : {}),
    },
    burden,
    ribbon: {
      days: ribbonDays,
      templateLabels,
      ...(targetGrams !== undefined ? { proteinTargetG: targetGrams } : {}),
    },
    findings: { ...findings, exerciseNames },
    expenditure,
    garminBurned: await getGarminBurned(end),
    logging: weeklyLogging(daySummaries, partial, answered, now),
    strengthGuardrail,
    calorieProposal: proposeCalorieTarget(expenditure, targets, currentWeight(avgLbs, history, end)),
    baselines: projectPersonalBaselines(daySummaries, now),
  };
}

/** TARGET-PROPOSAL-002: this week's average weigh-in, else the latest one from the last 14 days, else none. */
function currentWeight(avgLbs: number | undefined, history: readonly { recordedAt: string; weightLbs: number }[], end: number): CurrentWeight | undefined {
  if (avgLbs !== undefined) return { lbs: avgLbs, basis: "WEEK_AVERAGE" };
  const latest = history.filter((w) => Date.parse(w.recordedAt) <= end).at(-1);
  return latest && end - Date.parse(latest.recordedAt) <= WEIGHT_MAX_AGE_DAYS * DAY_MS ? { lbs: latest.weightLbs, basis: "LATEST", at: latest.recordedAt } : undefined;
}

async function getGarminBurned(now: number): Promise<WeeklySummary["garminBurned"]> {
  const [days, hours] = await Promise.all([db.beyondDays.toArray(), db.externalActivityHours.toArray()]);
  if (!hours.some((h) => h.totalCaloriesKcal != null)) return null;
  const finished = burnedByPeriod(recentPeriods(days, now, 29), hours, now).filter((p) => !p.partial && p.value !== null);
  const averageKcal = average(finished.map((p) => p.value!));
  return averageKcal === undefined ? null : { averageKcal: Math.round(averageKcal), days: finished.length };
}
