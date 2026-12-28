import { db } from "../persistence/db";
import { activeVoidedIds } from "../domain/logVoids";
import { effectiveLogTimes } from "./logTimes";
import { parseSavedMeal } from "../persistence/nutritionValidation";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import type {
  DomainEvent,
  MealLogCorrectedPayload,
  MealLoggedPayload,
  MealSource,
  MealLogVoidedPayload,
  SavedMeal,
} from "../domain/common/types";

/**
 * Same deterministic same-instant tie-break as application/queries.ts's
 * byTimeThenSeq — duplicated locally (4 lines) rather than imported from
 * there, since queries.ts is about to import getTotalMealProteinGrams
 * from this file for getMinimumDayStatus; importing byTimeThenSeq back
 * from queries.ts would create a two-file import cycle that doesn't
 * exist anywhere else in the codebase. Keep in sync by inspection if
 * queries.ts's version ever changes.
 */
function byTimeThenSeq(timeA: string, seqA: number | undefined, timeB: string, seqB: number | undefined): number {
  const byTime = timeA.localeCompare(timeB);
  if (byTime !== 0) return byTime;
  return (seqA ?? 0) - (seqB ?? 0);
}

/**
 * NUTRITION-001 (Meal Memory, High-Risk Drop). Active (non-archived)
 * saved-meal presets, most-recently-created first — invalid rows are
 * excluded rather than crashing the whole list (parseSavedMeal never
 * throws), same defensive-read convention as intentQueries.ts's Mission/
 * Obligation reads.
 */
export async function getSavedMeals(options: { includeArchived?: boolean } = {}): Promise<SavedMeal[]> {
  const raw = await db.savedMeals.toArray();
  const parsed = raw.map(parseSavedMeal).filter((m): m is SavedMeal => m !== null);
  const filtered = options.includeArchived ? parsed : parsed.filter((m) => !m.archivedAt);
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * GRAYSON-LABEL-SCAN-001 slice B: his own saved meal for a scanned barcode, found offline before Open Food Facts. The
 * barcode index first; then a meal he kept from Open Food Facts before slice B, whose record id is the barcode. Active
 * meals only, his most recent first. Null when he has none.
 */
export async function findSavedMealByBarcode(code: string): Promise<SavedMeal | null> {
  const forms = barcodeForms(code);
  if (forms.length === 0) return null;
  const indexed = (await db.savedMeals.where("barcode").anyOf(forms).toArray()).map(parseSavedMeal);
  // Any record id but USDA's (an FDC id is digits too): Open Food Facts' barcode, or a label meal's carried barcode.
  const kept = (await getSavedMeals()).filter((m) => m.source !== undefined && m.source !== "usda" && m.sourceId !== undefined && forms.includes(m.sourceId));
  const all = [...indexed, ...kept].filter((m): m is SavedMeal => m !== null && !m.archivedAt);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

/**
 * Slice B review note 3: the same product printed as UPC-A (12 digits) and as EAN-13 (the same with a leading 0) is one
 * barcode, so either form finds the other. Empty when it isn't 6 to 14 digits.
 */
export function barcodeForms(code: string): string[] {
  const digits = code.replace(/\D/g, "");
  if (!/^\d{6,14}$/.test(digits)) return [];
  if (digits.length === 12) return [digits, `0${digits}`];
  if (digits.length === 13 && digits.startsWith("0")) return [digits, digits.slice(1)];
  return [digits];
}

/** GRAYSON-SAVED-MEALS-001 L18c: the meals he put away, most recently put away first, for "Put away (n)". */
export async function getPutAwaySavedMeals(): Promise<SavedMeal[]> {
  const all = await getSavedMeals({ includeArchived: true });
  return all.filter((m) => m.archivedAt).sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "") || a.id.localeCompare(b.id));
}

/**
 * BODY-QUICK-001: active presets ordered for quick logging by the most
 * recent surviving MEAL_LOGGED fact. Recency stays derived from history:
 * voiding a log removes its evidence automatically, and no duplicate
 * mutable "last used" field can drift from the event stream.
 */
