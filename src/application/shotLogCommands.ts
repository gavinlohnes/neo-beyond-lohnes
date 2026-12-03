import { newId } from "./commands";
import { writeAtomically } from "./atomicWrite";
import { logUnscopedEvent } from "./unscopedEvents";
import {
  getFoodNoise,
  getShotEvents,
  getShotPlanState,
  getSymptomRatings,
  livedDayStartOf,
  projectShots,
} from "./shotLogQueries";
import {
  foodNoiseSetSchema,
  ratingSchema,
  shotInputSchema,
  shotLogCorrectedSchema,
  shotLoggedSchema,
  shotLogRestoredSchema,
  shotLogVoidedSchema,
  shotPlanSchema,
  shotPlanSetSchema,
  shotSymptomsSetSchema,
  type ShotInput,
} from "../persistence/shotLogValidation";
import type { Rating, ShotEntry, ShotPlan } from "../domain/body/shotLog";

/**
 * GRAYSON-SHOT-LOG-001 L15a: every shot-log write. Each is one unscoped event inside writeAtomically, and each returns
 * an UNDO that writes the way back (never deletes): a log is removed, a fix is fixed back, a removal is put back, a
 * rating or the plan is set back to what it was. An UNDO does nothing (returns false) once something newer replaced it.
 */
export interface Undoable { eventId: string; undo: () => Promise<boolean> }

function assertNotFuture(takenAt: string, now: Date): void {
  if (Date.parse(takenAt) > now.getTime()) throw new Error("SHOT_IN_FUTURE: A shot can't be logged for a time that hasn't come yet.");
}

function cleanInput(input: ShotInput): ShotInput {
  const parsed = shotInputSchema.parse(input);
  const note = parsed.note?.trim();
  return { takenAt: new Date(parsed.takenAt).toISOString(), dose: parsed.dose, unit: parsed.unit, siteId: parsed.siteId, ...(note ? { note } : {}) };
}

async function findShot(rootEventId: string): Promise<ShotEntry | undefined> {
  return projectShots(await getShotEvents()).find((s) => s.rootEventId === rootEventId);
}

/** Remove a shot (it leaves every reader; the events stay). Its UNDO puts it back. */
async function writeVoid(rootEventId: string): Promise<Undoable> {
  const commandId = newId();
  const eventId = await logUnscopedEvent("SHOT_LOG_VOIDED", shotLogVoidedSchema.parse({ commandId, rootEventId }), commandId, rootEventId);
  return { eventId, undo: () => restoreShot(eventId) };
}

/** Put back a removed shot, by the removal it takes back. False when it's already back. */
export async function restoreShot(voidEventId: string): Promise<boolean> {
  return writeAtomically([], async () => {
    const events = await getShotEvents();
    if (!events.some((e) => e.id === voidEventId && e.type === "SHOT_LOG_VOIDED")) return false;
    if (events.some((e) => e.type === "SHOT_LOG_RESTORED" && (e.payload as { voidEventId?: string }).voidEventId === voidEventId)) return false;
    const commandId = newId();
    await logUnscopedEvent("SHOT_LOG_RESTORED", shotLogRestoredSchema.parse({ commandId, voidEventId }), commandId, voidEventId);
    return true;
  });
}

/** LOG SHOT. A future time is refused. UNDO removes it. */
export async function logShot(input: ShotInput, now: Date = new Date()): Promise<Undoable> {
  const value = cleanInput(input);
  assertNotFuture(value.takenAt, now);
  return writeAtomically([], async () => {
    const commandId = newId();
    const eventId = await logUnscopedEvent("SHOT_LOGGED", shotLoggedSchema.parse({ commandId, ...value }), commandId);
    return { eventId, undo: () => writeAtomically([], async () => {
      const shot = await findShot(eventId);
      if (!shot || shot.headEventId !== eventId) return false;
      await writeVoid(eventId);
      return true;
    }) };
  });
}

/**
 * Fix a shot's dose, site, time or note. `headEventId` is the newest link he was shown; a stale screen is refused so it
 * can't overwrite a newer fix. UNDO writes the value before the fix back, while the fix is still the newest link.
 */
