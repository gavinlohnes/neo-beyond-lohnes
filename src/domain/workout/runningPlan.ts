import type { CardioPlan } from "./cardioSessions";

/**
 * GRAYSON-TRAIN-RUN-001 (Gavin, 2026-11-24, backlog B1): the 9-week run/walk plan as pure data.
 *
 * Interval structure only, transcribed from the NHS Couch to 5K plan page (read 2026-11-24): no NHS audio,
 * coach voices, logo or branding. Every run is a 5-minute warm-up walk, the main set, and a 5-minute cool-down
 * walk. In this codebase "run" already means a work run (a shift), so identifiers say "running".
 *
 * His plan is this pattern plus every edit he makes (RUNNING_PLAN_EDITED snapshots, projected in
 * application/runningQueries.ts); the NHS pattern always stays available to reset to.
 */

export type RunningSegmentKind = "WARMUP" | "RUN" | "WALK" | "COOLDOWN";
/**
 * TDP-1: how a RUN part is meant to feel. The kind stays RUN, so Health Bridge and every older reader need nothing new;
 * only the words change. TIMED is the 1.5-mile check: it ends on his tap, and its seconds are only the longest it waits.
 */
export type RunningEffort = "EASY" | "STEADY" | "FAST" | "TIMED";
/** `words` (TDP-3): a cardio part's own words, in place of the kind's. Runs have none. */
export interface RunningSegment { kind: RunningSegmentKind; seconds: number; effort?: RunningEffort; words?: string }
export type RunningPhase = "FOUNDATION" | "SPECIFIC";
export interface RunningPosition { week: number; run: number }

/** A plan version: weeks[w - 1][r - 1] is week w, run r. SPECIFIC means phase two's weeks 10 to 17 follow the first nine. */
export interface RunningPlan {
  planId: string;
  phase: RunningPhase;
  weeks: RunningSegment[][][];
}

/** His weekly-count settings, carried in the same plan snapshot so one event history holds his whole version. */
export interface RunningWeekSettings {
  /** How many runs a week he expects, 1–4. Information only. */
  runsPerWeek: number;
  /** Whether one more run past that shows as optional. */
  showOptional: boolean;
  /** The day the weekly count starts: 0 = Sunday … 6 = Saturday. */
  weekStartsOn: number;
}

export interface RunningPlanVersion extends RunningPlan, RunningWeekSettings {
  /** TDP-3: the cardio sessions he edited. Absent or without one: that starter as it ships. */
  cardio?: CardioPlan[];
}

export const RUNNING_PLAN_ID = "nhs-couch-to-5k";
export const RUNNING_PLAN_SOURCE = {
  text: "Interval pattern from the NHS Couch to 5K plan",
  url: "https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/",
} as const;

export const RUNNING_WEEK_DEFAULTS: RunningWeekSettings = { runsPerWeek: 2, showOptional: true, weekStartsOn: 1 };
export const RUNNING_SEGMENT_STEP_SECONDS = 5;
export const RUNNING_SEGMENT_MIN_SECONDS = 5;
export const RUNNING_SEGMENT_MAX_SECONDS = 90 * 60;
export const RUNNING_RUNS_PER_WEEK_MAX = 4;
/** A week may hold a few added runs beyond the plan's three; more than this is almost certainly a slip. */
export const RUNNING_RUNS_IN_WEEK_MAX = 7;

const m = (minutes: number) => Math.round(minutes * 60);
const running = (minutes: number): RunningSegment => ({ kind: "RUN", seconds: m(minutes) });
const walking = (minutes: number): RunningSegment => ({ kind: "WALK", seconds: m(minutes) });

/** Warm-up walk + main set + cool-down walk. */
function session(main: readonly RunningSegment[]): RunningSegment[] {
  return [{ kind: "WARMUP", seconds: m(5) }, ...main.map((s) => ({ ...s })), { kind: "COOLDOWN", seconds: m(5) }];
}
function repeat(times: number, pair: readonly RunningSegment[], last: RunningSegment): RunningSegment[] {
  return [...Array.from({ length: times }, () => pair.map((s) => ({ ...s }))).flat(), { ...last }];
}
const same = (main: readonly RunningSegment[]): RunningSegment[][] => [session(main), session(main), session(main)];

