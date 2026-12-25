import { TEMPLATE_TO_LIBRARY_ID } from "./exerciseHowTo";

/**
 * GRAYSON-EASY-ON-001: the joints a move asks a lot of, for SWAP's "Go easy on" line. A plain training guide, not a
 * medical rule: a marked joint only moves these exercises after the others and tags them; nothing is hidden or
 * blocked. Library and HOME move ids (template ids map through TEMPLATE_TO_LIBRARY_ID); his own exercises carry
 * no tag.
 */
export const EASY_ON_JOINTS = ["Shoulders", "Elbows", "Wrists", "Lower back", "Knees"] as const;
export type EasyOnJoint = (typeof EASY_ON_JOINTS)[number];

const LOADS: Readonly<Record<string, readonly EasyOnJoint[]>> = {
  "lib-barbell-bench-press": ["Shoulders"],
  "lib-dip": ["Shoulders", "Elbows"],
  "lib-pushup": ["Wrists"],
  "lib-deadlift": ["Lower back"],
  "lib-barbell-row": ["Lower back"],
  "lib-tbar-row": ["Lower back"],
  "lib-chinup": ["Elbows"],
  "lib-pullup": ["Elbows", "Shoulders"],
  "lib-overhead-press": ["Shoulders", "Lower back"],
  "lib-dumbbell-shoulder-press": ["Shoulders"],
  "lib-machine-shoulder-press": ["Shoulders"],
  "lib-upright-row": ["Shoulders", "Wrists"],
  "lib-back-squat": ["Knees", "Lower back"],
  "lib-front-squat": ["Knees", "Wrists"],
  "lib-leg-press": ["Knees"],
  "lib-leg-extension": ["Knees"],
  "lib-walking-lunge": ["Knees"],
  "lib-bulgarian-split-squat": ["Knees"],
  "lib-romanian-deadlift": ["Lower back"],
  "lib-barbell-curl": ["Elbows", "Wrists"],
  "lib-preacher-curl": ["Elbows"],
  "lib-skullcrusher": ["Elbows"],
  "lib-overhead-triceps-extension": ["Elbows", "Shoulders"],
  "lib-dip-triceps": ["Shoulders", "Elbows"],
  "lib-russian-twist": ["Lower back"],
  "lib-hanging-leg-raise": ["Shoulders", "Lower back"],
  "lib-ab-wheel-rollout": ["Lower back", "Shoulders"],
  "lib-kettlebell-swing": ["Lower back"],
  "lib-clean-and-press": ["Lower back", "Wrists", "Shoulders"],
  "lib-burpee": ["Knees", "Wrists"],
  // GRAYSON-HOME-STRETCH-001's bodyweight HOME moves, which also show in SWAP.
  "home-incline-push-up": ["Wrists"],
  "home-close-grip-push-up": ["Wrists", "Elbows"],
  "home-diamond-push-up": ["Wrists", "Elbows"],
  "home-pike-push-up": ["Shoulders", "Wrists"],
  "home-bodyweight-squat": ["Knees"],
  "home-split-squat": ["Knees"],
};

/** Every move the map names (for tests: each must be a real library or HOME move). */
export const JOINT_MAP_IDS: readonly string[] = Object.keys(LOADS);

/** The joints this move asks a lot of, or [] when it has none on file (his own, the HOME moves, the gentler ones). */
export function jointsLoadedBy(exerciseId: string): readonly EasyOnJoint[] {
  return LOADS[TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId] ?? [];
}

/** Of the joints he marked, the ones this move asks a lot of, in the chips' order. */
export function easyOnHits(exerciseId: string, marked: ReadonlySet<string>): EasyOnJoint[] {
  return marked.size ? jointsLoadedBy(exerciseId).filter((j) => marked.has(j)) : [];
}

/** "Asks a lot of your knees", "… of your shoulders and elbows". */
export function describeEasyOnHits(hits: readonly string[]): string {
  const words = hits.map((h) => h.toLowerCase());
  const list = words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
  return `Asks a lot of your ${list}`;
}
