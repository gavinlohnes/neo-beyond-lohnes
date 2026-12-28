import { getDaySummaries } from "./dayLedgerQueries";
import { getAnsweredDayIds, getPartialDayIds } from "./foodDayMark";
import { getEffectiveProteinTargetG, getNutritionTargets } from "./nutritionTargetQueries";
import { saveNutritionTargets, saveStrengthGuardrailPace } from "./nutritionTargetCommands";
import { DEFAULT_STRENGTH_GUARDRAIL, getStrengthGuardrail } from "./strengthGuardrailQueries";
import { weeklyLogging } from "./weeklyLogging";
import { getSavedBlockReview, updateBlockReview, type SavedBlockReview } from "./blockReviewHistory";
import { parseWorkoutPlanChangedPayload } from "../persistence/workoutTemplateValidation";
import { sessionPlanChanges } from "../domain/workout/workoutChanges";
import { db } from "../persistence/db";
import type { WorkoutSession } from "../domain/common/types";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { getBodyweightHistory } from "./bodyTrendQueries";
import { getCustomTemplates, getRoutineEditEntries, getSessionRoutinePoint, resolveTemplateExercises } from "./customTemplateQueries";
import { getSchedulePattern, getSleepEntries } from "./queries";
import { getTrainingProgramme, saveTrainingProgramme } from "./trainingProgramme";
import { getUndoneSetIds } from "./trainQueries";
import { saveRoutineEdit, undoRoutineExerciseEdit } from "./routineEditCommands";
import { getRoutineExerciseChoices } from "./routineEditQueries";
import { undoWeekPlanChange } from "./weekPlan";
import { getRoutineSwapOptions, muscleGroupOf } from "./workoutChanges";
import { effectiveBlocks, getBlockState, lightWeekSessionIds } from "./trainingBlockState";
export { getBlockState, lightWeekSessionIds, isLightSession, type BlockState } from "./trainingBlockState";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatLocalDate, isOperatorSavedSchedule, scheduleWeekIndex } from "../engine/scheduledContext";
import { resolveWeekPlanDay } from "../engine/trainingProgrammeResolution";
import { buildExerciseHistories, deloadStall } from "../engine/stall";
import { buildBlockReview, estimatedOneRepMax, type BlockReview, type BlockSuggestion } from "../engine/blockReview";
import { applyRoutineEdit } from "../domain/workout/routineEdit";
import { WORKOUT_TEMPLATES, countsTowardBest, isWorkingSet, type ExercisePrescription, type PerformedSet } from "../domain/workout/types";
import { WEEK_PLAN_REST } from "../domain/workout/trainingProgramme";
import {
  blockLastDay,
  blockWeekOf,
  DEFAULT_BLOCK_SETTINGS,
  isLightWeek,
  lightSets,
  validateBlock,
  validateBlockSettings,
  type BlockSettings,
  type BlockReviewAnswers,
  type BlockReviewApplied,
  type BlockReviewSavedPayload,
  type TrainingBlock,
  type TrainingBlockSetPayload,
} from "../domain/workout/trainingBlock";
import { getEffectiveWorkoutSessions, shiftMovedSets } from "./effectiveSessions";
import { listRoughWeeks, roughWeekDates, roughWeekSessionIds } from "./roughWeekQueries";
import { lastCoveredDay, roughDaysBetween, ROUGH_KEEP_LABEL, type RoughWeek } from "../domain/workout/roughWeek";
import { readYourNumbers } from "./yourNumbers";

/**
 * GRAYSON-BLOCK-CYCLE-001 (Gavin, 2026-11-25). A block he starts, its lighter last week, and the block review. Every
 * change is a TRAINING_BLOCK_SET event (latest wins) with UNDO. The review only suggests; ACCEPT saves through
 * ROUTINE-EDIT-001 or WEEK-PLAN-001 (each with UNDO), SKIP and no answer change nothing.
 */

const DAY_MS = 86_400_000;
const parseDate = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(y!, m! - 1, d!, 16, 30); };
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 16, 30);
const livedDate = (iso: string) => formatLocalDate(mostRecentBoundaryAtOrBefore(new Date(iso)));
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);

async function write(block: TrainingBlock | null, settings: BlockSettings, reason: TrainingBlockSetPayload["reason"], undoesEventId?: string): Promise<string> {
  if (block) { const problem = validateBlock(block); if (problem) throw fail("BLOCK_INVALID", problem); }
  const problem = validateBlockSettings(settings);
  if (problem) throw fail("BLOCK_SETTINGS_INVALID", problem);
  return writeAtomically([], async () => {
    const commandId = newId();
    const payload: TrainingBlockSetPayload = { commandId, block, settings, reason, ...(undoesEventId ? { undoesEventId } : {}) };
    return logIntentEvent("TRAINING_BLOCK_SET", payload, "USER", commandId, {}, undoesEventId);
  });
}

/** The Monday a new block starts: today on a Monday, else the coming Monday (of his lived day). */
export function comingMonday(now: Date): string {
  const today = mostRecentBoundaryAtOrBefore(now);
  return formatLocalDate(addDays(today, (8 - today.getDay()) % 7));
}

/** START A BLOCK: 5 weeks, no focus, lighter last week, by default. */
export async function startBlock(input: { weeks?: number; focus?: string[]; lightLastWeek?: boolean } = {}, now = new Date()): Promise<string> {
  const { block, settings } = await getBlockState();
  // A lighter start he accepted in the last block's review carries into a block started this way too (review of #746).
  const drops = block?.pendingDrops;
  return write({ startDate: comingMonday(now), weeks: input.weeks ?? 5, focus: input.focus ?? [], lightLastWeek: input.lightLastWeek ?? true, ...(drops ? { weightDrops: drops } : {}) }, settings, "START");
}