export const RUNNING_PLAN_FOUNDATION: RunningPlan = {
  planId: RUNNING_PLAN_ID,
  phase: "FOUNDATION",
  weeks: [
    same(repeat(7, [running(1), walking(1.5)], running(1))),
    same(repeat(5, [running(1.5), walking(2)], running(1.5))),
    same([running(1.5), walking(1.5), running(3), walking(3), running(1.5), walking(1.5), running(3)]),
    same([running(3), walking(1.5), running(5), walking(2.5), running(3), walking(1.5), running(5)]),
    [session([running(5), walking(3), running(5), walking(3), running(5)]), session([running(8), walking(5), running(8)]), session([running(20)])],
    [session([running(5), walking(3), running(8), walking(3), running(5)]), session([running(10), walking(3), running(10)]), session([running(25)])],
    same([running(25)]),
    same([running(28)]),
    same([running(30)]),
  ],
};

// ---- Phase two: toward the 1.5 miles (TDP-1) --------------------------------------------------------------------

/**
 * Weeks 10 to 17, after the nine foundation weeks. The shape follows the published 8-week block of the Run Clever
 * trial (Table 1): three runs a week, weeks 4 and 8 lighter, and a timed effort as week 8's last
 * run. BEYOND's own mapping onto minutes: an easy run that grows by about 10% a week from the 30 minutes week 9 ends
 * on, one run of fast repeats, and a steady run that is optional at two runs a week.
 */
export const RUNNING_FOUNDATION_WEEKS = RUNNING_PLAN_FOUNDATION.weeks.length;
export const RUNNING_PHASE_TWO_ID = "beyond-1-5-mile";
export const RUNNING_PHASE_TWO_SOURCE = {
  text: "Week pattern adapted from the Run Clever running trial",
  url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4842282/",
} as const;
/** The 1.5-mile check waits this long for his tap, then the run ends without a time. */
export const RUNNING_TIMED_MAX_SECONDS = 25 * 60;

const paced = (minutes: number, effort: RunningEffort): RunningSegment => ({ kind: "RUN", seconds: m(minutes), effort });
const easyRun = (minutes: number) => session([paced(minutes, "EASY")]);
const steadyRun = (minutes: number) => session([paced(minutes, "STEADY")]);
/** Five easy minutes, then `times` fast parts with an easy jog between them. */
const fastRun = (times: number, fast: number, easy: number) =>
  session([paced(5, "EASY"), ...repeat(times - 1, [paced(fast, "FAST"), paced(easy, "EASY")], paced(fast, "FAST"))]);

export const RUNNING_PLAN_PHASE_TWO: RunningPlan = {
  planId: RUNNING_PHASE_TWO_ID,
  phase: "SPECIFIC",
  weeks: [
    [easyRun(30), fastRun(6, 1, 1.5), steadyRun(20)],
    [easyRun(33), fastRun(8, 1, 1.5), steadyRun(20)],
    [easyRun(36), fastRun(6, 1.5, 1.5), steadyRun(22)],
    [easyRun(28), fastRun(6, 1, 1.5), steadyRun(16)],
    [easyRun(36), fastRun(7, 1.5, 1.5), steadyRun(22)],
    [easyRun(39), fastRun(6, 2, 2), steadyRun(24)],
    [easyRun(42), fastRun(7, 2, 2), steadyRun(25)],
    // The check is the last part, so his tap ends the run; the finish card says to walk it off.
    [easyRun(20), [{ kind: "WARMUP", seconds: m(5) }, paced(5, "EASY"), { kind: "RUN", seconds: RUNNING_TIMED_MAX_SECONDS, effort: "TIMED" }]],
  ],
};

