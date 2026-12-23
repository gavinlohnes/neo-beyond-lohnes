import { atServings, findMatch, lookupFood, otherMatches, type FoodLookupResult, type FoodMatch } from "../foodLookup";
import type { AlfredProposal, MealLine, MealMatchOption, MealPer } from "./alfredActions";

/**
 * GRAYSON-MEAL-LOOKUP-001 slice B (L1): the meal card's lookup, shared by Alfred (Delta) and the free helper.
 * BEYOND fills the numbers, not Delta (default 2): a card that names a looked-up record carries that record's numbers
 * at the amount, never numbers the model wrote.
 */
type MealProposal = Extract<AlfredProposal, { kind: "log_meal" }>;

export const perOf = (m: Pick<FoodMatch, "calories" | "proteinG" | "carbsG" | "fatG" | "fiberG" | "sodiumMg">): MealPer => ({
  calories: m.calories, protein_g: m.proteinG, carbs_g: m.carbsG, fat_g: m.fatG,
  ...(m.fiberG !== undefined ? { fiber_g: m.fiberG } : {}), ...(m.sodiumMg !== undefined ? { sodium_mg: m.sodiumMg } : {}),
});
export const optionOf = (m: FoodMatch): MealMatchOption => ({ source: m.source, source_id: m.sourceId, name: m.name, serving: m.serving, per: perOf(m) });

/** The card's numbers: `per` at `servings`. */
export function totalsAt(per: MealPer, servings: number) {
  const t = atServings({ calories: per.calories, proteinG: per.protein_g, carbsG: per.carbs_g, fatG: per.fat_g, fiberG: per.fiber_g, sodiumMg: per.sodium_mg }, servings);
  return { calories: t.calories, protein_g: t.proteinG, carbs_g: t.carbsG, fat_g: t.fatG, ...(t.fiberG !== undefined ? { fiber_g: t.fiberG } : {}), ...(t.sodiumMg !== undefined ? { sodium_mg: t.sodiumMg } : {}) };
}

/** Default 10: an estimate's totals are its lines added up. */
export function sumLines(lines: readonly MealLine[]) {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    calories: Math.round(lines.reduce((t, l) => t + l.calories, 0)),
    protein_g: r1(lines.reduce((t, l) => t + l.protein_g, 0)),
    carbs_g: r1(lines.reduce((t, l) => t + l.carbs_g, 0)),
    fat_g: r1(lines.reduce((t, l) => t + l.fat_g, 0)),
  };
}

/** A card for one looked-up match at `servings` (used by the free helper and by OTHER MATCHES). */
export function cardFromMatch(m: FoodMatch, opts: { name?: string; servings?: number; amountGuessed?: boolean; others?: FoodMatch[] }): MealProposal {
  const servings = opts.servings ?? 1;
  const others = (opts.others ?? otherMatches(m.source, m.sourceId)).map(optionOf);
  if (m.source === "saved") {
    return { kind: "log_meal", saved_meal_id: m.sourceId, name: m.name, ...totalsAt(perOf(m), servings), servings, source: "saved", per: perOf(m), serving: m.serving,
      ...(m.usual ? { usual: true } : {}), ...(others.length ? { others } : {}) };
  }
  return { kind: "log_meal", name: opts.name ?? m.name, ...totalsAt(perOf(m), servings), servings, source: m.source, source_id: m.sourceId, source_name: m.name, serving: m.serving,
    per: perOf(m), ...(opts.amountGuessed ? { amount_guessed: true } : {}), ...(others.length ? { others } : {}) };
}

/**
 * Default 2: refill a card from its record. A looked-up source needs a match this session found (food_lookup or the
 * free helper's lookup); its numbers replace whatever the proposal said. An estimate's numbers are its lines' sum
 * when it has lines. A string goes back to Delta instead of a card.
 */
