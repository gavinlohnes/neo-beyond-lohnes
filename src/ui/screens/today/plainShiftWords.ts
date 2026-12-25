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