export async function getRecentSavedMeals(limit = Number.POSITIVE_INFINITY, now?: Date): Promise<SavedMeal[]> {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (safeLimit === 0) return [];

  const [meals, logged, voids] = await Promise.all([
    getSavedMeals(),
    db.events.where("type").equals("MEAL_LOGGED").toArray(),
    db.events.where("type").anyOf(["MEAL_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray(),
  ]);
  const voidedIds = activeVoidedIds(voids, "MEAL_LOG_VOIDED");
  const latestUseByMealId = new Map<string, DomainEvent<MealLoggedPayload>>();

  const survivingLogs = logged
    .filter(
      (event): event is DomainEvent<MealLoggedPayload> =>
        event.type === "MEAL_LOGGED" && !voidedIds.has(event.id),
    )
    .sort((a, b) => {
      const byRecency = byTimeThenSeq(b.recordedAt, b.seq, a.recordedAt, a.seq);
      return byRecency !== 0 ? byRecency : a.id.localeCompare(b.id);
    });
  for (const event of survivingLogs) {
    if (event.payload.savedMealId && !latestUseByMealId.has(event.payload.savedMealId)) {
      latestUseByMealId.set(event.payload.savedMealId, event);
    }
  }

  const scores = new Map<string, number>();
  if (now) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    for (const event of survivingLogs) {
      const id = event.payload.savedMealId;
      if (!id) continue;
      const at = new Date(event.recordedAt);
      const distance = Math.abs(minutes - (at.getHours() * 60 + at.getMinutes()));
      if (Math.min(distance, 1440 - distance) <= 180) scores.set(id, (scores.get(id) ?? 0) + 1);
    }
  }
  return [...meals]
    .sort((a, b) => {
      const byTimeOfDay = (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0);
      if (byTimeOfDay) return byTimeOfDay;
      const aUse = latestUseByMealId.get(a.id);
      const bUse = latestUseByMealId.get(b.id);
      if (aUse && bUse) {
        const byRecency = byTimeThenSeq(bUse.recordedAt, bUse.seq, aUse.recordedAt, aUse.seq);
        return byRecency !== 0 ? byRecency : aUse.id.localeCompare(bUse.id);
      }
      if (aUse) return -1;
      if (bUse) return 1;
      const byCreatedAt = b.createdAt.localeCompare(a.createdAt);
      return byCreatedAt !== 0 ? byCreatedAt : a.id.localeCompare(b.id);
    })
    .slice(0, safeLimit);
}

/**
 * DERIVED, not stored — reconstructs effective meal-log truth from the
 * raw event stream, same hydration-style correction-chain pattern as
 * getHydrationEntries/getProteinEntries: MEAL_LOGGED starts a chain,
 * MEAL_LOG_CORRECTED events supersede the macro values without erasing
 * the original fact. Written independently of walkCorrectionChain
 * (queries.ts) rather than reusing it, since that helper resolves a
 * single numeric field and a meal snapshot has four — a real second
 * value shape, not an excuse to touch the existing single-value helper.
 *
 * A chain whose root has a MEAL_LOG_VOIDED event (DELETE/UNDO) is left out
 * entirely — every total built on this function drops it with it.
 */
export interface NutritionEntry {
  /** LOG-TIME-001: when it was eaten (a retime, else the log's own occurredAt). */
  at: string;
  rootEventId: string;
  headEventId: string;
  savedMealId: string | null;
  /** GRAYSON-MEAL-LOOKUP-001 default 12: the name in force (the newest correction that renamed it, else as logged). */
  name: string;
  /** The name it was logged with. */
  originalName: string;
  /** GRAYSON-MEAL-LOOKUP-001 default 7: where its numbers came from; absent on older logs ("not recorded"). */
  source?: MealSource;
  /** The record's id when there is one (a USDA FDC id or a barcode). */
  sourceId?: string;
  originalCalories: number;
  originalProteinG: number;
  originalCarbsG: number;
  originalFatG: number;
  effectiveCalories: number;
  effectiveProteinG: number;
  effectiveCarbsG: number;
  effectiveFatG: number;
  /** NUTRIENTS-001: as logged; absent when not recorded, or once the meal is corrected (Gavin, 2026-11-19). */
  fiberG?: number;
  sodiumMg?: number;
  correctionCount: number;
  recordedAt: string;
}

export async function getMealEntries(beyondDayId: string): Promise<NutritionEntry[]> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const voided = activeVoidedIds(events, "MEAL_LOG_VOIDED");
  const logged = events.filter(
    (e): e is DomainEvent<MealLoggedPayload> => e.type === "MEAL_LOGGED" && !voided.has(e.id),
  );
  const corrections = events.filter(
    (e): e is DomainEvent<MealLogCorrectedPayload> => e.type === "MEAL_LOG_CORRECTED",
  );

  const times = effectiveLogTimes(events);
  return logged
    .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
    .map((root): NutritionEntry => {
      let headId = root.id;
      let headCalories = root.payload.calories;
      let headProteinG = root.payload.proteinG;
      let headCarbsG = root.payload.carbsG;
      let headFatG = root.payload.fatG;
      let headName = root.payload.name;
      let count = 0;
      let next = corrections.find((c) => c.payload.supersedesEventId === headId);
      while (next) {
        headId = next.id;
        headCalories = next.payload.calories;
        headProteinG = next.payload.proteinG;
        headCarbsG = next.payload.carbsG;
        headFatG = next.payload.fatG;
        if (next.payload.name) headName = next.payload.name;
        count += 1;
        next = corrections.find((c) => c.payload.supersedesEventId === headId);
      }
      return {
        at: times.get(root.id) ?? root.occurredAt,
        rootEventId: root.id,
        headEventId: headId,
        savedMealId: root.payload.savedMealId,
        name: headName,
        originalName: root.payload.name,
        ...(root.payload.source !== undefined ? { source: root.payload.source } : {}),
        ...(root.payload.sourceId !== undefined ? { sourceId: root.payload.sourceId } : {}),
        originalCalories: root.payload.calories,
        originalProteinG: root.payload.proteinG,
        originalCarbsG: root.payload.carbsG,
        originalFatG: root.payload.fatG,
        effectiveCalories: headCalories,
        effectiveProteinG: headProteinG,
        effectiveCarbsG: headCarbsG,
        effectiveFatG: headFatG,
        // Gavin, 2026-11-19 ("1A"): a correction changes the amount, so the logged fiber and sodium no longer
        // match it; a corrected meal reads them as not recorded rather than show a stale number. Read side only.
        ...(count === 0 && root.payload.fiberG !== undefined ? { fiberG: root.payload.fiberG } : {}),
        ...(count === 0 && root.payload.sodiumMg !== undefined ? { sodiumMg: root.payload.sodiumMg } : {}),
        correctionCount: count,
        recordedAt: root.recordedAt,
      };
    });
}

