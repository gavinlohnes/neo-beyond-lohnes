import { TEMPLATE_TO_LIBRARY_ID } from "./exerciseHowTo";

/**
 * TRAIN audit item 1's finer groups (Gavin's "Build both", 2026-12-25): for Arms and Legs, the part of the group a move
 * mostly works, so TRAIN's weekly sets can say "Biceps 3 · Triceps 4". Library and HOME moves only (template ids map
 * through TEMPLATE_TO_LIBRARY_ID); his own exercises and the open set stay in their group with no part.
 */
export const FINE_PARTS = { Arms: ["Biceps", "Triceps"], Legs: ["Quads", "Hamstrings", "Calves"] } as const;
export type FinePart = (typeof FINE_PARTS)[keyof typeof FINE_PARTS][number];

const PART: Readonly<Record<string, FinePart>> = {
  "lib-barbell-curl": "Biceps", "lib-dumbbell-curl": "Biceps", "lib-preacher-curl": "Biceps", "lib-hammer-curl": "Biceps",
  "lib-triceps-pressdown": "Triceps", "lib-skullcrusher": "Triceps", "lib-overhead-triceps-extension": "Triceps",
  "lib-dip-triceps": "Triceps", "home-close-grip-push-up": "Triceps", "home-diamond-push-up": "Triceps",
  "lib-back-squat": "Quads", "lib-front-squat": "Quads", "lib-leg-press": "Quads", "lib-leg-extension": "Quads",
  "lib-walking-lunge": "Quads", "lib-bulgarian-split-squat": "Quads", "home-bodyweight-squat": "Quads", "home-split-squat": "Quads",
  "lib-leg-curl": "Hamstrings",
  "lib-calf-raise": "Calves",
};

/** Every id the map names (for tests: each must be a real library or HOME move). */
export const FINE_PART_IDS: readonly string[] = Object.keys(PART);

/** The part of Arms or Legs this move mostly works, or null (another group, his own, the open set). */
export function finePartOf(exerciseId: string): FinePart | null {
  return PART[TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId] ?? null;
}

/** "Biceps 3 · Triceps 4", this week's sets by part, in FINE_PARTS order. */
export function describeFineParts(parts: readonly { part: string; sets: number }[]): string {
  return parts.filter((p) => p.sets > 0).map((p) => `${p.part} ${p.sets}`).join(" · ");
}
