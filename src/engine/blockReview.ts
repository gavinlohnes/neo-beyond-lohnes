import type { NutritionTargets } from "../domain/common/types";
import type { BlockSettings } from "../domain/workout/trainingBlock";
import { STALL_SESSIONS } from "./stall";

/** Facts from the block's records in, at most six lines and three advisory changes out. */
export interface BlockReviewInput {
  settings: BlockSettings;
  focus: readonly string[];
  /** Planned is null without a week plan (the sessions rule then doesn't apply). */
  sessions: { done: number; planned: number | null; skippedByWeekday: Readonly<Record<string, number>>; weeksRun: number };
  mainLifts: readonly { exerciseId?: string; routineName: string; name: string; start: number | null; end: number | null }[];
  /** GRAYSON-YOUR-NUMBERS-001: the stall count the stalls were found with; today's 4 when left out. */
  stallSessions?: number | undefined;
  stalls: readonly { routineId: string; routineName: string; exerciseId: string; name: string; swapTo: SwapChoice | null; moves?: SwapChoice[] }[];
  weight: { start: number; end: number } | null;
  pace?: { target?: number | undefined; settings: NonNullable<NutritionTargets["plateau"]>; finishedWeeks: number; proteinMet: boolean; guardrailFired: boolean };
  loggingWeeks?: number;
  sleep?: { averageHours: number; coveredWeeks: number; shortWeeks: number } | undefined;
  concerns?: readonly { kind: "JOINT" | "DISLIKE"; routineId: string; exerciseId: string; name: string; moves: SwapChoice[] }[];

  focusSets: readonly { area: string; setsPerWeek: number; firstExercise: { routineId: string; exerciseId: string; name: string; currentSets?: number } | null }[];
}

export type SwapChoice = { exerciseId: string; name: string };

export type BlockSuggestion =
  | { id: string; kind: "SWAP"; routineId: string; exerciseId: string; to: SwapChoice; moves?: SwapChoice[] | undefined; text: string; why: string }
  | { id: string; kind: "DROP"; exerciseId: string; percent: number; text: string; why: string }
  | { id: string; kind: "FEWER_DAYS"; weekday: string; text: string; why: string }
  | { id: string; kind: "PACE"; pace: number; expected?: number | undefined; text: string; why: string }
  | { id: string; kind: "JOINT" | "DISLIKE"; routineId: string; exerciseId: string; moves: SwapChoice[]; percent: number; liftName: string; lighter?: boolean; text: string; why: string }
  | { id: string; kind: "ADD_SET"; count?: number; maxCount?: number; routineId: string; exerciseId: string; text: string; why: string };

export interface BlockReview { lines: { kind: "SESSIONS" | "LIFTS" | "STALLS" | "WEIGHT" | "SLEEP" | "FOCUS" | "ROUGH"; text: string }[]; suggestions: BlockSuggestion[]; closing?: string | undefined }

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const lb = (n: number) => `${Math.round(n * 10) / 10} lb`;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const sets = (n: number) => { const v = Math.round(n * 10) / 10; return `${v} direct ${v === 1 ? "set" : "sets"}`; };