/**
 * NUTRITION-001: effective meal protein counts toward the existing
 * Minimum Day protein requirement alongside protein-only logs (see
 * application/queries.ts's getMinimumDayStatus, which sums this together
 * with getTotalProteinGrams) — never on its own as a separate,
 * competing total.
 */
export async function getTotalMealProteinGrams(beyondDayId: string): Promise<number> {
  const entries = await getMealEntries(beyondDayId);
  return entries.reduce((sum, e) => sum + e.effectiveProteinG, 0);
}

/** NUTRITION-003: total effective calories logged for this BeyondDay — sum of every meal entry's corrected value. */
export async function getTotalMealCalories(beyondDayId: string): Promise<number> {
  const entries = await getMealEntries(beyondDayId);
  return entries.reduce((sum, e) => sum + e.effectiveCalories, 0);
}

export interface RepeatableMeals {
  /** When the day these meals came from started. */
  dayStartedAt: string;
  /**
   * POST-QA STABILIZATION: true only when the source is the BeyondDay just
   * before the current one AND it began in the current or previous 16:30
   * lived-day window — the only case BODY may call it "yesterday". A day
   * reached past an empty day, or across a stretch the app sat closed, is
   * false. Presentation-only: it never changes which meals are offered.
   */
  isPreviousLivedDay: boolean;
  /** In the order they were logged; a meal eaten twice appears twice. */
  meals: { savedMealId: string; name: string }[];
}

/**
 * Drop 5 ("same as yesterday" meals): the saved meals logged on the most
 * recent earlier day that logged any, limited to presets that can still be
 * logged (archived or invalid ones drop out, same eligibility as
 * getSavedMeals). Undefined when there is nothing to repeat.
 */
export async function getPreviousDayMeals(
  currentDayId: string | undefined,
  now: Date = new Date(),
): Promise<RepeatableMeals | undefined> {
  const days = (await db.beyondDays.toArray())
    .filter((d) => d.id !== currentDayId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const [index, day] of days.entries()) {
    const entries = await getMealEntries(day.id);
    if (entries.length === 0) continue;
    const loggable = new Map((await getSavedMeals()).map((m) => [m.id, m.name]));
    const meals = entries
      .flatMap((e) => e.savedMealId && loggable.has(e.savedMealId) ? [{ savedMealId: e.savedMealId, name: loggable.get(e.savedMealId)! }] : []);
    if (meals.length === 0) return undefined;
    const currentWindow = mostRecentBoundaryAtOrBefore(now);
    const previousWindow = mostRecentBoundaryAtOrBefore(new Date(currentWindow.getTime() - 1));
    const sourceWindow = mostRecentBoundaryAtOrBefore(new Date(day.startedAt)).getTime();
    const isPreviousLivedDay =
      index === 0 && (sourceWindow === currentWindow.getTime() || sourceWindow === previousWindow.getTime());
    return { dayStartedAt: day.startedAt, isPreviousLivedDay, meals };
  }
  return undefined;
}

/** Read-only ranking of surviving personal logs, using circular local-clock distance. */
export async function getLikelySavedMeals(now = new Date(), limit = 4): Promise<SavedMeal[]> {
  return getRecentSavedMeals(limit, now);
}
