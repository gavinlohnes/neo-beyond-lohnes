/**
 * GRAYSON-SHOT-LOG-001 L15a (Gavin, 2026-12-02 "Yes, write L15"; docs/decisions/GRAYSON-SHOT-LOG.md): the shot log's
 * payloads, his setup's defaults, and the pure rules over them (the site rotation, the next shot day, the side-effects
 * table). Pure: no clock, no database, no Engine. GRAYSON records and shows; nothing here suggests, changes or judges a
 * dose, a day or a symptom.
 *
 * Events (all unscoped, like measurements; validated in persistence/shotLogValidation.ts):
 * - SHOT_LOGGED: one shot. SHOT_LOG_CORRECTED: its whole new value, naming the shot (rootEventId) and the link it
 *   replaces (supersedesEventId), so a stale screen can't overwrite a newer fix and UNDO writes the value back.
 * - SHOT_LOG_VOIDED removes a shot; SHOT_LOG_RESTORED (naming the removal) puts it back. Nothing stored is edited.
 * - SHOT_SYMPTOMS_SET and FOOD_NOISE_SET: one lived day's ratings; the newest for a day wins, UNDO writes the prior one.
 * - SHOT_PLAN_SET: the whole setup; the newest wins, UNDO writes the prior one.
 */

export const SHOT_UNITS = ["mg", "mcg", "mL", "units"] as const;
export type ShotUnit = (typeof SHOT_UNITS)[number];

export interface ShotSite { id: string; name: string; hidden: boolean }
export interface ShotSymptom { id: string; name: string; hidden: boolean }

/** A rating is a whole number 0 to 10; null is "not rated" and never reads as 0. */
export type Rating = number | null;

export interface ShotPlan {
  on: boolean;
  /** What the screen calls it. He may type his medication's name; it stays on his phone. */
  name: string;
  unit: ShotUnit;
  /** 0 Sunday to 6 Saturday. */
  usualWeekday: number;
  /** "HH:MM", his usual time and the reminder's time. */
  time: string;
  reminderOn: boolean;
  /** In rotation order. */
  sites: ShotSite[];
  symptoms: ShotSymptom[];
  foodNoiseOn: boolean;
  shortestGapHours: number;
  /** "Let Delta read your shot log?": null until he answers. Read only by L15b. */
  deltaReads: boolean | null;
  /** How many recent shots the side-effects table averages over, 2 to 12. */
  tableShots: number;
  /** YYYY-MM-DD: this week's shot moved to another day (L15b's mover). */
  nextShotOn?: string;
}

export const DEFAULT_SITES: readonly ShotSite[] = [
  { id: "belly-left", name: "belly left", hidden: false },
  { id: "belly-right", name: "belly right", hidden: false },
  { id: "thigh-left", name: "thigh left", hidden: false },
  { id: "thigh-right", name: "thigh right", hidden: false },
  { id: "arm-left", name: "arm left", hidden: false },
  { id: "arm-right", name: "arm right", hidden: false },
];

export const DEFAULT_SYMPTOMS: readonly ShotSymptom[] = [
  { id: "nausea", name: "nausea", hidden: false },
  { id: "heartburn", name: "heartburn", hidden: false },
  { id: "constipation", name: "constipation", hidden: false },
  { id: "diarrhoea", name: "diarrhoea", hidden: false },
  { id: "tiredness", name: "tiredness", hidden: false },
  { id: "headache", name: "headache", hidden: false },
  { id: "injection-site", name: "injection site", hidden: false },
];

/** His setup before he changes anything (each default his to change; see the decision note). */
export function defaultShotPlan(): ShotPlan {
  return {
    on: false,
    name: "Shot",
    unit: "mg",
    usualWeekday: 0,
    time: "17:00",
    reminderOn: true,
    sites: DEFAULT_SITES.map((s) => ({ ...s })),
    symptoms: DEFAULT_SYMPTOMS.map((s) => ({ ...s })),
    foodNoiseOn: false,
    shortestGapHours: 72,
    deltaReads: null,
    tableShots: 4,
  };
}

export interface ShotLoggedPayload {
  commandId: string;
  /** ISO instant the shot was taken. Never after it was logged. */
  takenAt: string;
  dose: number;
  unit: ShotUnit;
  siteId: string;
  note?: string;
}

export interface ShotLogCorrectedPayload {
  commandId: string;
  rootEventId: string;
  supersedesEventId: string;
  takenAt: string;
  dose: number;
  unit: ShotUnit;
  siteId: string;
  note?: string;
}

export interface ShotLogVoidedPayload { commandId: string; rootEventId: string }
export interface ShotLogRestoredPayload { commandId: string; voidEventId: string }

export interface ShotSymptomsSetPayload {
  commandId: string;
  /** ISO instant of the lived day's 16:30 start. */
  livedDayStart: string;
  ratings: Record<string, Rating>;
}

export interface FoodNoiseSetPayload { commandId: string; livedDayStart: string; rating: Rating }
export interface ShotPlanSetPayload { commandId: string; plan: ShotPlan }

/** One shot as every reader sees it: its newest value, unless removed. */
export interface ShotEntry {
  /** The SHOT_LOGGED event: the shot's identity. */
  rootEventId: string;
  /** The newest link of its chain: what a fix must name. */
  headEventId: string;
  takenAt: string;
  dose: number;
  unit: ShotUnit;
  siteId: string;
  note?: string;
  /** A fix stands on it. */
  corrected: boolean;
}

const DAY_MS = 86_400_000;

/** Sites in rotation order that aren't hidden. */
export function visibleSites(plan: ShotPlan): ShotSite[] {
  return plan.sites.filter((s) => !s.hidden);
}

