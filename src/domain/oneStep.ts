import type { RecommendationKind } from "./common/types";

/**
 * GRAYSON-CHECKIN-FACTS-001: how today's recommendation is said when the Engine's rule is about the check-in. Words
 * only: the Engine still decides, and records and history keep its own title. Every other kind reads as the Engine wrote it.
 */
const STEP_TITLES: Partial<Record<RecommendationKind, string>> = {
  RECOVER: "Go lighter today, if you want to",
  STABILIZE: "Just the basics today, if you want to",
};

/** True when the recommendation is one optional step from the check-in, so it's never drawn red. */
export const isCheckInStep = (kind: RecommendationKind): boolean => kind in STEP_TITLES;

/** Today's recommendation, by the name every screen showing it now uses. */
export const currentStepTitle = (kind: RecommendationKind, title: string): string => STEP_TITLES[kind] ?? title;
