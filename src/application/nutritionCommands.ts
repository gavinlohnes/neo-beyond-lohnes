import { writeAtomically } from "./atomicWrite";
import { activeVoidedIds } from "../domain/logVoids";
import { db } from "../persistence/db";
import { logEvent, newId, placeInDay } from "./commands";
import type {
  DomainEvent,
  MealLogCorrectedPayload,
  MealLoggedPayload,
  MealLogVoidedPayload,
  SavedMeal,
} from "../domain/common/types";
import {
  parseSavedMeal,
  savedMealInputSchema,
  savedMealModifyInputSchema,
  type SavedMealInput,
  type SavedMealModifyInput,
} from "../persistence/nutritionValidation";

/**
 * NUTRITION-001 (Meal Memory, High-Risk Drop). A SavedMeal is a small,
 * directly-mutable reusable preset — same treatment as CaptureItem
 * (application/commands.ts's captureItem/resolveCaptureItem/
 * reopenCaptureItem): no DomainEvent trail for its own create/edit/
 * archive lifecycle, since nothing about "what presets exist" is itself
 * meaningful historical fact the way a logged meal is. What IS real
 * historical fact — a meal actually eaten, with its macros as they stood
 * at that moment — is produced only by logMeal/correctMealLog below,
 * which write real DomainEvents. This split is what makes "editing or
 * archiving a SavedMeal never rewrites past logs" true by construction:
 * past MEAL_LOGGED events hold their own copied values and never
 * re-read the SavedMeal record.
 */
function notFound(id: string): Error {
  return new Error(`SAVED_MEAL_NOT_FOUND: no saved meal with id ${id}.`);
}

export async function createSavedMeal(input: SavedMealInput): Promise<SavedMeal> {
  const parsed = savedMealInputSchema.parse(input);
  const meal: SavedMeal = {
    id: newId(),
    name: parsed.name,
    calories: parsed.calories,
    proteinG: parsed.proteinG,
    carbsG: parsed.carbsG,
    fatG: parsed.fatG,
    ...(parsed.fiberG !== undefined ? { fiberG: parsed.fiberG } : {}),
    ...(parsed.sodiumMg !== undefined ? { sodiumMg: parsed.sodiumMg } : {}),
    // GRAYSON-MEAL-LOOKUP-001: a looked-up food he keeps remembers where its numbers came from.
    ...(parsed.source !== undefined ? { source: parsed.source } : {}),
    ...(parsed.sourceId !== undefined ? { sourceId: parsed.sourceId } : {}),
    ...(parsed.barcode !== undefined ? { barcode: parsed.barcode } : {}),
    createdAt: new Date().toISOString(),
  };
  await db.savedMeals.add(meal);
  return meal;
}

/**
 * Edits the preset going forward only — every MEAL_LOGGED event already
 * written keeps the macro snapshot it was logged with, untouched. The
 * next time this SavedMeal is logged, it snapshots these new values.
 */
export async function updateSavedMeal(id: string, changes: SavedMealModifyInput): Promise<SavedMeal> {
  const parsed = savedMealModifyInputSchema.parse(changes);
  const existing = await db.savedMeals.get(id);
  if (!existing) throw notFound(id);
  // GRAYSON-MEAL-LOOKUP-001 default 11: once he changes a kept food's numbers, they are his own ("saved").
  const numbersChanged = (["calories", "proteinG", "carbsG", "fatG"] as const).some((k) => parsed[k] !== undefined && parsed[k] !== existing[k]);
  const { source: _source, sourceId: _sourceId, ...own } = existing;
  // Slice B: the barcode is his to add, change or remove; it stays when only the numbers change.
  const { barcode: _barcode, ...rest }: SavedMeal = numbersChanged ? own : existing;
  const kept: SavedMeal = rest;
  // #1024 review note 1: removing the barcode also drops a record id that is a barcode (not USDA's), so no scan finds
  // the meal by it any more. Its source stays; past logs keep their own record id.
  const { sourceId: _barcodeId, ...withoutId } = kept;
  const withoutBarcode: SavedMeal = parsed.barcode === null && kept.source !== undefined && kept.source !== "usda" && kept.sourceId !== undefined && /^\d{6,14}$/.test(kept.sourceId) ? withoutId : kept;
  const base: SavedMeal = parsed.barcode === null ? withoutBarcode : parsed.barcode !== undefined ? { ...withoutBarcode, barcode: parsed.barcode } : numbersChanged ? own : existing;
  const updated: SavedMeal = {
    ...base,
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.calories !== undefined ? { calories: parsed.calories } : {}),
    ...(parsed.proteinG !== undefined ? { proteinG: parsed.proteinG } : {}),
    ...(parsed.carbsG !== undefined ? { carbsG: parsed.carbsG } : {}),
    ...(parsed.fatG !== undefined ? { fatG: parsed.fatG } : {}),
  };
  await db.savedMeals.put(updated);
  return updated;
}

