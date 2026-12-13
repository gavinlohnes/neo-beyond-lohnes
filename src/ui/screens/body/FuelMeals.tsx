import { useEffect, useRef, useState, type ReactNode } from "react";
import type { NutritionEntry } from "../../../application/nutritionQueries";
import { entrySourceLabel } from "../../../application/mealSourceCopy";
import type { SavedMeal } from "../../../domain/common/types";
import { MEALS_TODAY_EMPTY, SAVED_MEALS_EMPTY } from "./nutritionCopy";
import "./fuelMeals.css";

/** GRAYSON-SAVED-MEALS-001 L18a: how many of today's meals show before "Show all n", and how many saved meals. */
export const TODAY_MEALS_SHOWN = 6;
export const SAVED_MEALS_SHOWN = 5;
export const SAVED_MEAL_NO_MATCH = "No saved meal matches.";

/** "7:42 PM": the clock FUEL's rows use. */
export function mealClock(at: string): string {
  return new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** The latest time each saved meal was logged on this lived day, by saved meal id. */
export function loggedToday(entries: readonly NutritionEntry[]): Map<string, string> {
  const latest = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.savedMealId) continue;
    const seen = latest.get(entry.savedMealId);
    if (!seen || Date.parse(entry.at) > Date.parse(seen)) latest.set(entry.savedMealId, entry.at);
  }
  return latest;
}

/**
 * L18a item 1: FUEL's "Today's meals", open and first under the totals. Short rows (the name and time, then the
 * numbers and source), newest first; the row is the button and opens the meal's fix sheet (EDIT AMOUNT, RENAME, hold
 * REMOVE, the time, UNDO) in one tap.
 */
export function FuelTodayMeals({ entries, disabled, onOpen, above }: {
  entries: readonly NutritionEntry[];
  /** L18b: the KEEP ONE lines, over the rows. */
  above?: ReactNode;
  disabled: boolean;
  onOpen: (entry: NutritionEntry) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const newest = [...entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const shown = showAll ? newest : newest.slice(0, TODAY_MEALS_SHOWN);
  return <section className="fuel-meals" aria-labelledby="fuel-today-meals">
    <h2 className="section-label" id="fuel-today-meals">Today's meals{entries.length ? ` · ${entries.length}` : ""}</h2>
    {above}
    {entries.length === 0 ? <p className="card-body">{MEALS_TODAY_EMPTY}</p> : <ul className="fuel-meal-list">
      {shown.map((entry) => {
        // Most of his meals are saved meals, so FUEL says it shortly and each row keeps to two lines at 360 px.
        const source = entry.source === "saved" ? "saved meal" : entrySourceLabel(entry.source);
        return <li key={entry.rootEventId}>
          <button type="button" className="fuel-meal-row" aria-label={`Edit ${entry.name}`} aria-haspopup="dialog" disabled={disabled} onClick={() => onOpen(entry)}>
            <span className="fuel-meal-row__text">
              <span className="fuel-meal-row__name"><strong>{entry.name}</strong><span className="meta">{mealClock(entry.at)}</span></span>
              <span className="meta">{entry.effectiveCalories} kcal · {entry.effectiveProteinG} g protein{source ? ` · ${source}` : ""}</span>
            </span>
            <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" className="disclosure-chevron">
              <path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" strokeLinejoin="miter" />
            </svg>
          </button>
        </li>;
      })}
    </ul>}
    {newest.length > TODAY_MEALS_SHOWN && <button type="button" className="btn-secondary fuel-meals__more" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)}>
      {showAll ? "Show fewer" : `Show all ${newest.length}`}
    </button>}
  </section>;
}

/**
 * After a Log on FUEL the five rows keep the order they had, so the log never moves the row under his finger. Meals
 * put away drop out and new likely meals fill the gaps at the end.
 */
export function steadyOrder(previous: readonly string[], likely: readonly SavedMeal[], all: readonly SavedMeal[], size: number): SavedMeal[] {
  const byId = new Map(all.map((meal) => [meal.id, meal]));
  const kept = previous.map((id) => byId.get(id)).filter((meal): meal is SavedMeal => !!meal);
  const added = likely.filter((meal) => !previous.includes(meal.id) && byId.has(meal.id));
  return [...kept, ...added].slice(0, size);
}

/**
 * L18a items 3 to 5: FUEL's saved meals as short rows. A search first, then the five LIKELY NOW meals (the MEAL
 * sheet's own order), each with a small unfilled Log and, when logged today, "Logged 7:42 PM". The name opens the MY
 * MEALS sheet on that meal; the rest sit behind "All saved meals (n)". No filled button in this list.
 */
