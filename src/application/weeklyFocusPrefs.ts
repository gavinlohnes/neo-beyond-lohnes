/**
 * GRAYSON-WEEKLY-ACTION-001: whether the weekly review shows a focus "Suggested for your goal" (on by default; one
 * switch on the review form). A preference, not a record: localStorage `beyond.weeklySuggest.v1`, read safely (a
 * missing or damaged value is on), carried in the backup's settings block (settingsTransfer.ts).
 */
export const WEEKLY_SUGGEST_KEY = "beyond.weeklySuggest.v1";

export function readWeeklySuggestOn(): boolean {
  try { return JSON.parse(localStorage.getItem(WEEKLY_SUGGEST_KEY) ?? "null")?.on !== false; } catch { return true; }
}
/** False when storage is blocked. Only "off" is stored, so the default reaches a phone that never changed it. */
export function writeWeeklySuggestOn(on: boolean): boolean {
  try {
    if (on) localStorage.removeItem(WEEKLY_SUGGEST_KEY); else localStorage.setItem(WEEKLY_SUGGEST_KEY, JSON.stringify({ on: false }));
    return true;
  } catch { return false; }
}