/**
 * GRAYSON-SAVED-MEALS-001 L18c: UNDO of SAVE CHANGES. Puts the saved meal back exactly as it was before the edit,
 * its name, numbers and source (`source`/`sourceId`) included, but only while it still stands as that edit left it:
 * if it changed again since (another edit, a put-away), nothing is undone and this returns false. Past logs never
 * change either way (they keep their own snapshot).
 */
export async function undoSavedMealEdit(before: SavedMeal, after: SavedMeal): Promise<boolean> {
  if (before.id !== after.id) throw new Error("SAVED_MEAL_UNDO_MISMATCH: before and after are different meals.");
  const restored = parseSavedMeal(before);
  if (!restored) throw new Error(`SAVED_MEAL_INVALID: saved meal ${before.id} failed validation and cannot be restored.`);
  return writeAtomically(["savedMeals"], async () => {
    const current = await db.savedMeals.get(before.id);
    if (!current) throw notFound(before.id);
    if (!sameSavedMeal(current, after)) return false;
    await db.savedMeals.put(restored);
    return true;
  });
}

function sameSavedMeal(a: SavedMeal, b: SavedMeal): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SavedMeal>;
  return [...keys].every((key) => a[key] === b[key]);
}

/**
 * A "no longer offered" flag, not a delete — matching Mission's archiveMission precedent. On screen it is "Put away"
 * (GRAYSON-SAVED-MEALS-001 L18c, the word L16a's habits use), and it is reversible: bringBackSavedMeal clears it.
 * Every MEAL_LOGGED event referencing this SavedMeal's id keeps working exactly as before (their own snapshot values
 * are all getMealEntries ever reads); this only removes the preset from getSavedMeals' active list, so it can't be
 * logged until it's back.
 */
export async function archiveSavedMeal(id: string): Promise<boolean> {
  const existing = await db.savedMeals.get(id);
  if (!existing) throw notFound(id);
  if (existing.archivedAt) return false; // idempotent, matching archiveMission's precedent
  await db.savedMeals.update(id, { archivedAt: new Date().toISOString() });
  return true;
}

/**
 * GRAYSON-SAVED-MEALS-001 L18c: BRING BACK from "Put away (n)", and UNDO of Put away. Clears `archivedAt`; the meal,
 * its numbers, its source and its past logs are exactly as they were. Idempotent.
 */
export async function bringBackSavedMeal(id: string): Promise<boolean> {
  return writeAtomically(["savedMeals"], async () => {
    const existing = await db.savedMeals.get(id);
    if (!existing) throw notFound(id);
    if (!existing.archivedAt) return false;
    const { archivedAt: _archivedAt, ...rest } = existing;
    await db.savedMeals.put(rest);
    return true;
  });
}

