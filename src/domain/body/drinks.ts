/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): "Had a drink", the design's smallest record (GRAYSON_BEHAVIOR_FASTING_DESIGN §4.2).
 * One record per lived day, with an optional time and an optional count of standard drinks. It is never the inverse of
 * a clean day: a day holds one or the other, and nothing is inferred from a missing answer, an urge or poor sleep.
 * Pure: no I/O.
 */

export interface DrinkLoggedPayload {
  commandId: string;
  /** Standard drinks, in halves, when he can say. Left out when he can't reasonably estimate it. */
  drinks?: number;
  /** When, inside the lived day, when he says. */
  at?: string;
}

export interface DrinkDetails { drinks?: number; at?: string }

export const DRINKS_MAX = 30;

/** Halves from 0.5 to 30. */
export function isDrinkCount(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0.5 && n <= DRINKS_MAX && Number.isInteger(n * 2);
}

/** The design's education line (NIAAA standard drink), never a diagnosis. */
export const STANDARD_DRINK_LINE = "One standard drink is about 12 oz of beer, 5 oz of wine or 1.5 oz of spirits. A mixed or strong drink can be more than one.";

/**
 * The design's §4.4 note, shown once as a routing safeguard. It asks nothing back and nothing he thinks about it is
 * stored.
 */
export const WITHDRAWAL_NOTE = [
  "If stopping has caused shaking, sweating, a racing pulse, severe anxiety, vomiting, seizures or confusion before, or your drinking has been heavy for a long time, stopping all at once can be dangerous.",
  "Talk to a doctor before you stop. You can keep recording here either way.",
] as const;

/** The readable details of any payload: a count or time that isn't valid is left out. */
export function drinkDetailsOf(raw: unknown): DrinkDetails {
  const p = (typeof raw === "object" && raw !== null ? raw : {}) as { drinks?: unknown; at?: unknown };
  return {
    ...(isDrinkCount(p.drinks) ? { drinks: p.drinks } : {}),
    ...(typeof p.at === "string" && Number.isFinite(Date.parse(p.at)) ? { at: p.at } : {}),
  };
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const count = (n: number) => `${n} standard drink${n === 1 ? "" : "s"}`;

/** "Had a drink", "Had a drink: 2 standard drinks", "Had a drink at 21:30", or both. */
export function drinkLine(details: DrinkDetails): string {
  const parts = [details.drinks !== undefined ? `: ${count(details.drinks)}` : "", details.at ? ` at ${clock(details.at)}` : ""];
  return `Had a drink${parts.join("")}.`;
}

/**
 * The instant for "HH:MM" inside the lived day that starts at 16:30 on `date` (YYYY-MM-DD): 16:30 to 23:59 is that
 * date, 00:00 to 16:29 the next one. Null for anything that isn't a time.
 */
export function timeInLivedDay(date: string, hhmm: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!d || !t) return null;
  const h = Number(t[1]), m = Number(t[2]);
  if (h > 23 || m > 59) return null;
  const after = h * 60 + m >= 16 * 60 + 30;
  const at = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]) + (after ? 0 : 1), h, m, 0, 0);
  return Number.isFinite(at.getTime()) ? at : null;
}
