import type { Capacity } from "../../../domain/common/types";

/**
 * Phase 2 (TODAY as daily command surface): plain-language rendering of
 * deriveCapacity's reason codes. INSIDE-014 (owner pick 5, Dec 25): the
 * sentence says what the plan does and why, e.g. "Today's plan is lighter
 * because you said mood is low.", with no "critically" and no color word;
 * every reason is still named. Purely a display-layer translation —
 * this file does not decide capacity itself. The locked rule
 * (src/engine/capacity.ts) is the only source of truth; this only maps
 * its exact reason-code strings to words. An unrecognized code falls back
 * to the raw code rather than silently hiding it, so a future rule change
 * shows up as unpolished text here instead of a wrong or missing claim.
 */

const REASON_LABELS: Record<string, string> = {
  "energy == 1": "energy is very low",
  "stress == 5": "stress is very high",
  "mood == 1": "mood is very low",
  "alcoholUrge >= 4": "alcohol urge is very high",
  "energy <= 2": "energy is low",
  "stress >= 4": "stress is high",
  "mood <= 2": "mood is low",
  "soreness >= 4": "soreness is high",
  "alcoholUrge >= 2": "alcohol urge is up",
  "no severe or constrained condition": "nothing in your check-in needs care",
};

export function describeReason(code: string): string {
  return REASON_LABELS[code] ?? code;
}

export function joinWithAnd(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

/**
 * INSIDE-014: what the plan does, and why, for a capacity and its reasons already in words. RED keeps the plan to
 * the basics and YELLOW makes it lighter (the locked rule's STABILIZE and RECOVER); GREEN leaves it as planned.
 * "you said" only leads reasons that are all known check-in answers, so an unknown code reads as written.
 */
export function describePlanBecause(capacity: Capacity, reasons: string, allFromCheckIn = true): string {
  if (capacity === "GREEN") return `Today's plan stays as you set it${reasons ? `, since ${reasons}` : ""}.`;
  const what = capacity === "RED" ? "keeps to the basics" : "is lighter";
  if (!reasons) return `Today's plan ${what} because of your check-in.`;
  return `Today's plan ${what} because ${allFromCheckIn ? "you said " : ""}${reasons}.`;
}

export function describeCapacity(capacity: Capacity, reasonCodes: string[]): string {
  const known = reasonCodes.every((code) => code in REASON_LABELS);
  return describePlanBecause(capacity, joinWithAnd(reasonCodes.map(describeReason)), known);
}

/**
 * SUIT-001 (COMMAND PRESENCE): the STATUS strip previously said nothing at
 * all about capacity before the first check-in — an absence, not a stated
 * "unknown." Matches describeCapacity's own sentence shape so UNKNOWN reads
 * as one more state in the same family, not a different kind of message.
 */
export function describeCapacityUnknown(): string {
  return "No check-in yet today.";
}