export async function fillMealFromRecord(p: MealProposal): Promise<MealProposal | string> {
  const servings = p.servings ?? 1;
  if (p.saved_meal_id || p.source === "saved") {
    // A saved meal keeps the existing path (logMeal snapshots the saved meal's own numbers at confirm).
    const id = p.saved_meal_id ?? p.source_id;
    if (!id) return p;
    const m = await findMatch("saved", id);
    if (!m) return { ...p, saved_meal_id: id };
    return { ...p, saved_meal_id: id, name: p.name || m.name, ...totalsAt(perOf(m), servings), source: "saved", per: perOf(m), serving: m.serving };
  }
  if (p.source === "usda" || p.source === "off") {
    if (!p.source_id) return "Give the match's source_id from food_lookup. Nothing was proposed.";
    const m = await findMatch(p.source, p.source_id);
    if (!m) return "That food isn't one food_lookup found. Call food_lookup first, then log the match's source and source_id. Nothing was proposed.";
    if (!(servings > 0 && servings <= 20)) return "Give servings between 0.1 and 20. Nothing was proposed.";
    const others = otherMatches(m.source, m.sourceId).map(optionOf);
    return { ...p, ...totalsAt(perOf(m), servings), servings, source_name: m.name, serving: m.serving, per: perOf(m), ...(others.length ? { others } : {}) };
  }
  // Delta's estimate: marked as one; lines add up to the totals.
  const items = p.items?.filter((l) => l.name.trim());
  if (items?.length) return { ...p, source: "estimate", items, ...sumLines(items) };
  return { ...p, source: "estimate" };
}

/** The food_lookup read tool's answer for Delta: up to three matches, per serving, with source and id. */
export async function describeFoodLookup(query: string, amount?: string, savedMeals = true): Promise<string> {
  if (!query.trim()) return "Give the food to look up.";
  const found: FoodLookupResult = await lookupFood(query);
  // GRAYSON-DELTA-READS-001: with Saved meals kept out, his saved meals aren't offered to Delta.
  const result: FoodLookupResult = savedMeals ? found : { ...found, matches: found.matches.filter((m) => m.source !== "saved") };
  if (!result.matches.length) {
    return `${result.offline ? (savedMeals ? "Offline: only his saved meals were searched, and none matched." : "Offline, and he keeps his saved meals out of Delta, so nothing could be searched.") : `No match for "${query}" in his saved meals, USDA or Open Food Facts.`} Give your own estimate with log_meal source "estimate" and its items: one line per food with the amount you assumed, plus a cooking-fat line when a food is usually cooked in fat and he didn't say how.`;
  }
  const lines = result.matches.map((m, n) => `${n + 1}. source=${m.source} source_id=${m.sourceId}${m.usual ? " (his usual at this time of day)" : ""} · ${m.name} · per ${m.serving}: ${Math.round(m.calories)} kcal, ${round1(m.proteinG)} g protein, ${round1(m.carbsG)} g carbs, ${round1(m.fatG)} g fat`);
  return [
    `Matches for "${query}"${amount ? ` (he said: ${amount})` : ""}${result.offline ? " (offline: saved meals only)" : ""}:`,
    ...lines,
    "Log one with log_meal: its source and source_id, and servings = how many of that serving he ate (set amount_guessed when he didn't say). BEYOND fills the numbers from the record; don't give numbers for a match.",
  ].join("\n");
}
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Default 4: the card's amount changed in place; a looked-up food's totals follow its record. */
export function withServings(p: MealProposal, servings: number): MealProposal {
  if (!(servings > 0 && servings <= 20) || !p.per) return p;
  return { ...p, servings, ...totalsAt(p.per, servings), amount_guessed: false };
}

/** Default 4: OTHER MATCHES, one picked. The one it replaces joins the others. */
export function switchMatch(p: MealProposal, option: MealMatchOption): MealProposal {
  const servings = p.servings ?? 1;
  const current: MealMatchOption[] = p.per && (p.source === "usda" || p.source === "off" || p.source === "saved") && (p.source_id ?? p.saved_meal_id)
    ? [{ source: p.source, source_id: (p.source === "saved" ? p.saved_meal_id : p.source_id)!, name: p.source === "saved" ? p.name : p.source_name ?? p.name, serving: p.serving ?? "1 serving", per: p.per }]
    : [];
  const others = [...current, ...(p.others ?? []).filter((o) => !(o.source === option.source && o.source_id === option.source_id))].slice(0, 2);
  const { saved_meal_id: _s, source_id: _i, source_name: _n, usual: _u, ...rest } = p;
  return option.source === "saved"
    ? { ...rest, saved_meal_id: option.source_id, name: option.name, source: "saved", serving: option.serving, per: option.per, ...totalsAt(option.per, servings), others }
    : { ...rest, source: option.source, source_id: option.source_id, source_name: option.name, serving: option.serving, per: option.per, ...totalsAt(option.per, servings), others };
}

/** Default 10: an estimate's lines edited or removed; its totals are always the lines' sum. */
export function withLines(p: MealProposal, items: MealLine[]): MealProposal {
  return { ...p, items, ...sumLines(items) };
}
