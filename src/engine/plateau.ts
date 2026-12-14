import type { NutritionTargets } from "../domain/common/types";
import { UNUSUAL_SPECS, usualRange } from "../domain/health/unusual";
import { KCAL_PER_LB } from "./expenditure";
import { DEFAULT_STRENGTH_GUARDRAIL } from "./strengthGuardrail";

/**
 * GRAYSON-PLATEAU-001 L6b (Part 2): the stall rule and the one fix a week. Pure: the application layer gathers each
 * finished week's trend, logging and work nights, and the measured steps, sleep and resting heart rate; this decides
 * the state and the first fix that applies. It never writes, never feeds the Engine, and never changes the calorie
 * proposal's maths (`application/targetProposal.ts`). The Weekly check-in's THIS WEEK and Delta's weekly review both
 * read the same result, so they never disagree.
 *
 * Garmin data (steps, sleep, resting heart rate) can only replace a calorie cut with a gentler ask or hold a cut
 * back. It never opens a stall, deepens or starts a cut, or changes pace, protein or training (GARMIN-003).
 */

export type FixOrder = "CALORIES_FIRST" | "SLEEP_STEPS_FIRST";

export const DEFAULT_PLATEAU = {
  stallWeeks: 3,
  underShare: 0.5,
  loggedDaysNeeded: 5,
  stepCapKcal: 150,
  proteinFirstPercent: 90,
  stepDropPercent: 15,
  sleepFloorHours: 6.5,
  restingHoldOn: true,
  restingMinDays: 4,
  shiftAllowancePercent: 3,
  startPacePercent: 0.75,
  maximumPacePercent: 1,
  fixOrder: "CALORIES_FIRST" as FixOrder,
} as const;

/** Each choice the Plateau settings offer, so the screen and the schema never drift. */
export const PLATEAU_CHOICES = {
  stallWeeks: [2, 3, 4, 5],
  underShare: [0.25, 0.5, 0.75],
  loggedDaysNeeded: [3, 4, 5, 6, 7],
  stepCapKcal: [100, 150, 200, 250],
  proteinFirstPercent: [80, 85, 90, 95, 100],
  stepDropPercent: [10, 15, 20, 25, 30],
  sleepFloorHours: [5.5, 6, 6.5, 7, 7.5],
  restingMinDays: [3, 4, 5, 6, 7],
  shiftAllowancePercent: [0, 1, 2, 3, 4, 5],
  startPacePercent: [0.5, 0.75, 1],
  minimumPacePercent: [0.25, 0.5, 0.75],
  maximumPacePercent: [0.75, 1, 1.25],
} as const;

/** The pace steps SET MY OWN offers (Part 2 section 9: 0.25 a step). */
export const PACE_STEP = 0.25;

type Stored = NonNullable<NutritionTargets["plateau"]>;
export interface PlateauSettings {
  strengthGuardrailOn: boolean; fallingSessions: number; slowByPoints: number; minimumPacePercent: number;
  stallWeeks: number; underShare: number; loggedDaysNeeded: number; stepCapKcal: number; proteinFirstPercent: number;
  stepDropPercent: number; sleepFloorHours: number; restingHoldOn: boolean; restingMinDays: number;
  shiftAllowancePercent: number; startPacePercent: number; maximumPacePercent: number; fixOrder: FixOrder;
}

/** The saved settings over the defaults: a row or backup from before L6b reads as the defaults. */
export function plateauSettings(stored: Stored | undefined): PlateauSettings {
  const merged: Record<string, unknown> = { ...DEFAULT_STRENGTH_GUARDRAIL, ...DEFAULT_PLATEAU };
  for (const [key, value] of Object.entries(stored ?? {})) if (value !== undefined) merged[key] = value;
  return merged as unknown as PlateauSettings;
}

// ---- 6. The stall rule ----

export interface PlateauWeekInput {
  /** The trend at the week's start and at its last weigh-in; null when the week has no trend. */
  trend: { startLbs: number; endLbs: number } | null;
  /** Lived days in the week he declared WORK. */
  workNights: number;
  /** The logging check passed for this week (logged days and short days, with his setting). */
  loggingOk: boolean;
  /** A rough week (COMEBACK-001 Part B) covers a lived day in it: it never counts as a stalled week. */
  rough?: boolean | undefined;
}

