import {
  addDays, currentWeekPlan, cycleMondays, getWeekPlanView, saveWeekPlan, weekIndexOf, weekPlanContext, workOf,
  type WeekPlanChange, type WeekPlanContext, type WeekPlanDayView, type WeekPlanView, type WeekPlanWeekView,
} from "./weekPlan";
import { db } from "../persistence/db";
import { livedDayStartOf } from "./reflect";
import { getRunningHome, type RunningHome, type RunningNext } from "./runningQueries";
import { resolveTemplateExercises } from "./customTemplateQueries";
import { muscleGroupOf } from "./workoutChanges";
import { getEffectiveSessionsOnDay } from "./effectiveSessions";
import { getActiveDay } from "./queries";
import { formatLocalDate } from "../engine/scheduledContext";
import { findBackToBack, layRunDays, resolveWeekPlanAlso } from "../engine/trainingWeek";
import { resolveWeekPlanDay } from "../engine/trainingProgrammeResolution";
import { describeRunningRunType, nextRunningPosition, runningSegmentsAt, runningTotalSeconds, type RunningPosition } from "../domain/workout/runningPlan";
import type { CardioPlan } from "../domain/workout/cardioSessions";
import { WEEK_PLAN_ALSO, WEEK_PLAN_EMPTY, WEEK_PLAN_REST, weekPlanCardio, type WeekPlanAlso, type WeekPlanTrainingProgramme } from "../domain/workout/trainingProgramme";

/**
 * TDP-2 (Gavin, 2026-12-28): his runs and stretches on the same week as his lifts. weekPlan.ts still answers "what's
 * the lift?" for every other reader (TODAY, the eating plan, the day line), unchanged; this file adds what sits beside
 * it. Each change is one programme revision, so weekPlan.ts's UNDO covers every kind.
 */

export interface TrainingWeekRun {
  position: RunningPosition;
  totalSeconds: number;
  /** "fast and easy", "steady"…; null for a foundation run. */
  type: string | null;
}
export interface TrainingWeekDay extends WeekPlanDayView {
  also: WeekPlanAlso;
  /** "Run", "Stretch" or the cardio session's own name; null with nothing beside the lift. */
  alsoName: string | null;
  alsoSource: "OVERRIDE" | "WEEK";
  /** The plan's run that falls here if he runs each planned day from today on. Null for past days and past the plan. */
  run: TrainingWeekRun | null;
  legs: boolean;
}
export interface TrainingWeekWeek extends Omit<WeekPlanWeekView, "days"> { days: TrainingWeekDay[] }
/** The leg day can be last week's Sunday, which no week shown holds. */
export interface BackToBack { run: TrainingWeekDay; legs: { date: string; weekday: string } }

export interface TrainingWeekView extends Omit<WeekPlanView, "weeks"> {
  /** What a day can hold beside its lift. */
  alsoChoices: { value: WeekPlanAlso; name: string | null }[];
  weeks: TrainingWeekWeek[];
  backToBack: BackToBack | null;
  /** His runs put on the week, to look at before saving. Null once he has chosen, or with no run left in his plan. */
  withRuns: { plan: WeekPlanTrainingProgramme; weeks: TrainingWeekWeek[]; backToBack: BackToBack | null } | null;
}

const hasLift = (value: string) => value !== WEEK_PLAN_REST;

/** Whether a routine trains legs, read from its exercises as they stand. Asked once per routine. */
function legsReader() {
  const seen = new Map<string, Promise<boolean>>();
  const read = async (value: string) => {
    if (!hasLift(value) || value === WEEK_PLAN_EMPTY) return false;
    const exercises = await resolveTemplateExercises(value, "STANDARD").catch(() => []);
    const groups = await Promise.all(exercises.map((e) => muscleGroupOf(e.exerciseId)));
    return groups.some((g) => g === "Legs" || g === "Glutes");
  };
  return (value: string) => { if (!seen.has(value)) seen.set(value, read(value)); return seen.get(value)!; };
}

/**
 * Whether he already ran on this lived date: his own run, finished or stopped early, or a Garmin run he counted toward
 * the plan. A start he dropped isn't a run.
 */
async function ranOn(running: RunningHome, date: string): Promise<boolean> {
  if (running.history.some((r) => r.dayDate === date && r.status !== "ABANDONED")) return true;
  const counted = await db.externalWorkouts.filter((w) => w.counted === true).toArray();
  return counted.some((w) => formatLocalDate(livedDayStartOf(new Date(w.startTime))) === date);
}

const alsoNameOf = (also: WeekPlanAlso, running: RunningHome): string | null => {
  const cardio = weekPlanCardio(also);
  return cardio ? running.cardio.plans.find((c) => c.id === cardio)!.name : also === "RUN" ? "Run" : also === "STRETCH" ? "Stretch" : null;
};

