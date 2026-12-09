/**
 * GRAYSON-MEAL-LOOKUP-001 ("Everything is his to change"): the FOOD LOOKUP card's settings. A UI preference in
 * localStorage like fitsNowPreference.ts: no event, no schema change. It travels in the backup's settings block
 * (settingsTransfer.ts). Never throws; anything unreadable reads as the defaults, and RESET writes the defaults back.
 */
export const FOOD_LOOKUP_KEY = "beyond.foodLookup.v1";

export type UsualWindowDays = 14 | 30 | 90;
export const USUAL_WINDOWS: readonly UsualWindowDays[] = [14, 30, 90];

export interface FoodLookupSettings {
  /** Lookup order is fixed (saved, USDA, Open Food Facts); each step can be turned off. */
  saved: boolean;
  usda: boolean;
  off: boolean;
  /** Whether USDA's branded foods are searched. */
  branded: boolean;
  /** Log a looked-up food at once, with UNDO (default off: it stays a card until LOG). */
  logAtOnce: boolean;
  /** "The usual" looks back this many days. */
  usualDays: UsualWindowDays;
  /** Whether the free helper looks foods up inline (FIND "x" FREE shows the top match as a card). */
  helperInline: boolean;
}

export const FOOD_LOOKUP_DEFAULTS: Readonly<FoodLookupSettings> = Object.freeze({
  saved: true, usda: true, off: true, branded: true, logAtOnce: false, usualDays: 30, helperInline: true,
});

export function readFoodLookupSettings(): FoodLookupSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(FOOD_LOOKUP_KEY) ?? "null") as unknown;
    if (!raw || typeof raw !== "object") return { ...FOOD_LOOKUP_DEFAULTS };
    const r = raw as Record<string, unknown>;
    const bool = (k: keyof FoodLookupSettings) => (typeof r[k] === "boolean" ? r[k] as boolean : FOOD_LOOKUP_DEFAULTS[k] as boolean);
    const days = USUAL_WINDOWS.includes(r.usualDays as UsualWindowDays) ? r.usualDays as UsualWindowDays : FOOD_LOOKUP_DEFAULTS.usualDays;
    return {
      saved: bool("saved"), usda: bool("usda"), off: bool("off"), branded: bool("branded"),
      logAtOnce: bool("logAtOnce"), usualDays: days, helperInline: bool("helperInline"),
    };
  } catch {
    return { ...FOOD_LOOKUP_DEFAULTS };
  }
}

export function writeFoodLookupSettings(settings: FoodLookupSettings): void {
  try { localStorage.setItem(FOOD_LOOKUP_KEY, JSON.stringify(settings)); } catch { /* storage blocked: the defaults stay */ }
}

/** RESET: back to the defaults above. */
export function resetFoodLookupSettings(): FoodLookupSettings {
  try { localStorage.removeItem(FOOD_LOOKUP_KEY); } catch { /* storage blocked */ }
  return { ...FOOD_LOOKUP_DEFAULTS };
}
