import { db } from "../persistence/db";
import { parseDrinkPayload } from "../persistence/drinkValidation";
import { activeVoidedIds } from "../domain/logVoids";
import type { DomainEvent } from "../domain/common/types";
import type { DrinkLoggedPayload } from "../domain/body/drinks";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): the drink records that still count. A removed one (DRINK_LOG_VOIDED) is out until
 * LOG_VOID_UNDONE puts it back; one whose payload doesn't parse is left out of every count. Every reader goes through here.
 */
export interface StandingDrink { eventId: string; dayId: string; payload: DrinkLoggedPayload }

export async function getStandingDrinks(): Promise<StandingDrink[]> {
  const events = (await db.events.where("type").anyOf(["DRINK_LOGGED", "DRINK_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray()) as DomainEvent[];
  const removed = activeVoidedIds(events, "DRINK_LOG_VOIDED");
  return events.flatMap((e) => {
    if (e.type !== "DRINK_LOGGED" || removed.has(e.id) || !e.beyondDayId) return [];
    const payload = parseDrinkPayload(e.payload);
    return payload ? [{ eventId: e.id, dayId: e.beyondDayId, payload }] : [];
  });
}

/** The day's standing drink record, if any. */
export async function getDrinkOnDay(dayId: string): Promise<StandingDrink | undefined> {
  return (await getStandingDrinks()).find((d) => d.dayId === dayId);
}

/**
 * Drink events never reach Delta's search: alcohol records are sensitive (design §9). That includes the shared
 * put-back (LOG_VOID_UNDONE) of a drink removal, which would say a drink was recorded that day.
 */
export function isDrinkEvent(event: { type: string; payload?: unknown }): boolean {
  if (event.type === "DRINK_LOGGED" || event.type === "DRINK_LOG_VOIDED") return true;
  return event.type === "LOG_VOID_UNDONE" && (event.payload as { voidedType?: unknown } | null)?.voidedType === "DRINK_LOG_VOIDED";
}