/**
 * The next site in his rotation after the last shot's: the next visible site after it in his order, wrapping round.
 * With no shot yet, or none visible after an unknown site, the first visible one. Null when every site is hidden.
 */
export function nextSiteId(plan: ShotPlan, lastSiteId: string | null): string | null {
  const visible = visibleSites(plan);
  if (visible.length === 0) return null;
  const at = lastSiteId === null ? -1 : plan.sites.findIndex((s) => s.id === lastSiteId);
  if (at < 0) return visible[0]!.id;
  for (let step = 1; step <= plan.sites.length; step++) {
    const site = plan.sites[(at + step) % plan.sites.length]!;
    if (!site.hidden) return site.id;
  }
  return visible[0]!.id;
}

/** A site's name, or "a removed site" when his setup no longer has it. */
export function siteName(plan: ShotPlan, siteId: string): string {
  return plan.sites.find((s) => s.id === siteId)?.name ?? "a removed site";
}

/** YYYY-MM-DD of a local date. */
export function ymdOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateOf(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

function addDays(ymd: string, n: number): string {
  const d = dateOf(ymd);
  return ymdOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** The local instant of his usual time on a date. */
export function atPlanTime(ymd: string, time: string): Date {
  const d = dateOf(ymd);
  const [h, m] = time.split(":").map(Number) as [number, number];
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
}

function firstUsualOnOrAfter(ymd: string, weekday: number): string {
  const d = dateOf(ymd);
  return addDays(ymd, (weekday - d.getDay() + 7) % 7);
}

/**
 * The next shot day (YYYY-MM-DD). `today` is the date his lived day started on, so at 02:00 after a Sunday night the
 * Sunday shot is still today's.
 * - After a shot: the first usual weekday after it whose usual time is at least his shortest gap later (a shot taken a
 *   day early doesn't make the very next day due).
 * - A moved day (`nextShotOn`, L15b) wins when it falls after the last shot.
 * - With no shot yet: the first usual weekday from today.
 * - A day already past with nothing logged simply moves on to the first usual weekday from today: nothing is "missed".
 */
export function nextShotDay(plan: ShotPlan, lastTakenAt: string | null, today: string): string {
  let due: string;
  const lastDay = lastTakenAt ? ymdOf(new Date(lastTakenAt)) : null;
  if (plan.nextShotOn && (lastDay === null || plan.nextShotOn > lastDay)) {
    due = plan.nextShotOn;
  } else if (lastTakenAt && lastDay) {
    due = firstUsualOnOrAfter(addDays(lastDay, 1), plan.usualWeekday);
    const gapMs = plan.shortestGapHours * 3_600_000;
    while (atPlanTime(due, plan.time).getTime() - Date.parse(lastTakenAt) < gapMs) due = addDays(due, 7);
  } else {
    due = firstUsualOnOrAfter(today, plan.usualWeekday);
  }
  return due < today ? firstUsualOnOrAfter(today, plan.usualWeekday) : due;
}

/** Whole lived days from one lived-day start to another (DST-safe: rounds the 23- and 25-hour days). */
export function livedDaysBetween(fromStart: string, toStart: string): number {
  return Math.round((Date.parse(toStart) - Date.parse(fromStart)) / DAY_MS);
}

export interface TableCell { average: number | null; count: number }
export interface TableRow { id: string; name: string; cells: TableCell[] }
export const TABLE_DAYS = 7;

/**
 * The side-effects table: a row per visible symptom (and food noise when on), a column per day since the shot (0 to 6),
 * each cell his average over the last `plan.tableShots` shots, with how many ratings it rests on. A day counts for a
 * shot only until the next shot's lived day. A day he didn't rate adds nothing: a blank is never a 0.
 * `shots` are lived-day starts of his shots, oldest first.
 */
export function sideEffectsTable(
  plan: ShotPlan,
  shotDays: readonly string[],
  ratings: ReadonlyMap<string, Record<string, Rating>>,
  foodNoise: ReadonlyMap<string, Rating>,
): TableRow[] {
  const ordered = [...shotDays].sort();
  const recent = ordered.slice(-plan.tableShots);
  const firstIndex = ordered.length - recent.length;
  const rowDefs: { id: string; name: string; read: (day: string) => Rating | undefined }[] = [
    ...plan.symptoms.filter((s) => !s.hidden).map((s) => ({ id: s.id, name: s.name, read: (day: string) => ratings.get(day)?.[s.id] })),
    ...(plan.foodNoiseOn ? [{ id: "food-noise", name: "food noise", read: (day: string) => foodNoise.get(day) }] : []),
  ];
  const ratedDays = new Set([...ratings.keys(), ...foodNoise.keys()]);
  return rowDefs.map((row) => {
    const sums = Array.from({ length: TABLE_DAYS }, () => ({ total: 0, count: 0 }));
    recent.forEach((shotDay, i) => {
      const next = ordered[firstIndex + i + 1];
      for (const day of ratedDays) {
        const since = livedDaysBetween(shotDay, day);
        if (since < 0 || since >= TABLE_DAYS) continue;
        if (next !== undefined && day >= next) continue;
        const value = row.read(day);
        if (typeof value !== "number") continue;
        sums[since]!.total += value;
        sums[since]!.count += 1;
      }
    });
    return { id: row.id, name: row.name, cells: sums.map(({ total, count }) => ({ average: count ? Math.round((total / count) * 10) / 10 : null, count })) };
  });
}

/** The quiet line after a high rating: at 8 or more, never red, never a verdict. */
export const HIGH_RATING = 8;
export const HIGH_RATING_LINE = "If that's severe or won't settle, it's worth raising with your prescriber.";
export const SHOT_DAY_ALERT_TITLE = "Shot day";
export const SHOT_DAY_ALERT_TEXT = "Shot day. Log it in GRAYSON when it's done.";
