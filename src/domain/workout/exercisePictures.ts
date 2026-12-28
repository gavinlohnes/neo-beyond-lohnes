// Domain layer must not import React, Dexie, or UI code.
import { TEMPLATE_TO_LIBRARY_ID } from "./exerciseHowTo";
import { isOpenExerciseId, OPEN_ID_PREFIX } from "./openLibrary";

/**
 * TDP-4 (Gavin, 2026-12-28: "Queue all four", pictures included): the open library's two pictures of a move, bundled as
 * public/exercise-images/<name>-0.webp and -1.webp (scripts/build-exercise-images.mjs). His own exercises have none.
 */

/**
 * His library's moves, each matched by eye to the open set's pictures of the same movement. Left out on purpose:
 * Kettlebell Swing (the set shows one hand, his guide says two), Clean and
 * Press (neither shows the press), and Burpee, Diamond Push-Up, Pike Push-Up, Prone
 * Pull-Down and Reverse Snow Angel (the set has none).
 */
export const LIBRARY_PICTURES: Readonly<Record<string, string>> = {
  "lib-barbell-bench-press": "Barbell_Bench_Press_-_Medium_Grip",
  "lib-dumbbell-bench-press": "Dumbbell_Bench_Press",
  "lib-incline-dumbbell-press": "Incline_Dumbbell_Press",
  "lib-machine-chest-press": "Machine_Bench_Press",
  "lib-pec-deck": "Butterfly",
  "lib-cable-crossover": "Cable_Crossover",
  "lib-pushup": "Pushups",
  "lib-dip": "Dips_-_Chest_Version",
  "lib-deadlift": "Barbell_Deadlift",
  "lib-barbell-row": "Bent_Over_Barbell_Row",
  "lib-lat-pulldown": "Wide-Grip_Lat_Pulldown",
  "lib-seated-cable-row": "Seated_Cable_Rows",
  "lib-pullup": "Pullups",
  "lib-chinup": "Chin-Up",
  "lib-dumbbell-row": "One-Arm_Dumbbell_Row",
  "lib-tbar-row": "T-Bar_Row_with_Handle",
  "lib-overhead-press": "Standing_Military_Press",
  "lib-machine-shoulder-press": "Machine_Shoulder_Military_Press",
  "lib-dumbbell-shoulder-press": "Dumbbell_Shoulder_Press",
  "lib-lateral-raise": "Side_Lateral_Raise",
  "lib-front-raise": "Front_Dumbbell_Raise",
  "lib-reverse-pec-deck": "Reverse_Machine_Flyes",
  "lib-face-pull": "Face_Pull",
  "lib-upright-row": "Upright_Barbell_Row",
  "lib-back-squat": "Barbell_Squat",
  "lib-front-squat": "Front_Barbell_Squat",
  "lib-leg-press": "Leg_Press",
  "lib-leg-extension": "Leg_Extensions",
  "lib-leg-curl": "Lying_Leg_Curls",
  "lib-walking-lunge": "Bodyweight_Walking_Lunge",
  "lib-bulgarian-split-squat": "Split_Squat_with_Dumbbells",
  "lib-calf-raise": "Standing_Calf_Raises",
  "lib-hip-thrust": "Barbell_Hip_Thrust",
  "lib-romanian-deadlift": "Romanian_Deadlift",
  "lib-cable-kickback": "One-Legged_Cable_Kickback",
  "lib-hip-abduction": "Thigh_Abductor",
  "lib-barbell-curl": "Barbell_Curl",
  "lib-dumbbell-curl": "Dumbbell_Bicep_Curl",
  "lib-preacher-curl": "Machine_Preacher_Curls",
  "lib-hammer-curl": "Hammer_Curls",
  "lib-triceps-pressdown": "Triceps_Pushdown",
  "lib-skullcrusher": "EZ-Bar_Skullcrusher",
  "lib-overhead-triceps-extension": "Standing_Dumbbell_Triceps_Extension",
  "lib-dip-triceps": "Dips_-_Triceps_Version",
  "lib-plank": "Plank",
  "lib-hanging-leg-raise": "Hanging_Leg_Raise",
  "lib-cable-crunch": "Cable_Crunch",
  "lib-russian-twist": "Russian_Twist",
  "lib-ab-wheel-rollout": "Ab_Roller",
  "lib-farmers-carry": "Farmers_Walk",
  "lib-glute-bridge": "Butt_Lift_Bridge",
  "home-incline-push-up": "Incline_Push-Up",
  "home-close-grip-push-up": "Push-Ups_-_Close_Triceps_Position",
  "home-bodyweight-squat": "Bodyweight_Squat",
  "home-split-squat": "Split_Squats",
  "home-dead-bug": "Dead_Bug",
  "home-side-plank": "Side_Bridge",
};

/** Open exercises the source has no pictures for. */
export const OPEN_WITHOUT_PICTURES: ReadonlySet<string> = new Set([
  "Kettlebell_Halo", "Kettlebell_Halo_With_Overhead_Extension", "Kettlebell_Overhead_Triceps_Extension",
]);

/** The picture name for an exercise, by its template, library or open id; null when it has none. */
export function exercisePictureName(exerciseId: string): string | null {
  if (isOpenExerciseId(exerciseId)) {
    const name = exerciseId.slice(OPEN_ID_PREFIX.length);
    return OPEN_WITHOUT_PICTURES.has(name) ? null : name;
  }
  return LIBRARY_PICTURES[TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId] ?? null;
}