export interface WeekVerdict {
  lossLbs: number;
  /** pace % × trend weight, less the shift allowance; never below 0. */
  targetLbs: number;
  under: boolean;
}

/**
 * One finished week against his pace. The shift allowance takes `shiftAllowancePercent` of maintenance off the expected
 * burn for each work-night lived day, and only lowers the target change used here: it never touches the burn estimate
 * shown or the calorie proposal. With no estimate there is no allowance.
 */
export function weekVerdict(week: PlateauWeekInput, pacePercent: number, maintenanceKcal: number | undefined, settings: PlateauSettings): WeekVerdict | null {
  if (!week.trend) return null;
  const lossLbs = week.trend.startLbs - week.trend.endLbs;
  const allowanceLbs = maintenanceKcal === undefined ? 0 : week.workNights * maintenanceKcal * settings.shiftAllowancePercent / 100 / KCAL_PER_LB;
  const targetLbs = Math.max(0, week.trend.startLbs * pacePercent / 100 - allowanceLbs);
  return { lossLbs, targetLbs, under: targetLbs > 0 && lossLbs < targetLbs * settings.underShare };
}

export type StallState =
  | { kind: "NO_PACE" }
  /** The newest finished week has no trend yet. */
  | { kind: "WAITING" }
  | { kind: "ON_PACE"; week: WeekVerdict }
  /** The newest finished week was a rough week: it doesn't count toward a stall. */
  | { kind: "ROUGH"; week: WeekVerdict }
  /** 1 week under. */
  | { kind: "WATER"; week: WeekVerdict }
  /** 2 or more under, short of a stall. */
  | { kind: "WATCHING"; weeksUnder: number; weeksLeft: number; week: WeekVerdict }
  | { kind: "STALL"; weeksUnder: number; week: WeekVerdict };

/**
 * `weeks` newest first. Counts the run of weeks under, newest backward. An older week whose logging check failed ends
 * the run (its number can't be trusted), and so does a week with no trend or a rough week (COMEBACK-001 section 8: L6b
 * doesn't count a rough week as a stalled week). The newest week's own logging doesn't end
 * the run: a stall with this week's logging short opens the data fix, which asks him to fill in the short days first.
 */
export function stallState(weeks: readonly PlateauWeekInput[], pacePercent: number | undefined, maintenanceKcal: number | undefined, settings: PlateauSettings): StallState {
  if (pacePercent === undefined) return { kind: "NO_PACE" };
  const newest = weeks[0] && weekVerdict(weeks[0], pacePercent, maintenanceKcal, settings);
  if (!newest) return { kind: "WAITING" };
  if (weeks[0]?.rough) return { kind: "ROUGH", week: newest };
  let under = 0;
  for (const [i, week] of weeks.entries()) {
    const verdict = i === 0 ? newest : weekVerdict(week, pacePercent, maintenanceKcal, settings);
    if (!verdict?.under || week.rough || (i > 0 && !week.loggingOk)) break;
    under++;
    if (under >= settings.stallWeeks) break;
  }
  if (under === 0) return { kind: "ON_PACE", week: newest };
  if (under >= settings.stallWeeks) return { kind: "STALL", weeksUnder: under, week: newest };
  if (under === 1) return { kind: "WATER", week: newest };
  return { kind: "WATCHING", weeksUnder: under, weeksLeft: settings.stallWeeks - under, week: newest };
}

// ---- 7. One fix a week, in a fixed order ----

export interface FixInput {
  state: StallState;
  settings: PlateauSettings;
  /** L6a's strength guardrail applies this week (it runs every week, stall or not). */
  guardrail: boolean;
  /** No pace is saved while he is aiming to lose (a goal weight under his weight): the first fix is setting one. */
  paceWanted: boolean;
  /** This week's logging check. */
  loggingOk: boolean;
  /** Weigh-ins in this week marked "doesn't count". */
  excludedWeighIns: number;
  protein: { avgGrams?: number | undefined; targetGrams?: number | undefined };
  /** The existing calorie proposal: `applies` when it offers a new number, `cuts` when that number is lower. */
  proposal: { applies: boolean; cuts: boolean };
  /** Lowest Garmin resting heart rate per measured lived day: the finished week, and the up to 28 before it. */
  resting: { week: readonly number[]; before: readonly number[] };
  /** Garmin steps per measured lived day: the last 14, and the 28 before them. */
  steps: { recent: readonly number[]; before: readonly number[] };
  /** Main sleep (3 h or more) per measured lived day, minutes, over the last 14 lived days. */
  sleepMinutes: readonly number[];
}

