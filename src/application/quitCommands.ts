import type { WriteReceipt } from "./writeReceipt";
import { db } from "../persistence/db";
import { quitHabitInputSchema, type QuitHabitInput } from "../persistence/quitHabitValidation";
import { logEvent, newId } from "./commands";
import { BREATHING_MIN_SECONDS, getQuitHabit, getStandingBreathingEvents, getStandingCleanDayEvents } from "./quitQueries";
import { getStandingDrinks } from "./drinkQueries";
import { undoLogVoid } from "./logVoidCommands";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import type {
  BodyLogVoidedPayload,
  CleanDayLoggedPayload,
  DomainEvent,
  QuitHabit,
  UrgeBreathingDonePayload,
  UrgeLoggedPayload,
  UrgePlanRespondedPayload,
  UrgeTrigger,
  UrgeUndonePayload,
} from "../domain/common/types";

/**
 * Drop 6 (quit tracker, owner approval 2026-09-30). The habit's settings row
 * is configuration (no event, like updateNutritionTargets); clean days and
 * urges are ordinary append-only events. Nothing here feeds the Engine,
 * recommendations, or the check-in's own alcohol-urge field.
 */
export async function saveQuitHabit(input: QuitHabitInput): Promise<QuitHabit> {
  const parsed = quitHabitInputSchema.parse(input);
  const existing = await db.quitHabits.get("current");
  const now = new Date().toISOString();
  const record: QuitHabit = {
    id: "current",
    name: parsed.name,
    ...(parsed.dailyCostUsd !== undefined ? { dailyCostUsd: parsed.dailyCostUsd } : {}),
    ...(parsed.postShiftPlan ? { postShiftPlan: parsed.postShiftPlan } : {}),
    ...(parsed.ifThenPlans && Object.keys(parsed.ifThenPlans).length > 0 ? { ifThenPlans: parsed.ifThenPlans } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.quitHabits.put(record);
  return record;
}

/**
 * Logs today as clean. Explicit only — BEYOND never infers a clean day — and
 * at most once per BeyondDay; a second call is a no-op returning the
 * existing event, so a double hold can't count a day twice.
 */
export async function logCleanDay(beyondDayId: string, receipt?: WriteReceipt): Promise<string> {
  const habit = await getQuitHabit();
  if (!habit) throw new Error("QUIT_HABIT_NOT_SET: set up the habit in COMMAND → Settings first.");
  // A removed clean day (L16a) doesn't count: logging the day again is a new clean day.
  const existing = (await getStandingCleanDayEvents()).find((e) => e.beyondDayId === beyondDayId);
  if (existing) return existing.id;
  // GRAYSON-DAILY-CHECKS-001 (L16c): a day holds a clean day or a drink, never both. Daily checks offers to swap one
  // for the other with UNDO; everywhere else says where to change it.
  if ((await getStandingDrinks()).some((d) => d.dayId === beyondDayId)) throw new Error("DRINK_RECORDED: that day has a drink recorded. Change it in YOU › Daily checks.");
  const commandId = newId();
  const payload: CleanDayLoggedPayload = { commandId, habitName: habit.name };
  const id = await logEvent(beyondDayId, "CLEAN_DAY_LOGGED", payload, "USER", commandId);
  if (receipt) receipt.changed = true;
  return id;
}

/**
 * GRAYSON-HABIT-EDIT-001 (L16a): remove a clean day logged by mistake, the same way a meal or a weigh-in is removed.
 * Appends CLEAN_DAY_VOIDED; nothing is deleted. Returns the removal's id for UNDO.
 */
export async function removeCleanDay(cleanEventId: string): Promise<string> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const root = await db.events.get(cleanEventId);
    if (!root || root.type !== "CLEAN_DAY_LOGGED" || !root.beyondDayId) throw new Error("CLEAN_DAY_NOT_FOUND: that clean day could not be found.");
    const standing = await getStandingCleanDayEvents();
    if (!standing.some((e) => e.id === root.id)) throw new Error("CLEAN_DAY_REMOVED: that clean day was already removed.");
    const commandId = newId();
    const payload: BodyLogVoidedPayload = { commandId, loggedEventId: root.id };
    const voidId = await logEvent(root.beyondDayId, "CLEAN_DAY_VOIDED", payload, "USER", commandId, root.id);
    // An older build could have left two for one day: the day is no longer clean either way.
    for (const other of standing.filter((e) => e.beyondDayId === root.beyondDayId && e.id !== root.id)) {
      const id = newId();
      await logEvent(root.beyondDayId, "CLEAN_DAY_VOIDED", { commandId: id, loggedEventId: other.id } satisfies BodyLogVoidedPayload, "USER", id, other.id);
    }
    return voidId;
  });
}