/** Change the running block's length, focus or light week. */
export async function changeBlock(patch: Partial<Pick<TrainingBlock, "weeks" | "focus" | "lightLastWeek">>): Promise<string> {
  const { block, settings } = await getBlockState();
  if (!block) throw fail("BLOCK_NONE", "There's no block running.");
  return write({ ...block, ...patch }, settings, "CHANGE");
}

/** End the block early (it ends after today). */
export async function endBlock(now = new Date()): Promise<string> {
  const { block, settings } = await getBlockState();
  if (!block) throw fail("BLOCK_NONE", "There's no block running.");
  return write({ ...block, endedOn: formatLocalDate(mostRecentBoundaryAtOrBefore(now)) }, settings, "END");
}

/** NORMAL THIS WEEK: full sets again this light week. */
export async function setNormalThisWeek(now = new Date()): Promise<string> {
  const { block, settings } = await getBlockState();
  const week = block ? blockWeekOf(block, mostRecentBoundaryAtOrBefore(now)) : null;
  if (!block || week === null) throw fail("BLOCK_NONE", "There's no block this week.");
  return write({ ...block, normalWeeks: [...new Set([...(block.normalWeeks ?? []), week])] }, settings, "NORMAL_WEEK");
}

/**
 * GRAYSON-COMEBACK-001 Part B (L12): PUSH THE BLOCK END BACK. The running block's pushed days follow his rough weeks
 * that ask for it (the days each covers inside the block), so a change, END IT NOW, a removal or an UNDO keeps the
 * block's end and review date in step. Null when nothing changes.
 */
export async function syncBlockPushes(): Promise<string | null> {
  const { block, settings } = await getBlockState();
  if (!block || block.endedOn) return null;
  const pushing = (await listRoughWeeks()).map(({ roughWeek }) => roughWeek).filter((rw) => rw.pushBlockEnd)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const pushed: { from: string; to: string }[] = [];
  for (const rw of pushing) {
    const last = lastCoveredDay(rw);
    const from = rw.startDate < block.startDate ? block.startDate : rw.startDate;
    if (!last || last < from || from > formatLocalDate(blockLastDay({ ...block, pushed }))) continue;
    pushed.push({ from, to: last });
  }
  if (JSON.stringify(pushed) === JSON.stringify(block.pushed ?? [])) return null;
  const next: TrainingBlock = { ...block };
  if (pushed.length) next.pushed = pushed; else delete next.pushed;
  return write(next, settings, "ROUGH_WEEK");
}

export async function saveBlockSettings(settings: BlockSettings): Promise<string> {
  const { block } = await getBlockState();
  return write(block, settings, "SETTINGS");
}
export function resetBlockSettings(): Promise<string> { return saveBlockSettings(structuredClone(DEFAULT_BLOCK_SETTINGS)); }

/** NEXT BLOCK: the same settings, starting the Monday after this one ends; review drops carry over. */
export type NextBlockOptions = Partial<Pick<TrainingBlock, "weeks" | "focus" | "lightLastWeek">> & { weekLater?: boolean };

export async function nextBlock(now = new Date(), options: NextBlockOptions = {}): Promise<string> {
  const { block, settings } = await getBlockState();
  if (!block) throw fail("BLOCK_NONE", "There's no block to follow.");
  const start = block.endedOn ? comingMonday(addDays(parseDate(block.endedOn), 1)) : formatLocalDate(addDays(blockLastDay(block), 1));
  const monday = start < comingMonday(now) ? comingMonday(now) : start;
  const startDate = options.weekLater ? formatLocalDate(addDays(parseDate(monday), 7)) : monday;
  // Drops accepted in this block's review start the next block lighter, once (review of #746: never carried further).
  return write({ startDate, weeks: options.weeks ?? block.weeks, focus: options.focus ?? block.focus, lightLastWeek: options.lightLastWeek ?? block.lightLastWeek, ...(block.pendingDrops ? { weightDrops: block.pendingDrops } : {}) }, settings, "NEXT");
}

/** UNDO the newest block change: back to what was there before it. */
export async function undoBlockChange(eventId: string): Promise<string> {
  return writeAtomically([], async () => {
    const { block, history, latestEventId } = await getBlockState();
    const index = history.findIndex((row) => row.eventId === eventId);
    const change = history[index]?.payload;
    const before = history[index - 1]?.payload;
    if (latestEventId === eventId) return write(before?.block ?? null, before?.settings ?? DEFAULT_BLOCK_SETTINGS, "UNDO", eventId);
    // Editing the prior review can update the scheduled block's starting weights. Undo the
    // scheduling and keep those decisions with the review so they can carry over again.
    if (change?.reason === "NEXT" && change.block && before?.block && block && livedDate(new Date().toISOString()) < block.startDate) {
      const comparable = ({ weightDrops: _drops, ...rest }: TrainingBlock) => JSON.stringify(rest);
      const original = comparable(change.block);
      const dropChangesOnly = history.slice(index + 1).every(({ payload }) => payload.reason === "CHANGE" && payload.block &&
        comparable(payload.block) === original && JSON.stringify(payload.settings) === JSON.stringify(change.settings));
      if (dropChangesOnly) {
        const restored = { ...before.block };
        if (block.weightDrops === undefined) delete restored.pendingDrops;
        else restored.pendingDrops = block.weightDrops;
        return write(restored, before.settings, "UNDO", eventId);
      }
    }
    throw fail("BLOCK_UNDO_STALE", "Your block has changed since. Change it directly instead.");
  });
}

