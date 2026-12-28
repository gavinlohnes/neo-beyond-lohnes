import { db } from "../persistence/db";
import { getEffectiveCheckIns } from "./queries";
import { getHomeView } from "./homeCommands";
import { getPlanningTrainingConnection } from "./planningTrainingConnection";
import { getSleepBlocks } from "./eatingPlanQueries";
import { createObligation, modifyObligation, releaseObligation } from "./intentCommands";
import { RECOVERY_CONTRACT, SHAPE_UNDONE_NOTE, contractDate } from "./recoveryContract";
import { livedDayStartOf } from "./reflect";
import { formatLocalDate } from "../engine/scheduledContext";
import { DEFAULT_SOON_DAYS, isComingUp } from "../domain/intent/leadDays";
import type { SleepBlock } from "../domain/body/eatingPlan";

/**
 * GRAYSON-DAY-OFF-SHAPE-001 (C3.3): a rough shape for a day off, as rows he keeps in one tap, takes off, or ignores.
 * Every row comes from his own records: on the first day off after a run the recovery contract; later, "Easy day or
 * rest" only after a low-energy check-in; the soonest due or coming-up home job; TRAIN's next workout when he hasn't
 * trained today; time with the person he picked (off by default; reads nothing about them). Open time is shown, never
 * filled. Nothing is written until KEEP THIS, through the existing plan-item path; UNDO takes it back.
 */
export type ShapeRowKey = "SLEEP" | "TRAINING" | "LIGHT" | "EASY" | "HOUSE" | "TRAIN" | "PERSON";
export interface ShapeRow {
  key: ShapeRowKey;
  title: string;
  /** Minutes of his waking day the row takes, for the open time. Recovery rows take none. */
  minutes: number;
  /** A home job he already has: KEEP THIS plans it for today instead of copying it. */
  obligationId?: string;
  description?: string;
}
export interface DayOffShape { rows: ShapeRow[]; wakingMinutes: number; openMinutes: number; fromSleep: boolean }

/** Rough estimates, his to take off with the row. */
export const SHAPE_MINUTES = { HOUSE: 60, TRAIN: 75, PERSON: 120 } as const;
/** His waking day off with no sleep reading yet: 08:00 to 22:00. */
export const DEFAULT_WAKING_MINUTES = 14 * 60;
/** "Easy day or rest" follows a check-in at or under this energy. */
export const LOW_ENERGY = 2;

export interface ShapeInput {
  firstDayOffAfterRun: boolean;
  lastEnergy: number | null;
  house: { id: string; title: string } | null;
  training: { name: string } | null;
  person: string | null;
  /** His usual sleep on this kind of day off, in lived-day minutes, or null without enough nights. */
  sleep: SleepBlock | null;
}

/** Pure. The rows and the open time. */
export function deriveDayOffShape(input: ShapeInput): DayOffShape {
  const rows: ShapeRow[] = [];
  if (input.firstDayOffAfterRun) {
    for (const item of RECOVERY_CONTRACT) rows.push({ key: item.key, title: item.title, minutes: 0, description: item.description });
  } else if (input.lastEnergy !== null && input.lastEnergy <= LOW_ENERGY) {
    rows.push({ key: "EASY", title: "Easy day or rest", minutes: 0, description: "From your day-off shape: your last check-in's energy was low." });
  }
  if (input.house) rows.push({ key: "HOUSE", title: input.house.title.replace(/^Home: /, ""), minutes: SHAPE_MINUTES.HOUSE, obligationId: input.house.id });
  // On the first day off the contract already says easy training or rest; the programme itself never changes.
  if (input.training && !input.firstDayOffAfterRun) rows.push({ key: "TRAIN", title: `Train: ${input.training.name}`, minutes: SHAPE_MINUTES.TRAIN, description: "From your day-off shape: TRAIN's next workout." });
  if (input.person) rows.push({ key: "PERSON", title: `Time with ${input.person}`, minutes: SHAPE_MINUTES.PERSON, description: "From your day-off shape." });
  const wakingMinutes = input.sleep ? Math.max(0, 1440 - (input.sleep.end - input.sleep.start)) : DEFAULT_WAKING_MINUTES;
  return { rows, wakingMinutes, openMinutes: openMinutesOf(rows, wakingMinutes), fromSleep: !!input.sleep };
}