export interface MealLogResult {
  eventId: string;
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/**
 * The one real historical fact this Drop adds: logging a SavedMeal
 * snapshots its CURRENT macros into an immutable MEAL_LOGGED event.
 * Nothing about a later SavedMeal edit/archive can change what this
 * event says.
 *
 * The command receives only the SavedMeal's identity and fetches the
 * canonical record itself — it never trusts caller-supplied name/
 * calorie/protein/carb/fat values as SavedMeal truth. Application
 * command boundaries own write truth; a stale or fabricated snapshot
 * handed in by a caller (e.g. UI state that hasn't refreshed since the
 * preset was edited elsewhere) must not be able to reach history.
 * Malformed/archived SavedMeals are rejected using the same validity
 * (parseSavedMeal) and eligibility (archivedAt) semantics getSavedMeals
 * already uses, rather than a second, parallel definition of "valid."
 */
/** FOOD-001: the largest amount one log can hold, in servings (2,000 g of a per-100 g food). */
export const MAX_SERVINGS = 20;
/** A macro times servings, to one decimal, so 1.3 servings never logs 64.99999 g. */
const scaled = (value: number, servings: number) => Math.round(value * servings * 10) / 10;

export async function logMeal(beyondDayId: string, savedMealId: string, servings = 1, at?: string): Promise<MealLogResult> {
  // FOOD-001: any amount, as MyFitnessPal allows (was 0.5 / 1 / 1.5 / 2 only).
  if (!Number.isFinite(servings) || servings <= 0 || servings > MAX_SERVINGS) throw new Error("Choose a supported serving amount.");
  // LOG-TIME-001: when it was eaten, inside this lived day; omitted means now.
  const occurredAt = at === undefined ? undefined : await placeInDay(beyondDayId, at);
  return writeAtomically(["savedMeals"], async () => {
    const raw = await db.savedMeals.get(savedMealId);
    if (!raw) throw notFound(savedMealId);
    const meal = parseSavedMeal(raw);
    if (!meal) {
      throw new Error(`SAVED_MEAL_INVALID: saved meal ${savedMealId} failed validation and cannot be logged.`);
    }
    if (meal.archivedAt) {
      throw new Error(`SAVED_MEAL_ARCHIVED: ${meal.name} is put away. Bring it back under MY MEALS › Put away to log it.`);
    }

    const correlationId = newId();
    const snapshot = {
      savedMealId: meal.id,
      ...(servings !== 1 ? { servings } : {}),
      name: meal.name,
      calories: scaled(meal.calories, servings),
      proteinG: scaled(meal.proteinG, servings),
      carbsG: scaled(meal.carbsG, servings),
      fatG: scaled(meal.fatG, servings),
      // NUTRIENTS-001: carried only when the saved meal has them (absent is "not recorded", never 0).
      ...(meal.fiberG !== undefined ? { fiberG: scaled(meal.fiberG, servings) } : {}),
      ...(meal.sodiumMg !== undefined ? { sodiumMg: Math.round(meal.sodiumMg * servings) } : {}),
      // GRAYSON-MEAL-LOOKUP-001 default 7: where these numbers came from. A food kept from a lookup (MEAL's recent
      // foods) still carries its USDA or Open Food Facts source; one he made or edited himself is "saved" (default 11).
      source: meal.source ?? ("saved" as const),
      ...(meal.source && meal.sourceId ? { sourceId: meal.sourceId }
        // GRAYSON-LABEL-SCAN-001 slice B: a meal with no other record id carries its barcode, so the CSV's record_id has it.
        : meal.barcode ? { sourceId: meal.barcode } : {}),
    };
    const eventId = await logEvent(
      beyondDayId,
      "MEAL_LOGGED",
      { commandId: correlationId, ...snapshot },
      "USER",
      correlationId,
      undefined,
      occurredAt,
    );
    return { eventId, name: meal.name, calories: snapshot.calories, proteinG: snapshot.proteinG, carbsG: snapshot.carbsG, fatG: snapshot.fatG };
  });
}

/** REDESIGN-001 owner exception: explicit manual snapshot, optionally saved atomically.
 * Preset provenance is null unless the operator actually chose to create one.
 * Existing MEAL_LOGGED correction/void chains and backup formats are unchanged.
 */
export async function logManualMeal(beyondDayId: string, input: SavedMealInput, saveForNextTime = false, at?: string): Promise<MealLogResult> {
  // GRAYSON-LABEL-SCAN-001 slice B: a barcode belongs to the saved meal, never to the log.
  const { barcode, ...parsed } = savedMealInputSchema.parse(input);
  const occurredAt = at === undefined ? undefined : await placeInDay(beyondDayId, at);
  return writeAtomically(["savedMeals"], async () => {
    const preset = saveForNextTime ? await createSavedMeal({ ...parsed, ...(barcode !== undefined ? { barcode } : {}) }) : null;
    const commandId = newId();
    const eventId = await logEvent(beyondDayId, "MEAL_LOGGED", { commandId, savedMealId: preset?.id ?? null, ...parsed }, "USER", commandId, undefined, occurredAt);
    return { eventId, ...parsed };
  });
}

/**
 * Drop 5 ("same as yesterday" meals): logs each saved meal again, in order,
 * through logMeal — so every one is an ordinary MEAL_LOGGED event from the
 * preset's current values, correctable on its own like any other log.
 */
export async function logMealsAgain(beyondDayId: string, savedMealIds: readonly string[]): Promise<MealLogResult[]> {
  const results: MealLogResult[] = [];
  for (const id of savedMealIds) results.push(await logMeal(beyondDayId, id));
  return results;
}

/**
 * Correction/supersession, not overwrite — same chain semantics as
 * correctWater/correctProtein/correctSleep/correctBodyweight
 * (application/commands.ts's correctSingleValueLog), generalized here by
 * hand for meal's four macro fields at once rather than one value,
 * since correctSingleValueLog is keyed to a single valueKey and this is
 * the one real multi-value correction in the app. targetEventId must be
 * the current HEAD of its correction chain — correcting a stale/already-
 * superseded entry is rejected, matching the proven water/protein
 * behavior exactly.
 */
export async function correctMealLog(
  beyondDayId: string,
  targetEventId: string,
  newValues: { calories: number; proteinG: number; carbsG: number; fatG: number; name?: string | undefined },
): Promise<void> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const corrections = events.filter(
    (e): e is DomainEvent<MealLogCorrectedPayload> => e.type === "MEAL_LOG_CORRECTED",
  );
  const alreadySuperseded = corrections.some((c) => c.payload.supersedesEventId === targetEventId);
  if (alreadySuperseded) {
    throw new Error(
      "STALE_CORRECTION_TARGET: this entry has already been corrected — correct the latest value instead.",
    );
  }
  const target = events.find((e) => e.id === targetEventId);
  if (!target) {
    throw new Error("CORRECTION_TARGET_NOT_FOUND");
  }
  if (target.type !== "MEAL_LOGGED" && target.type !== "MEAL_LOG_CORRECTED") {
    throw new Error("CORRECTION_TARGET_INVALID_TYPE");
  }
  const currentValues =
    target.type === "MEAL_LOGGED"
      ? (target.payload as MealLoggedPayload)
      : (target.payload as MealLogCorrectedPayload);
  // GRAYSON-MEAL-LOOKUP-001 default 12: a rename is a correction too. The name in force is the newest correction's
  // name, else the logged one; a correction without a name keeps it.
  const newName = newValues.name?.trim();
  if (newValues.name !== undefined && !newName) throw new Error("MEAL_NAME_REQUIRED: give the meal a name.");
  const currentName = effectiveMealName(events, target);
  const renames = newName !== undefined && newName !== currentName;
  if (
    currentValues.calories === newValues.calories &&
    currentValues.proteinG === newValues.proteinG &&
    currentValues.carbsG === newValues.carbsG &&
    currentValues.fatG === newValues.fatG &&
    !renames
  ) {
    throw new Error("NO_OP_CORRECTION: new values match the current effective values — no event created.");
  }
  const originalEventId =
    target.type === "MEAL_LOGGED" ? target.id : (target.payload as MealLogCorrectedPayload).originalEventId;
  if (isVoided(events, originalEventId)) {
    throw new Error("MEAL_LOG_VOIDED: this meal was deleted and can no longer be corrected.");
  }