export function buildBlockReview(input: BlockReviewInput): BlockReview {
  const lines: BlockReview["lines"] = [];
  const { done, planned } = input.sessions;
  lines.push({ kind: "SESSIONS", text: planned !== null && planned > 0 ? `Sessions: ${done} of ${planned} planned (${pct(done / planned)}).` : `Sessions: ${done} done.` });
  const band = input.settings.noiseBandPercent;
  const lifts = input.mainLifts.map((lift) => {
    if (!lift.start || lift.end === null) return { ...lift, direction: null };
    const change = (lift.end - lift.start) / lift.start * 100;
    return { ...lift, direction: change > band ? "up" : change < -band ? "down" : "held" };
  });
  const compared = lifts.filter((lift) => lift.direction !== null);
  const comparedIds = new Set(compared.map((lift) => lift.exerciseId ?? lift.name));
  const falling = [...new Map(compared.filter((lift) => lift.direction === "down").map((lift) => [lift.exerciseId ?? lift.name, lift])).values()];
  const pace = input.pace?.target ?? 1;
  const loss = input.weight && input.sessions.weeksRun > 1
    ? (input.weight.start - input.weight.end) / input.weight.start * 100 / (input.sessions.weeksRun - 1)
    : null;
  const rate = (value: number) => `${Number(value.toFixed(2))}%`;
  if (lifts.length) lines.push({ kind: "LIFTS", text: `Main lifts (estimated): ${lifts.map((lift) => lift.direction
    ? `${lift.name} ${lift.start} → ${lift.end} lb (${lift.direction})`
    : `${lift.name} ${lift.start ?? lift.end ?? "—"}${lift.start || lift.end ? " lb" : ""} (too few sets to compare)`).join(". ")}.` });
  if (input.weight) lines.push({ kind: "WEIGHT", text: `Trend weight: ${lb(input.weight.start)} → ${lb(input.weight.end)}${loss === null ? "" : `, about ${rate(Math.abs(loss))} ${loss < 0 ? "gained" : "lost"} a week (your pace ${rate(pace)}${input.pace?.target === undefined ? " assumed" : ""})`}.${(input.loggingWeeks ?? 0) >= 2 ? ` Food was partly logged in ${input.loggingWeeks} weeks.` : ""}` });
  if (input.sleep) lines.push({ kind: "SLEEP", text: `Sleep averaged ${input.sleep.averageHours.toFixed(1)} h a day (Garmin). ${input.sleep.shortWeeks} of ${input.sleep.coveredWeeks} weeks under ${input.settings.shortSleepHours} h.` });
  lines.push({ kind: "STALLS", text: input.stalls.length ? `Stalls: ${input.stalls.map((s) => s.name).join(", ")} (${input.stallSessions ?? STALL_SESSIONS} sessions without a record).` : "Stalls: none." });
  const ranged = input.focusSets.filter((f) => input.settings.focusRanges[f.area]);
  if (input.focus.length) lines.push({ kind: "FOCUS", text: `Focus: ${input.focusSets.map((f) => { const r = input.settings.focusRanges[f.area]; return `${f.area} ${sets(f.setsPerWeek)} a week${r ? ` (range ${r[0]}–${r[1]})` : ""}`; }).join("; ")}.` });

  const suggestions: BlockSuggestion[] = [];
  const concerns = (input.concerns ?? []).filter((lift) => lift.kind === "JOINT" ? input.settings.askJoint : input.settings.askDislike && lift.moves.length > 0);
  const concernRows = concerns.map(({ kind, routineId, exerciseId, name, moves }): BlockSuggestion => ({
    id: `${kind}:${routineId}:${exerciseId}`, kind, routineId, exerciseId, moves, liftName: name, percent: input.settings.weightDropPercent,
    text: moves[0] ? `Swap ${name} for ${moves[0].name}.` : `Start ${name} ${input.settings.weightDropPercent}% lighter next block.`,
    why: kind === "JOINT" ? "You said it bothered a joint." : "You said you'd rather not do it.",
  }));
  suggestions.push(...concernRows.filter((row) => row.kind === "JOINT"));
  const guardrail = input.pace?.settings;
  if (guardrail?.strengthGuardrailOn && input.pace!.finishedWeeks >= 3 && loss !== null && compared.length > 0) {
    // His "lifts down" setting, or every compared lift when fewer have data (the brief's "every main lift down when fewer than 2").
    const tooFast = loss > pace && falling.length >= Math.max(1, Math.min(input.settings.liftsDownForPace, comparedIds.size));
    const canGoFaster = !falling.length && loss >= pace / 2 && loss <= pace && pace < 1 && input.pace!.proteinMet && !input.pace!.guardrailFired;
    const slower = input.pace!.target === undefined ? 0.75
      : Math.min(pace, Math.max(0.5, guardrail.minimumPacePercent, pace - guardrail.slowByPoints));
    const faster = Math.max(0.5, Math.min(1, pace + guardrail.slowByPoints));
    const next = Number((tooFast ? Math.min(1, slower) : canGoFaster ? faster : pace).toFixed(2));
    if ((tooFast && next < pace && next >= 0.5) || (canGoFaster && next > pace)) suggestions.push({
      id: "PACE", kind: "PACE", pace: Number(next.toFixed(2)), expected: input.pace!.target,
      text: input.pace!.target === undefined ? `Set your pace to ${rate(next)} a week.` : `${tooFast ? "Slow" : "Raise"} your pace to ${rate(next)} a week.`,
      why: tooFast ? `${falling.map((lift) => lift.name).join(", ")} fell while you lost ${rate(loss)} a week, faster than your ${rate(pace)} pace.`
        : `Lifts held and protein was on target while you lost ${rate(loss)} a week.`,
    });
  }
  for (const s of input.stalls) {
    if (concerns.some((lift) => lift.kind === "JOINT" && lift.exerciseId === s.exerciseId)) continue;
    suggestions.push(s.swapTo
      ? { id: `SWAP:${s.routineId}:${s.exerciseId}`, kind: "SWAP", routineId: s.routineId, exerciseId: s.exerciseId, to: s.swapTo, moves: s.moves, text: `Swap ${s.name} for ${s.swapTo.name} in ${s.routineName}.`, why: `${s.name}: ${input.stallSessions ?? STALL_SESSIONS} sessions without a record.` }
      : { id: `DROP:${s.exerciseId}`, kind: "DROP", exerciseId: s.exerciseId, percent: input.settings.weightDropPercent, text: `Start ${s.name} ${input.settings.weightDropPercent}% lighter next block.`, why: `${s.name}: ${input.stallSessions ?? STALL_SESSIONS} sessions without a record, and no same-muscle move to swap to.` });
  }
  if (planned !== null && planned > 0 && done / planned < input.settings.sessionsShare) {
    const most = Object.entries(input.sessions.skippedByWeekday).sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))[0];
    // Evidence floor (§7; review of #746): at least two weeks run, and the same day skipped at least twice.
    if (most && most[1] >= 2 && input.sessions.weeksRun >= 2) suggestions.push({ id: `FEWER:${most[0]}`, kind: "FEWER_DAYS", weekday: most[0],
      text: `One fewer planned day a week: make ${WEEKDAYS[Number(most[0])]} a rest day.`, why: `${done} of ${planned} planned sessions (${pct(done / planned)}, under ${pct(input.settings.sessionsShare)}); ${WEEKDAYS[Number(most[0])]} was skipped most (${most[1]}).` });
  }
  const focusAdds: BlockSuggestion[] = [];
  for (const f of ranged) {
    const [lo] = input.settings.focusRanges[f.area]!;
    const exercise = f.firstExercise;
    const maxCount = Math.min(3, 10 - (exercise?.currentSets ?? 0));
    if (f.setsPerWeek < lo && exercise && maxCount > 0) focusAdds.push({
      id: `ADD:${exercise.routineId}:${exercise.exerciseId}`, kind: "ADD_SET", maxCount,
      routineId: exercise.routineId, exerciseId: exercise.exerciseId, text: `Add one set to ${exercise.name}.`,
      why: `${f.area}: ${sets(f.setsPerWeek)} a week, under its starting range of ${lo}.`,
    });
  }
  suggestions.push(...concernRows.filter((row) => row.kind === "DISLIKE" && !suggestions.some((earlier) => "exerciseId" in earlier && "exerciseId" in row && earlier.exerciseId === row.exerciseId)));
  suggestions.push(...focusAdds.filter((row) => !concerns.some((lift) => "exerciseId" in row && row.exerciseId === lift.exerciseId)));
  const onPlan = planned === null || planned === 0 || done / planned >= input.settings.sessionsShare;
  const closing = compared.length > 0 && compared.length === lifts.length && compared.every((lift) => lift.direction === "up") && onPlan && suggestions.length === 0
    ? "Nothing needs changing. Your routines carry into the next block."
    : compared.length > 0 && !falling.length && !concerns.some((lift) => lift.kind === "JOINT") && loss !== null && loss > 0 && loss <= pace
      ? "Strength held while you lost weight. That's what a cut is for."
      : undefined;
  return { lines, suggestions: suggestions.slice(0, 3), closing };
}

/** Epley, as TRAIN's e1RM (plates.ts): only sets of 1–12 reps; an estimate for orientation. */
export function estimatedOneRepMax(weight: number, reps: number): number | null {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < 1 || reps > 12) return null;
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30));
}
