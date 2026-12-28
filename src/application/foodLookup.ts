import type { MealSource, SavedMeal } from "../domain/common/types";
import type { DomainEvent, MealLoggedPayload } from "../domain/common/types";
import { db } from "../persistence/db";
import { activeVoidedIds } from "../domain/logVoids";
import { readFoodLookupSettings, type FoodLookupSettings } from "../persistence/foodLookupPreference";
import { getSavedMeals } from "./nutritionQueries";
import { searchFoods, type FoodSearchResult } from "./foodLookupQueries";
import { searchOpenFoodFacts } from "./barcodeLookup";

/**
 * GRAYSON-MEAL-LOOKUP-001 slice B (Gavin, 2026-11-27; L1): find a food's real numbers before anyone guesses.
 *
 * Order (default 1): his own saved meals first (they are his numbers), then USDA FoodData Central, then Open Food
 * Facts by name, only when USDA has no good match (default 9). Up to three matches, each with per-serving numbers,
 * the serving they describe, its source and the record's id. Delta's own estimate only when nothing matches.
 *
 * Lookups are cached in memory for this session only (NUTRITION-002: no local copy of USDA's database). The matches
 * it hands out are also kept by source and id, so BEYOND can refill a card's numbers from the record (default 2):
 * a proposal can name a match, never its numbers. Reads only; never writes.
 */
export type LookedUpSource = Extract<MealSource, "saved" | "usda" | "off">;

export interface FoodMatch {
  source: LookedUpSource;
  /** The saved meal's id, the USDA FDC id or the Open Food Facts barcode. */
  sourceId: string;
  /** The record's own name ("Egg, whole, cooked, hard-boiled", "Kodiak Power Cup (Kodiak Cakes)"). */
  name: string;
  /** What one serving of the numbers below is ("100 g", "1 cup (60 g)", "1 serving"). */
  serving: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sodiumMg?: number;
  /** Default 8: this saved meal was picked as "the usual" for this time of day. */
  usual?: boolean;
}

export interface FoodLookupResult {
  query: string;
  matches: FoodMatch[];
  /** No network: only his saved meals were searched. */
  offline: boolean;
}

const MAX_MATCHES = 3;
const sessionCache = new Map<string, FoodLookupResult>();
const handedOut = new Map<string, FoodMatch>();
/** Default 4: each handed-out match's lookup, so its card can offer OTHER MATCHES. */
const lookupOf = new Map<string, FoodMatch[]>();
const matchKey = (source: string, id: string) => `${source}:${id}`;

/** Tests only. */
export function resetFoodLookupCache(): void { sessionCache.clear(); handedOut.clear(); lookupOf.clear(); }

/** Default 4: OTHER MATCHES, the next two matches from the lookup that found this one. */
export function otherMatches(source: LookedUpSource, sourceId: string): FoodMatch[] {
  return (lookupOf.get(matchKey(source, sourceId)) ?? []).filter((m) => !(m.source === source && m.sourceId === sourceId)).slice(0, 2);
}

/** A match this session already found, by its source and id: the record a card's numbers are refilled from. */
export async function findMatch(source: LookedUpSource, sourceId: string): Promise<FoodMatch | null> {
  if (source === "saved") {
    const meal = (await getSavedMeals()).find((m) => m.id === sourceId);
    return meal ? fromSaved(meal) : null;
  }
  return handedOut.get(matchKey(source, sourceId)) ?? null;
}

const FILLER = new Set(["a", "an", "the", "of", "and", "with", "my", "some", "cup", "cups", "large", "small", "medium", "piece", "pieces", "slice", "slices", "serving", "servings", "oz", "g", "grams", "ate", "had"]);
export const significantWords = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !FILLER.has(w) && !/^\d+(\.\d+)?$/.test(w));
const covers = (name: string, words: string[]) => { const have = new Set(significantWords(name)); return words.length > 0 && words.every((w) => have.has(w) || have.has(`${w}s`) || have.has(w.replace(/s$/, ""))); };

function fromSaved(meal: SavedMeal): FoodMatch {
  return {
    source: "saved", sourceId: meal.id, name: meal.name, serving: "1 serving",
    calories: meal.calories, proteinG: meal.proteinG, carbsG: meal.carbsG, fatG: meal.fatG,
    ...(meal.fiberG !== undefined ? { fiberG: meal.fiberG } : {}), ...(meal.sodiumMg !== undefined ? { sodiumMg: meal.sodiumMg } : {}),
  };
}
function fromDatabase(source: "usda" | "off", sourceId: string, f: FoodSearchResult): FoodMatch {
  return {
    source, sourceId, name: `${f.description}${f.brandOwner ? ` (${f.brandOwner})` : ""}`, serving: f.servingDescription,
    calories: f.calories, proteinG: f.proteinG, carbsG: f.carbsG, fatG: f.fatG,
    ...(f.fiberG !== undefined ? { fiberG: f.fiberG } : {}), ...(f.sodiumMg !== undefined ? { sodiumMg: f.sodiumMg } : {}),
  };
}

/** Default 8: "my usual breakfast", "the usual". */
export const asksForUsual = (query: string) => /\busual\b/i.test(query);

/**
 * Default 8: the saved meal he has logged most often at this time of day (within two hours either side) in the last
 * `days` days. Ties go to the most recent. Null when none qualifies.
 */