export async function correctShot(rootEventId: string, headEventId: string, input: ShotInput, now: Date = new Date()): Promise<Undoable> {
  const value = cleanInput(input);
  assertNotFuture(value.takenAt, now);
  return writeAtomically([], async () => {
    const shot = await findShot(rootEventId);
    if (!shot) throw new Error("SHOT_NOT_FOUND: That shot could not be found.");
    if (shot.headEventId !== headEventId) throw new Error("STALE_CORRECTION_TARGET: This shot was already fixed; fix the latest value instead.");
    const before: ShotInput = { takenAt: shot.takenAt, dose: shot.dose, unit: shot.unit, siteId: shot.siteId, ...(shot.note ? { note: shot.note } : {}) };
    const write = async (supersedesEventId: string, next: ShotInput) => {
      const commandId = newId();
      return logUnscopedEvent("SHOT_LOG_CORRECTED", shotLogCorrectedSchema.parse({ commandId, rootEventId, supersedesEventId, ...next }), commandId, rootEventId);
    };
    const eventId = await write(headEventId, value);
    return { eventId, undo: () => writeAtomically([], async () => {
      const current = await findShot(rootEventId);
      if (!current || current.headEventId !== eventId) return false;
      await write(eventId, before);
      return true;
    }) };
  });
}

/** Remove a shot. UNDO puts it back. */
export async function removeShot(rootEventId: string): Promise<Undoable> {
  return writeAtomically([], async () => {
    if (!(await findShot(rootEventId))) throw new Error("SHOT_NOT_FOUND: That shot could not be found.");
    return writeVoid(rootEventId);
  });
}

/**
 * Rate symptoms for a lived day (any instant in it). `changes` are merged into what that day already has; null clears
 * one. UNDO sets the day back to what it had.
 */
export async function rateSymptoms(at: Date, changes: Record<string, Rating>): Promise<Undoable> {
  for (const v of Object.values(changes)) ratingSchema.parse(v);
  const livedDayStart = livedDayStartOf(at);
  return writeAtomically([], async () => {
    const prior = (await getSymptomRatings()).get(livedDayStart)?.ratings ?? {};
    const write = async (ratings: Record<string, Rating>) => {
      const commandId = newId();
      return logUnscopedEvent("SHOT_SYMPTOMS_SET", shotSymptomsSetSchema.parse({ commandId, livedDayStart, ratings }), commandId);
    };
    const eventId = await write({ ...prior, ...changes });
    return { eventId, undo: () => writeAtomically([], async () => {
      if ((await getSymptomRatings()).get(livedDayStart)?.eventId !== eventId) return false;
      await write(prior);
      return true;
    }) };
  });
}

/** Food noise for a lived day (any instant in it), 0 quiet to 10 loud; null clears it. UNDO sets it back. */
export async function setFoodNoise(at: Date, rating: Rating): Promise<Undoable> {
  ratingSchema.parse(rating);
  const livedDayStart = livedDayStartOf(at);
  return writeAtomically([], async () => {
    const prior = (await getFoodNoise()).get(livedDayStart)?.rating ?? null;
    const write = async (value: Rating) => {
      const commandId = newId();
      return logUnscopedEvent("FOOD_NOISE_SET", foodNoiseSetSchema.parse({ commandId, livedDayStart, rating: value }), commandId);
    };
    const eventId = await write(rating);
    return { eventId, undo: () => writeAtomically([], async () => {
      if ((await getFoodNoise()).get(livedDayStart)?.eventId !== eventId) return false;
      await write(prior);
      return true;
    }) };
  });
}

/** Save his whole setup. UNDO sets the one before back. */
export async function saveShotPlan(plan: ShotPlan): Promise<Undoable> {
  const next = shotPlanSchema.parse(plan) as ShotPlan;
  return writeAtomically([], async () => {
    const prior = (await getShotPlanState()).plan;
    const write = async (value: ShotPlan) => {
      const commandId = newId();
      return logUnscopedEvent("SHOT_PLAN_SET", shotPlanSetSchema.parse({ commandId, plan: value }), commandId);
    };
    const eventId = await write(next);
    return { eventId, undo: () => writeAtomically([], async () => {
      if ((await getShotPlanState()).eventId !== eventId) return false;
      await write(prior);
      return true;
    }) };
  });
}