  const correlationId = newId();
  await logEvent(
    beyondDayId,
    "MEAL_LOG_CORRECTED",
    {
      commandId: correlationId, originalEventId, supersedesEventId: targetEventId,
      calories: newValues.calories, proteinG: newValues.proteinG, carbsG: newValues.carbsG, fatG: newValues.fatG,
      ...(renames ? { name: newName.slice(0, 80) } : {}),
    },
    "USER",
    correlationId,
    targetEventId,
  );
}

/** The name a meal chain shows at `head`: the newest correction up to it that renamed it, else the logged name. */
function effectiveMealName(dayEvents: readonly DomainEvent[], head: DomainEvent): string {
  let current: DomainEvent | undefined = head;
  while (current) {
    if (current.type === "MEAL_LOGGED") return (current.payload as MealLoggedPayload).name;
    const payload = current.payload as MealLogCorrectedPayload;
    if (payload.name) return payload.name;
    current = dayEvents.find((e) => e.id === payload.supersedesEventId);
  }
  return "";
}

function isVoided(dayEvents: readonly DomainEvent[], mealEventId: string): boolean {
  return activeVoidedIds(dayEvents, "MEAL_LOG_VOIDED").has(mealEventId);
}

/**
 * HOTFIX (BODY logging trust, owner ruling 2026-10-03): DELETE and UNDO for
 * a logged meal. Appends MEAL_LOG_VOIDED naming the root MEAL_LOGGED event;
 * nothing is erased, so history keeps the meal and the void side by side
 * (same append-only treatment as corrections). getMealEntries drops a voided
 * chain, which takes it out of today's calories/protein, Minimum Day and the
 * weekly check-in at once. Voiding an already-voided meal is a no-op, so a
 * DELETE racing an UNDO can't fail or double-write.
 */
export async function voidMealLog(beyondDayId: string, mealEventId: string): Promise<boolean> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const target = events.find((e) => e.id === mealEventId);
  if (!target || target.type !== "MEAL_LOGGED") {
    throw new Error("MEAL_LOG_NOT_FOUND: that meal could not be found for this day.");
  }
  if (isVoided(events, mealEventId)) return false;
  const commandId = newId();
  const payload: MealLogVoidedPayload = { commandId, mealEventId };
  await logEvent(beyondDayId, "MEAL_LOG_VOIDED", payload, "USER", commandId, mealEventId);
  return true;
}