/** UNDO after REMOVE: the clean day is back in every count (the shared put-back). */
export async function undoCleanDayRemove(voidEventId: string): Promise<void> {
  const v = await db.events.get(voidEventId);
  if (!v || v.type !== "CLEAN_DAY_VOIDED") throw new Error("LOG_VOID_NOT_FOUND: that removal could not be found.");
  await undoLogVoid(v.beyondDayId ?? null, voidEventId);
}

/** One tap: an urge, now, with what set it off. */
export async function logUrge(beyondDayId: string, trigger: UrgeTrigger): Promise<string> {
  const commandId = newId();
  const payload: UrgeLoggedPayload = { commandId, trigger };
  return logEvent(beyondDayId, "URGE_LOGGED", payload, "USER", commandId);
}

/** Undoes one logged urge by appending URGE_UNDONE; the original event is never touched. */
export async function undoUrge(beyondDayId: string, urgeEventId: string): Promise<void> {
  const target = (await db.events.get(urgeEventId)) as DomainEvent | undefined;
  if (!target || target.type !== "URGE_LOGGED") throw new Error(`URGE_NOT_FOUND: ${urgeEventId}`);
  const commandId = newId();
  const payload: UrgeUndonePayload = { commandId, urgeEventId };
  await logEvent(beyondDayId, "URGE_UNDONE", payload, "USER", commandId, urgeEventId);
}

/**
 * Drop 4 (urge if-then plans): records the operator's PLAN USED / NOT THIS
 * TIME for their own plan, shown after logging an urge. Only for a real,
 * logged urge whose trigger has a plan set.
 */
export async function respondToUrgePlan(beyondDayId: string, urgeEventId: string, used: boolean): Promise<string> {
  const target = (await db.events.get(urgeEventId)) as DomainEvent | undefined;
  if (!target || target.type !== "URGE_LOGGED" || target.beyondDayId !== beyondDayId) {
    throw new Error(`URGE_NOT_FOUND: ${urgeEventId}`);
  }
  const trigger = (target.payload as UrgeLoggedPayload).trigger;
  const plan = (await getQuitHabit())?.ifThenPlans?.[trigger];
  if (!plan) throw new Error("URGE_PLAN_NOT_SET: there's no plan for this trigger.");
  const commandId = newId();
  const payload: UrgePlanRespondedPayload = { commandId, urgeEventId, trigger, plan, used };
  return logEvent(beyondDayId, "URGE_PLAN_RESPONDED", payload, "USER", commandId, urgeEventId);
}

/**
 * GRAYSON-QUIT-BREATHE-001: one use of BREATHE, finished or stopped after 30 seconds or more. Under 30 seconds nothing
 * is kept (returns null), so a mis-tap isn't a record. A routine log: no UNDO here; it's removable from History.
 */
export async function logBreathing(beyondDayId: string, seconds: number, urgeEventId?: string): Promise<string | null> {
  if (!Number.isFinite(seconds) || seconds < BREATHING_MIN_SECONDS) return null;
  const commandId = newId();
  const payload: UrgeBreathingDonePayload = { commandId, seconds: Math.round(seconds), ...(urgeEventId ? { urgeEventId } : {}) };
  return logEvent(beyondDayId, "URGE_BREATHING_DONE", payload, "USER", commandId, urgeEventId);
}

/** GRAYSON-QUIT-BREATHE-001: remove a breathing note (appends URGE_BREATHING_VOIDED). Returns the removal's id for UNDO. */
export async function removeBreathing(breathingEventId: string): Promise<string> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const root = await db.events.get(breathingEventId);
    if (!root || root.type !== "URGE_BREATHING_DONE" || !root.beyondDayId) throw new Error("BREATHING_NOT_FOUND: that breathing note could not be found.");
    if (!(await getStandingBreathingEvents()).some((e) => e.id === root.id)) throw new Error("BREATHING_REMOVED: that breathing note was already removed.");
    const commandId = newId();
    const payload: BodyLogVoidedPayload = { commandId, loggedEventId: root.id };
    return logEvent(root.beyondDayId, "URGE_BREATHING_VOIDED", payload, "USER", commandId, root.id);
  });
}