export type PlateauFix =
  | { kind: "GUARDRAIL" }
  | { kind: "SET_PACE"; pacePercent: number }
  | { kind: "NONE" }
  | { kind: "DATA"; shortLogging: boolean; excludedWeighIns: number }
  | { kind: "PROTEIN"; avgGrams: number; targetGrams: number }
  | { kind: "RECOVERY"; medianBpm: number; low: number; high: number }
  | { kind: "CALORIES" }
  | { kind: "STEPS"; dropPercent: number; usualSteps: number }
  | { kind: "SLEEP"; avgMinutes: number };

/** Step comparison needs this many measured days on each side. */
export const STEP_DAYS_NEEDED = 10;
/** Sleep average needs this many measured nights of the 14 (mine, no source). */
export const SLEEP_NIGHTS_NEEDED = 7;

const mean = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** 2c: the week's median above the top of his usual range. Null when it doesn't hold. */
export function restingHold(resting: FixInput["resting"], settings: PlateauSettings): Extract<PlateauFix, { kind: "RECOVERY" }> | null {
  if (!settings.restingHoldOn || resting.week.length < settings.restingMinDays) return null;
  const range = usualRange(resting.before, UNUSUAL_SPECS.resting);
  if (!range) return null;
  const medianBpm = median(resting.week);
  return medianBpm > range.high ? { kind: "RECOVERY", medianBpm: Math.round(medianBpm), low: range.low, high: range.high } : null;
}

export function stepsFix(steps: FixInput["steps"], settings: PlateauSettings): Extract<PlateauFix, { kind: "STEPS" }> | null {
  if (steps.recent.length < STEP_DAYS_NEEDED || steps.before.length < STEP_DAYS_NEEDED) return null;
  const usual = mean(steps.before), recent = mean(steps.recent);
  if (usual <= 0) return null;
  const drop = (usual - recent) / usual * 100;
  return drop > settings.stepDropPercent ? { kind: "STEPS", dropPercent: Math.round(drop), usualSteps: Math.round(usual / 100) * 100 } : null;
}

export function sleepFix(minutes: readonly number[], settings: PlateauSettings): Extract<PlateauFix, { kind: "SLEEP" }> | null {
  if (minutes.length < SLEEP_NIGHTS_NEEDED) return null;
  const avg = mean(minutes);
  return avg < settings.sleepFloorHours * 60 ? { kind: "SLEEP", avgMinutes: Math.round(avg) } : null;
}

/** Delta's starting pace, kept inside his slowest and fastest pace (section 9: never a pace outside his bounds). */
export function suggestedPace(settings: Pick<PlateauSettings, "startPacePercent" | "minimumPacePercent" | "maximumPacePercent">): number {
  return Math.min(Math.max(settings.startPacePercent, settings.minimumPacePercent), Math.max(settings.minimumPacePercent, settings.maximumPacePercent));
}

/** The first fix that applies, and only that one. */
export function firstFix(input: FixInput): PlateauFix {
  const { state, settings } = input;
  if (input.guardrail) return { kind: "GUARDRAIL" };
  if (state.kind === "NO_PACE") return input.paceWanted ? { kind: "SET_PACE", pacePercent: suggestedPace(settings) } : { kind: "NONE" };
  if (state.kind !== "STALL") return { kind: "NONE" };
  if (!input.loggingOk || input.excludedWeighIns > 1) return { kind: "DATA", shortLogging: !input.loggingOk, excludedWeighIns: input.excludedWeighIns };

  const calories = (): PlateauFix | null => {
    const { avgGrams, targetGrams } = input.protein;
    if (avgGrams !== undefined && targetGrams !== undefined && targetGrams > 0 && avgGrams < targetGrams * settings.proteinFirstPercent / 100) {
      return { kind: "PROTEIN", avgGrams: Math.round(avgGrams), targetGrams: Math.round(targetGrams) };
    }
    if (input.proposal.cuts) {
      const hold = restingHold(input.resting, settings);
      if (hold) return hold;
    }
    return input.proposal.applies ? { kind: "CALORIES" } : null;
  };
  const gentle = () => stepsFix(input.steps, settings) ?? sleepFix(input.sleepMinutes, settings);
  return (settings.fixOrder === "SLEEP_STEPS_FIRST" ? gentle() ?? calories() : calories() ?? gentle()) ?? { kind: "NONE" };
}

