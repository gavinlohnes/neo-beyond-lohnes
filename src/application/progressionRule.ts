import { TEMPLATE_TO_LIBRARY_ID } from "../domain/workout/exerciseHowTo";
import type { ProgressionRule } from "../engine/progression";

/**
 * GRAYSON-PROGRESSION-RULE-001 (Gavin, 2026-12-25: "All your picks"): his own progression rule per lift, set on the
 * live exercise's sheet. Kept on this phone and in backups (settingsTransfer's travelling settings), keyed by the
 * library id so one rule follows the lift into every routine and slot. Reads never throw; a bad entry reads as none.
 */
export const PROGRESSION_RULE_KEY = "beyond.progressionRule.v1";
export const STEP_MIN_LBS = 0.5;
export const STEP_MAX_LBS = 50;

export type ProgressionRuleChoice = { stepLbs?: number; sessionsAtTop?: 2 };

const keyFor = (exerciseId: string) => TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? exerciseId;
const validStep = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= STEP_MIN_LBS && n <= STEP_MAX_LBS && Math.round(n * 2) === n * 2;

function readAll(): Record<string, ProgressionRuleChoice> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PROGRESSION_RULE_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, ProgressionRuleChoice> = {};
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      const choice: ProgressionRuleChoice = {};
      if (validStep(v.stepLbs)) choice.stepLbs = v.stepLbs;
      if (v.sessionsAtTop === 2) choice.sessionsAtTop = 2;
      if (choice.stepLbs !== undefined || choice.sessionsAtTop !== undefined) out[id] = choice;
    }
    return out;
  } catch { return {}; }
}

/** His rule for this lift, or null when it follows the default. */
export function getProgressionRule(exerciseId: string): ProgressionRuleChoice | null {
  return readAll()[keyFor(exerciseId)] ?? null;
}

/** The engine's shape of his rule, or undefined for the default (every result then is exactly today's). */
export function progressionRuleFor(exerciseId: string): ProgressionRule | undefined {
  const choice = getProgressionRule(exerciseId);
  return choice ? { ...(choice.stepLbs !== undefined ? { stepLbs: choice.stepLbs } : {}), ...(choice.sessionsAtTop ? { sessionsAtTop: choice.sessionsAtTop } : {}) } : undefined;
}

/** Saves his rule for this lift; null, or a choice with nothing in it, puts the lift back on the default. */
export function setProgressionRule(exerciseId: string, choice: ProgressionRuleChoice | null): void {
  if (choice?.stepLbs !== undefined && !validStep(choice.stepLbs)) {
    throw new Error(`PROGRESSION_STEP_INVALID: ${STEP_MIN_LBS} to ${STEP_MAX_LBS} lb, in half pounds.`);
  }
  const all = readAll();
  const key = keyFor(exerciseId);
  const clean: ProgressionRuleChoice = {
    ...(choice?.stepLbs !== undefined ? { stepLbs: choice.stepLbs } : {}),
    ...(choice?.sessionsAtTop === 2 ? { sessionsAtTop: 2 as const } : {}),
  };
  if (clean.stepLbs === undefined && clean.sessionsAtTop === undefined) delete all[key];
  else all[key] = clean;
  try { localStorage.setItem(PROGRESSION_RULE_KEY, JSON.stringify(all)); } catch { /* Storage may be unavailable. */ }
}

/** The rule in words, for the sheet's row: "Up 5 lb after one session at the top of 8-12". */
export function describeProgressionRule(choice: ProgressionRuleChoice | null, defaultStepLbs: number, repRangeLow: number, repRangeHigh: number): string {
  const step = choice?.stepLbs ?? defaultStepLbs;
  const when = choice?.sessionsAtTop === 2 ? "two sessions in a row" : "one session";
  return `Up ${step} lb after ${when} at the top of ${repRangeLow}-${repRangeHigh}`;
}