async function dress(weeks: readonly WeekPlanWeekView[], plan: WeekPlanTrainingProgramme, running: RunningHome, legsOf: (value: string) => Promise<boolean>, today: string, ctx: WeekPlanContext) {
  const ranToday = await ranOn(running, today);
  let position: RunningPosition | null = running.next?.position ?? null;
  const out: TrainingWeekWeek[] = [];
  for (const week of weeks) {
    const days: TrainingWeekDay[] = [];
    for (const day of week.days) {
      const { also, source } = resolveWeekPlanAlso(plan, day.date, new Date(`${day.date}T12:00:00`).getDay(), day.weekIndex);
      let run: TrainingWeekRun | null = null;
      if (also === "RUN" && position && !day.past && !(day.date === today && ranToday)) {
        const segments = runningSegmentsAt(running.plan.plan, position)!;
        run = { position, totalSeconds: runningTotalSeconds(segments), type: describeRunningRunType(segments) };
        position = nextRunningPosition(running.plan.plan, position);
      }
      days.push({ ...day, also, alsoName: alsoNameOf(also, running), alsoSource: source, run, legs: await legsOf(day.value) });
    }
    out.push({ ...week, days });
  }
  const all = out.flatMap((w) => w.days);
  const isFast = (d: TrainingWeekDay) => !!d.run && runningSegmentsAt(running.plan.plan, d.run.position)!.some((s) => s.effort === "FAST");
  // The day before the first one shown, so legs on Sunday still count on Monday.
  const eve = addDays(parseDate(all[0]!.date), -1), eveDate = formatLocalDate(eve);
  const eveLegs = await legsOf(resolveWeekPlanDay(plan, eve, weekIndexOf(ctx, eve)).value);
  const found = findBackToBack([{ date: eveDate, legs: eveLegs, intervals: false }, ...all.map((d) => ({ date: d.date, legs: d.legs, intervals: isFast(d) }))], today, plan.keptTogether ?? []);
  const byDate = (date: string) => all.find((d) => d.date === date);
  return { weeks: out, backToBack: found ? { run: byDate(found.runDate)!, legs: byDate(found.legsDate) ?? { date: eveDate, weekday: "Sunday" } } : null };
}

/** A copy of what's beside his lifts, with a week for each week of his schedule. */
const alsoWeeks = ({ weeks, also = [] }: WeekPlanTrainingProgramme, ctx: WeekPlanContext): Record<string, WeekPlanAlso>[] =>
  Array.from({ length: Math.max(weeks.length, ctx.cycle) }, (_, i) => ({ ...also[i % Math.max(1, also.length)] }));

