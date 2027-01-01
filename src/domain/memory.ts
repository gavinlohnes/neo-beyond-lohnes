import type { MemoryTopic } from "./alfred/types";
/** MEMORY-001: operator-authored facts; never inferred or recommendation inputs. */
/** The longest a memory's words can be; the one source for the schema and the old-entry review. */
export const MEMORY_MAX = 280;
export const MEMORY_KINDS = ["PREP_FOOD", "PREP_BOTTLE", "PREP_OTHER", "RECOVERY", "DIRECTION", "CONSTRAINT", "PERSONAL_FACT", "CORRECTION"] as const;
export type MemoryKind = typeof MEMORY_KINDS[number];
export const MEMORY_LABELS: Record<MemoryKind, string> = {
  PERSONAL_FACT: "Personal fact (shared with Delta)", PREP_FOOD: "Food preparation", PREP_BOTTLE: "Bottle preparation", PREP_OTHER: "Other preparation", RECOVERY: "Recovery", DIRECTION: "Desired direction", CONSTRAINT: "Planning constraint",
  CORRECTION: "Correction",
};
/** GRAYSON-NOT-RIGHT-001 (E8): the kinds he writes himself in Memory; a correction is saved only from a Why panel. */
export const WRITABLE_MEMORY_KINDS = MEMORY_KINDS.filter((kind) => kind !== "CORRECTION");
/** E8: the Why panels THAT'S NOT RIGHT sits in. */
export const CORRECTION_SURFACES = ["COACH", "DELTA_LINE", "LEARNING", "ADVISORY", "TRAIN_SUGGESTION"] as const;
export type CorrectionSurface = typeof CORRECTION_SURFACES[number];
/** E8: the four answers to THAT'S NOT RIGHT; a statement he leaves blank takes the chip's words. */
export const CORRECTION_CHIPS = ["FACT_WRONG", "DOESNT_FIT", "HANDLED", "OTHER"] as const;
export type CorrectionChip = typeof CORRECTION_CHIPS[number];
export const CORRECTION_CHIP_LABELS: Record<CorrectionChip, string> = {
  FACT_WRONG: "A fact is wrong", DOESNT_FIT: "Doesn't fit me", HANDLED: "Already handled", OTHER: "Something else",
};
/** E8: what a correction was about: the panel, its stable key, the rule he saw and the fact he flagged, if any. */
export interface CorrectionAbout { surface: CorrectionSurface; key: string; rule: string; chip: CorrectionChip; fact?: string | undefined }
export type MemoryStatus = "ACTIVE" | "IRRELEVANT";
/**
 * GRAYSON-ONE-MEMORY-001 (C6.7): where a memory came from, set by the one command that saved it and carried forward on
 * every revision. Recorded from now on only; facts saved before it say "Saved in BEYOND", never a guessed source.
 */
export const MEMORY_VIAS = ["DELTA", "HOME", "PEOPLE", "MEMORY", "GUIDED", "OLD_ENTRY", "WHY"] as const;
export type MemoryVia = typeof MEMORY_VIAS[number];
export const MEMORY_VIA_LABELS: Record<MemoryVia, string> = {
  DELTA: "You told Delta", HOME: "Home", PEOPLE: "People", MEMORY: "Added in Memory", GUIDED: "Teach Delta", OLD_ENTRY: "Old Delta entry, kept",
  WHY: "That's not right, on a Why",
};
/**
 * GRAYSON-STANDING-ORDERS-001 (DN-3): a DIRECTION or CONSTRAINT memory can be a standing order. `until` is the last
 * lived-day date it applies (YYYY-MM-DD; it ends after it); `scope` says which nights it covers (absent = every night).
 * Both optional, so every memory saved before them still parses.
 */
export const STANDING_ORDER_SCOPES = ["ALL", "WORK_NIGHTS", "NIGHTS_OFF"] as const;
export type StandingOrderScope = typeof STANDING_ORDER_SCOPES[number];
export const STANDING_ORDER_SCOPE_LABELS: Record<StandingOrderScope, string> = { ALL: "Every night", WORK_NIGHTS: "Work nights", NIGHTS_OFF: "Nights off" };
export const isOrderKind = (kind: MemoryKind) => kind === "DIRECTION" || kind === "CONSTRAINT";
export type MemoryAction = "CREATED" | "CORRECTED" | "CONFIRMED" | "IRRELEVANT" | "RESTORED";
export interface MemoryRevision {
  id: string; factId: string; kind: MemoryKind; statement: string; status: MemoryStatus;
  action: MemoryAction; supersedes: string | null; recordedAt: string; beyondDayId?: string;
  topic?: MemoryTopic | undefined; origin?: MemoryOrigin | undefined;
  /** C6.7: where it came from (absent on facts saved before ONE-MEMORY-001). */
  via?: MemoryVia | undefined;
  /** E8: a correction's subject, kept on every revision; only a CORRECTION has one. */
  about?: CorrectionAbout | undefined;
  /** GRAYSON-STANDING-ORDERS-001: a standing order's last date and its nights (DIRECTION or CONSTRAINT only). */
  until?: string | undefined;
  scope?: StandingOrderScope | undefined;
  lastConfirmedAt: string;
}
export interface MemoryFact extends MemoryRevision {
  source: "OPERATOR"; createdAt: string; history: MemoryRevision[];
}

/** Retained original evidence, never model context. Conversion time is the root recordedAt. */
export interface MemoryOrigin { kind: "ALFRED_MEMORY"; id: string; text: string; topic: MemoryTopic; savedAt: string }