/** The plan's own weeks for a phase: nine for FOUNDATION; seventeen once phase two has started. */
export function defaultRunningWeeks(phase: RunningPhase): RunningSegment[][][] {
  return structuredClone(phase === "SPECIFIC" ? [...RUNNING_PLAN_FOUNDATION.weeks, ...RUNNING_PLAN_PHASE_TWO.weeks] : RUNNING_PLAN_FOUNDATION.weeks);
}
export const runningPhaseOfWeek = (week: number): RunningPhase => (week > RUNNING_FOUNDATION_WEEKS ? "SPECIFIC" : "FOUNDATION");
/** Phase two's weeks 13 and 17 are lighter on purpose. */
export const isLighterRunningWeek = (week: number): boolean => week === RUNNING_FOUNDATION_WEEKS + 4 || week === RUNNING_FOUNDATION_WEEKS + 8;
/** Phase two's third run: MOVE ON goes past it when he plans one or two runs a week. */
export const isOptionalRunningPosition = (p: RunningPosition): boolean =>
  p.run === 3 && RUNNING_PLAN_PHASE_TWO.weeks[p.week - RUNNING_FOUNDATION_WEEKS - 1]?.[2] !== undefined;

/** What a phase-two run is, in a word or two; null for the foundation's runs, which have no pace words. */
export function describeRunningRunType(segments: readonly RunningSegment[]): string | null {
  const has = (effort: RunningEffort) => segments.some((s) => s.effort === effort);
  return has("TIMED") ? "1.5-mile check" : has("FAST") ? "fast and easy" : has("STEADY") ? "steady" : has("EASY") ? "easy" : null;
}

/**
 * Where the timed part of a run starts (seconds in), or null when it has none. With `at` (where the run ended), the
 * newest one begun by then, so a run edited to hold two is timed from the part he tapped in.
 */
export function timedPartStart(segments: readonly RunningSegment[], at = 0): number | null {
  let start = 0;
  let found: number | null = null;
  for (const s of segments) {
    if (s.effort === "TIMED" && (found === null || start < at)) found = start;
    start += s.seconds;
  }
  return found;
}

export function defaultRunningPlanVersion(phase: RunningPhase = "FOUNDATION"): RunningPlanVersion {
  return { planId: RUNNING_PLAN_ID, phase, weeks: defaultRunningWeeks(phase), ...RUNNING_WEEK_DEFAULTS };
}

export function runningTotalSeconds(segments: readonly RunningSegment[]): number {
  return segments.reduce((total, s) => total + s.seconds, 0);
}

export function runningSegmentsAt(plan: RunningPlan, position: RunningPosition): RunningSegment[] | null {
  const segments = plan.weeks[position.week - 1]?.[position.run - 1];
  return segments ? segments.map((s) => ({ ...s })) : null;
}

/** The plan's own pattern for one run, for "Reset this run". Runs he added have none. */
export function defaultSegmentsAt(position: RunningPosition): RunningSegment[] | null {
  return runningPhaseOfWeek(position.week) === "SPECIFIC"
    ? runningSegmentsAt(RUNNING_PLAN_PHASE_TWO, { week: position.week - RUNNING_FOUNDATION_WEEKS, run: position.run })
    : runningSegmentsAt(RUNNING_PLAN_FOUNDATION, position);
}

/**
 * The run after this one in plan order, or null after the last run of the last week. At one or two runs a week it goes
 * past phase two's optional steady run (still there to start or make next).
 */
export function nextRunningPosition(plan: RunningPlan & Partial<RunningWeekSettings>, position: RunningPosition): RunningPosition | null {
  const week = plan.weeks[position.week - 1];
  for (let run = position.run + 1; week && run <= week.length; run += 1) {
    const next = { week: position.week, run };
    if ((plan.runsPerWeek ?? RUNNING_RUNS_PER_WEEK_MAX) <= 2 && isOptionalRunningPosition(next)) continue;
    return next;
  }
  for (let w = position.week + 1; w <= plan.weeks.length; w += 1) if ((plan.weeks[w - 1]?.length ?? 0) > 0) return { week: w, run: 1 };
  return null;
}

export function isRunningPositionInPlan(plan: RunningPlan, position: RunningPosition): boolean {
  return Number.isInteger(position.week) && Number.isInteger(position.run) && position.week >= 1 && position.run >= 1
    && Boolean(plan.weeks[position.week - 1]?.[position.run - 1]);
}

