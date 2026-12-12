import { getBodyweightHistory, type WeighIn } from "./bodyTrendQueries";
import { getMeasurements, type MeasurementEntry } from "./measurementQueries";
import { readWeightTrendPreference, smoothWeights, TREND_ALPHA } from "./weightTrend";

/**
 * GRAYSON-BODY-DATA-001 L17c: the numbers under the two photos on YOU / Photos. Each photo's day gets his trend
 * weight (the smoothed series at that day, from a weigh-in on it or in the 7 days before) and his waist (the nearest
 * waist tape within 7 days either side). A missing number says so; nothing is guessed. Read only.
 */
export const PHOTO_NEAR_DAYS = 7;
export const NO_WEIGH_IN = "no weigh-in near this day";
export const NO_WAIST = "no waist near this day";

export interface PhotoNumbers {
  trendLbs?: number;
  waistIn?: number;
}

const DAY_MS = 86_400_000;
function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Whole calendar days from a to b (YYYY-MM-DD), immune to daylight-saving hours. */
function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number) as [number, number, number];
  const [by, bm, bd] = b.split("-").map(Number) as [number, number, number];
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
}

/** Pure. `takenOn` and `measuredOn` are local YYYY-MM-DD dates. */
export function photoNumbers(takenOn: string, history: readonly WeighIn[], waists: readonly Pick<MeasurementEntry, "inches" | "measuredOn">[], alpha: number): PhotoNumbers {
  // The trend as it stood on that day: its last point on or before the day, from a weigh-in no more than 7 days earlier.
  const trend = smoothWeights(history, { alpha })
    .filter((point) => { const gap = daysBetween(localDay(point.recordedAt), takenOn); return gap >= 0 && gap <= PHOTO_NEAR_DAYS; })
    .at(-1);
  // The nearest waist tape; on a tie the earlier one, and of two on one day the later logged (waists come oldest first).
  let waist: (typeof waists)[number] | undefined;
  let best = Infinity;
  for (const entry of waists) {
    const gap = Math.abs(daysBetween(entry.measuredOn, takenOn));
    if (gap <= PHOTO_NEAR_DAYS && (gap < best || (gap === best && waist && entry.measuredOn === waist.measuredOn))) { waist = entry; best = gap; }
  }
  return { ...(trend ? { trendLbs: trend.trendLbs } : {}), ...(waist ? { waistIn: waist.inches } : {}) };
}

/** "trend 203.4 lb · waist 41.0 in", with the missing one said plainly. */
export function photoNumbersText(numbers: PhotoNumbers): string {
  return [
    numbers.trendLbs !== undefined ? `trend ${numbers.trendLbs.toFixed(1)} lb` : NO_WEIGH_IN,
    numbers.waistIn !== undefined ? `waist ${numbers.waistIn.toFixed(1)} in` : NO_WAIST,
  ].join(" · ");
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`;

/** "−8.1 lb trend · −2.0 in waist", second photo minus first, only where both have the number. No verdict words. */
export function photoDifference(first: PhotoNumbers, second: PhotoNumbers): string | null {
  const parts = [
    first.trendLbs !== undefined && second.trendLbs !== undefined ? `${signed(second.trendLbs - first.trendLbs)} lb trend` : null,
    first.waistIn !== undefined && second.waistIn !== undefined ? `${signed(second.waistIn - first.waistIn)} in waist` : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(" · ") : null;
}

/** The numbers for each photo date, from the weigh-ins and waist tapes BODY already has. */
export async function getPhotoNumbers(takenOns: readonly string[]): Promise<Record<string, PhotoNumbers>> {
  const [history, waists] = await Promise.all([getBodyweightHistory(), getMeasurements("WAIST")]);
  const alpha = TREND_ALPHA[readWeightTrendPreference().windowDays];
  return Object.fromEntries([...new Set(takenOns)].map((day) => [day, photoNumbers(day, history, waists, alpha)]));
}