// ---- What TRAIN shows ----------------------------------------------------------------------------------------------

export interface BlockView {
  block: TrainingBlock | null;
  settings: BlockSettings;
  /** "Block · week 3 of 5", or null outside a block (before it starts it says when). */
  line: string | null;
  week: number | null;
  lightToday: boolean;
  /** The review is open from the block's last day (or the day he ended it). */
  reviewReady: boolean;
  latestEventId: string | null;
}

export async function getBlockView(now = new Date()): Promise<BlockView> {
  const state = await getBlockState();
  const today = mostRecentBoundaryAtOrBefore(now);
  const { block } = state;
  if (!block) return { block: null, settings: state.settings, line: null, week: null, lightToday: false, reviewReady: false, latestEventId: state.latestEventId };
  const week = blockWeekOf(block, today);
  const todayKey = formatLocalDate(today);
  const last = block.endedOn ?? formatLocalDate(blockLastDay(block));
  const line = week !== null ? `Block · week ${week} of ${block.weeks}${isLightWeek(block, today) ? " · light week" : ""}`
    : todayKey < block.startDate ? `Block starts ${parseDate(block.startDate).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}` : "Block finished";
  return { block, settings: state.settings, line, week, lightToday: isLightWeek(block, today), reviewReady: todayKey >= last, latestEventId: state.latestEventId };
}

/** The light week's prescription for today: same exercises and weights, fewer sets. Never the saved routine. */
export function applyLightWeek(exercises: readonly ExercisePrescription[], settings: BlockSettings): ExercisePrescription[] {
  return exercises.map((ex) => ({ ...ex, sets: lightSets(ex.sets, settings.lightFraction) }));
}

// ---- The review ----------------------------------------------------------------------------------------------------

const TRICEPS = /tricep|pressdown|skull|dip|extension/i;
const TRAPS = /shrug|face pull|upright row|reverse pec|rear delt|row/i;
/** Does an exercise count as direct work for a focus area? Triceps and traps by name, the rest by muscle group. */
function countsFor(area: string, name: string, group: string | null): boolean {
  if (area === "Triceps") return group === "Arms" && TRICEPS.test(name);
  if (area === "Traps") return TRAPS.test(name);
  if (area === "Legs") return group === "Legs" || group === "Glutes";
  return group === area;
}

export interface BlockReviewView extends BlockReview {
  block: TrainingBlock;
  through: string;
  settings: BlockSettings;
  exercises: { exerciseId: string; name: string }[];
  saved?: SavedBlockReview | undefined;
}

type MainLiftSpan = {
  lift: ExercisePrescription;
  sessions: WorkoutSession[];
  replacedPrior: boolean;
  openedAt: string;
  through?: string;
};

/** Keep each main-lift tenure separate, including both sides of a saved swap during a workout. */
async function mainLiftSpans(sessions: WorkoutSession[], start: Date): Promise<MainLiftSpan[]> {
  const [events, edits] = await Promise.all([
    db.events.where("type").equals("WORKOUT_PLAN_CHANGED").toArray(),
    getRoutineEditEntries(),
  ]);
  const undone = new Set(edits.flatMap(({ payload }) => payload.undoesEventId ? [payload.undoesEventId] : []));
  const standingEdits = new Map(edits.filter((edit) => !undone.has(edit.eventId)).map((edit) => [edit.eventId, edit]));
  const permanentSwaps = events.flatMap((event) => {
    const payload = event.source === "USER" ? parseWorkoutPlanChangedPayload(event.payload) : null;
    if (payload?.change.kind !== "SWAP" || payload.change.scope !== "ROUTINE") return [];
    return (payload.change.saved ?? []).flatMap(({ eventId }) => {
      const edit = standingEdits.get(eventId);
      const oldLift = edit?.payload.previous.exercises[0]?.exerciseId;
      const newLift = edit?.payload.exercises[0]?.exerciseId;
      return edit && oldLift && oldLift !== newLift ? [{ templateId: edit.payload.templateId, oldLift, at: event.occurredAt }] : [];
    });
  }).sort((a, b) => a.at.localeCompare(b.at));
  const active = new Map<string, MainLiftSpan>();
  const initialLifts = new Map<string, string | undefined>();
  const spans: MainLiftSpan[] = [];
  for (const session of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (!session.templateId) continue;
    if (!initialLifts.has(session.templateId)) {
      const initial = await resolveTemplateExercises(session.templateId, "STANDARD", { at: start.toISOString(), includeArchived: true });
      initialLifts.set(session.templateId, initial[0]?.exerciseId);
    }
    const point = await getSessionRoutinePoint(session);
    let lift = (await resolveTemplateExercises(session.templateId, "STANDARD", { ...point, includeArchived: true }))[0];
    if (!lift) continue;
    const add = (exercise: ExercisePrescription, openedAt = point.at) => {
      let span = active.get(session.templateId);
      if (span?.lift.exerciseId !== exercise.exerciseId) {
        if (span) span.through = livedDate(session.startedAt);
        span = { lift: exercise, sessions: [], openedAt, replacedPrior: Boolean(span) || initialLifts.get(session.templateId) !== exercise.exerciseId };
        spans.push(span);
        active.set(session.templateId, span);
      }
      span.sessions.push(session);
    };
    add(lift);
    for (const change of sessionPlanChanges(events, session.id, parseWorkoutPlanChangedPayload)) {
      if (change.kind === "SWAP" && change.scope === "ROUTINE" && change.fromExerciseId === lift.exerciseId &&
          change.saved?.some((row) => row.templateId === session.templateId && !undone.has(row.eventId))) {
        lift = change.exercise;
        const saved = change.saved.find((row) => row.templateId === session.templateId)!;
        add(lift, standingEdits.get(saved.eventId)?.recordedAt ?? point.at);
      }
    }
  }
  // FROM NOW ON can save into a second routine. That routine's old lift stops at the same save even
  // if the replacement wasn't trained before block end.
  for (const span of spans) {
    const routineId = span.sessions[0]!.templateId;
    const swap = permanentSwaps.find((row) => row.templateId === routineId && row.oldLift === span.lift.exerciseId && row.at >= span.openedAt);
    if (!swap) continue;
    const date = livedDate(swap.at);
    if (!span.through || date < span.through) span.through = date;
  }
  return spans;
}

