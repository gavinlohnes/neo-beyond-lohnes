/**
 * GRAYSON-NIGHTPLAN-001 L7a (row L7; Gavin, 2026-11-30 "Brief it as L7"; 2026-12-28 "Build the Night Loop"): tonight's
 * plan, one per lived day. Blocks in time order, each fixed (the shift, travel, get ready, sleep: from the app's own
 * data) or flexible (meals, a workout, tasks, anything he adds). The plan is advisory: never an Engine input, never a
 * Recommendation, Mission or Obligation.
 *
 * Stored as events (NIGHT_PLAN_SET: each save a whole snapshot, the latest wins; a clear stores `plan: null`), so the
 * existing backup carries it and HISTORY keeps every change. No new table.
 */

export const NIGHT_BLOCK_KINDS = ["SHIFT", "TRAVEL", "GET_READY", "SLEEP", "NAP", "MEAL", "WORKOUT", "TASK", "OTHER"] as const;
export type NightBlockKind = typeof NIGHT_BLOCK_KINDS[number];
/** The kinds the app places from his own data. Only SLEEP, TRAVEL and GET_READY lengths are his to change on the card. */
export const FIXED_BLOCK_KINDS: readonly NightBlockKind[] = ["SHIFT", "TRAVEL", "GET_READY", "SLEEP"];
/** The kinds he can add. */
export const FLEXIBLE_BLOCK_KINDS: readonly NightBlockKind[] = ["MEAL", "WORKOUT", "NAP", "TASK", "OTHER"];

export const BLOCK_NAME_MAX = 40;
/** How far from a planned meal or workout a record still reads as that block's (the 06:00 debrief; DN-1's history). */
export const NEAR_MEAL_MINUTES = 60;
export const NEAR_WORKOUT_MINUTES = 120;
export const BLOCK_MIN_MINUTES = 5;
export const BLOCK_MAX_MINUTES = 16 * 60;
export const NIGHT_PLAN_MAX_BLOCKS = 24;

/** Brief defaults, each his to change on the card (Part 2 item 2, Part 9 item 1). */
export const NIGHT_PLAN_DEFAULTS = {
  travelMinutes: 30,
  getReadyMinutes: 20,
  /** Part 9: flexible blocks are padded this much when tonight's room is added up. */
  paddingPercent: 20,
  /** Part 9: room between flexible blocks. */
  bufferMinutes: 10,
  /** No Garmin rhythm yet: sleep starts this long after the shift ends… */
  sleepAfterShiftMinutes: 45,
  /** …and lasts this long (labelled "default" on the card). */
  sleepMinutes: 7 * 60,
  /** The pre-shift meal starts this long before leaving (16:00 for an 18:00 start with the default travel and get-ready). */
  mealBeforeLeaveMinutes: 70,
  mealMinutes: 30,
  /** A workout with no history of its own is shown at this length. */
  workoutMinutes: 60,
} as const;

export interface NightBlock {
  id: string;
  kind: NightBlockKind;
  name: string;
  /** ISO instant. */
  start: string;
  minutes: number;
  fixed: boolean;
  /** Where the time came from, in his words: "your shift", "your usual sleep", "default", "your edit". */
  source: string;
  /** He changed this block by hand (a later draft keeps it as he left it). */
  byHand?: true;
}

export interface NightPlan {
  beyondDayId: string;
  blocks: NightBlock[];
  /** The anchors the plan was made against (shift and sleep); a change makes an older draft stale. */
  contextKey: string;
}

export type NightPlanAction = "COMMIT" | "CHANGE" | "CLEAR" | "UNDO";
export interface NightPlanSetPayload {
  commandId: string;
  action: NightPlanAction;
  /** Null when he cleared tonight's plan (or an UNDO took the first one back). */
  plan: NightPlan | null;
  undoesEventId?: string;
}

const MINUTE = 60_000;
export const blockStartMs = (b: Pick<NightBlock, "start">) => Date.parse(b.start);
export const blockEndMs = (b: Pick<NightBlock, "start" | "minutes">) => Date.parse(b.start) + b.minutes * MINUTE;
export const sortBlocks = (blocks: readonly NightBlock[]): NightBlock[] =>
  [...blocks].sort((a, b) => blockStartMs(a) - blockStartMs(b) || FIXED_BLOCK_KINDS.indexOf(b.kind) - FIXED_BLOCK_KINDS.indexOf(a.kind));

const overlap = (a: NightBlock, b: NightBlock) => blockStartMs(a) < blockEndMs(b) && blockStartMs(b) < blockEndMs(a);

/** Part 3 item 2: what's wrong with this plan, in his words, or null. The sleep lock is enforced here, in the command's path. */
export function nightPlanProblem(plan: NightPlan): string | null {
  if (!plan.blocks.length) return "Tonight's plan has no blocks.";
  if (plan.blocks.length > NIGHT_PLAN_MAX_BLOCKS) return `A night holds up to ${NIGHT_PLAN_MAX_BLOCKS} blocks.`;
  for (const b of plan.blocks) {
    if (!b.name.trim() || b.name.length > BLOCK_NAME_MAX) return `Each block needs a name of 1 to ${BLOCK_NAME_MAX} characters.`;
    if (!Number.isFinite(Date.parse(b.start))) return `“${b.name}” needs a time.`;
    if (!Number.isInteger(b.minutes) || b.minutes < BLOCK_MIN_MINUTES || b.minutes > BLOCK_MAX_MINUTES) return `“${b.name}” runs ${BLOCK_MIN_MINUTES} minutes to ${BLOCK_MAX_MINUTES / 60} hours.`;
  }
  const sleeps = plan.blocks.filter((b) => b.kind === "SLEEP");
  if (sleeps.length !== 1) return "Tonight's plan keeps exactly one sleep block.";
  const sleep = sleeps[0]!;
  const inSleep = plan.blocks.find((b) => b !== sleep && overlap(b, sleep));
  if (inSleep) return `“${inSleep.name}” is inside your sleep. Nothing is planned there.`;
  return null;
}

export interface NightRoom {
  /** Minutes the flexible blocks before leaving need, padded, with buffers. */
  needMinutes: number;
  /** Minutes free between `from` and leaving (or sleep, on a night off). */
  freeMinutes: number;
  /** needMinutes − freeMinutes, when positive. */
  overMinutes: number;
}

/**
 * Part 9: does the time before leaving (or before sleep, on a night off) hold the flexible blocks planned in it, each
 * padded `paddingPercent` with `bufferMinutes` between them? Advisory only; the card says so in one amber line.
 */
export function nightRoom(plan: NightPlan, from: Date, padding = NIGHT_PLAN_DEFAULTS.paddingPercent, buffer = NIGHT_PLAN_DEFAULTS.bufferMinutes): NightRoom | null {
  const blocks = sortBlocks(plan.blocks);
  const leave = blocks.find((b) => b.kind === "GET_READY") ?? blocks.find((b) => b.kind === "TRAVEL") ?? blocks.find((b) => b.kind === "SHIFT") ?? blocks.find((b) => b.kind === "SLEEP");
  if (!leave) return null;
  const until = blockStartMs(leave);
  const before = blocks.filter((b) => !b.fixed && blockEndMs(b) > from.getTime() && blockStartMs(b) < until);
  if (!before.length) return null;
  const freeMinutes = Math.max(0, Math.round((until - from.getTime()) / MINUTE));
  const needMinutes = Math.round(before.reduce((sum, b) => sum + b.minutes * (1 + padding / 100), 0) + buffer * before.length);
  return { needMinutes, freeMinutes, overMinutes: Math.max(0, needMinutes - freeMinutes) };
}