/** His runs a week, laid on a plan's own weeks. Today keeps what it has: the runs start tomorrow. */
async function withRunsOn(plan: WeekPlanTrainingProgramme, running: RunningHome, legsOf: (value: string) => Promise<boolean>, ctx: WeekPlanContext): Promise<WeekPlanTrainingProgramme> {
  const bare: WeekPlanTrainingProgramme = { mode: "WEEK_PLAN", weeks: plan.weeks };
  const days = cycleMondays(ctx).flatMap((monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  const layout = await Promise.all(days.map(async (day) => {
    const value = resolveWeekPlanDay(bare, day, weekIndexOf(ctx, day)).value;
    const work = workOf(ctx, day) === "WORK";
    return { lift: hasLift(value), legs: await legsOf(value), work, beforeShift: !work && workOf(ctx, addDays(day, 1)) === "WORK" };
  }));
  // One set of runs per week of his schedule, even when his lifts repeat sooner: a day free in Week A can be the night
  // before shifts in Week B.
  const also = alsoWeeks(plan, ctx);
  for (const i of layRunDays(layout, running.plan.plan.runsPerWeek)) {
    const day = days[i]!;
    also[weekIndexOf(ctx, day) % also.length]![String(day.getDay())] = "RUN";
  }
  const today = formatLocalDate(ctx.today);
  const laid = { ...plan, also };
  return resolveWeekPlanAlso(laid, today, ctx.today.getDay(), weekIndexOf(ctx, ctx.today)).also === "NONE" ? laid
    : { ...laid, alsoOverrides: { ...(plan.alsoOverrides ?? {}), [today]: plan.alsoOverrides?.[today] ?? "NONE" } };
}

export async function getTrainingWeekView(now = new Date()): Promise<TrainingWeekView> {
  const [view, running, ctx] = await Promise.all([getWeekPlanView(now), getRunningHome(now), weekPlanContext(now)]);
  const plan = view.plan ?? view.draft!.plan;
  const legsOf = legsReader();
  const shown = await dress(view.weeks, plan, running, legsOf, view.today, ctx);
  const offer = !plan.also && running.next ? await withRunsOn(plan, running, legsOf, ctx) : null;
  return { ...view, ...shown, alsoChoices: WEEK_PLAN_ALSO.map((value) => ({ value, name: alsoNameOf(value, running) })), withRuns: offer ? { plan: offer, ...await dress(view.weeks, offer, running, legsOf, view.today, ctx) } : null };
}

/** What TRAIN's start card needs for today, beside the lift getProgrammeView already gives it. Null without a week. */
export interface TodayBesideLift {
  also: WeekPlanAlso;
  /** Today's planned run, while it's still to do. */
  run: RunningNext | null;
  /** TDP-3: today's planned cardio session, while it's still to do. */
  cardio: CardioPlan | null;
  /** The run or cardio comes next: today is Rest from lifting, or a lift is already done. */
  leads: boolean;
}
export async function getTodayBesideLift(now = new Date()): Promise<TodayBesideLift | null> {
  const plan = await currentWeekPlan().then((r) => r.plan, () => null);
  if (!plan) return null;
  const ctx = await weekPlanContext(now);
  const today = formatLocalDate(ctx.today);
  const index = weekIndexOf(ctx, ctx.today);
  const { also } = resolveWeekPlanAlso(plan, today, ctx.today.getDay(), index);
  const cardioId = weekPlanCardio(also);
  if (also !== "RUN" && !cardioId) return { also, run: null, cardio: null, leads: false };
  const [running, day] = await Promise.all([getRunningHome(now), getActiveDay()]);
  const run = also !== "RUN" || await ranOn(running, today) ? null : running.next;
  const didCardio = running.cardio.history.some((c) => c.dayDate === today && c.cardioId === cardioId && c.status !== "ABANDONED");
  const cardio = didCardio ? null : running.cardio.plans.find((c) => c.id === cardioId) ?? null;
  const lifted = day ? (await getEffectiveSessionsOnDay(day.id)).some((s) => s.sessionType !== "RECOVERY" && (s.status === "COMPLETED" || s.status === "PARTIAL")) : false;
  return { also, run, cardio, leads: (run !== null || cardio !== null) && (lifted || !hasLift(resolveWeekPlanDay(plan, ctx.today, index).value)) };
}

// ---- Changes (UNDO is weekPlan.ts's undoWeekPlanChange) ------------------------------------------------------------

const parseDate = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(y!, m! - 1, d!, 16, 30); };

/** A day's lift and what's beside it, saved together: JUST THIS DAY or EVERY week like it. */
export async function setTrainingWeekDay(date: string, next: { value: string; also: WeekPlanAlso }, scope: "DAY" | "EVERY_WEEK", now = new Date()): Promise<WeekPlanChange> {
  const { id, plan } = await currentWeekPlan();
  const day = parseDate(date), weekday = String(day.getDay());
  const ctx = await weekPlanContext(now);
  const index = weekIndexOf(ctx, day);
  const liftChanged = resolveWeekPlanDay(plan, day, index).value !== next.value;
  const alsoChanged = resolveWeekPlanAlso(plan, date, day.getDay(), index).also !== next.also;
  if (scope === "DAY") {
    // Only what he changed becomes a one-day change; the other half keeps following its week.
    if (liftChanged) plan.overrides = { ...(plan.overrides ?? {}), [date]: next.value };
    if (alsoChanged) plan.alsoOverrides = { ...(plan.alsoOverrides ?? {}), [date]: next.also };
  } else {
    // Only the half he changed, so a run he moved for one week stays on every other. Changing neither keeps the day as
    // it shows, every week.
    if (liftChanged || !alsoChanged) {
      plan.weeks[index % plan.weeks.length]![weekday] = next.value;
      delete plan.overrides?.[date];
    }
    if (alsoChanged || !liftChanged) {
      if (plan.also || next.also !== "NONE") {
        plan.also = alsoWeeks(plan, ctx);
        plan.also[index]![weekday] = next.also;
      }
      delete plan.alsoOverrides?.[date];
    }
  }
  return saveWeekPlan(plan, id);
}

/** Move the run (or stretch) to another day. What was beside that day's lift comes back here, so nothing is lost. */
export async function moveTrainingWeekAlso(fromDate: string, toDate: string, now = new Date()): Promise<WeekPlanChange> {
  if (fromDate === toDate) throw new Error("WEEK_PLAN_SAME_DAY: Pick another day.");
  const { id, plan } = await currentWeekPlan();
  const ctx = await weekPlanContext(now);
  const alsoOn = (date: string) => { const day = parseDate(date); return resolveWeekPlanAlso(plan, date, day.getDay(), weekIndexOf(ctx, day)).also; };
  const moving = alsoOn(fromDate);
  if (moving === "NONE") throw new Error("WEEK_PLAN_NOTHING_TO_MOVE: There's nothing to move on that day.");
  plan.alsoOverrides = { ...(plan.alsoOverrides ?? {}), [fromDate]: alsoOn(toDate), [toDate]: moving };
  return saveWeekPlan(plan, id);
}

/** LEAVE THEM OFF: the week stays lifts only, and isn't offered again. A day can still be given a run by hand. */
export async function leaveRunsOffWeek(): Promise<WeekPlanChange> {
  const { id, plan } = await currentWeekPlan();
  return saveWeekPlan({ ...plan, also: plan.weeks.map(() => ({})) }, id);
}

/** KEEP IT: the back-to-back line goes for this run day. */
export async function keepRunBesideLegs(runDate: string): Promise<WeekPlanChange> {
  const { id, plan } = await currentWeekPlan();
  return saveWeekPlan({ ...plan, keptTogether: [...new Set([...(plan.keptTogether ?? []), runDate])] }, id);
}
