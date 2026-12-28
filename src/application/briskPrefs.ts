import { BRISK_CADENCES } from "../domain/health/activityImport";
import { BRISK_GOAL_RANGE, DEFAULT_BRISK_SETTINGS, type BriskCadence, type BriskSettings } from "../domain/health/briskMinutes";

/**
 * GRAYSON-BRISK-001 settings (Gavin's pick, 2026-12-25: on the STEPS page): his brisk goal (5 to 60 minutes a lived
 * day) and the pace that counts as brisk (one of Health Bridge's cadences, 90 to 130 steps a minute). Preferences,
 * not events: no record changes when he edits them, only how brisk minutes are counted and shown. Stored in
 * localStorage key `beyond.brisk.v1`, validated on read like the other beyond.*.v1 preferences (a missing or damaged
 * value is the default, never a throw), and carried in the backup's settings block (settingsTransfer.ts).
 */
export const BRISK_PREFS_KEY = "beyond.brisk.v1";
export const BRISK_GOAL_STEP = 5;

const isCadence = (v: unknown): v is BriskCadence => typeof v === "number" && (BRISK_CADENCES as readonly number[]).includes(v);
const isGoal = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= BRISK_GOAL_RANGE.min && v <= BRISK_GOAL_RANGE.max;

/** His goal and pace, each the default until he sets it. */
export function readBriskSettings(): BriskSettings {
  let raw: unknown;
  try { raw = JSON.parse(localStorage.getItem(BRISK_PREFS_KEY) ?? "null"); } catch { raw = null; }
  const v = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return { cadence: isCadence(v.cadence) ? v.cadence : DEFAULT_BRISK_SETTINGS.cadence, goal: isGoal(v.goal) ? v.goal : DEFAULT_BRISK_SETTINGS.goal };
}

/**
 * Sets the goal or the pace; null for either puts it back to the default. Only what he chose is stored, so a default
 * that changes later reaches a setting he never touched. Throws on a value outside the range, which the screen never
 * offers.
 */
export function writeBriskSettings(change: { goal?: number | null; cadence?: BriskCadence | null }): BriskSettings {
  if (change.goal != null && !isGoal(change.goal)) throw new Error(`BRISK_GOAL_RANGE: ${BRISK_GOAL_RANGE.min} to ${BRISK_GOAL_RANGE.max} minutes.`);
  if (change.cadence != null && !isCadence(change.cadence)) throw new Error("BRISK_CADENCE: not a pace Health Bridge counts.");
  let stored: Record<string, unknown> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(BRISK_PREFS_KEY) ?? "null") as unknown;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) stored = raw as Record<string, unknown>;
  } catch { /* a damaged value starts over */ }
  const next: Record<string, number> = {};
  const goal = change.goal === undefined ? stored.goal : change.goal;
  const cadence = change.cadence === undefined ? stored.cadence : change.cadence;
  if (isGoal(goal) && goal !== DEFAULT_BRISK_SETTINGS.goal) next.goal = goal;
  if (isCadence(cadence) && cadence !== DEFAULT_BRISK_SETTINGS.cadence) next.cadence = cadence;
  if (Object.keys(next).length) localStorage.setItem(BRISK_PREFS_KEY, JSON.stringify(next)); else localStorage.removeItem(BRISK_PREFS_KEY);
  return readBriskSettings();
}