export async function canEditPreviousReview(blockStartDate: string, now = new Date()): Promise<boolean> {
  const state = await getBlockState();
  return canEditBeforeNextStart(state, blockStartDate, now);
}

function canEditBeforeNextStart(state: Awaited<ReturnType<typeof getBlockState>>, blockStartDate: string, now: Date): boolean {
  return Boolean(state.block && livedDate(now.toISOString()) < state.block.startDate &&
    effectiveBlocks(state.history).at(-2)?.startDate === blockStartDate);
}

export async function getBlockReview(now = new Date(), blockStartDate?: string, answerOverride?: BlockReviewAnswers): Promise<BlockReviewView | null> {
  const state = await getBlockState();
  const { settings } = state;
  const block = blockStartDate && state.block?.startDate !== blockStartDate
    ? effectiveBlocks(state.history).find((candidate) => candidate.startDate === blockStartDate)
    : state.block;
  if (!block) return null;
  const today = mostRecentBoundaryAtOrBefore(now);
  const start = parseDate(block.startDate);
  const lastPlanned = parseDate(formatLocalDate(blockLastDay(block)));
  const end = new Date(Math.min(today.getTime(), (block.endedOn ? parseDate(block.endedOn) : lastPlanned).getTime()));
  const inBlock = (iso: string) => { const d = livedDate(iso); return d >= block.startDate && d <= formatLocalDate(end); };

  const [sessions, rawSets, undone, light, custom, programme, schedule, weights, targets, targetProtein, summaries, partial, answered, savedReview, exerciseChoices] = await Promise.all([
    getEffectiveWorkoutSessions(), db.performedSets.toArray().then((rows) => shiftMovedSets(rows as unknown as PerformedSet[])), getUndoneSetIds(), lightWeekSessionIds(),
    getCustomTemplates({ includeArchived: true }), getTrainingProgramme(), getSchedulePattern(), getBodyweightHistory(),
    getNutritionTargets(), getEffectiveProteinTargetG(), getDaySummaries(), getPartialDayIds(), getAnsweredDayIds(),
    getSavedBlockReview(block.startDate), getRoutineExerciseChoices({ open: true }),
  ]);
  // GRAYSON-COMEBACK-001 Part B (L12): a rough week's days are a plan, not a shortfall: they aren't planned sessions,
  // and its sessions don't count toward lifts or stalls.
  const [roughOn, rough, roughList] = await Promise.all([roughWeekDates(), roughWeekSessionIds(sessions), listRoughWeeks()]);
  const sets = rawSets.filter((s) => !undone.has(s.id) && isWorkingSet(s) && !s.substitutedName);
  const finished = sessions.filter((s) => (s.status === "COMPLETED" || s.status === "PARTIAL") && s.sessionType !== "RECOVERY");
  const worked = new Set(sets.map((s) => s.sessionId));
  const done = finished.filter((s) => inBlock(s.startedAt) && worked.has(s.id));
  const doneDates = new Set(done.map((s) => livedDate(s.startedAt)));

  // Planned days from his week plan (none without one).
  let planned: number | null = null;
  const skippedByWeekday: Record<string, number> = {};
  if (programme.programme?.mode === "WEEK_PLAN") {
    planned = 0;
    const saved = isOperatorSavedSchedule(schedule);
    for (let day = start; day.getTime() <= end.getTime(); day = addDays(day, 1)) {
      const value = resolveWeekPlanDay(programme.programme, day, saved ? scheduleWeekIndex(day, schedule) : 0).value;
      if (value === WEEK_PLAN_REST || roughOn(formatLocalDate(day))) continue;
      planned++;
      if (!doneDates.has(formatLocalDate(day))) skippedByWeekday[String(day.getDay())] = (skippedByWeekday[String(day.getDay())] ?? 0) + 1;
    }
  }

  // Routines he trained in the block, and their first exercise (the main lift).
  const routineIds = [...new Set(done.map((s) => s.templateId).filter((id): id is string => !!id))];
  const routineName = (id: string) => (Object.hasOwn(WORKOUT_TEMPLATES, id) ? `Workout ${id}` : custom.find((t) => t.id === id)?.name ?? "A routine");
  const routines = await Promise.all(routineIds.map(async (id) => ({ id, name: routineName(id), exercises: await resolveTemplateExercises(id, "STANDARD") })));
  const lastWeekStart = addDays(end, -6);
  // Windows by lived date (review of #746): the block's first seven days, and its last seven up to today.
  const inWindow = (iso: string, from: Date, to: Date) => { const d = livedDate(iso); return d >= formatLocalDate(from) && d <= formatLocalDate(to); };
  const firstWeekLast = addDays(start, 6);
  const lightRan = isLightWeek(block, end);
  // The day before the light week (later by any days a rough week pushed the block), else up to today.
  let liftEnd = lightRan ? addDays(parseDate(formatLocalDate(blockLastDay(block))), -7) : end;
  // Full weeks only (L12): the closing seven days never touch a rough week; they end the day before it.
  const roughInWeek = (to: Date) => { for (let i = 0; i < 7; i++) { const covering = roughOn(formatLocalDate(addDays(to, -i))); if (covering) return covering; } return null; };
  for (let covering = roughInWeek(liftEnd); covering && liftEnd >= start; covering = roughInWeek(liftEnd)) liftEnd = addDays(parseDate(covering.startDate), -1);
  const spans = await mainLiftSpans(finished.filter((session) => inBlock(session.startedAt) && !light.has(session.id) && !rough.has(session.id)), start);
  const mainLifts = spans.flatMap(({ lift, sessions: spanSessions, replacedPrior, through }) => {
    const byId = new Map(spanSessions.map((session) => [session.id, session]));
    const estimates = sets.flatMap((set) => {
      const session = byId.get(set.sessionId);
      if (!session || set.exerciseId !== lift.exerciseId || !countsTowardBest(set)) return [];
      const value = estimatedOneRepMax(set.weight, set.reps);
      return value === null ? [] : [{ value, day: livedDate(session.startedAt), sessionId: session.id }];
    }).sort((a, b) => a.day.localeCompare(b.day));
    if (!estimates.length) return [];
    const first = parseDate(livedDate(spanSessions[0]!.startedAt));
    const from = replacedPrior ? first : start;
    const to = through && through < formatLocalDate(liftEnd) ? parseDate(through) : liftEnd;
    const best = (a: Date, b: Date) => {
      const values = estimates.filter((row) => row.day >= formatLocalDate(a) && row.day <= formatLocalDate(b));
      return values.length ? Math.max(...values.map((row) => row.value)) : null;
    };
    const early = best(from, addDays(from, 6));
    const closingStart = addDays(to, -6) > addDays(from, 6) ? addDays(to, -6) : addDays(from, 7);
    const late = new Set(estimates.map((row) => row.sessionId)).size > 1 ? best(closingStart, to) : null;
    return [{ routineName: routineName(spanSessions[0]!.templateId), exerciseId: lift.exerciseId, name: lift.name, start: early, end: late }];
  });

  // Stalls: deloadStall on every exercise of those routines (light-week sessions left out).
  const histories = buildExerciseHistories(finished.filter((s) => !light.has(s.id) && !rough.has(s.id)).map((s) => ({ sessionId: s.id, startedAt: s.startedAt })), sets);
  const stalls: Parameters<typeof buildBlockReview>[0]["stalls"][number][] = [];
  const stallSessions = readYourNumbers().stallSessions;
  for (const r of routines) for (const ex of r.exercises) {
    const history = histories.get(ex.exerciseId);
    if (!history || !deloadStall(history, now, stallSessions) || stalls.some((s) => s.exerciseId === ex.exerciseId)) continue;
    const moves = await getRoutineSwapOptions(ex.exerciseId, new Set(r.exercises.map((e) => e.exerciseId)), now);
    stalls.push({ routineId: r.id, routineName: r.name, exerciseId: ex.exerciseId, name: ex.name, swapTo: moves[0] ?? null, moves });
  }

  // Trend weight: the average of each week's weigh-ins (as weeklyQueries does), only with both weeks logged.
  const avg = (from: Date, to: Date) => { const w = weights.filter((x) => inWindow(x.recordedAt, from, to)).map((x) => x.weightLbs); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; };
  const wStart = avg(start, firstWeekLast);
  const wEnd = avg(lastWeekStart, end);
  const weight = wStart !== null && wEnd !== null ? { start: wStart, end: wEnd } : null;

  // Focus: direct working sets a week for each area, and the first exercise that counts for it.
  // Count lived calendar dates, which can be 23 or 25 elapsed hours apart.
  const nDays = (Date.parse(formatLocalDate(end)) - Date.parse(block.startDate)) / DAY_MS + 1;
  const weeksElapsed = Math.max(1, Math.ceil(nDays / 7));
  // The planned light week (fewer sets by design) is left out of the focus average (review of #746).
  const focusWeeks = Math.max(1, weeksElapsed - (lightRan ? 1 : 0));
  const doneIds = new Set(done.filter((s) => !light.has(s.id)).map((s) => s.id));
  const groupCache = new Map<string, string | null>();
  const group = async (id: string) => { if (!groupCache.has(id)) groupCache.set(id, await muscleGroupOf(id)); return groupCache.get(id)!; };
  const names = new Map(routines.flatMap((r) => r.exercises.map((e) => [e.exerciseId, e.name] as const)));
  const focusSets = await Promise.all(block.focus.map(async (area) => {
    let count = 0;
    for (const s of sets) if (doneIds.has(s.sessionId) && countsFor(area, names.get(s.exerciseId) ?? "", await group(s.exerciseId))) count++;
    let first: { routineId: string; exerciseId: string; name: string; currentSets: number } | null = null;
    for (const r of routines) for (const ex of r.exercises) if (!first && ex.sets < 10 && countsFor(area, ex.name, await group(ex.exerciseId))) first = { routineId: r.id, exerciseId: ex.exerciseId, name: ex.name, currentSets: ex.sets };
    return { area, setsPerWeek: count / focusWeeks, firstExercise: first };
  }));

  const blockDays = summaries.filter((day) => inBlock(day.livedDayStart));
  const finishedWeeks = Math.max(0, Math.floor(nDays / 7));
  const guardrailSettings = targets.plateau ?? DEFAULT_STRENGTH_GUARDRAIL;
  const loggingWeeks = Array.from({ length: finishedWeeks }, (_, week) => addDays(start, (week + 1) * 7))
    .filter((boundary) => !weeklyLogging(summaries, partial, answered, boundary).enough).length;
  const protein = new Map<string, number>();
  for (const day of blockDays) {
    if (day.proteinG === undefined) continue;
    const date = livedDate(day.livedDayStart);
    protein.set(date, (protein.get(date) ?? 0) + day.proteinG);
  }
  const proteinMet = targetProtein !== undefined && protein.size >= 7 &&
    [...protein.values()].filter((grams) => grams >= targetProtein).length / protein.size >= 5 / 7;
  const sleepDays = new Map<string, number>();
  const entries = await Promise.all(blockDays.map((day) => getSleepEntries(day.beyondDayId)));
  blockDays.forEach((day, index) => {
    const garmin = entries[index]!.filter((entry) => entry.fromGarmin);
    if (garmin.length) {
      const key = livedDate(day.livedDayStart);
      sleepDays.set(key, (sleepDays.get(key) ?? 0) + garmin.reduce((sum, entry) => sum + entry.effectiveDurationMinutes, 0));
    }
  });
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length / 60;
  const weeklySleep = Array.from({ length: weeksElapsed }, (_, week) =>
    [...sleepDays].filter(([day]) => day >= formatLocalDate(addDays(start, week * 7)) && day < formatLocalDate(addDays(start, (week + 1) * 7)))
      .map(([, minutes]) => minutes)).filter((values) => values.length > 0);
  const sleep = sleepDays.size >= Math.ceil(nDays / 2) && sleepDays.size > 0 ? {
    averageHours: average([...sleepDays.values()]),
    shortWeeks: weeklySleep.filter((values) => average(values) < settings.shortSleepHours).length,
    coveredWeeks: weeklySleep.length,
  } : undefined;
  const choiceNames = new Map(exerciseChoices.map((exercise) => [exercise.exerciseId, exercise.name]));
  const blockSets = sets.filter((set) => done.some((session) => session.id === set.sessionId));
  const exercises = [...new Set(blockSets.map((set) => set.exerciseId))]
    .map((exerciseId) => ({ exerciseId, name: names.get(exerciseId) ?? choiceNames.get(exerciseId) ?? exerciseId }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const saved = savedReview;
  const answers = answerOverride ?? (saved?.payload.removed ? {} : saved?.payload.answers ?? {});
  const concerns = (await Promise.all(exercises.flatMap(({ exerciseId, name }) => {
    const kind: "JOINT" | "DISLIKE" | null = answers.joint?.includes(exerciseId) ? "JOINT" : answers.dislike?.includes(exerciseId) ? "DISLIKE" : null;
    if (!kind) return [];
    const routine = routines.find((row) => row.exercises.some((exercise) => exercise.exerciseId === exerciseId));
    if (!routine && kind === "DISLIKE") return [];
    return [getRoutineSwapOptions(exerciseId, new Set(routine?.exercises.map((exercise) => exercise.exerciseId)), now)
      .then((moves) => ({ kind, exerciseId, name, routineId: routine?.id ?? "", moves: routine ? moves : [] }))];
  }))).flat();
  const input = {
    settings, focus: block.focus, sessions: { done: done.length, planned, skippedByWeekday, weeksRun: weeksElapsed },
    mainLifts, stalls, stallSessions, weight, focusSets, sleep, loggingWeeks, concerns,
    pace: { target: targets.weightChangeTargetPercentPerWeek, settings: guardrailSettings, finishedWeeks, proteinMet, guardrailFired: false },
  } satisfies Parameters<typeof buildBlockReview>[0];
  let review = buildBlockReview(input);
  if (review.suggestions.some((row) => row.kind === "PACE" && row.expected !== undefined && row.pace > row.expected)) {
    // L6a runs over a rolling seven lived days. Check each ending day only when a faster offer
    // would actually be shown, so a guardrail hit between two weekly boundaries still counts.
    for (let daysAgo = 0; daysAgo < 14; daysAgo++) {
      if (!await getStrengthGuardrail(addDays(end, 1 - daysAgo), weights, targets, sessions, sets)) continue;
      review = buildBlockReview({ ...input, pace: { ...input.pace, guardrailFired: true } });
      break;
    }
  }
  const roughLine = roughWeeksLine(roughList.map(({ roughWeek }) => roughWeek), block.startDate, formatLocalDate(end));
  if (roughLine) review = { ...review, lines: [...review.lines, { kind: "ROUGH", text: roughLine }] };
  return { ...review, block, through: formatLocalDate(end), exercises, settings, saved };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (date: string) => { const d = parseDate(date); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const REASON_WORDS: Record<RoughWeek["reason"], string> = { SICK: "sick", SORE: "sore or hurt", SLAMMED: "slammed", AWAY: "away", ROUGH: "rough" };

/** The review's rough-week line (L12): "Rough week: Dec 15–19 (sick, REST)." Null when none fell in the block. */
export function roughWeeksLine(list: readonly RoughWeek[], from: string, through: string): string | null {
  const rows = list.flatMap((rw) => {
    const last = lastCoveredDay(rw);
    if (!last || last < from || rw.startDate > through) return [];
    const a = rw.startDate < from ? from : rw.startDate, b = last > through ? through : last;
    const span = roughDaysBetween(a, b) === 0 ? short(a) : `${short(a)}–${parseDate(a).getMonth() === parseDate(b).getMonth() ? parseDate(b).getDate() : short(b)}`;
    return [{ a, text: `${span} (${REASON_WORDS[rw.reason]}, ${ROUGH_KEEP_LABEL[rw.keep]})` }];
  }).sort((x, y) => x.a.localeCompare(y.a));
  return rows.length ? `${rows.length > 1 ? "Rough weeks" : "Rough week"}: ${rows.map((r) => r.text).join("; ")}.` : null;
}

// ---- ACCEPT ------------------------------------------------------------------------------------------------------

export type AcceptUndo = BlockReviewApplied;

/** ACCEPT one suggestion: saves through the routine or week commands. KEEP changes nothing. */
export async function acceptBlockSuggestion(s: BlockSuggestion, now = new Date(), upcomingForReview?: string): Promise<AcceptUndo> {
  if (s.kind === "PACE") {
    if (!Number.isFinite(s.pace) || s.pace < 0.5 || s.pace > 1) throw fail("BLOCK_PACE", "Pick a pace from 0.5 to 1.0%.");
    const saved = await saveStrengthGuardrailPace(s.pace, s.expected);
    if (!saved) throw fail("BLOCK_PACE", "That pace is already set.");
    return { kind: "PACE", targetsEventId: saved.saved.updatedAt, previous: s.expected ?? null };
  }
  if (s.kind === "JOINT" || s.kind === "DISLIKE") {
    const to = !s.lighter ? s.moves[0] : undefined;
    return acceptBlockSuggestion(to
      ? { ...s, kind: "SWAP", to }
      : { ...s, kind: "DROP", percent: s.percent }, now, upcomingForReview);
  }
  if (s.kind === "SWAP" || s.kind === "ADD_SET") {
    const exercises = await resolveTemplateExercises(s.routineId, "STANDARD");
    const index = exercises.findIndex((e) => e.exerciseId === s.exerciseId);
    if (index < 0) throw fail("BLOCK_SUGGESTION_STALE", "That routine has changed since. Nothing changed.");
    let next: ExercisePrescription[];
    if (s.kind === "SWAP") {
      const to = (await getRoutineExerciseChoices()).find((c) => c.exerciseId === s.to.exerciseId);
      if (!to) throw fail("BLOCK_SUGGESTION_STALE", `${s.to.name} isn't available any more. Nothing changed.`);
      next = applyRoutineEdit(exercises, { kind: "SWAP", index, with: { exerciseId: to.exerciseId, name: to.name, repRangeLow: to.repRangeLow, repRangeHigh: to.repRangeHigh, incrementLbs: to.incrementLbs, ...(to.measure ? { measure: to.measure, targetSec: to.targetSec } : {}) } });
    } else {
      const count = s.count ?? 1;
      const total = exercises[index]!.sets + count;
      if (!Number.isInteger(count) || count < 1 || count > 3 || total > 10) {
        throw fail("BLOCK_SETS", "This lift can have up to 10 sets. Pick a smaller change.");
      }
      next = applyRoutineEdit(exercises, { kind: "SET", index, change: { sets: total } });
    }
    return { kind: "ROUTINE", eventId: (await saveRoutineEdit(s.routineId, { exercises: next })).eventId };
  }
  if (s.kind === "FEWER_DAYS") {
    // Rest on that weekday in every week of his plan (one EVERY WEEK change per week of the cycle).
    const programme = await getTrainingProgramme();
    if (programme.programme?.mode !== "WEEK_PLAN") throw fail("BLOCK_SUGGESTION_STALE", "Your week plan has changed since. Nothing changed.");

    const today = mostRecentBoundaryAtOrBefore(now);
    const first = addDays(today, (Number(s.weekday) - today.getDay() + 7) % 7 || 7);
    const plan = structuredClone(programme.programme);
    for (const week of plan.weeks) week[s.weekday] = WEEK_PLAN_REST;
    if (plan.overrides) for (let w = 0; w < plan.weeks.length; w++) delete plan.overrides[formatLocalDate(addDays(first, 7 * w))];
    const saved = await saveTrainingProgramme(plan, programme.id);
    return { kind: "WEEK", changes: [{ revisionId: saved.id!, previousId: programme.id }] };
  }
  if (s.kind !== "DROP") throw fail("BLOCK_SUGGESTION", "This change is unavailable.");
  // DROP: start that lift lighter in this block until he logs it.
  const { block, settings } = await getBlockState();
  if (!block) throw fail("BLOCK_NONE", "There's no block.");
  const field = upcomingForReview ? "weightDrops" : "pendingDrops";
  return { kind: "BLOCK", exerciseId: s.exerciseId, field, blockStartDate: upcomingForReview ?? block.startDate, eventId: await write({
    ...block, [field]: { ...block[field], [s.exerciseId]: s.percent },
  }, settings, "CHANGE") };
}

export async function undoBlockSuggestion(undo: AcceptUndo, dropOnUpcomingBlock = false): Promise<void> {
  if (undo.kind === "ROUTINE") await undoRoutineExerciseEdit(undo.eventId);
  else if (undo.kind === "WEEK") for (const change of [...undo.changes].reverse()) await undoWeekPlanChange(change);
  else if (undo.kind === "BLOCK") {
    const { block, settings, history } = await getBlockState();
    const index = history.findIndex((row) => row.eventId === undo.eventId);
    const applied = history[index]?.payload.block;
    const appliedField = undo.field ?? "pendingDrops";
    const field = dropOnUpcomingBlock ? "weightDrops" : "pendingDrops";
    const previous = history[index - 1]?.payload.block?.[appliedField]?.[undo.exerciseId];
    const current = block?.[field]?.[undo.exerciseId];
    if (!block || !applied || (!dropOnUpcomingBlock && block.startDate !== (undo.blockStartDate ?? applied.startDate)) || current !== applied[appliedField]?.[undo.exerciseId]) {
      throw fail("BLOCK_DROP_STALE", "That lighter start has changed since.");
    }
    const drops = { ...block[field] };
    if (previous === undefined) delete drops[undo.exerciseId];
    else drops[undo.exerciseId] = previous;
    await write({ ...block, [field]: drops }, settings, "CHANGE", undo.eventId);
  }
  else if (undo.kind === "PACE") {
    const current = await getNutritionTargets();
    if (current.updatedAt !== undo.targetsEventId) throw fail("BLOCK_PACE_STALE", "Your targets changed. Edit your pace in Targets.");
    await saveNutritionTargets({ weightChangeTargetPercentPerWeek: undo.previous });
  }
}

const REVIEW_TABLES = ["customWorkoutTemplates", "customExercises", "workoutSessions", "performedSets", "nutritionTargets"] as const;

function reviewDraft(review: BlockReviewView) {
  return {
    blockStartDate: review.block.startDate, through: review.through, lines: review.lines,
    closing: review.closing, answers: {}, decisions: [],
    exerciseNames: Object.fromEntries(review.exercises.map(({ exerciseId, name }) => [exerciseId, name])),
  };
}

async function requireEditableReview(review: BlockReviewView, now = new Date()): Promise<boolean> {
  const state = await getBlockState();
  if (state.block?.startDate === review.block.startDate) return false;
  if (canEditBeforeNextStart(state, review.block.startDate, now)) return true;
  throw fail("BLOCK_REVIEW_STALE", "The next block has started. Open this block's past review.");
}

export async function saveReviewAnswers(review: BlockReviewView, patch: BlockReviewAnswers) {
  const answers = { ...(review.saved?.payload.removed ? {} : review.saved?.payload.answers), ...patch };
  const updated = await getBlockReview(new Date(), review.block.startDate, answers);
  if (!updated) throw fail("BLOCK_REVIEW_STALE", "This block is unavailable.");
  return updateBlockReview(reviewDraft(review), review.saved?.eventId, async (current) => {
    await requireEditableReview(review);
    return { ...current, removed: false, lines: updated.lines, closing: updated.closing, answers,
      exerciseNames: { ...current.exerciseNames, ...reviewDraft(updated).exerciseNames } };
  });
}

export function decideBlockSuggestion(review: BlockReviewView, suggestion: BlockSuggestion, decision: BlockReviewSavedPayload["decisions"][number]["decision"]) {
  return updateBlockReview(reviewDraft(review), review.saved?.eventId, async (current) => {
    const upcoming = await requireEditableReview(review);
    const existing = current.decisions.find((row) => row.suggestionId === suggestion.id);
    if (existing?.applied) throw fail("BLOCK_DECIDED", "Undo the applied change before changing this decision.");
    const applied = decision === "KEPT" ? undefined : await acceptBlockSuggestion(suggestion, new Date(), upcoming ? review.block.startDate : undefined);
    return { ...current, removed: false, decisions: [...current.decisions.filter((row) => row.suggestionId !== suggestion.id), {
      suggestionId: suggestion.id, kind: suggestion.kind, text: suggestion.text, why: suggestion.why, decision, applied,
    }] };
  }, REVIEW_TABLES);
}

export function startNextBlockFromReview(review: BlockReviewView, options: NextBlockOptions): Promise<string> {
  return writeAtomically([], async () => {
    let nextId = "";
    await updateBlockReview(reviewDraft(review), review.saved?.eventId, async (current) => {
      if (await requireEditableReview(review)) throw fail("BLOCK_NEXT_SCHEDULED", "The next block is already scheduled.");
      nextId = await nextBlock(new Date(), options);
      return { ...current, removed: false };
    });
    return nextId;
  });
}

export function undoReviewDecision(review: BlockReviewView, suggestionId: string) {
  return updateBlockReview(reviewDraft(review), review.saved?.eventId, async (current) => {
    const upcoming = await requireEditableReview(review);
    const decision = current.decisions.find((row) => row.suggestionId === suggestionId);
    if (decision?.applied) await undoBlockSuggestion(decision.applied, upcoming);
    return { ...current, decisions: current.decisions.filter((row) => row.suggestionId !== suggestionId), undoesEventId: review.saved?.eventId };
  }, REVIEW_TABLES);
}

/** A lift's pre-fill weight in this block after an accepted DROP, until he logs it in the block. */
export async function blockStartWeight(exerciseId: string, lastWeight: number, incrementLbs: number, now = new Date()): Promise<number | null> {
  const { block } = await getBlockState();
  const percent = block?.weightDrops?.[exerciseId];
  if (!block || !percent || blockWeekOf(block, mostRecentBoundaryAtOrBefore(now)) === null) return null;
  const [rows, undone] = await Promise.all([db.performedSets.where("exerciseId").equals(exerciseId).toArray(), getUndoneSetIds()]);
  const logged = (await shiftMovedSets((rows as unknown as PerformedSet[]).filter((s) => !undone.has(s.id)))).some((s) => livedDate(s.recordedAt) >= block.startDate);
  if (logged) return null;
  const step = incrementLbs > 0 ? incrementLbs : 5;
  return Math.max(0, Math.floor((lastWeight * (1 - percent / 100)) / step) * step);
}
