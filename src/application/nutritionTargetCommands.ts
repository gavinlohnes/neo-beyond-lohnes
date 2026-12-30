import { db } from "../persistence/db";
import {
  nutritionTargetsInputSchema,
  type NutritionTargetsInput,
} from "../persistence/nutritionTargetValidation";
import type { NutritionTargets } from "../domain/common/types";
import { balancedOffAdjustment } from "../engine/dayTarget";
import { getNutritionTargets, getTwoWeekDayTargetProjection } from "./nutritionTargetQueries";

/**
 * NUTRITION-003 (Calorie + Protein Targets, High-Risk Drop, direct owner
 * ruling). The only writer of the nutritionTargets "current" row. This is
 * configuration, not domain history — same treatment as
 * updateSchedulePattern: no per-edit DomainEvent, since "what target is
 * the operator currently aiming for" isn't itself a historical fact the
 * way a logged meal is. Explicit rejection on malformed input (unlike the
 * read path's silent DEFAULT_NUTRITION_TARGETS fallback) because this is
 * the operator's own live edit, not a possibly-corrupted imported file —
 * a mistake here should surface immediately, not silently substitute a
 * different target.
 */
export async function updateNutritionTargets(input: NutritionTargetsInput): Promise<NutritionTargets> {
  const parsed = nutritionTargetsInputSchema.parse(input);
  const existing = await db.nutritionTargets.get("current");
  const now = new Date().toISOString();
  const effectiveCalorieTarget = parsed.calorieTargetKcal ?? existing?.calorieTargetKcal;
  const effectiveGoalWeight = parsed.goalWeightLbs ?? existing?.goalWeightLbs;
  const reviewTarget = <K extends "weightChangeTargetPercentPerWeek" | "muscleSetsTargetPerWeek" | "strengthSessionsTargetPerWeek" | "calorieFloorKcal" | "waterTargetOz" | "heightInches" | "goalWeightLowLbs">(key: K) =>
    parsed[key] === null ? undefined : parsed[key] ?? existing?.[key];
  const weightChangeTargetPercentPerWeek = reviewTarget("weightChangeTargetPercentPerWeek");
  const muscleSetsTargetPerWeek = reviewTarget("muscleSetsTargetPerWeek");
  const strengthSessionsTargetPerWeek = reviewTarget("strengthSessionsTargetPerWeek");
  const calorieFloorKcal = reviewTarget("calorieFloorKcal");
  const waterTargetOz = reviewTarget("waterTargetOz");
  const heightInches = reviewTarget("heightInches");
  // GRAYSON-GOAL-RANGE-001: the low end is optional (null clears it) and only means something under a goal.
  const goalWeightLowLbs = reviewTarget("goalWeightLowLbs");
  if (goalWeightLowLbs !== undefined && effectiveGoalWeight === undefined) throw new Error("Set a goal weight before the low end of its range.");
  if (goalWeightLowLbs !== undefined && effectiveGoalWeight !== undefined && goalWeightLowLbs >= effectiveGoalWeight) throw new Error(`The low end of your goal range has to be under your goal of ${effectiveGoalWeight} lb.`);
  const dayTargets = parsed.dayTargets ?? existing?.dayTargets;
  // GRAYSON-PROTEIN-HEADSUP-001: carried through every other save, like dayTargets.
  const plateau = parsed.plateau ?? existing?.plateau;
  const proteinHeadsUp = parsed.proteinHeadsUp ?? existing?.proteinHeadsUp;
  const record: NutritionTargets = {
    id: "current",
    ...(effectiveCalorieTarget !== undefined ? { calorieTargetKcal: effectiveCalorieTarget } : {}),
    proteinMultiplierGPerLb: parsed.proteinMultiplierGPerLb ?? existing?.proteinMultiplierGPerLb ?? 1.0,
    ...(effectiveGoalWeight !== undefined ? { goalWeightLbs: effectiveGoalWeight } : {}),
    ...(goalWeightLowLbs !== undefined ? { goalWeightLowLbs } : {}),
    ...(weightChangeTargetPercentPerWeek !== undefined ? { weightChangeTargetPercentPerWeek } : {}),
    ...(muscleSetsTargetPerWeek !== undefined ? { muscleSetsTargetPerWeek } : {}),
    ...(strengthSessionsTargetPerWeek !== undefined ? { strengthSessionsTargetPerWeek } : {}),
    ...(calorieFloorKcal !== undefined ? { calorieFloorKcal } : {}),
    ...(waterTargetOz !== undefined ? { waterTargetOz } : {}),
    ...(heightInches !== undefined ? { heightInches } : {}),
    ...(dayTargets !== undefined ? { dayTargets } : {}),
    ...(plateau !== undefined ? { plateau } : {}),
    ...(proteinHeadsUp !== undefined ? { proteinHeadsUp } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.nutritionTargets.put(record);
  return record;
}

export interface NutritionTargetsSave {
  saved: NutritionTargets;
  /** Puts the targets back exactly as they were before this save. */
  undo: () => Promise<boolean>;
}

/**
 * HOTFIX (BODY logging trust, owner ruling 2026-10-03): the same save as
 * updateNutritionTargets, plus a short-lived UNDO. Targets are configuration
 * with no event trail, so undo restores the prior row itself — or removes
 * it when there was none, which reads back as the defaults again. Undo does
 * nothing once a later save has replaced this one.
 */
export async function saveNutritionTargets(input: NutritionTargetsInput): Promise<NutritionTargetsSave> {
  const previous = await db.nutritionTargets.get("current");
  const saved = await updateNutritionTargets(input);
  return {
    saved,
    undo: async () => {
      return db.transaction("rw", db.nutritionTargets, async () => {
        const current = await db.nutritionTargets.get("current");
        if (current?.updatedAt !== saved.updatedAt) return false;
        if (previous) await db.nutritionTargets.put(previous);
        else await db.nutritionTargets.delete("current");
        return true;
      });
    },
  };
}

/** A weekly offer is based on the pace and opt-in that were current when it was shown. */
export async function saveStrengthGuardrailPace(next: number, expected: number | undefined): Promise<NutritionTargetsSave | null> {
  return db.transaction("rw", db.nutritionTargets, async () => {
    const current = await getNutritionTargets();
    if (current.weightChangeTargetPercentPerWeek !== expected || current.plateau?.strengthGuardrailOn === false) {
      throw new Error("STALE_STRENGTH_OFFER");
    }
    return next === expected ? null : saveNutritionTargets({ weightChangeTargetPercentPerWeek: next });
  });
}

export async function balanceNutritionDayTargets(): Promise<NutritionTargetsSave> {
  const [targets, projection] = await Promise.all([getNutritionTargets(), getTwoWeekDayTargetProjection()]);
  if (!targets.dayTargets) throw new Error("Turn on targets by kind of day first.");
  const off = balancedOffAdjustment(targets, projection.days);
  if (off === null) throw new Error("A saved two-week schedule needs at least one day off to balance.");
  return saveNutritionTargets({ dayTargets: { ...targets.dayTargets, adjustKcal: { ...targets.dayTargets.adjustKcal, OFF: off } } });
}
