import { db } from "../persistence/db";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import {
  parseFoodNoiseSet,
  parseShotLogCorrected,
  parseShotLogged,
  parseShotLogRestored,
  parseShotLogVoided,
  parseShotPlanSet,
  parseShotSymptomsSet,
} from "../persistence/shotLogValidation";
import {
  atPlanTime,
  defaultShotPlan,
  livedDaysBetween,
  moveHolds,
  nextShotDay,
  nextSiteId,
  sideEffectsTable,
  ymdOf,
  type Rating,
  type ShotEntry,
  type ShotPlan,
  type TableRow,
} from "../domain/body/shotLog";
import type { DomainEvent } from "../domain/common/types";

/**
 * GRAYSON-SHOT-LOG-001 L15a: everything the shot log shows, read from its events. Reads never throw on a malformed
 * event (it's skipped). Read only: nothing here feeds the Engine, a recommendation, TODAY or Delta (L15b asks him first).
 */
export const SHOT_EVENT_TYPES = [
  "SHOT_LOGGED", "SHOT_LOG_CORRECTED", "SHOT_LOG_VOIDED", "SHOT_LOG_RESTORED", "SHOT_SYMPTOMS_SET", "FOOD_NOISE_SET", "SHOT_PLAN_SET",
] as const satisfies readonly DomainEvent["type"][];

/** True for every shot-log event: kept out of anything Delta can read until L15b's two switches. */
export function isShotLogEvent(type: string): boolean {
  return (SHOT_EVENT_TYPES as readonly string[]).includes(type);
}

const byOrder = (a: DomainEvent, b: DomainEvent) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt);

async function eventsOf(...types: DomainEvent["type"][]): Promise<DomainEvent[]> {
  return (await db.events.where("type").anyOf(types).toArray()).sort(byOrder);
}

/** The lived day (16:30 start) an instant belongs to, as an ISO instant: the key ratings are stored under. */
export function livedDayStartOf(at: Date): string {
  return mostRecentBoundaryAtOrBefore(at).toISOString();
}

/** The newest plan, with the event that set it (null before he ever saved one). Defaults: Shot log off. */
export async function getShotPlanState(): Promise<{ plan: ShotPlan; eventId: string | null }> {
  const events = await eventsOf("SHOT_PLAN_SET");
  for (const e of [...events].reverse()) {
    const parsed = parseShotPlanSet(e.payload);
    if (parsed) return { plan: parsed.plan, eventId: e.id };
  }
  return { plan: defaultShotPlan(), eventId: null };
}

export async function getShotPlan(): Promise<ShotPlan> {
  return (await getShotPlanState()).plan;
}

/** Pure: shots from their events, newest value of each chain, removed ones left out. Oldest first by takenAt. */
export function projectShots(events: readonly DomainEvent[]): ShotEntry[] {
  const sorted = [...events].sort(byOrder);
  const restored = new Set<string>();
  for (const e of sorted) if (e.type === "SHOT_LOG_RESTORED") { const p = parseShotLogRestored(e.payload); if (p) restored.add(p.voidEventId); }
  const removed = new Set<string>();
  for (const e of sorted) if (e.type === "SHOT_LOG_VOIDED" && !restored.has(e.id)) { const p = parseShotLogVoided(e.payload); if (p) removed.add(p.rootEventId); }
  const shots = new Map<string, ShotEntry>();
  for (const e of sorted) {
    if (e.type === "SHOT_LOGGED") {
      const p = parseShotLogged(e.payload);
      if (p) shots.set(e.id, { rootEventId: e.id, headEventId: e.id, takenAt: p.takenAt, dose: p.dose, unit: p.unit, siteId: p.siteId, ...(p.note ? { note: p.note } : {}), corrected: false });
    } else if (e.type === "SHOT_LOG_CORRECTED") {
      const p = parseShotLogCorrected(e.payload);
      const current = p ? shots.get(p.rootEventId) : undefined;
      if (!p || !current) continue;
      shots.set(p.rootEventId, { rootEventId: p.rootEventId, headEventId: e.id, takenAt: p.takenAt, dose: p.dose, unit: p.unit, siteId: p.siteId, ...(p.note ? { note: p.note } : {}), corrected: true });
    }
  }
  return [...shots.values()].filter((s) => !removed.has(s.rootEventId)).sort((a, b) => a.takenAt.localeCompare(b.takenAt) || a.rootEventId.localeCompare(b.rootEventId));
}

export async function getShotEvents(): Promise<DomainEvent[]> {
  return eventsOf("SHOT_LOGGED", "SHOT_LOG_CORRECTED", "SHOT_LOG_VOIDED", "SHOT_LOG_RESTORED");
}

export async function getShots(): Promise<ShotEntry[]> {
  return projectShots(await getShotEvents());
}

/** Each lived day's newest symptom ratings, with the event that set them. */
export async function getSymptomRatings(): Promise<Map<string, { ratings: Record<string, Rating>; eventId: string }>> {
  const out = new Map<string, { ratings: Record<string, Rating>; eventId: string }>();
  for (const e of await eventsOf("SHOT_SYMPTOMS_SET")) {
    const p = parseShotSymptomsSet(e.payload);
    if (p) out.set(livedDayStartOf(new Date(p.livedDayStart)), { ratings: p.ratings, eventId: e.id });
  }
  return out;
}

