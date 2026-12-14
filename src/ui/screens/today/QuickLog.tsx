import { useEffect, useRef, useState } from "react";
import { getRecentSavedMeals } from "../../../application/nutritionQueries";
import type { SavedMeal } from "../../../domain/common/types";
import { RepeatAskLine, useRepeatAsk } from "../../components/MealRepeat";

/** TONIGHT-001: how many recently used saved meals TODAY offers as one-tap logs. */
export const QUICK_LOG_MEALS = 3;

/**
 * TONIGHT-001 (owner approval, 2026-10-19): the likely next log, one tap away.
 * Gavin doesn't always eat the same foods, so this is a shortcut, not a plan:
 * the saved meals most recently logged (the ordering BEYOND already uses) and
 * water at the last amount. Nothing is pre-checked and nothing logs without a
 * tap; each tap goes through the same canonical command as BODY and the MEAL
 * sheet, with TODAY's usual confirmation and UNDO.
 *
 * GRAYSON-POLISH-001 FP-M11: the rows keep their places after a log (a just-logged meal used to jump to the front, so
 * a second tap landed on a different meal), and a second log of the same saved meal inside his window asks first, as
 * FUEL does since L18b (#853): LOG AGAIN, or FIX THAT ONE to open the earlier log.
 */
export function QuickLog({
  refreshKey,
  lastWaterAmount,
  busy,
  beyondDayId,
  onLogMeal,
  onLogWater,
  onFix,
}: {
  /** Changes whenever TODAY re-reads, so the meals are read again (each keeps its place; see `keepPlaces`). */
  refreshKey: unknown;
  lastWaterAmount: number | null;
  busy: boolean;
  /** Today's BEYOND day, for the ask before a second log; with none, nothing is asked. */
  beyondDayId: string | null;
  onLogMeal: (meal: SavedMeal) => Promise<boolean>;
  onLogWater: (amount: number) => Promise<boolean>;
  /** FIX THAT ONE: open the earlier log's fix sheet. */
  onFix: (target: { beyondDayId: string; rootEventId: string }) => void;
}) {
  const [meals, setMeals] = useState<SavedMeal[] | null>(null);
  const writing = useRef(false);
  // The order he first saw, by saved meal id, for as long as QUICK LOG is on screen.
  const places = useRef<string[]>([]);
  const repeat = useRepeatAsk();
  useEffect(() => {
    let cancelled = false;
    getRecentSavedMeals(QUICK_LOG_MEALS)
      .then((recent) => {
        if (cancelled) return;
        const next = keepPlaces(places.current, recent);
        places.current = [...places.current, ...next.map((meal) => meal.id).filter((id) => !places.current.includes(id))];
        setMeals(next);
      })
      .catch(() => { if (!cancelled) setMeals([]); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const group = useRef<HTMLDivElement>(null);
  async function run(key: string, write: () => Promise<boolean>) {
    if (writing.current || busy) return;
    writing.current = true;
    try { await write(); } finally {
      writing.current = false;
      // The tapped row is disabled while it saves, which drops focus to the page; put it back
      // on the same item once TODAY has re-rendered.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        group.current?.querySelector<HTMLButtonElement>(`[data-quick-log="${key}"]`)?.focus({ preventScroll: true });
      }));
    }
  }

  if (meals === null) return null;
  if (meals.length === 0 && lastWaterAmount === null) return null;
  return (
    <div ref={group} className="equipment-row quick-log" role="group" aria-labelledby="quick-log-heading">
      <p id="quick-log-heading" className="tool-label" style={{ marginBottom: 4 }}>QUICK LOG</p>
      <div className="quick-log__items">
        {meals.map((meal) => {
          const ask = repeat.pendingFor(meal.id);
          return <div key={meal.id} className="quick-log__meal">
            <button type="button" className="today-sheet__option" disabled={busy} aria-label={`Log ${meal.name}`}
              data-quick-log={meal.id} onClick={() => void repeat.guard(meal.id, beyondDayId, meal.id, () => run(meal.id, () => onLogMeal(meal)))}>
              <span><strong>{meal.name}</strong><span>{meal.calories} kcal · {meal.proteinG} g protein</span></span>
              <span className="today-sheet__tag" aria-hidden="true">LOG</span>
            </button>
            {ask && <RepeatAskLine ask={ask} busy={busy} onLogAgain={() => void repeat.logAgain()}
              onFix={(earlier) => { repeat.dismiss(); onFix({ beyondDayId: earlier.beyondDayId, rootEventId: earlier.rootEventId }); }} />}
          </div>;
        })}
        {lastWaterAmount !== null && (
          <button type="button" className="today-sheet__option" disabled={busy} aria-label={`Log ${lastWaterAmount} oz water`}
            data-quick-log="water" onClick={() => void run("water", () => onLogWater(lastWaterAmount))}>
            <span><strong>Water</strong><span>Your last amount</span></span>
            <span className="today-sheet__tag" aria-hidden="true">+{lastWaterAmount} OZ</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * FP-M11: the meals just read, with each one he has already seen in the place he saw it. A meal new to QUICK LOG
 * (logged somewhere else, say) goes last.
 */
export function keepPlaces(seen: readonly string[], recent: readonly SavedMeal[]): SavedMeal[] {
  const known = recent.filter((meal) => seen.includes(meal.id)).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id));
  const fresh = recent.filter((meal) => !seen.includes(meal.id));
  return [...known, ...fresh];
}