export function FuelSavedMeals({ likely, all, entries, busy, visible, writesElsewhere = 0, onLog, onOpenMeal, onOpenAll, onSearchAllFoods, confirmationFor, confirmation, askMealId = null, rowExtra }: {
  likely: readonly SavedMeal[];
  /** FUEL is on screen. Leaving it lets go of an order held after a Log. */
  visible: boolean;
  /** Changes when a sheet over FUEL saves, or a fix or KEEP ONE on FUEL lands; that lets go of a held order too. */
  writesElsewhere?: number | string;
  all: readonly SavedMeal[];
  entries: readonly NutritionEntry[];
  busy: boolean;
  onLog: (mealId: string) => void;
  onOpenMeal: (mealId: string) => void;
  onOpenAll: () => void;
  onSearchAllFoods: (query: string) => void;
  /** The saved meal whose log confirmation shows under its row, when it is one of the rows on screen. */
  confirmationFor: string | null;
  confirmation: ReactNode;
  /** L18b: the meal whose "Log it again?" is showing; it sits under its row, or above the list when that row is off screen. */
  askMealId?: string | null;
  rowExtra?: (mealId: string) => ReactNode;
}) {
  const [query, setQuery] = useState("");
  // LIKELY NOW's latest order, until a Log here holds the rows as they were for the rest of the visit.
  // The hold remembers the write count it was taken under: a sheet's save, or a fix or KEEP ONE on FUEL (L18b, #847's
  // note), changes the count, and the very next render takes LIKELY NOW's latest order instead of lagging behind it.
  const held = useRef<{ ids: string[]; under: number | string } | null>(null);
  useEffect(() => { if (!visible) held.current = null; }, [visible]);
  if (held.current && held.current.under !== writesElsewhere) held.current = null;
  const active = new Set(all.map((meal) => meal.id));
  const steady = held.current ? steadyOrder(held.current.ids, likely, all, SAVED_MEALS_SHOWN) : likely.filter((meal) => active.has(meal.id)).slice(0, SAVED_MEALS_SHOWN);
  const log = (mealId: string) => { held.current = { ids: steady.map((meal) => meal.id), under: writesElsewhere }; onLog(mealId); };
  const words = query.trim();
  const rows = words ? all.filter((meal) => meal.name.toLocaleLowerCase().includes(words.toLocaleLowerCase())) : steady;
  const logged = loggedToday(entries);
  const confirmationShown = confirmationFor !== null && rows.some((meal) => meal.id === confirmationFor);
  return <section className="fuel-meals" aria-labelledby="fuel-saved-meals">
    <h2 className="section-label" id="fuel-saved-meals">Your saved meals</h2>
    {all.length === 0 ? <p className="card-body">{SAVED_MEALS_EMPTY}</p> : <>
      <label className="field fuel-meals__search">Search your meals
        <input className="input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {confirmationFor !== null && !confirmationShown && confirmation}
      {askMealId !== null && !rows.some((meal) => meal.id === askMealId) && rowExtra?.(askMealId)}
      {rows.length === 0 ? <div className="fuel-meals__miss">
        <p className="meta">{SAVED_MEAL_NO_MATCH}</p>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => onSearchAllFoods(words)}>Search all foods</button>
      </div> : <ul className="fuel-meal-list">
        {rows.map((meal) => {
          const at = logged.get(meal.id);
          return <li key={meal.id}>
            <div className="record-meal-row fuel-saved-row" role="group" aria-label={`Saved meal ${meal.name}`}>
              <button type="button" className="fuel-saved-row__open" disabled={busy} aria-label={`Open ${meal.name}`} onClick={() => onOpenMeal(meal.id)}>
                <strong>{meal.name}</strong>
                <span className="meta">{meal.calories} kcal · {meal.proteinG} g protein</span>
                {at && <span className="meta">Logged {mealClock(at)}</span>}
              </button>
              {/* Named "Log" inside the "Saved meal <name>" group, so it never doubles the LOG sheet's own "Log <name>". */}
              <button type="button" className="btn-secondary fuel-saved-row__log" disabled={busy} onClick={() => log(meal.id)}>Log</button>
            </div>
            {rowExtra?.(meal.id)}
            {confirmationFor === meal.id && confirmation}
          </li>;
        })}
      </ul>}
      <button type="button" className="btn-secondary fuel-meals__more" disabled={busy} onClick={onOpenAll}>All saved meals ({all.length})</button>
    </>}
  </section>;
}
