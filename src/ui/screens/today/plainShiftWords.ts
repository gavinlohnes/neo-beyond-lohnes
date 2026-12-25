/**
 * T1 (polish audit, Dec 12): on shift TODAY spoke in jargon ("WORK RUN", "carry the run"). These are the plain words
 * TODAY shows instead. The records and the Engine keep their own names; only what TODAY says changes.
 */
// RECOVERY (the first day off) reads REST DAY, so it never reads like the after-shift REST mode.
const LABELS: Record<string, string> = { "WORK RUN": "SHIFTS", RECOVERY: "REST DAY" };

/** The life-state band's label, in plain words. */
export function plainLifeLabel(label: string): string {
  return LABELS[label] ?? label;
}

/** A life-state line, in plain words. */
export function plainLifeLine(line: string): string {
  return line.replace(/ carry the run\./g, " keep you going.");
}

/**
 * Dry-run sweep #6 (2026-12-25): the shift-start message said "On shift. Food and bottle not confirmed." right after
 * he logged dinner, which reads as dinner not counting. It means the work food and bottle of READY FOR TONIGHT (FOOD
 * READY, BOTTLE FILLED), so say that.
 */
export function prepPendingLine(pending: readonly ("food" | "bottle")[]): string {
  // The words of TODAY's READY FOR TONIGHT buttons: FOOD READY and BOTTLE FILLED.
  if (pending.length === 2) return "On shift. Work food and bottle weren't marked ready before the shift.";
  return pending[0] === "food" ? "On shift. Work food wasn't marked ready before the shift." : "On shift. Your bottle wasn't marked filled before the shift.";
}

