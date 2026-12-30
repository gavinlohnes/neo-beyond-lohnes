import { z } from "zod";
import type { NutritionTargets } from "../domain/common/types";

/**
 * NUTRITION-003 (Calorie + Protein Targets, High-Risk Drop): same
 * shared-schema pattern as schedulePatternValidation.ts — the read path
 * (nutritionTargetQueries.ts) falls back to DEFAULT_NUTRITION_TARGETS on
 * failure ("unknown is better than false precision"); the write path
 * (nutritionTargetCommands.ts) rejects malformed input outright, since
 * that's the operator's own live edit, not an imported file.
 *
 * calorieTargetKcal is optional in the stored record — "no calorie
 * target set yet" is a valid, meaningful state, not zero. The update
 * input follows the same partial-update convention as every other
 * *ModifyInput in this codebase: an omitted field means "leave
 * unchanged," not "clear" — there is no clear-to-unset path in this
 * Drop's scope once a target has been set. proteinMultiplierGPerLb is
 * bounded to a sane
 * range so a typo can't silently produce a nonsense target; the bound is
 * generous enough to include every real-world protein-per-bodyweight
 * heuristic in use, not just the owner's own chosen 0.8-1.0 g/lb range.
 *
 * Drop 5 (owner approval 2026-09-30): goalWeightLbs is an optional,
 * additive field — rows and backups without it stay valid, and older
 * readers simply drop it. Same partial-update convention as the others.
 */
// GRAYSON-DAY-TARGETS-001: each adjustment is whole kcal in steps of 50, within ±1000.
const dayAdjust = z.number().int().multipleOf(50).min(-1000).max(1000);

// GRAYSON-PROTEIN-HEADSUP-001: his numbers for the heads-up (50–95%, 2–7 days, at most the window).
const proteinHeadsUp = z.object({
  on: z.boolean(),
  underPercent: z.number().int().min(50).max(95),
  days: z.number().int().min(2).max(7),
  windowDays: z.number().int().min(2).max(7),
  dismissedAt: z.string().datetime().optional(),
}).strict().refine((v) => v.days <= v.windowDays, "The days can't be more than the window");

const plateau = z.object({
  strengthGuardrailOn: z.boolean(),
  fallingSessions: z.number().int().min(2).max(4),
  slowByPoints: z.number().min(0.1).max(0.5),
  minimumPacePercent: z.number().min(0.25).max(1),
  // GRAYSON-PLATEAU-001 L6b: optional and additive, so older rows and backups stay valid and read as the defaults.
  stallWeeks: z.number().int().min(2).max(5).optional(),
  underShare: z.number().refine((n) => [0.25, 0.5, 0.75].includes(n), "a quarter, half or three quarters").optional(),
  loggedDaysNeeded: z.number().int().min(3).max(7).optional(),
  stepCapKcal: z.number().int().multipleOf(50).min(100).max(250).optional(),
  proteinFirstPercent: z.number().int().min(70).max(100).optional(),
  stepDropPercent: z.number().int().min(5).max(40).optional(),
  sleepFloorHours: z.number().min(5).max(8.5).optional(),
  restingHoldOn: z.boolean().optional(),
  restingMinDays: z.number().int().min(3).max(7).optional(),
  shiftAllowancePercent: z.number().min(0).max(5).optional(),
  startPacePercent: z.number().min(0.25).max(1.5).optional(),
  maximumPacePercent: z.number().min(0.5).max(1.5).optional(),
  fixOrder: z.enum(["CALORIES_FIRST", "SLEEP_STEPS_FIRST"]).optional(),
  // No cross-check of the three paces here: an L6a row may hold a slowest pace of 1%. The engine keeps Delta's
  // suggestion inside his slowest and fastest (`suggestedPace`), and SET MY OWN offers only that range.
});