export async function usualSavedMeal(now: Date, days: number): Promise<SavedMeal | null> {
  const since = now.getTime() - days * 86_400_000;
  const events = (await db.events.where("type").equals("MEAL_LOGGED").toArray()) as DomainEvent<MealLoggedPayload>[];
  // A removal that was put back (LOG_VOID_UNDONE) counts the meal again (#828 review).
  const voided = activeVoidedIds(await db.events.where("type").anyOf(["MEAL_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray(), "MEAL_LOG_VOIDED");
  const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
  const nowMinutes = minutesOf(now);
  const tally = new Map<string, { count: number; last: number }>();
  for (const e of events) {
    const id = e.payload.savedMealId;
    if (!id || voided.has(e.id)) continue;
    const at = new Date(e.occurredAt);
    if (at.getTime() < since || at.getTime() > now.getTime()) continue;
    const gap = Math.abs(minutesOf(at) - nowMinutes);
    if (Math.min(gap, 1440 - gap) > 120) continue;
    const t = tally.get(id) ?? { count: 0, last: 0 };
    tally.set(id, { count: t.count + 1, last: Math.max(t.last, at.getTime()) });
  }
  const active = new Map((await getSavedMeals()).map((m) => [m.id, m]));
  const best = [...tally.entries()].filter(([id]) => active.has(id)).sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)[0];
  return best ? active.get(best[0])! : null;
}

export async function lookupFood(query: string, options?: {
  fetchImpl?: typeof fetch; now?: Date; settings?: FoodLookupSettings; online?: boolean;
}): Promise<FoodLookupResult> {
  const q = query.trim();
  const settings = options?.settings ?? readFoodLookupSettings();
  // Only an explicit "offline" counts as offline (navigator.onLine is false); anything else tries the network.
  const online = options?.online ?? !(typeof navigator !== "undefined" && navigator.onLine === false);
  const now = options?.now ?? new Date();
  const words = significantWords(q);
  const matches: FoodMatch[] = [];

  if (settings.saved) {
    if (asksForUsual(q)) {
      const usual = await usualSavedMeal(now, settings.usualDays);
      if (usual) matches.push({ ...fromSaved(usual), usual: true });
    }
    for (const meal of await getSavedMeals()) {
      if (matches.length >= MAX_MATCHES) break;
      if (covers(meal.name, words) && !matches.some((m) => m.source === "saved" && m.sourceId === meal.id)) matches.push(fromSaved(meal));
    }
  }
  if (!q || !online || matches.length >= MAX_MATCHES || (matches[0]?.usual)) {
    return remember({ query: q, matches: matches.slice(0, MAX_MATCHES), offline: !online });
  }

  const cacheKey = JSON.stringify([q.toLowerCase(), settings.usda, settings.off, settings.branded]);
  let remote = sessionCache.get(cacheKey)?.matches;
  if (!remote) {
    remote = [];
    if (settings.usda) {
      const usda = await searchFoods(q, { ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}), branded: settings.branded });
      remote.push(...usda.slice(0, MAX_MATCHES).map((f) => fromDatabase("usda", String(f.fdcId), f)));
    }
    // Default 9: Open Food Facts only when USDA has no good match (no result names every word he said).
    const usdaGood = remote.some((m) => covers(m.name, words));
    if (settings.off && !usdaGood) {
      const off = await searchOpenFoodFacts(q, options?.fetchImpl ? { fetchImpl: options.fetchImpl } : undefined);
      remote.push(...off.slice(0, MAX_MATCHES).map((r) => fromDatabase("off", r.code, r.food)));
    }
    // A good name match leads; otherwise the databases' own order stands.
    remote = [...remote.filter((m) => covers(m.name, words)), ...remote.filter((m) => !covers(m.name, words))];
    // Only a real answer is kept: an empty result may be a failed or capped search (#828 review), so it's asked again.
    if (remote.length) sessionCache.set(cacheKey, { query: q, matches: remote, offline: false });
  }
  for (const m of remote) handedOut.set(matchKey(m.source, m.sourceId), m);
  return remember({ query: q, matches: [...matches, ...remote].slice(0, MAX_MATCHES), offline: false });
}

function remember(result: FoodLookupResult): FoodLookupResult {
  for (const m of result.matches) lookupOf.set(matchKey(m.source, m.sourceId), result.matches);
  return result;
}

/** A match's numbers at `servings` of its serving, to one decimal (sodium to the milligram). */
export function atServings(m: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG?: number | undefined; sodiumMg?: number | undefined }, servings: number) {
  const r1 = (n: number) => Math.round(n * servings * 10) / 10;
  return {
    calories: Math.round(m.calories * servings), proteinG: r1(m.proteinG), carbsG: r1(m.carbsG), fatG: r1(m.fatG),
    ...(m.fiberG !== undefined ? { fiberG: r1(m.fiberG) } : {}), ...(m.sodiumMg !== undefined ? { sodiumMg: Math.round(m.sodiumMg * servings) } : {}),
  };
}

/** "2 × 100 g" / "100 g": the amount a card shows. */
export const amountText = (serving: string, servings: number) => (servings === 1 ? serving : `${Math.round(servings * 100) / 100} × ${serving}`);

/** FOOD LOOKUP settings for the UI (the UI never reads persistence directly). */
export { FOOD_LOOKUP_DEFAULTS, LABEL_SANITY_CHOICES, USUAL_WINDOWS, readFoodLookupSettings, resetFoodLookupSettings, writeFoodLookupSettings, type FoodLookupSettings, type LabelSanityPct, type UsualWindowDays } from "../persistence/foodLookupPreference";
