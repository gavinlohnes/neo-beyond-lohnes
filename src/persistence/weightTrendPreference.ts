/** Display preferences travel in the existing backup settings block. */
const KEY = "beyond:weightTrendPreference";

export const WEIGHT_TREND_WINDOWS = [5, 7, 10, 14] as const;
export const WATER_BANDS = [1.5, 2, 3] as const;
export type WeightTrendWindow = typeof WEIGHT_TREND_WINDOWS[number];
/** GRAYSON-BODY-DATA-001 L17b: the size of the next steps to his goal, in lb. */
export const GOAL_STEP_SIZES = [2, 5, 10] as const;
export type GoalStepSize = typeof GOAL_STEP_SIZES[number];
export interface WeightTrendPreference {
  show: boolean;
  windowDays: WeightTrendWindow;
  waterLine: boolean;
  waterBand: typeof WATER_BANDS[number];
  stepLbs: GoalStepSize;
}

export const DEFAULT_WEIGHT_TREND_PREFERENCE: WeightTrendPreference = { show: true, windowDays: 10, waterLine: true, waterBand: 2, stepLbs: 5 };

export function readWeightTrendPreference(): WeightTrendPreference {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as (Partial<WeightTrendPreference> & { smoothing?: unknown }) | null;
    const windowDays = WEIGHT_TREND_WINDOWS.find((option) => option === value?.windowDays);
    return {
      show: typeof value?.show === "boolean" ? value.show : DEFAULT_WEIGHT_TREND_PREFERENCE.show,
      windowDays: windowDays ?? (value?.smoothing === "QUICKER" ? 5 : 10),
      waterLine: typeof value?.waterLine === "boolean" ? value.waterLine : DEFAULT_WEIGHT_TREND_PREFERENCE.waterLine,
      waterBand: WATER_BANDS.find((option) => option === value?.waterBand) ?? DEFAULT_WEIGHT_TREND_PREFERENCE.waterBand,
      stepLbs: GOAL_STEP_SIZES.find((option) => option === value?.stepLbs) ?? DEFAULT_WEIGHT_TREND_PREFERENCE.stepLbs,
    };
  } catch {
    return { ...DEFAULT_WEIGHT_TREND_PREFERENCE };
  }
}

export function writeWeightTrendPreference(preference: WeightTrendPreference): void {
  try { localStorage.setItem(KEY, JSON.stringify(preference)); } catch { /* storage unavailable */ }
}