// ---- Words (one place, so THIS WEEK and Delta say the same thing) ----

const SHARE_WORDS: Record<number, string> = { 0.25: "a quarter of", 0.5: "half", 0.75: "three quarters of" };
const COUNT_WORDS = ["no", "one", "two", "three", "four", "five"];
const count = (n: number) => COUNT_WORDS[n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function hoursAndMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} m`;
}

/** The state's one line, or null when there is nothing to say (no pace, no trend yet). */
export function stallLine(state: StallState, settings: PlateauSettings): string | null {
  switch (state.kind) {
    case "ON_PACE": return "On pace. Nothing to change.";
    case "ROUGH": return "A rough week, so it doesn't count toward a stall.";
    case "WATER": return "Likely water, holding steady.";
    case "WATCHING": return state.weeksLeft === 1 ? "Watching it. One more week tells." : `Watching it. ${capital(count(state.weeksLeft))} more weeks tell.`;
    case "STALL": return `${capital(count(state.weeksUnder))} weeks in a row under ${SHARE_WORDS[settings.underShare] ?? "half"} your pace.`;
    default: return null;
  }
}

/** The fix's reason, in one sentence with his own numbers. */
export function fixLine(fix: PlateauFix): string | null {
  switch (fix.kind) {
    case "SET_PACE": return `Set your pace. Delta suggests ${fix.pacePercent}% of your body weight a week.`;
    case "DATA": return fix.shortLogging ? "Before changing anything, fill in the short days so the numbers are right."
      : `${capital(count(fix.excludedWeighIns))} weigh-ins this week don't count, so before changing anything, a few more weigh-ins will make the trend right.`;
    case "PROTEIN": return `Protein averaged ${fix.avgGrams} g of your ${fix.targetGrams} g. Getting that up comes before eating less.`;
    case "RECOVERY": return `Your resting heart rate averaged ${fix.medianBpm} this week, above your usual ${fix.low} to ${fix.high}. Rest and sleep come before eating less, so calories stay where they are this week.`;
    case "CALORIES": return "Your logging is complete, so the calorie update below is this week's fix.";
    case "STEPS": return `Your steps are down about ${fix.dropPercent}% from your usual. Getting back to about ${fix.usualSteps.toLocaleString("en-US")} a day comes before eating less.`;
    case "SLEEP": return `Your sleep averaged ${hoursAndMinutes(fix.avgMinutes)}. Short sleep slows fat loss and raises hunger, so protecting sleep after your 06:00 finish comes first.`;
    default: return null;
  }
}

/**
 * Part 2 section 10: the one fact line Delta's weekly review reads. Delta may explain it and nothing more; it names no
 * cause for a resting heart rate reading.
 */
export function plateauFact(state: StallState, fix: PlateauFix, settings: PlateauSettings): string {
  const stateText = fix.kind === "GUARDRAIL" ? "The strength guardrail applies this week." : stallLine(state, settings)
    ?? (fix.kind === "SET_PACE" ? "No pace set." : state.kind === "NO_PACE" ? "No stall check: no pace in use, or the goal is to hold or gain." : "No trend yet for this week.");
  const fixText = fix.kind === "GUARDRAIL" ? "Slow the pace (the strength guardrail's offer); no calorie cut."
    : fix.kind === "NONE" ? "None; the calorie proposal shows as usual."
    : fix.kind === "CALORIES" ? "This week's calorie update, the number THIS WEEK shows (his logging is complete)." : fixLine(fix);
  return `PLATEAU CHECK (the Weekly check-in's THIS WEEK, same rule): state: ${stateText} Fix shown: ${fixText}`
    + " Explain it if useful; never suggest a different fix, a bigger cut, a fast or a maintenance week."
    + (fix.kind === "RECOVERY" ? " Name no cause for the resting heart rate and make no medical claim." : "");
}