const KINDS: readonly RunningSegmentKind[] = ["WARMUP", "RUN", "WALK", "COOLDOWN"];
export const RUNNING_EFFORTS: readonly RunningEffort[] = ["EASY", "STEADY", "FAST", "TIMED"];

/** Null when a run's segments can be run; otherwise the plain message to show him. */
export function validateRunningSegments(segments: readonly RunningSegment[]): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return "A run needs at least one running interval.";
  for (const s of segments) {
    if (!s || !KINDS.includes(s.kind) || !Number.isInteger(s.seconds)) return "Each interval needs a type and a whole number of seconds.";
    if (s.seconds < RUNNING_SEGMENT_MIN_SECONDS) return "Each interval needs at least 5 seconds.";
    if (s.seconds > RUNNING_SEGMENT_MAX_SECONDS) return "An interval can be at most 90 minutes.";
  }
  if (!segments.some((s) => s.kind === "RUN")) return "A run needs at least one running interval.";
  return null;
}

export function validateRunningWeekSettings(settings: RunningWeekSettings): string | null {
  if (!Number.isInteger(settings.runsPerWeek) || settings.runsPerWeek < 1 || settings.runsPerWeek > RUNNING_RUNS_PER_WEEK_MAX) return "Runs a week can be 1 to 4.";
  if (typeof settings.showOptional !== "boolean") return "Choose whether one more run shows as optional.";
  if (!Number.isInteger(settings.weekStartsOn) || settings.weekStartsOn < 0 || settings.weekStartsOn > 6) return "Choose a day for the week to start.";
  return null;
}

/** Null when a whole plan version is usable (every week has a run; every run passes validateRunningSegments). */
export function validateRunningPlanVersion(plan: RunningPlanVersion): string | null {
  if (!plan || !Array.isArray(plan.weeks) || plan.weeks.length === 0) return "The plan needs at least one week.";
  for (const week of plan.weeks) {
    if (!Array.isArray(week) || week.length === 0) return "Each week needs at least one run.";
    if (week.length > RUNNING_RUNS_IN_WEEK_MAX) return `A week can hold at most ${RUNNING_RUNS_IN_WEEK_MAX} runs.`;
    for (const segments of week) { const problem = validateRunningSegments(segments); if (problem) return problem; }
  }
  return validateRunningWeekSettings(plan);
}

// ---- Start at his level (GRAYSON-RUN-LEVEL-001) ----------------------------------------------------------------

/** The longest non-stop run (seconds) that any run in this week asks for; 0 for a week with no running interval. */
export function longestRunInWeek(plan: RunningPlan, week: number): number {
  return Math.max(0, ...(plan.weeks[week - 1] ?? []).flat().filter((s) => s.kind === "RUN").map((s) => s.seconds));
}

/**
 * The week to start at when he can run `minutes` without stopping: the highest week in which no run asks for a
 * longer non-stop run than that, so every run that week is one he can do. Read from his plan (edits included);
 * Week 1 when no week fits. Only the foundation's weeks count here.
 */
export function startWeekForMinutes(plan: RunningPlan, minutes: number): number {
  const limit = Math.max(0, minutes) * 60;
  let best = 1;
  plan.weeks.slice(0, RUNNING_FOUNDATION_WEEKS).forEach((runs, i) => { if (runs.length > 0 && longestRunInWeek(plan, i + 1) <= limit) best = i + 1; });
  return best;
}

/**
 * The same question in phase two: the furthest week he can start at with every week up to it asking for no longer a
 * run than he can do. Never the last week, which is the check itself; week 10 when none fits.
 */
export function startPhaseTwoWeekForMinutes(plan: RunningPlan, minutes: number): number {
  const first = RUNNING_FOUNDATION_WEEKS + 1;
  let best = first;
  for (let week = first; week < plan.weeks.length && longestRunInWeek(plan, week) <= Math.max(0, minutes) * 60; week += 1) best = week;
  return best;
}
