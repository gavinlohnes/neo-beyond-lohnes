import { db } from "../persistence/db";
import type { BodyLogVoidedPayload, DomainEvent } from "../domain/common/types";
import {
  addDrink, DEFAULT_CAFFEINE_DRINKS, moveDrink, parseCaffeineDrinks, parseCaffeinePayload, removeDrinkFromList, renameDrink, STARTING_DRINKS,
  cleanDrinkName, type CaffeineDrinks, type CaffeineLoggedPayload,
} from "../domain/caffeine";
import { activeVoidedIds } from "../domain/logVoids";
import { isOperatorSavedSchedule, livedDayShiftWindow } from "../engine/scheduledContext";
import { logEvent, newId, placeInDay } from "./commands";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { undoLogVoid } from "./logVoidCommands";
import { effectiveLogTimes } from "./logTimes";
import { getSchedulePattern } from "./queries";
import { caffeineCutoffAt, getCaffeineCutoffInputs } from "./shiftSleepPlan";

/**
 * GRAYSON-CAFFEINE-LOG-001 (Gavin, 2026-11-25: "Yes", log only; "I should be able to edit and tweak or correct
 * everything in this app"). One tap logs a drink at the chosen time, the same way water logs. Removal is
 * CAFFEINE_LOG_VOIDED with UNDO through LOG_VOID_UNDONE; a wrong time is fixed with LOG_RETIMED. Log only: the Engine,
 * the sleep plan, the cut-off, the energy curve, the alertness read and every pattern never read it. The card shows a
 * drink after that night's cut-off as a plain fact against his own setting.
 */
export const CAFFEINE_DRINKS_KEY = "beyond.caffeineDrinks.v1";
export const CAFFEINE_CHANGED = "beyond:caffeine-changed";

const announce = () => { try { window.dispatchEvent(new Event(CAFFEINE_CHANGED)); } catch { /* no window in tests */ } };

/** His drinks list; a missing or damaged value reads as the starting list (an older backup has none). */
export function getCaffeineDrinks(): CaffeineDrinks {
  try {
    const raw = localStorage.getItem(CAFFEINE_DRINKS_KEY);
    return raw === null ? { ...DEFAULT_CAFFEINE_DRINKS, drinks: [...STARTING_DRINKS] } : parseCaffeineDrinks(JSON.parse(raw));
  } catch { return { ...DEFAULT_CAFFEINE_DRINKS, drinks: [...STARTING_DRINKS] }; }
}

function saveDrinks(next: CaffeineDrinks): CaffeineDrinks {
  localStorage.setItem(CAFFEINE_DRINKS_KEY, JSON.stringify(next));
  announce();
  return next;
}

/** Each change returns the list before it, so UNDO can put it back. */
export function changeCaffeineDrinks(change: { add: string } | { rename: string; to: string } | { remove: string } | { move: string; by: -1 | 1 } | { showInLog: boolean }): CaffeineDrinks {
  const before = getCaffeineDrinks();
  const next = "add" in change ? addDrink(before, change.add)
    : "rename" in change ? renameDrink(before, change.rename, change.to)
    : "remove" in change ? removeDrinkFromList(before, change.remove)
    : "move" in change ? moveDrink(before, change.move, change.by)
    : { ...before, showInLog: change.showInLog };
  saveDrinks(next);
  return before;
}

export function restoreCaffeineDrinks(list: CaffeineDrinks): void { saveDrinks(parseCaffeineDrinks(list)); }

/** Logs one drink on a lived day; `at` omitted means now. Returns the event id (UNDO removes it). */
export async function logCaffeine(dayId: string, drink: string, at?: string): Promise<string> {
  const name = cleanDrinkName(drink);
  const occurredAt = at === undefined ? undefined : await placeInDay(dayId, at);
  const commandId = newId();
  const payload: CaffeineLoggedPayload = { commandId, drink: name };
  const id = await logEvent(dayId, "CAFFEINE_LOGGED", payload, "USER", commandId, undefined, occurredAt);
  const list = getCaffeineDrinks();
  if (list.drinks.includes(name)) saveDrinks({ ...list, last: name }); else announce();
  return id;
}

