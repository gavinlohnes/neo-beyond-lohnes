/**
 * GRAYSON D2 (EVOLUTION-BACKLOG row D2, P0 privacy; Gavin 2026-12-27, "Send the screen details"): TODAY's NEXT card and
 * ORIENT's DUE TODAY card showed a reminder's full title, medication name and dose, on the glance screen. A task whose
 * title carries a dose ("2.5 mg", "0.25 mL", "10 units") is treated as a private health item: the glance cards call it
 * "Shot", the same plain word the "Shot day" label uses, and the full title stays one tap away where the task opens.
 * Copy only: the record and its title are unchanged. No medication names live here; the check is the dose alone.
 */
// A number (2, 2.5, 2,5, 2½ or ½), any spaces or a hyphen, then a dose unit, short or spelled out (#1085 review note 3).
const DOSE = /(?:^|[^\p{L}\p{N}])(?:\d+(?:[.,]\d+)?\s*½?|½)[\s-]*(?:mgs?|mcg|µg|ug|mls?|iu|units?|cc|milligrams?|micrograms?|millilit(?:re|er)s?)(?![\p{L}\p{N}])/iu;

/** The neutral word glance cards use for a private health item. */
export const PRIVATE_GLANCE_NAME = "Shot";

/** Pure: whether a task's title names a dose, so a glance card must not show it. */
export function isPrivateHealthTitle(title: string): boolean {
  return DOSE.test(title);
}

/** Pure: the title a glance card may show; a private health item reads "Shot". */
export function glanceTitle(title: string): string {
  return isPrivateHealthTitle(title) ? PRIVATE_GLANCE_NAME : title;
}

/** Pure: "Shot due" or "Shot overdue" for a private item; null when the title may show as it is. */
export function privateDueLine(title: string, overdue: boolean): string | null {
  return isPrivateHealthTitle(title) ? `${PRIVATE_GLANCE_NAME} ${overdue ? "overdue" : "due"}` : null;
}