const nutritionTargetFields = {
  calorieTargetKcal: z.number().positive().optional(),
  proteinMultiplierGPerLb: z.number().min(0.1).max(3),
  goalWeightLbs: z.number().min(50).max(1000).optional(),
  // GRAYSON-GOAL-RANGE-001 (Gavin, 2026-12-28): optional and additive, like heightInches; rows and backups without it
  // stay valid and read as a single goal.
  goalWeightLowLbs: z.number().min(50).max(1000).optional(),
  weightChangeTargetPercentPerWeek: z.number().min(0.1).max(5).optional(),
  muscleSetsTargetPerWeek: z.number().min(1).max(50).optional(),
  strengthSessionsTargetPerWeek: z.number().int().min(1).max(14).optional(),
  // TARGET-PROPOSAL-002 (owner approval 2026-11-15): optional and additive, like goalWeightLbs; older rows and backups
  // without it stay valid and read as the 1,500 default.
  calorieFloorKcal: z.number().int().min(1000).max(4000).optional(),
  // GRAYSON C4.6 (owner approval 2026-11-23): optional and additive, like calorieFloorKcal; rows and backups without it
  // stay valid and read as "no target".
  waterTargetOz: z.number().int().min(16).max(300).optional(),
  // GRAYSON-BODY-DATA-001 L17d (Gavin, 2026-12-09): optional and additive, like waterTargetOz; rows and backups without
  // it stay valid and read as "no height". One decimal at most (70.5 in, not 70.55).
  heightInches: z.number().min(48).max(96).refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, "Height takes one decimal at most").optional(),
  dayTargets: z.object({
    on: z.boolean(),
    adjustKcal: z.object({
      WORK: dayAdjust, RECOVERY: dayAdjust, OFF: dayAdjust, LIFT: dayAdjust,
    }),
  }).optional(),
};

/** Input to updateNutritionTargets — id/createdAt/updatedAt are assigned by the command, not the caller. At least one field must be present. */
export const nutritionTargetsInputSchema = z
  .object({
    calorieTargetKcal: nutritionTargetFields.calorieTargetKcal,
    proteinMultiplierGPerLb: nutritionTargetFields.proteinMultiplierGPerLb.optional(),
    goalWeightLbs: nutritionTargetFields.goalWeightLbs,
    goalWeightLowLbs: nutritionTargetFields.goalWeightLowLbs.nullable(),
    weightChangeTargetPercentPerWeek: nutritionTargetFields.weightChangeTargetPercentPerWeek.nullable(),
    muscleSetsTargetPerWeek: nutritionTargetFields.muscleSetsTargetPerWeek.nullable(),
    strengthSessionsTargetPerWeek: nutritionTargetFields.strengthSessionsTargetPerWeek.nullable(),
    calorieFloorKcal: nutritionTargetFields.calorieFloorKcal.nullable(),
    waterTargetOz: nutritionTargetFields.waterTargetOz.nullable(),
    heightInches: nutritionTargetFields.heightInches.nullable(),
    dayTargets: nutritionTargetFields.dayTargets,
    plateau: plateau.optional(),
    proteinHeadsUp: proteinHeadsUp.optional(),
  })
  .refine(
    (v) => v.calorieTargetKcal !== undefined || v.proteinMultiplierGPerLb !== undefined || v.goalWeightLbs !== undefined || v.goalWeightLowLbs !== undefined || v.weightChangeTargetPercentPerWeek !== undefined || v.muscleSetsTargetPerWeek !== undefined || v.strengthSessionsTargetPerWeek !== undefined || v.calorieFloorKcal !== undefined || v.waterTargetOz !== undefined || v.heightInches !== undefined || v.dayTargets !== undefined || v.proteinHeadsUp !== undefined || v.plateau !== undefined,
    "At least one field must change",
  );
export type NutritionTargetsInput = z.infer<typeof nutritionTargetsInputSchema>;

export const nutritionTargetsSchema = z.object({
  id: z.string(),
  calorieTargetKcal: nutritionTargetFields.calorieTargetKcal,
  proteinMultiplierGPerLb: nutritionTargetFields.proteinMultiplierGPerLb,
  goalWeightLbs: nutritionTargetFields.goalWeightLbs,
  goalWeightLowLbs: nutritionTargetFields.goalWeightLowLbs,
  weightChangeTargetPercentPerWeek: nutritionTargetFields.weightChangeTargetPercentPerWeek,
  muscleSetsTargetPerWeek: nutritionTargetFields.muscleSetsTargetPerWeek,
  strengthSessionsTargetPerWeek: nutritionTargetFields.strengthSessionsTargetPerWeek,
  calorieFloorKcal: nutritionTargetFields.calorieFloorKcal,
  waterTargetOz: nutritionTargetFields.waterTargetOz,
  heightInches: nutritionTargetFields.heightInches,
  dayTargets: nutritionTargetFields.dayTargets,
  proteinHeadsUp: proteinHeadsUp.optional(),
  plateau: plateau.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Never throws. Returns null on any validation failure so callers can decide the fallback. */
export function parseNutritionTargets(raw: unknown): NutritionTargets | null {
  const result = nutritionTargetsSchema.safeParse(raw);
  return result.success ? (result.data as NutritionTargets) : null;
}
