import type { MealSource } from "../domain/common/types";

/**
 * GRAYSON-MEAL-LOOKUP-001 defaults 3, 7 and 11: one set of words for where a meal's numbers came from, used by the
 * Delta card, the free helper's card, the meal sheet, FUEL and HISTORY.
 */
export const MEAL_SOURCE_NAMES: Readonly<Record<MealSource, string>> = {
  saved: "Your saved meal",
  usda: "USDA",
  off: "Open Food Facts",
  label: "Label photo",
  estimate: "Delta's estimate",
};

/** Default 11: Open Food Facts is community data, and the card says so. */
export const OFF_COMMUNITY_LINE = "entered by other users · check the label";

/**
 * The card's source line (default 3), e.g. "USDA · Egg, whole, cooked · 2 × 100 g", "Open Food Facts · Kodiak Power
 * Cup · 1 cup · entered by other users · check the label", "Your saved meal", "Delta's estimate". "amount guessed"
 * when he didn't say an amount and Delta chose one.
 */
export function describeSourceLine(source: MealSource, detail?: { recordName?: string | undefined; amount?: string | undefined; amountGuessed?: boolean | undefined; usual?: boolean | undefined }): string {
  const parts: string[] = [detail?.usual ? "Your usual" : MEAL_SOURCE_NAMES[source]];
  if ((source === "usda" || source === "off") && detail?.recordName) parts.push(detail.recordName);
  if (detail?.amount && source !== "estimate") parts.push(detail.amount);
  if (source === "off") parts.push(OFF_COMMUNITY_LINE);
  if (detail?.amountGuessed) parts.push("amount guessed");
  return parts.join(" · ");
}

/** The short label on a logged entry in FUEL and HISTORY ("from USDA"); null when the source wasn't recorded. */
export function entrySourceLabel(source: MealSource | undefined): string | null {
  if (!source) return null;
  // GRAYSON-LABEL-SCAN-001 default 4: "From the label".
  return source === "saved" ? "from your saved meal" : source === "estimate" ? "Delta's estimate" : source === "label" ? "from the label" : `from ${MEAL_SOURCE_NAMES[source]}`;
}
