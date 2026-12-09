import { db } from "../persistence/db";
import { isDrinkCount, type DrinkDetails, type DrinkLoggedPayload } from "../domain/body/drinks";
import type { BodyLogVoidedPayload } from "../domain/common/types";
import { logEvent, newId } from "./commands";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { undoLogVoid } from "./logVoidCommands";
import { getStandingDrinks } from "./drinkQueries";
import { getStandingCleanDayEvents } from "./quitQueries";
import { logCleanDay, removeCleanDay } from "./quitCommands";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): "Had a drink" on the quit row. Append-only: a record, a removal (DRINK_LOG_VOIDED)
 * and the shared put-back (LOG_VOID_UNDONE). A fix is a removal plus a new record in one write. A lived day holds a
 * clean day or a drink, never both: recording one over the other happens only when he says so, and one UNDO puts the
 * day back as it was. Nothing here feeds the Engine, recommendations or fasting.
 */

/** logCleanDay reads the quit habit's name. */
const DRINK_WRITE_TABLES = [...DAY_WRITE_TABLES, "quitHabits"] as const;

/** What one write changed, so one UNDO can put it all back. */
export interface DrinkUndo {
  dayId: string;
  /** The record this write added (none for a removal). */
  addedDrinkId?: string;
  /** The clean day this write added (from markNoAlcohol). */
  addedCleanId?: string;
  /** Removals this write made, of drinks or clean days. */
  voidIds: string[];
}

function checkDetails(details: DrinkDetails, now: Date): void {
  if (details.drinks !== undefined && !isDrinkCount(details.drinks)) throw new Error("DRINK_COUNT: standard drinks go in halves, from 0.5 to 30.");
  if (details.at !== undefined) {
    const at = Date.parse(details.at);
    if (!Number.isFinite(at)) throw new Error("DRINK_TIME: that time couldn't be read.");
    if (at > now.getTime() + 60_000) throw new Error("DRINK_TIME: that time hasn't happened yet.");
  }
}

async function voidDrink(dayId: string, eventId: string): Promise<string> {
  const commandId = newId();
  const payload: BodyLogVoidedPayload = { commandId, loggedEventId: eventId };
  return logEvent(dayId, "DRINK_LOG_VOIDED", payload, "USER", commandId, eventId);
}

/**
 * Records a drink on a lived day, or fixes the one already there (its old record is removed in the same write).
 * Refused on a clean day unless `replaceClean`: then the clean day is removed too.
 */
export async function recordDrink(dayId: string, details: DrinkDetails = {}, options: { replaceClean?: boolean; now?: Date } = {}): Promise<DrinkUndo> {
  checkDetails(details, options.now ?? new Date());
  return writeAtomically(DRINK_WRITE_TABLES, async () => {
    if (!(await db.beyondDays.get(dayId))) throw new Error("DAY_NOT_FOUND: there's no record of that day.");
    const voidIds: string[] = [];
    const cleans = (await getStandingCleanDayEvents()).filter((e) => e.beyondDayId === dayId);
    if (cleans.length && !options.replaceClean) throw new Error("CLEAN_DAY_STANDS: that day is marked No alcohol.");
    for (const clean of cleans) voidIds.push(await removeCleanDay(clean.id));
    for (const old of (await getStandingDrinks()).filter((d) => d.dayId === dayId)) voidIds.push(await voidDrink(dayId, old.eventId));
    const commandId = newId();
    const payload: DrinkLoggedPayload = { commandId, ...(details.drinks !== undefined ? { drinks: details.drinks } : {}), ...(details.at ? { at: new Date(details.at).toISOString() } : {}) };
    const addedDrinkId = await logEvent(dayId, "DRINK_LOGGED", payload, "USER", commandId);
    return { dayId, addedDrinkId, voidIds };
  });
}

/** Clears the day's drink record (tapping the lit check again). */
export async function removeDrink(eventId: string): Promise<DrinkUndo> {
  return writeAtomically(DRINK_WRITE_TABLES, async () => {
    const standing = (await getStandingDrinks()).find((d) => d.eventId === eventId);
    if (!standing) throw new Error("DRINK_NOT_FOUND: that drink record is already gone.");
    return { dayId: standing.dayId, voidIds: [await voidDrink(standing.dayId, eventId)] };
  });
}

/**
 * The quit row's X: "No alcohol" through the clean-day command (same idempotence). Refused on a day with a drink
 * unless `replaceDrink`: then the drink record is removed in the same write.
 */
export async function markNoAlcohol(dayId: string, options: { replaceDrink?: boolean } = {}): Promise<DrinkUndo> {
  return writeAtomically(DRINK_WRITE_TABLES, async () => {
    const drinks = (await getStandingDrinks()).filter((d) => d.dayId === dayId);
    if (drinks.length && !options.replaceDrink) throw new Error("DRINK_RECORDED: that day has a drink recorded.");
    const voidIds: string[] = [];
    for (const d of drinks) voidIds.push(await voidDrink(dayId, d.eventId));
    const before = (await getStandingCleanDayEvents()).some((e) => e.beyondDayId === dayId);
    const cleanId = await logCleanDay(dayId);
    return { dayId, ...(before ? {} : { addedCleanId: cleanId }), voidIds };
  });
}

/**
 * One UNDO for any write above: takes out what it added and puts back what it removed. False when the day changed
 * since (what it added is already gone), so a stale UNDO changes nothing.
 */
export async function undoDrinkChange(undo: DrinkUndo): Promise<boolean> {
  return writeAtomically(DRINK_WRITE_TABLES, async () => {
    if (undo.addedDrinkId) {
      if (!(await getStandingDrinks()).some((d) => d.eventId === undo.addedDrinkId)) return false;
      await voidDrink(undo.dayId, undo.addedDrinkId);
    }
    if (undo.addedCleanId) {
      if (!(await getStandingCleanDayEvents()).some((e) => e.id === undo.addedCleanId)) return false;
      await removeCleanDay(undo.addedCleanId);
    }
    let putBack = false;
    for (const voidId of undo.voidIds) putBack = (await undoLogVoid(undo.dayId, voidId)) === "PUT_BACK" || putBack;
    // A removal alone is undone only if something came back (a clean day or another drink may stand there now).
    return putBack || !!undo.addedDrinkId || !!undo.addedCleanId;
  });
}