/** Pure. What's left of his waking day after the rows he keeps on. */
export const openMinutesOf = (rows: readonly ShapeRow[], wakingMinutes: number): number => Math.max(0, wakingMinutes - rows.reduce((n, r) => n + r.minutes, 0));

/** Pure. "About 6 hours open after this." */
export function describeOpenTime(minutes: number): string {
  const hours = Math.round(minutes / 60);
  return hours <= 0 ? "Not much open time after this." : `About ${hours} hour${hours === 1 ? "" : "s"} open after this.`;
}

/** Reads his records for today's shape. `person` is his MORE · TODAY pick (null while the row is off). */
export async function getDayOffShape(now: Date, firstDayOffAfterRun: boolean, person: string | null): Promise<DayOffShape> {
  const today = formatLocalDate(now);
  const [checkIns, home, training, blocks, trainedToday] = await Promise.all([
    getEffectiveCheckIns().catch(() => []),
    getHomeView(now).catch(() => null),
    getPlanningTrainingConnection(now).catch(() => null),
    getSleepBlocks(now).catch(() => null),
    hasTrainedToday(now).catch(() => false),
  ]);
  const last = [...checkIns].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)).at(-1);
  // The soonest home job that's due (overdue, today, or within the due-soon days) or inside its own show-early time.
  const due = home?.due.find(({ reminder, daysAway }) => reminder.dueAt && ((daysAway !== null && daysAway <= DEFAULT_SOON_DAYS) || isComingUp(reminder, today)));
  return deriveDayOffShape({
    firstDayOffAfterRun,
    lastEnergy: last?.energy ?? null,
    house: due ? { id: due.reminder.id, title: due.reminder.title } : null,
    training: training?.status === "READY" && !trainedToday ? { name: training.name } : null,
    person,
    sleep: (firstDayOffAfterRun ? blocks?.RECOVERY : null) ?? blocks?.OFF ?? null,
  });
}

/** Whether a workout was started in this lived day. */
async function hasTrainedToday(now: Date): Promise<boolean> {
  const from = livedDayStartOf(now).getTime();
  const sessions = await db.workoutSessions.toArray();
  return sessions.some((s) => { const t = Date.parse(s.startedAt); return t >= from && t <= now.getTime(); });
}

/** What KEEP THIS wrote, so UNDO can take exactly that back. `failed` when a row after these couldn't be saved. */
export interface ShapeKept { date: string; created: string[]; planned: { id: string; before: string | null }[]; titles: string[]; failed?: boolean }

/**
 * KEEP THIS: each row he left on becomes a plan item for today (plannedAt only, no due date). A home job he already
 * has is planned for today, not copied. Written one at a time, so a failure keeps what was saved.
 */
export async function keepDayOffShape(rows: readonly ShapeRow[], now: Date): Promise<ShapeKept> {
  const date = contractDate(now);
  const kept: ShapeKept = { date, created: [], planned: [], titles: [] };
  try {
    for (const row of rows) {
      if (row.obligationId) {
        const existing = await db.obligations.get(row.obligationId);
        await modifyObligation(row.obligationId, { plannedAt: date });
        kept.planned.push({ id: row.obligationId, before: existing?.plannedAt ?? null });
      } else {
        const made = await createObligation({ title: row.title, plannedAt: date, ...(row.description ? { description: row.description } : {}) });
        kept.created.push(made.id);
      }
      kept.titles.push(row.title);
    }
  } catch (error) {
    // Review note #1078: what was saved stays his (and UNDO's); only a save with nothing in it fails outright.
    if (!kept.titles.length) throw error;
    kept.failed = true;
  }
  return kept;
}

/**
 * UNDO: the new plan items are let go, and a home job's plan goes back to what it was. One he has already ticked done
 * (or let go) stays as he left it, and the rest still go back (review note #1078).
 */
export async function undoDayOffShape(kept: ShapeKept): Promise<void> {
  const open = async (id: string) => { const o = await db.obligations.get(id); return !!o && (o.status === "OPEN" || o.status === "WAITING"); };
  for (const id of kept.created) if (await open(id)) await releaseObligation(id, SHAPE_UNDONE_NOTE);
  for (const { id, before } of kept.planned) if (await open(id)) await modifyObligation(id, { plannedAt: before });
}
