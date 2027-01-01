/**
 * GRAYSON-CAFFEINE-LOG-001 (Gavin, 2026-11-25, "Yes" to log only): his caffeine drinks, one tap each. Pure. No amounts,
 * milligrams or sizes: an amount only matters for a measurement this log never makes. Nothing reads a caffeine log to
 * advise him (not the Engine, the sleep plan, the cut-off, the energy curve or any pattern).
 */
export interface CaffeineLoggedPayload {
  commandId: string;
  /** The drink's name as he keeps it, 1 to 40 characters. */
  drink: string;
}

export const CAFFEINE_DRINK_MAX = 40;
export const CAFFEINE_DRINKS_MAX = 20;
export const STARTING_DRINKS: readonly string[] = ["Coffee", "Tea", "Energy drink", "Energy shot", "Soda"];

export interface CaffeineDrinks {
  /** His list, in his order. */
  drinks: string[];
  /** The one he logged last, shown first. */
  last?: string;
  /** Whether CAFFEINE shows in the LOG sheet (on by default). */
  showInLog: boolean;
}

export const DEFAULT_CAFFEINE_DRINKS: CaffeineDrinks = { drinks: [...STARTING_DRINKS], showInLog: true };

/** A drink's name, tidied, or an error in plain words. */
export function cleanDrinkName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) throw new Error("CAFFEINE_DRINK_EMPTY: give the drink a name.");
  if (name.length > CAFFEINE_DRINK_MAX) throw new Error(`CAFFEINE_DRINK_LONG: keep the name to ${CAFFEINE_DRINK_MAX} characters.`);
  return name;
}

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** The chips, in order: the one logged last first, then his order. */
export function drinksInOrder(list: CaffeineDrinks): string[] {
  const last = list.last && list.drinks.find((d) => same(d, list.last!));
  return last ? [last, ...list.drinks.filter((d) => d !== last)] : [...list.drinks];
}

export function addDrink(list: CaffeineDrinks, raw: string): CaffeineDrinks {
  const name = cleanDrinkName(raw);
  if (list.drinks.some((d) => same(d, name))) throw new Error("CAFFEINE_DRINK_TAKEN: that drink is already on your list.");
  if (list.drinks.length >= CAFFEINE_DRINKS_MAX) throw new Error(`CAFFEINE_DRINKS_FULL: your list holds ${CAFFEINE_DRINKS_MAX} drinks. Remove one first.`);
  return { ...list, drinks: [...list.drinks, name] };
}

export function renameDrink(list: CaffeineDrinks, from: string, raw: string): CaffeineDrinks {
  const name = cleanDrinkName(raw);
  if (!list.drinks.includes(from)) throw new Error("CAFFEINE_DRINK_GONE: that drink isn't on your list any more.");
  if (list.drinks.some((d) => d !== from && same(d, name))) throw new Error("CAFFEINE_DRINK_TAKEN: that drink is already on your list.");
  return { ...list, drinks: list.drinks.map((d) => (d === from ? name : d)), ...(list.last === from ? { last: name } : {}) };
}

export function removeDrinkFromList(list: CaffeineDrinks, name: string): CaffeineDrinks {
  const { last, ...rest } = list;
  return { ...rest, drinks: list.drinks.filter((d) => d !== name), ...(last && last !== name ? { last } : {}) };
}

/** Moves a drink one place up (-1) or down (+1) in his order. */
export function moveDrink(list: CaffeineDrinks, name: string, by: -1 | 1): CaffeineDrinks {
  const i = list.drinks.indexOf(name), j = i + by;
  if (i < 0 || j < 0 || j >= list.drinks.length) return list;
  const drinks = [...list.drinks];
  [drinks[i], drinks[j]] = [drinks[j]!, drinks[i]!];
  return { ...list, drinks };
}

/** A stored value, read safely: anything damaged falls back to the starting list, the switch on. */
export function parseCaffeineDrinks(raw: unknown): CaffeineDrinks {
  const v = raw as Partial<CaffeineDrinks> | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.drinks)) return { ...DEFAULT_CAFFEINE_DRINKS, drinks: [...STARTING_DRINKS] };
  const drinks: string[] = [];
  for (const d of v.drinks) {
    if (typeof d !== "string") continue;
    const name = d.trim().replace(/\s+/g, " ");
    if (name && name.length <= CAFFEINE_DRINK_MAX && !drinks.some((x) => same(x, name)) && drinks.length < CAFFEINE_DRINKS_MAX) drinks.push(name);
  }
  return { drinks, showInLog: v.showInLog !== false, ...(typeof v.last === "string" && drinks.includes(v.last) ? { last: v.last } : {}) };
}

/** A logged drink payload, or null when it doesn't parse (left out of every list). */
export function parseCaffeinePayload(raw: unknown): CaffeineLoggedPayload | null {
  const p = raw as Partial<CaffeineLoggedPayload> | null;
  if (!p || typeof p.commandId !== "string" || typeof p.drink !== "string") return null;
  const drink = p.drink.trim();
  return drink && drink.length <= CAFFEINE_DRINK_MAX ? { commandId: p.commandId, drink } : null;
}