/** Removes a logged drink; returns the removal's id for UNDO (undoCaffeineRemoval). */
export async function removeCaffeine(dayId: string, eventId: string): Promise<string> {
  const id = await writeAtomically(DAY_WRITE_TABLES, async () => {
    const standing = (await getCaffeineOnDay(dayId)).find((d) => d.eventId === eventId);
    if (!standing) throw new Error("CAFFEINE_NOT_FOUND: that drink is already removed.");
    const commandId = newId();
    const payload: BodyLogVoidedPayload = { commandId, loggedEventId: eventId };
    return logEvent(dayId, "CAFFEINE_LOG_VOIDED", payload, "USER", commandId, eventId);
  });
  announce();
  return id;
}

/** Puts a removed drink back. */
export async function undoCaffeineRemoval(dayId: string, voidEventId: string): Promise<boolean> {
  const result = await undoLogVoid(dayId, voidEventId);
  announce();
  return result === "PUT_BACK";
}

export interface LoggedCaffeine { eventId: string; dayId: string; drink: string; at: string }

const CAFFEINE_READ_TYPES = ["CAFFEINE_LOGGED", "CAFFEINE_LOG_VOIDED", "LOG_VOID_UNDONE", "LOG_RETIMED"];

/** A lived day's drinks that still count, at their current times, in time order. */
export async function getCaffeineOnDay(dayId: string): Promise<LoggedCaffeine[]> {
  const events = (await db.events.where("beyondDayId").equals(dayId).toArray()).filter((e) => CAFFEINE_READ_TYPES.includes(e.type)) as DomainEvent[];
  const removed = activeVoidedIds(events, "CAFFEINE_LOG_VOIDED");
  const times = effectiveLogTimes(events);
  return events.flatMap((e) => {
    if (e.type !== "CAFFEINE_LOGGED" || removed.has(e.id)) return [];
    const payload = parseCaffeinePayload(e.payload);
    return payload ? [{ eventId: e.id, dayId, drink: payload.drink, at: times.get(e.id) ?? e.occurredAt }] : [];
  }).sort((a, b) => a.at.localeCompare(b.at));
}

/** Every drink that still counts, newest first (Delta's answer to "when was my last coffee?"). */
export async function getRecentCaffeine(limit = 20): Promise<LoggedCaffeine[]> {
  const ids = new Set((await db.events.where("type").equals("CAFFEINE_LOGGED").toArray()).map((e) => e.beyondDayId).filter((d): d is string => !!d));
  const all = (await Promise.all([...ids].map((d) => getCaffeineOnDay(d)))).flat();
  return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/**
 * That lived day's cut-off: his own hours (or BEYOND's default) before his usual post-shift sleep, else the shift's
 * end, exactly as the CAFFEINE card and the phone's alert work it out. Null on a day with no scheduled shift.
 */
export async function caffeineCutoffForDay(dayStartedAt: string): Promise<Date | null> {
  const pattern = await getSchedulePattern();
  if (!isOperatorSavedSchedule(pattern)) return null;
  const window = livedDayShiftWindow(new Date(dayStartedAt), pattern);
  if (!window) return null;
  const { rhythm, hours } = await getCaffeineCutoffInputs();
  return caffeineCutoffAt(window.end, rhythm, hours);
}

export interface CaffeineDayView { drinks: (LoggedCaffeine & { afterCutoff: boolean })[]; cutoff: string | null }

/** The card's read: a day's drinks and whether each came after that night's cut-off. A fact, nothing more. */
export async function getCaffeineDayView(dayId: string): Promise<CaffeineDayView> {
  const day = await db.beyondDays.get(dayId);
  if (!day) return { drinks: [], cutoff: null };
  const [drinks, cutoff] = await Promise.all([getCaffeineOnDay(dayId), caffeineCutoffForDay(day.startedAt)]);
  return { cutoff: cutoff?.toISOString() ?? null, drinks: drinks.map((d) => ({ ...d, afterCutoff: !!cutoff && Date.parse(d.at) > cutoff.getTime() })) };
}