/** Each lived day's newest food-noise rating, with the event that set it. */
export async function getFoodNoise(): Promise<Map<string, { rating: Rating; eventId: string }>> {
  const out = new Map<string, { rating: Rating; eventId: string }>();
  for (const e of await eventsOf("FOOD_NOISE_SET")) {
    const p = parseFoodNoiseSet(e.payload);
    if (p) out.set(livedDayStartOf(new Date(p.livedDayStart)), { rating: p.rating, eventId: e.id });
  }
  return out;
}

export interface ShotLogView {
  plan: ShotPlan;
  /** Newest first. */
  shots: ShotEntry[];
  last: ShotEntry | null;
  /** Lived days since the last shot (0 on its lived day). */
  daysSince: number | null;
  /** YYYY-MM-DD. */
  nextOn: string;
  /** The dose to prefill: his last logged one, never any other number. */
  prefillDose: number | null;
  /** The site his rotation offers next, and the last one (the reason). */
  nextSiteId: string | null;
  lastSiteId: string | null;
  table: TableRow[];
  /** Today's lived day start, and what he has rated on it. */
  today: string;
  todayRatings: Record<string, Rating>;
  todayFoodNoise: Rating;
}

export async function getShotLogView(now: Date = new Date()): Promise<ShotLogView> {
  const [plan, shots, ratings, noise] = await Promise.all([getShotPlan(), getShots(), getSymptomRatings(), getFoodNoise()]);
  const today = livedDayStartOf(now);
  const last = shots.at(-1) ?? null;
  const table = sideEffectsTable(
    plan,
    shots.map((s) => livedDayStartOf(new Date(s.takenAt))),
    new Map([...ratings].map(([day, v]) => [day, v.ratings])),
    new Map([...noise].map(([day, v]) => [day, v.rating])),
  );
  return {
    plan,
    shots: [...shots].reverse(),
    last,
    daysSince: last ? livedDaysBetween(livedDayStartOf(new Date(last.takenAt)), today) : null,
    nextOn: nextShotDay(plan, last?.takenAt ?? null, ymdOf(new Date(today)), last?.rootEventId ?? null),
    prefillDose: last?.dose ?? null,
    nextSiteId: nextSiteId(plan, last?.siteId ?? null),
    lastSiteId: last?.siteId ?? null,
    table,
    today,
    todayRatings: ratings.get(today)?.ratings ?? {},
    todayFoodNoise: noise.get(today)?.rating ?? null,
  };
}

/** The ratings and food noise of any lived day (for fixing a past day). */
export async function getDayRatings(at: Date): Promise<{ day: string; ratings: Record<string, Rating>; foodNoise: Rating }> {
  const day = livedDayStartOf(at);
  const [ratings, noise] = await Promise.all([getSymptomRatings(), getFoodNoise()]);
  return { day, ratings: ratings.get(day)?.ratings ?? {}, foodNoise: noise.get(day)?.rating ?? null };
}

/**
 * The SHOT_DAY alert instants within the horizon: his time on the next shot day, then his usual day each week after (so
 * the reminder keeps coming between visits). None while Shot log or its reminder is off. A logged shot moves the next
 * shot day on, so that week's alert goes with it when the plan is rebuilt.
 */
export async function shotDayAlertTimes(now: Date, horizonDays: number): Promise<number[]> {
  const plan = await getShotPlan();
  if (!plan.on || !plan.reminderOn) return [];
  return shotDayTimes(plan, now, horizonDays);
}

/**
 * L16g: the planned shot-day instants within the horizon while the shot log is on, reminder or not (ROUTE's "Shot day"
 * point). The same days and times the SHOT_DAY alert uses.
 */
export async function plannedShotTimes(now: Date, horizonDays: number): Promise<number[]> {
  const plan = await getShotPlan();
  return plan.on ? shotDayTimes(plan, now, horizonDays) : [];
}

async function shotDayTimes(plan: ShotPlan, now: Date, horizonDays: number): Promise<number[]> {
  const shots = await getShots();
  const last = shots.at(-1) ?? null;
  let day = nextShotDay(plan, last?.takenAt ?? null, ymdOf(mostRecentBoundaryAtOrBefore(now)), last?.rootEventId ?? null);
  const moved = moveHolds(plan, last?.takenAt ?? null, last?.rootEventId ?? null);
  const end = now.getTime() + (horizonDays + 1) * 86_400_000;
  const { nextShotOn: _moved, nextShotTime: _movedTime, nextShotAfter: _after, ...usual } = plan;
  const out: number[] = [];
  for (let i = 0; i < 8; i++) {
    // L15b: a moved shot keeps the time he picked for it.
    const at = atPlanTime(day, i === 0 && moved && plan.nextShotTime && day === plan.nextShotOn ? plan.nextShotTime : plan.time);
    if (at.getTime() >= end) break;
    out.push(at.getTime());
    // The weeks after follow his usual day, as if this one were taken on time.
    day = nextShotDay(usual, at.toISOString(), day);
  }
  return out;
}
