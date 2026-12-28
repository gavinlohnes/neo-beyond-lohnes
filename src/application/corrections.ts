import { CORRECTION_CHIP_LABELS, MEMORY_MAX, type CorrectionAbout, type CorrectionChip, type CorrectionSurface, type MemoryFact } from "../domain/memory";
import { getMemoryFacts, recordMemory } from "./memory";
import { getActiveDay } from "./queries";
import { newId } from "./commands";

/**
 * GRAYSON-NOT-RIGHT-001 (E8): THAT'S NOT RIGHT on every Why. A correction is a memory of kind CORRECTION, saved
 * through recordMemory on the active lived day with via "WHY", so there is one place Delta remembers and E10 reads
 * one store. It changes no recommendation, rank or default: the next Why with the same panel and key only says what
 * he told it. Corrections are his words about his day, so Delta reads them only with the personal opt-in, the same
 * gate as every other memory he writes (operatorContext.readPersonalSources).
 */
export interface CorrectionInput {
  surface: CorrectionSurface;
  key: string;
  rule: string;
  chip: CorrectionChip;
  /** The fact he flagged, when the chip is A fact is wrong. */
  fact?: string | undefined;
  /** His own words; blank takes the chip's words. */
  words?: string | undefined;
}

/** The words a correction keeps: his, or the chip's ("Doesn't fit me"), and for a flagged fact, which one. */
export function correctionStatement(input: Pick<CorrectionInput, "chip" | "fact" | "words">): string {
  const words = input.words?.trim();
  if (words) return words.slice(0, MEMORY_MAX);
  const chip = CORRECTION_CHIP_LABELS[input.chip];
  return input.chip === "FACT_WRONG" && input.fact ? `${chip}: ${input.fact.slice(0, 120)}` : chip;
}

/** Saves one correction from SAVE on a Why panel. Nothing is saved by a chip alone; this is the only way in. */
export async function saveCorrection(input: CorrectionInput): Promise<MemoryFact> {
  const day = await getActiveDay();
  if (!day) throw new Error("Start your day to keep a correction. Nothing was saved.");
  if (!input.key.trim() || !input.rule.trim()) throw new Error("This Why can't keep a correction. Nothing was saved.");
  const about: CorrectionAbout = {
    surface: input.surface, key: correctionKey(input.key), rule: input.rule.slice(0, 600), chip: input.chip,
    ...(input.chip === "FACT_WRONG" && input.fact ? { fact: input.fact.slice(0, 120) } : {}),
  };
  const saved = await recordMemory({
    dayId: day.id, factId: `correction-${newId()}`, expectedPreviousId: null, action: "CREATED", kind: "CORRECTION",
    statement: correctionStatement(input), via: "WHY", about,
  });
  if (typeof window !== "undefined") window.dispatchEvent(new Event("beyond:memory-changed"));
  return saved;
}

/** The one form a key is kept and compared in, at save and at lookup alike. */
export function correctionKey(key: string): string {
  return key.slice(0, 200);
}

/**
 * Pure: the latest active correction for one panel and key, or null. A stopped correction says nothing. A wrong fact
 * on Delta's line is about that day's facts, so its line shows only on the lived day it was saved (dayId).
 */
export function latestCorrectionFor(facts: readonly MemoryFact[], surface: CorrectionSurface, key: string, dayId: string | null = null): MemoryFact | null {
  let latest: MemoryFact | null = null;
  const wanted = correctionKey(key);
  for (const fact of facts) {
    if (fact.kind !== "CORRECTION" || fact.status !== "ACTIVE" || fact.about?.surface !== surface || fact.about.key !== wanted) continue;
    // The day he saved it, not the day of a later confirm, correct or restore.
    if (surface === "DELTA_LINE" && fact.about.chip === "FACT_WRONG" && (fact.history[0]?.beyondDayId ?? fact.beyondDayId) !== dayId) continue;
    if (!latest || fact.createdAt > latest.createdAt) latest = fact;
  }
  return latest;
}

/** The latest active correction for one panel and key. A memory store that can't be read shows no line, never a guess. */
export async function getCorrectionFor(surface: CorrectionSurface, key: string): Promise<MemoryFact | null> {
  try {
    const [facts, day] = await Promise.all([getMemoryFacts(), getActiveDay()]);
    return latestCorrectionFor(facts, surface, key, day?.id ?? null);
  } catch {
    return null;
  }
}

/** E8 switch: whether THAT'S NOT RIGHT shows at all. On by default; carried in the backup's settings block. */
export const NOT_RIGHT_PREFS_KEY = "beyond.notRight.v1";
export const NOT_RIGHT_CHANGED = "beyond:not-right-changed";

export function readNotRightOn(): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(NOT_RIGHT_PREFS_KEY) ?? "null") as unknown;
    return !(raw && typeof raw === "object" && (raw as { on?: unknown }).on === false);
  } catch {
    return true;
  }
}

/** Only the choice to turn it off is stored, so on stays the default. */
export function writeNotRightOn(on: boolean): void {
  if (on) localStorage.removeItem(NOT_RIGHT_PREFS_KEY);
  else localStorage.setItem(NOT_RIGHT_PREFS_KEY, JSON.stringify({ on: false }));
  // Its own event: Memory's change event would make MORE · Memory reload and close the section the switch sits in.
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOT_RIGHT_CHANGED));
}
