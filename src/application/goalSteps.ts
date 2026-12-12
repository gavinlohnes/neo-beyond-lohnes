import type { GoalStepSize } from "../persistence/weightTrendPreference";
import { formatShortDate, goalLine, lineReaches, projectGoalDate, trendDirection, type WeighIn } from "./bodyTrendQueries";

/**
 * GRAYSON-BODY-DATA-001 L17b: the next whole steps toward his goal, each dated from the same least-squares line the
 * goal date uses (`goalLine`), then the goal itself with exactly `projectGoalDate`'s date. Pure; reads the weigh-ins
 * BODY already has. No score, streak or celebration: a reached step is one plain sentence.
 */
export { GOAL_STEP_SIZES, type GoalStepSize } from "../persistence/weightTrendPreference";
/** How many whole steps show before the goal. */
export const GOAL_STEPS_AHEAD = 3;
export const UNDATED_LINE = "Dates show once your trend heads toward your goal.";
/** L17c (L17b review): the two cases where the trend does head toward the goal, yet there's no date. */
export const UNDATED_PAST = "The last four weeks' line is already at your goal, so there are no dates until your weigh-ins catch up.";
export const UNDATED_FAR = "At this pace your goal is more than three years out, so there are no dates.";

export interface GoalStep {
  lbs: number;
  goal: boolean;
  /** "about Dec 20", "about now" when the line is already past it, or undefined when there's no projection. */
  when?: string;
}

export interface GoalSteps {
  steps: GoalStep[];
  dated: boolean;
  /** Why there are no dates; set only when `dated` is false. */
  undated?: string;
  /** "Reached 205 lb on Nov 30." */
  reached?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Null when no goal is saved, there are no weigh-ins, or he's at or past the goal. */
export function goalSteps(history: readonly WeighIn[], goalWeightLbs: number | undefined, step: GoalStepSize): GoalSteps | null {
  const latest = history.at(-1);
  if (goalWeightLbs === undefined || !latest) return null;
  const line = goalLine(history, goalWeightLbs);
  if (line.kind === "REACHED") return null;
  const lose = trendDirection(history, goalWeightLbs) === "LOSE";
  const now = latest.weightLbs;

  // The next whole steps past his latest weight, short of the goal: at 201.3 losing by 5, 200, 195, 190.
  const lbs: number[] = [];
  for (let next = lose ? Math.ceil(now / step) * step - step : Math.floor(now / step) * step + step;
    lbs.length < GOAL_STEPS_AHEAD && (lose ? next > goalWeightLbs : next < goalWeightLbs);
    next += lose ? -step : step) lbs.push(next);

  const projection = projectGoalDate(history, goalWeightLbs);
  const dated = line.kind === "LINE" && projection.kind === "DATE" ? { line, goalDate: projection.date } : null;
  const when = (at: number, end: number) => (at <= end + DAY_MS / 2 ? "about now" : `about ${formatShortDate(new Date(at))}`);
  const steps: GoalStep[] = [
    ...lbs.map((value) => ({ lbs: value, goal: false, ...(dated ? { when: when(lineReaches(dated.line, value), dated.line.end) } : {}) })),
    { lbs: goalWeightLbs, goal: true, ...(dated ? { when: `about ${formatShortDate(dated.goalDate)}` } : {}) },
  ];

  // The last step passed: the whole step at or just past his latest weight, if an earlier weigh-in was on the far side
  // of it. Its date is the first weigh-in of the run that has stayed at or past it.
  const last = lose ? Math.ceil(now / step) * step : Math.floor(now / step) * step;
  const past = (w: WeighIn) => (lose ? w.weightLbs <= last : w.weightLbs >= last);
  let first = history.length - 1;
  while (first > 0 && past(history[first - 1]!)) first--;
  const reached = first > 0 ? `Reached ${last} lb on ${formatShortDate(history[first]!.recordedAt)}.` : undefined;

  const undated = dated ? undefined
    : line.kind === "LINE" ? UNDATED_FAR
      : line.kind === "NONE" && line.why === "PAST" ? UNDATED_PAST
        : UNDATED_LINE;
  return { steps, dated: dated !== null, ...(undated ? { undated } : {}), ...(reached ? { reached } : {}) };
}

export function goalStepText(step: GoalStep): string {
  const label = step.goal ? `Goal ${step.lbs} lb` : `${step.lbs} lb`;
  return step.when ? `${label} · ${step.when}` : label;
}
