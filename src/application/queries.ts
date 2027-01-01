import { db } from "../persistence/db";
import { activeVoidedIds, type LogVoidType } from "../domain/logVoids";
import { effectiveWorkMarks, type EffectiveWorkMark } from "../engine/workMarks";
import { effectiveLogTimes } from "./logTimes";
import { checkInChains, chainForCheckIn, hiddenCheckInIds, type CheckInChain } from "../domain/checkInCorrections";
import type {
  BeyondDay,
  CaptureItem,
  DomainEvent,
  HydrationEntry,
  Outcome,
  Recommendation,
  SchedulePattern,
  StateCheckIn,
  WaterLogCorrectedPayload,
  WaterLoggedPayload,
  WorkContextSetPayload,
  WorkContextSource,
  ProteinLogVoidedPayload,
  BodyLogVoidedPayload,
} from "../domain/common/types";
import {
  DEFAULT_SCHEDULE_PATTERN,
  deriveScheduledContext,
  deriveStandingWorkContext,
  isOperatorSavedSchedule,
  livedDayShiftWindow,
  type ScheduledContext,
  type StandingWorkContext,
} from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatLocalDate } from "../engine/scheduledContext";
import { parseSchedulePattern } from "../persistence/schedulePatternValidation";
import { isOutcomeDismissed } from "../persistence/outcomeDismissals";
import { getTotalMealProteinGrams } from "./nutritionQueries";
import { getWorkoutEventsAsCounted } from "./effectiveSessions";
import { isMovedWorkoutEvent } from "../domain/workout/sessionFixes";

/**
 * Deterministic "most recent" comparator, shared by every query in this
 * file that needs one. Real recorded/occurred/issued time is always the
 * primary sort key; `seq` (application/commands.ts's nextSeq) is only a
 * tie-break for a genuine same-instant collision — never itself a stand-in
 * for time. Records without a seq (all pre-existing historical data, which
 * predates this field) simply compare as equal on the tie-break, identical
 * to this app's original sort behavior for them — no migration, no
 * reinterpretation of old history.
 */
export function byTimeThenSeq(timeA: string, seqA: number | undefined, timeB: string, seqB: number | undefined): number {
  const byTime = timeA.localeCompare(timeB);
  if (byTime !== 0) return byTime;
  return (seqA ?? 0) - (seqB ?? 0);
}

/**
 * Only one BeyondDay should ever be ACTIVE at a time (startDay() closes
 * any prior ACTIVE day first). Sorted by startedAt rather than relying on
 * Dexie's .last() (primary-key order, not time) for defense in depth if
 * that invariant is ever violated.
 *
 * Leverage Implementation 001 (deterministic ordering hardening,
 * 2026-08-22): audited and deliberately left on raw startedAt comparison.
 * BeyondDay carries no `seq` field (unlike StateCheckIn/Recommendation/
 * DomainEvent) — adding one would be a schema-adjacent type change this
 * checkpoint's scope explicitly excludes. In practice this path only
 * runs at all when the "one ACTIVE day" invariant above has already been
 * violated (a defense-in-depth branch, not the normal path), so a
 * same-instant collision here would require two BeyondDay.startedAt
 * values equal to the millisecond AND ensureActiveDay's in-flight-promise
 * guard already having failed — a compound, currently-unobserved
 * scenario. Documented as a residual, currently-unaddressable risk, not
 * silently fixed.
 */
export async function getActiveDay(): Promise<BeyondDay | undefined> {
  const days = await db.beyondDays.filter((d: BeyondDay) => d.status === "ACTIVE").toArray();
  return days.sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1);
}

/**
 * NOTE: intentionally does not use Dexie's .last() on this where() query.
 * For a non-unique index like beyondDayId, .last() orders by primary key
 * (a random UUID) among same-beyondDayId rows, not by insertion/recorded
 * time — so it does NOT reliably return the most recent check-in when
 * more than one exists for the day. Sorting by recordedAt explicitly is
 * the correct "latest" query.
 */
export async function getLatestCheckIn(
  beyondDayId: string,
): Promise<StateCheckIn | undefined> {
  const [all, hidden] = await Promise.all([
    db.checkIns.where("beyondDayId").equals(beyondDayId).toArray(),
    hiddenCheckInRows(),
  ]);
  return all
    .filter((c) => !hidden.has(c.id))
    .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
    .at(-1);
}

const CHECK_IN_CHAIN_TYPES = ["STATE_CHECKED_IN", "CHECK_IN_CORRECTED", "CHECK_IN_CORRECTION_UNDONE"] as const;

/** GRAYSON-CHECKIN-EDIT-001: check-in rows a fix superseded, or fixes that were undone. Empty when nothing was fixed. */
async function hiddenCheckInRows(): Promise<Set<string>> {
  const corrections = await db.events.where("type").anyOf(["CHECK_IN_CORRECTED", "CHECK_IN_CORRECTION_UNDONE"]).toArray();
  if (corrections.length === 0) return new Set();
  return hiddenCheckInIds(await db.events.where("type").anyOf([...CHECK_IN_CHAIN_TYPES]).toArray());
}

/**
 * GRAYSON-CHECKIN-EDIT-001: every check-in that counts, with fixed answers in place of the ones they replaced. The one
 * reader for anything that summarises check-ins; only `currentMaxSeq` and record integrity read raw rows.
 */
export async function getEffectiveCheckIns(beyondDayIds?: readonly string[]): Promise<StateCheckIn[]> {
  const [rows, hidden] = await Promise.all([
    beyondDayIds ? db.checkIns.where("beyondDayId").anyOf([...beyondDayIds]).toArray() : db.checkIns.toArray(),
    hiddenCheckInRows(),
  ]);
  return rows.filter((c) => !hidden.has(c.id));
}

/** GRAYSON-CHECKIN-EDIT-001: the chain any check-in row belongs to, so the original row opens the current version. */
export async function getCheckInChain(checkInId: string): Promise<CheckInChain | undefined> {
  const row = await db.checkIns.get(checkInId);
  if (!row) return undefined;
  const events = await db.events.where("beyondDayId").equals(row.beyondDayId).toArray();
  return chainForCheckIn(checkInChains(events), checkInId);
}

/** See getLatestCheckIn's note — same fix, sorted by issuedAt. */
export async function getLatestRecommendation(
  beyondDayId: string,
): Promise<Recommendation | undefined> {
  const all = await db.recommendations.where("beyondDayId").equals(beyondDayId).toArray();
  return all.sort((a, b) => byTimeThenSeq(a.issuedAt, a.seq, b.issuedAt, b.seq)).at(-1);
}

export type RecommendationDecision = "ACCEPTED" | "DECLINED" | "NO_ACTION_RECORDED";

/**
 * Which of the three mutually-exclusive decisions (if any) was recorded
 * for a given recommendation: accepted it, declined it, or acknowledged
 * no action was needed. undefined means no decision has been made yet.
 */
export async function getRecommendationDecision(
  beyondDayId: string,
  recommendationId: string,
): Promise<RecommendationDecision | undefined> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const match = events.find(
    (e) =>
      (e.type === "RECOMMENDATION_ACCEPTED" ||
        e.type === "RECOMMENDATION_DECLINED" ||
        e.type === "NO_ACTION_RECORDED") &&
      (e.payload as { recommendationId?: string }).recommendationId === recommendationId,
  );
  if (!match) return undefined;
  if (match.type === "RECOMMENDATION_ACCEPTED") return "ACCEPTED";
  if (match.type === "RECOMMENDATION_DECLINED") return "DECLINED";
  return "NO_ACTION_RECORDED";
}

export async function wasRecommendationRecorded(
  beyondDayId: string,
  recommendationId: string,
): Promise<boolean> {
  return (await getRecommendationDecision(beyondDayId, recommendationId)) !== undefined;
}

export type RecommendationHandoffTarget = "SHIFT_DOWN" | "RECOVERY" | "WORKOUT";

function handoffTargetForRecommendation(recommendation: Recommendation): RecommendationHandoffTarget | undefined {
  if (
    (recommendation.kind === "STABILIZE" || recommendation.kind === "POST_SHIFT_TRANSITION") &&
    recommendation.suggestedCommand === "START_SHIFT_DOWN"
  ) return "SHIFT_DOWN";
  if (recommendation.kind === "RECOVER" && recommendation.suggestedCommand === "RECOVERY_SESSION") return "RECOVERY";
  if (recommendation.kind === "EXECUTE_PLANNED_WORK" && recommendation.suggestedCommand === "START_WORKOUT") return "WORKOUT";
  return undefined;
}

/**
 * Proves whether the current recommendation's already-recorded ACCEPTED
 * decision still has an unstarted, existing executor to hand off to.
 * This reconstructs UI eligibility from persisted truth only; it neither
 * records navigation intent nor executes the suggested command.
 *
 * Same-instant records need distinct seq values to establish an order.
 * If another recommendation or a matching execution event cannot be
 * proven earlier/later, the handoff fails closed rather than guessing.
 */
export async function getRecommendationHandoff(
  recommendation: Recommendation,
): Promise<RecommendationHandoffTarget | undefined> {
  const target = handoffTargetForRecommendation(recommendation);
  if (!target) return undefined;

  const recommendations = await db.recommendations
    .where("beyondDayId")
    .equals(recommendation.beyondDayId)
    .toArray();
  for (const other of recommendations) {
    if (other.id === recommendation.id) continue;
    const byTime = other.issuedAt.localeCompare(recommendation.issuedAt);
    if (byTime > 0) return undefined;
    if (byTime === 0) {
      if (other.seq === undefined || recommendation.seq === undefined || other.seq === recommendation.seq) {
        return undefined;
      }
      if (other.seq > recommendation.seq) return undefined;
    }
  }

  if ((await getRecommendationDecision(recommendation.beyondDayId, recommendation.id)) !== "ACCEPTED") {
    return undefined;
  }

  // GRAYSON-REMOVED-COUNTS-001 (L9d): a removed workout no longer counts as starting it; a moved one counts on its new
  // day. A moved start has no seq, so an exact tie with issuedAt fails closed below (counts as started, no hand-off).
  const events = await getWorkoutEventsAsCounted(
    recommendation.beyondDayId,
    await db.events.where("beyondDayId").equals(recommendation.beyondDayId).toArray(),
  );
  const matchingStarts = events.filter((event) => {
    if (target === "SHIFT_DOWN") return event.type === "SHIFT_DOWN_STARTED";
    if (event.type !== "WORKOUT_STARTED") return false;
    const sessionType = (event.payload as { sessionType?: string }).sessionType;
    return target === "RECOVERY"
      ? sessionType === "RECOVERY"
      : sessionType === "STANDARD" || sessionType === "REDUCED";
  });

  for (const event of matchingStarts) {
    const byTime = event.occurredAt.localeCompare(recommendation.issuedAt);
    if (byTime > 0) return undefined;
    if (byTime === 0) {
      if (event.seq === undefined || recommendation.seq === undefined || event.seq === recommendation.seq) {
        return undefined;
      }
      if (event.seq > recommendation.seq) return undefined;
    }
  }

  return target;
}

export interface PriorOutcomeMemory {
  recommendation: Recommendation;
  decision: RecommendationDecision;
  rating: NonNullable<Outcome["rating"]>;
  ratedAt: string;
}

/**
 * The most recent strictly-earlier recommendation with the exact same
 * kind that has both an explicit recorded decision and an explicit
 * GOOD/NEUTRAL/BAD rating. This is read-only history for TODAY's existing
 * WHY surface — never an Engine input or a prediction.
 *
 * Recommendation recency uses the established issuedAt + seq ordering.
 * A row indistinguishable from current on both fields is excluded because
 * the data cannot truthfully prove it came first. Multiple ratings are not
 * expected through the UI; if they exist, the latest recorded rating wins,
 * with id as a stable final tie-break.
 */
export async function getPriorOutcomeMemory(
  current: Recommendation,
): Promise<PriorOutcomeMemory | undefined> {
  const candidates = (await db.recommendations.toArray())
    .filter(
      (candidate) =>
        candidate.id !== current.id &&
        candidate.kind === current.kind &&
        byTimeThenSeq(candidate.issuedAt, candidate.seq, current.issuedAt, current.seq) < 0,
    )
    .sort((a, b) => {
      const byRecency = byTimeThenSeq(b.issuedAt, b.seq, a.issuedAt, a.seq);
      return byRecency !== 0 ? byRecency : a.id.localeCompare(b.id);
    });

  const ratedOutcomes = (await db.outcomes.toArray())
    .filter((outcome): outcome is Outcome & { recommendationId: string; rating: NonNullable<Outcome["rating"]> } =>
      outcome.recommendationId !== undefined && outcome.rating !== undefined,
    )
    .sort((a, b) => {
      const byRecordedAt = b.recordedAt.localeCompare(a.recordedAt);
      return byRecordedAt !== 0 ? byRecordedAt : a.id.localeCompare(b.id);
    });
  const latestRatingByRecommendation = new Map<string, (typeof ratedOutcomes)[number]>();
  for (const outcome of ratedOutcomes) {
    if (!latestRatingByRecommendation.has(outcome.recommendationId)) {
      latestRatingByRecommendation.set(outcome.recommendationId, outcome);
    }
  }

  for (const recommendation of candidates) {
    const outcome = latestRatingByRecommendation.get(recommendation.id);
    if (!outcome) continue;
    const decision = await getRecommendationDecision(recommendation.beyondDayId, recommendation.id);
    if (!decision) continue;
    return {
      recommendation,
      decision,
      rating: outcome.rating,
      ratedAt: outcome.recordedAt,
    };
  }

  return undefined;
}

/**
 * UNDO-001: root *_LOGGED ids undone by a WATER/SLEEP/BODYWEIGHT_LOG_VOIDED
 * event. An undone entry leaves every list and total, the same way
 * getProteinEntries drops a deleted protein log.
 */
export function voidedLogIds(events: readonly DomainEvent[], voidedType: LogVoidType): Set<string> {
  // GRAYSON-FIX-UNDO-001: a removal that was put back (LOG_VOID_UNDONE in `events`) no longer counts.
  return activeVoidedIds(events, voidedType);
}

/**
 * Reconstructs effective hydration truth from the raw event stream.
 * WATER_LOGGED starts a chain; WATER_LOG_CORRECTED events supersede the
 * amount without erasing the original fact. Effective total = sum of each
 * chain's current HEAD value, never the sum of every raw entry.
 */
export async function getHydrationEntries(
  beyondDayId: string,
): Promise<HydrationEntry[]> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const undone = voidedLogIds(events, "WATER_LOG_VOIDED");
  const logged = events.filter(
    (e): e is DomainEvent<WaterLoggedPayload> => e.type === "WATER_LOGGED" && !undone.has(e.id),
  );
  const corrections = events.filter(
    (e): e is DomainEvent<WaterLogCorrectedPayload> => e.type === "WATER_LOG_CORRECTED",
  );
  const times = effectiveLogTimes(events);

  return logged
    .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
    .map((root): HydrationEntry => {
      let headId = root.id;
      let headAmount = root.payload.amountOz;
      let count = 0;
      // Walk the chain forward: find the correction targeting the current
      // head, repeat, until no further correction exists.
      let next = corrections.find((c) => c.payload.supersedesEventId === headId);
      while (next) {
        headId = next.id;
        headAmount = next.payload.amountOz;
        count += 1;
        next = corrections.find((c) => c.payload.supersedesEventId === headId);
      }
      return {
        rootEventId: root.id,
        headEventId: headId,
        originalAmountOz: root.payload.amountOz,
        effectiveAmountOz: headAmount,
        correctionCount: count,
        recordedAt: root.recordedAt,
        at: times.get(root.id) ?? root.occurredAt,
      };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}

export async function getEffectiveHydrationTotal(beyondDayId: string): Promise<number> {
  const entries = await getHydrationEntries(beyondDayId);
  return entries.reduce((sum, e) => sum + e.effectiveAmountOz, 0);
}

export async function getEventCount(beyondDayId?: string): Promise<number> {
  if (!beyondDayId) return db.events.count();
  return db.events.where("beyondDayId").equals(beyondDayId).count();
}

export async function getRecommendationCount(beyondDayId?: string): Promise<number> {
  if (!beyondDayId) return db.recommendations.count();
  return db.recommendations.where("beyondDayId").equals(beyondDayId).count();
}

export async function getDayCount(): Promise<number> {
  return db.beyondDays.count();
}

/**
 * The Engine suggests ending the BeyondDay right after PRIMARY sleep is
 * logged (Context & Safety Decisions, 2026-08-19; refined by the Sleep/
 * Day-Ownership Model DECISION, 2026-08-19) — a suggestion, not an
 * automatic close. A SUPPLEMENTAL (nap) log never triggers this, so a
 * pre-shift nap doesn't prematurely suggest ending a day that's really
 * still going (e.g. through an overnight shift to the real closing
 * sleep afterward). Events logged before this decision have no `kind`
 * field at all — treated as PRIMARY, the only kind that existed then,
 * never reinterpreted as a nap.
 */
/** Shared by shouldSuggestEndDay and DAY-ROLLOVER-001's dayRolloverAmbiguity advisory query. */
async function hasPrimarySleepLogged(beyondDayId: string): Promise<boolean> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const undone = voidedLogIds(events, "SLEEP_LOG_VOIDED");
  return events.some(
    (e) =>
      e.type === "SLEEP_LOGGED" &&
      !undone.has(e.id) &&
      ((e.payload as { kind?: "PRIMARY" | "SUPPLEMENTAL" }).kind ?? "PRIMARY") === "PRIMARY",
  );
}

export async function shouldSuggestEndDay(beyondDayId: string): Promise<boolean> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const hasEnded = events.some((e) => e.type === "DAY_ENDED");
  return (await hasPrimarySleepLogged(beyondDayId)) && !hasEnded;
}

/**
 * DAY-ROLLOVER-001: true only when `beyondDayId`'s own `startedAt` exactly
 * matches a DAY_ENDED event's `occurredAt` on some OTHER day, with reason
 * AUTO_CLOSED_DAY_ROLLOVER — the same boundary instant
 * performDueDayRollover stamps on both the closing event and the new
 * day's `startedAt`. An exact match only, deliberately never a fuzzy/
 * nearby-time heuristic — "was this day created by that specific
 * rollover" is either an exact, provable fact or not asserted at all.
 */
export async function wasActiveDayCreatedByRollover(beyondDayId: string): Promise<boolean> {
  const day = await db.beyondDays.get(beyondDayId);
  if (!day) return false;
  const dayEndedEvents = await db.events.where("type").equals("DAY_ENDED").toArray();
  return dayEndedEvents.some(
    (e) =>
      e.beyondDayId !== beyondDayId &&
      (e.payload as { reason?: string }).reason === "AUTO_CLOSED_DAY_ROLLOVER" &&
      e.occurredAt === day.startedAt,
  );
}

/** DAY-ROLLOVER-001: the two facts engine/dayRollover.ts's evaluateDayRolloverAmbiguity needs, already resolved. */
export async function getDayRolloverAmbiguityInput(
  beyondDayId: string,
): Promise<{ dayWasRolloverCreated: boolean; hasPrimarySleepLogged: boolean }> {
  const [dayWasRolloverCreated, primarySleepLogged] = await Promise.all([
    wasActiveDayCreatedByRollover(beyondDayId),
    hasPrimarySleepLogged(beyondDayId),
  ]);
  return { dayWasRolloverCreated, hasPrimarySleepLogged: primarySleepLogged };
}

/**
 * Phase 5 (BODY logging): shared chain-walk for the single-value
 * correction chains (sleep, protein, bodyweight) — same walking logic as
 * getHydrationEntries (left untouched, not routed through this) applied
 * generically, since these three all gained the identical
 * logged-then-corrected shape this phase.
 */
export function walkCorrectionChain(
  correctionEvents: DomainEvent[],
  rootId: string,
  rootValue: number,
  valueKey: string,
): { headEventId: string; effectiveValue: number; correctionCount: number } {
  let headId = rootId;
  let headValue = rootValue;
  let count = 0;
  let next = correctionEvents.find(
    (c) => (c.payload as { supersedesEventId: string }).supersedesEventId === headId,
  );
  while (next) {
    headId = next.id;
    headValue = (next.payload as Record<string, number>)[valueKey]!;
    count += 1;
    next = correctionEvents.find(
      (c) => (c.payload as { supersedesEventId: string }).supersedesEventId === headId,
    );
  }
  return { headEventId: headId, effectiveValue: headValue, correctionCount: count };
}

export interface SleepEntry {
  rootEventId: string;
  headEventId: string;
  originalDurationMinutes: number;
  effectiveDurationMinutes: number;
  correctionCount: number;
  recordedAt: string;
  /** When the sleep ended as far as BEYOND knows: wake time for Garmin, the log time for your own entry. */
  occurredAt: string;
  kind: "PRIMARY" | "SUPPLEMENTAL";
  /** GARMIN-003: Garmin filled this entry in from a confirmed import. */
  fromGarmin: boolean;
  /** EXPORT-ALL-001: the Garmin night this entry came from, so a reader can show its times. Absent for his own entry. */
  recordKey?: string;
}

/** Every sleep log for the day (PRIMARY and SUPPLEMENTAL), with corrections resolved to each entry's effective value. Undone entries are left out. */
export async function getSleepEntries(beyondDayId: string): Promise<SleepEntry[]> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const undone = voidedLogIds(events, "SLEEP_LOG_VOIDED");
  const logged = events.filter((e) => e.type === "SLEEP_LOGGED" && !undone.has(e.id));
  const corrections = events.filter((e) => e.type === "SLEEP_LOG_CORRECTED");
  return logged
    .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
    .map((root): SleepEntry => {
      const payload = root.payload as { durationMinutes: number; kind?: "PRIMARY" | "SUPPLEMENTAL"; source?: { kind: string; recordKey?: string } };
      const chain = walkCorrectionChain(corrections, root.id, payload.durationMinutes, "durationMinutes");
      return {
        rootEventId: root.id,
        headEventId: chain.headEventId,
        originalDurationMinutes: payload.durationMinutes,
        effectiveDurationMinutes: chain.effectiveValue,
        correctionCount: chain.correctionCount,
        recordedAt: root.recordedAt,
        occurredAt: root.occurredAt,
        kind: payload.kind ?? "PRIMARY",
        fromGarmin: payload.source?.kind === "GARMIN",
        ...(payload.source?.kind === "GARMIN" && payload.source.recordKey ? { recordKey: payload.source.recordKey } : {}),
      };
    });
}

/**
 * Most recent sleep duration logged for this BeyondDay (any kind), if
 * any — its effective (corrected) value, not necessarily the originally
 * logged one. See getLatestCheckIn's note on why this is sorted
 * explicitly rather than relying on Dexie's .last().
 */
export async function getLatestSleepMinutes(beyondDayId: string): Promise<number | undefined> {
  const entries = await getSleepEntries(beyondDayId);
  return entries.at(-1)?.effectiveDurationMinutes;
}

export interface BodyweightEntry {
  rootEventId: string;
  headEventId: string;
  originalWeightLbs: number;
  effectiveWeightLbs: number;
  correctionCount: number;
  /** When he weighed: the log's occurredAt (audit W5). The name predates W5, when that was always the write time. */
  recordedAt: string;
}

/** Every bodyweight log for the day, with corrections resolved to each entry's effective value. Undone entries are left out. */
export async function getBodyweightEntries(beyondDayId: string): Promise<BodyweightEntry[]> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const undone = voidedLogIds(events, "BODYWEIGHT_LOG_VOIDED");
  const logged = events.filter((e) => e.type === "BODYWEIGHT_LOGGED" && !undone.has(e.id));
  const corrections = events.filter((e) => e.type === "BODYWEIGHT_LOG_CORRECTED");
  // Audit W5: in the order he weighed (occurredAt, the write time unless he picked an earlier time that night).
  return logged
    .sort((a, b) => byTimeThenSeq(a.occurredAt, a.seq, b.occurredAt, b.seq))
    .map((root): BodyweightEntry => {
      const payload = root.payload as { weightLbs: number };
      const chain = walkCorrectionChain(corrections, root.id, payload.weightLbs, "weightLbs");
      return {
        rootEventId: root.id,
        headEventId: chain.headEventId,
        originalWeightLbs: payload.weightLbs,
        effectiveWeightLbs: chain.effectiveValue,
        correctionCount: chain.correctionCount,
        recordedAt: root.occurredAt,
      };
    });
}

/** Most recent bodyweight logged for this BeyondDay, if any — its effective (corrected) value. A fact only — no goal/target. */
export async function getLatestBodyweight(beyondDayId: string): Promise<number | undefined> {
  const entries = await getBodyweightEntries(beyondDayId);
  return entries.at(-1)?.effectiveWeightLbs;
}

/**
 * NUTRITION-003: the most recent bodyweight logged across ALL days, not
 * scoped to one BeyondDay like getLatestBodyweight above — a protein
 * target derived from bodyweight must stay current even on a day with no
 * fresh weigh-in. Same correction-chain resolution as getBodyweightEntries,
 * applied to the single most-recently-logged root event regardless of
 * which day it occurred on (a correction's own supersedesEventId linkage
 * is never day-scoped, so walking it against the full cross-day
 * corrections list is exactly as correct as the day-scoped version).
 */
export async function getMostRecentBodyweight(): Promise<number | undefined> {
  const undone = voidedLogIds(await db.events.where("type").anyOf(["BODYWEIGHT_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray(), "BODYWEIGHT_LOG_VOIDED");
  const logged = (await db.events.where("type").equals("BODYWEIGHT_LOGGED").toArray()).filter((e) => !undone.has(e.id));
  if (logged.length === 0) return undefined;
  const mostRecentRoot = logged.sort((a, b) => byTimeThenSeq(a.occurredAt, a.seq, b.occurredAt, b.seq)).at(-1)!;
  const corrections = await db.events.where("type").equals("BODYWEIGHT_LOG_CORRECTED").toArray();
  const payload = mostRecentRoot.payload as { weightLbs: number };
  const chain = walkCorrectionChain(corrections, mostRecentRoot.id, payload.weightLbs, "weightLbs");
  return chain.effectiveValue;
}

export interface ProteinEntry {
  /** LOG-TIME-001: when it was eaten (a retime, else the log's own occurredAt). */
  at: string;
  rootEventId: string;
  headEventId: string;
  originalGrams: number;
  effectiveGrams: number;
  correctionCount: number;
  recordedAt: string;
}

/**
 * Every protein-only log for the day, with corrections resolved to each
 * entry's effective value. A deleted entry (PROTEIN_LOG_VOIDED, Drop 1.5) is
 * left out entirely, the same way getMealEntries drops a voided meal.
 */
export async function getProteinEntries(beyondDayId: string): Promise<ProteinEntry[]> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const voided = activeVoidedIds(events, "PROTEIN_LOG_VOIDED");
  const logged = events.filter((e) => e.type === "PROTEIN_LOGGED" && !voided.has(e.id));
  const corrections = events.filter((e) => e.type === "PROTEIN_LOG_CORRECTED");
  const times = effectiveLogTimes(events);
  return logged
    .sort((a, b) => byTimeThenSeq(a.recordedAt, a.seq, b.recordedAt, b.seq))
    .map((root): ProteinEntry => {
      const payload = root.payload as { grams: number };
      const chain = walkCorrectionChain(corrections, root.id, payload.grams, "grams");
      return {
        rootEventId: root.id,
        headEventId: chain.headEventId,
        originalGrams: payload.grams,
        effectiveGrams: chain.effectiveValue,
        correctionCount: chain.correctionCount,
        recordedAt: root.recordedAt,
        at: times.get(root.id) ?? root.occurredAt,
      };
    });
}

/**
 * Protein-only logs for this BeyondDay — sum of every entry's effective
 * (corrected) value, deleted entries excluded. NOT the day's protein: meals
 * carry protein too. Anything that shows or judges "protein today" uses
 * getDayProteinTotalG below.
 */
export async function getTotalProteinGrams(beyondDayId: string): Promise<number> {
  const entries = await getProteinEntries(beyondDayId);
  return entries.reduce((sum, e) => sum + e.effectiveGrams, 0);
}

/**
 * DROP 1.5 (owner brief 2026-10-03): THE protein total for a BeyondDay —
 * protein-only logs plus effective meal protein, deleted entries and meals
 * excluded. One calculation for every screen (TODAY, BODY's status tile,
 * Nutrition Targets, Minimum Day, the weekly check-in) so they can never
 * disagree.
 */
export async function getDayProteinTotalG(beyondDayId: string): Promise<number> {
  return (await getTotalProteinGrams(beyondDayId)) + (await getTotalMealProteinGrams(beyondDayId));
}

/**
 * Outcome rating placement (Context & Safety Decisions, 2026-08-19,
 * locked): "the next time TODAY is opened after a recommendation was
 * recorded, it can optionally show 'Last time: {recommendation} — how'd
 * that go?'" — tied to the recommendation lifecycle, appearing alongside
 * a genuinely newer recommendation, not the one currently on screen.
 * Only a RECORDED (accepted/no-action) recommendation is ratable, and
 * only once, per recommendation.
 */
/**
 * Drop 02a: the schedule pattern's I/O boundary. Reads the single stored
 * row, validates it, and falls back to DEFAULT_SCHEDULE_PATTERN if none
 * exists yet (a fresh v4 install is seeded by the Dexie migration, so this
 * only matters for in-memory/test databases opened without going through
 * that upgrade) or if the stored row is malformed (e.g. a hand-edited or
 * corrupted imported backup) — "unknown is better than false precision"
 * beats surfacing a broken schedule or throwing. Never writes.
 */
export async function getSchedulePattern(): Promise<SchedulePattern> {
  const raw = await db.schedulePatterns.get("current");
  if (!raw) return DEFAULT_SCHEDULE_PATTERN;
  return parseSchedulePattern(raw) ?? DEFAULT_SCHEDULE_PATTERN;
}

/**
 * Thin wrapper so the UI has one query entry point rather than importing
 * the engine function directly, matching every other derived-state query
 * in this file. Defaults to real "now" in production; tests inject a
 * fixed Date. Purely a read — never touches BeyondDay.workContext.
 *
 * Drop 02a: loads the stored SchedulePattern first (persistence retrieves
 * configuration), then calls the pure deriver (engine interprets it).
 * deriveScheduledContext itself does no I/O and stays fully testable in
 * isolation with an explicit pattern argument.
 */
export async function getScheduledContext(now: Date = new Date()): Promise<ScheduledContext> {
  const pattern = await getSchedulePattern();
  return deriveScheduledContext(now, pattern);
}

export interface MinimumDayStatus {
  enabled: boolean;
  hydrate: boolean;
  protein: boolean;
  meds: boolean;
  hygiene: boolean;
  move: boolean;
  recoverConnect: boolean;
  allSatisfied: boolean;
}

// Exported so the UI can render a truthful progress-toward-target
// instrument (FIELD-PROTOTYPE-001) against the one real threshold this
// module already computes against, rather than duplicating the literal
// value as a second, independent source of truth.
export const MINIMUM_DAY_HYDRATE_OZ = 40;
const MINIMUM_DAY_PROTEIN_G = 25;
const MINIMUM_DAY_MOVE_MINUTES = 5;
const MINIMUM_DAY_RECOVER_CONNECT_MINUTES = 10;

/**
 * MINIMUM DAY (Decision Register, RESET/CAPACITY — locked six-item
 * baseline, reconfirmed by the 2026-08-19 authority reconciliation which
 * explicitly rejected the simplified "any check-in + any BODY log"
 * proposal). HYDRATE/PROTEIN derive automatically from existing BODY
 * logs; MOVE/RECOVER_CONNECT derive automatically from a RECOVERY
 * session's actual duration where it proves the condition, with manual
 * completion as the documented fallback; MEDS/HYGIENE are always manual
 * (generic completion, no details stored — there's no event that could
 * "prove" them automatically without collecting private detail).
 */
export async function getMinimumDayStatus(beyondDayId: string): Promise<MinimumDayStatus> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const enabled = events.some((e) => e.type === "MINIMUM_DAY_ENABLED");

  const hydrateTotal = await getEffectiveHydrationTotal(beyondDayId);
  // NUTRITION-001 (Meal Memory): effective meal protein counts toward this
  // same requirement alongside protein-only logs — one combined total,
  // never two competing ones. getTotalProteinGrams itself is unchanged
  // (it still means exactly "protein-only BODY logs," used as such by
  // BODY's own PROTEIN station) — only this call site's combined total
  // changes.
  const proteinTotal = await getDayProteinTotalG(beyondDayId);

  const meds = events.some((e) => e.type === "MEDS_COMPLETED");
  const hygiene = events.some((e) => e.type === "HYGIENE_COMPLETED");

  const recoveryDurations = events
    .filter(
      (e) =>
        (e.type === "WORKOUT_COMPLETED" || e.type === "WORKOUT_ABANDONED") &&
        (e.payload as { sessionType?: string }).sessionType === "RECOVERY",
    )
    .map((e) => (e.payload as { durationMinutes?: number }).durationMinutes)
    .filter((d): d is number => d !== undefined);

  const move =
    recoveryDurations.some((d) => d >= MINIMUM_DAY_MOVE_MINUTES) ||
    events.some((e) => e.type === "MOVE_COMPLETED");
  const recoverConnect =
    recoveryDurations.some((d) => d >= MINIMUM_DAY_RECOVER_CONNECT_MINUTES) ||
    events.some((e) => e.type === "RECOVER_CONNECT_COMPLETED");

  const hydrate = hydrateTotal >= MINIMUM_DAY_HYDRATE_OZ;
  const protein = proteinTotal >= MINIMUM_DAY_PROTEIN_G;

  return {
    enabled,
    hydrate,
    protein,
    meds,
    hygiene,
    move,
    recoverConnect,
    allSatisfied: hydrate && protein && meds && hygiene && move && recoverConnect,
  };
}

/**
 * Most recent recorded-but-unrated Recommendation provably earlier than
 * the Recommendation currently on TODAY. Searches across BeyondDays; a
 * rating still belongs to the candidate's original day. Strict `< 0`
 * deliberately excludes an indistinguishable issuedAt/seq tie because
 * that row cannot truthfully be called prior.
 */
export async function getPendingOutcomeRating(current: Recommendation): Promise<Recommendation | undefined> {
  const candidates = (await db.recommendations.toArray())
    .filter(
      (candidate) =>
        candidate.id !== current.id &&
        byTimeThenSeq(candidate.issuedAt, candidate.seq, current.issuedAt, current.seq) < 0 &&
        !isOutcomeDismissed(candidate.id),
    )
    .sort((a, b) => {
      const byRecency = byTimeThenSeq(b.issuedAt, b.seq, a.issuedAt, a.seq);
      return byRecency !== 0 ? byRecency : a.id.localeCompare(b.id);
    });

  const rated = new Set(
    (await db.outcomes.toArray())
      .filter((outcome) => outcome.rating !== undefined && outcome.recommendationId !== undefined)
      .map((outcome) => outcome.recommendationId!),
  );

  for (const candidate of candidates) {
    if (rated.has(candidate.id)) continue;
    if (await wasRecommendationRecorded(candidate.beyondDayId, candidate.id)) return candidate;
  }
  return undefined;
}

export interface OpenResetInfo {
  eventId: string;
  intensity: 1 | 2 | 3 | 4 | 5;
  startedAt: string;
}

export interface OpenShiftDownInfo {
  eventId: string;
  durationMinutes: number;
  startedAt: string;
}

/**
 * Interrupted-session reconstruction (P0): RESET/SHIFT DOWN's in-progress
 * state previously lived only in React component state, so a reload while
 * one was open would lose track of it entirely — the panel would forget
 * it was ever started, letting a fresh START create a second, orphaned
 * RESET_STARTED with no matching completion. Finds a RESET_STARTED (or
 * SHIFT_DOWN_STARTED) with no matching terminal event (matched by
 * causationId) and returns the original chosen value so the UI can
 * restore the exact in-progress state, not just "something is open."
 * If more than one is somehow open, the most recent wins.
 *
 * Phase 4 (guided RESET/SHIFT DOWN): *_CANCELLED is now a second terminal
 * event alongside *_COMPLETED — cancelling closes out an open RESET/SHIFT
 * DOWN exactly like completing it does, it just means something different
 * historically (see cancelReset/cancelShiftDown). startedAt (the original
 * STARTED event's occurredAt) is exposed so the in-progress UI can show
 * when it began, not just that something is open.
 */
export async function getOpenReset(beyondDayId: string): Promise<OpenResetInfo | undefined> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const terminalTargets = new Set(
    events
      .filter((e) => e.type === "RESET_COMPLETED" || e.type === "RESET_CANCELLED")
      .map((e) => e.causationId),
  );
  const open = events
    .filter((e) => e.type === "RESET_STARTED" && !terminalTargets.has(e.id))
    .sort((a, b) => byTimeThenSeq(a.occurredAt, a.seq, b.occurredAt, b.seq))
    .at(-1);
  if (!open) return undefined;
  return {
    eventId: open.id,
    intensity: (open.payload as { intensity: 1 | 2 | 3 | 4 | 5 }).intensity,
    startedAt: open.occurredAt,
  };
}

export async function getOpenShiftDown(beyondDayId: string): Promise<OpenShiftDownInfo | undefined> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const terminalTargets = new Set(
    events
      .filter((e) => e.type === "SHIFT_DOWN_COMPLETED" || e.type === "SHIFT_DOWN_CANCELLED")
      .map((e) => e.causationId),
  );
  const open = events
    .filter((e) => e.type === "SHIFT_DOWN_STARTED" && !terminalTargets.has(e.id))
    .sort((a, b) => byTimeThenSeq(a.occurredAt, a.seq, b.occurredAt, b.seq))
    .at(-1);
  if (!open) return undefined;
  return {
    eventId: open.id,
    durationMinutes: (open.payload as { durationMinutes: number }).durationMinutes,
    startedAt: open.occurredAt,
  };
}

/** Soak fix (2026-10-04): when this day's latest SHIFT DOWN completed, if one did. */
export async function getLastShiftDownCompletedAt(beyondDayId: string): Promise<string | undefined> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  return events
    .filter((e) => e.type === "SHIFT_DOWN_COMPLETED")
    .sort((a, b) => byTimeThenSeq(a.occurredAt, a.seq, b.occurredAt, b.seq))
    .at(-1)?.occurredAt;
}

export interface WorkPeriodEndedInfo {
  eventId: string;
  /** When it happened: SHIFT-CORRECT-001's latest explicit retime, else when it was marked. */
  occurredAt: string;
  /** SHIFT-CORRECT-001: when it was first recorded as happening, and whether it was corrected since. */
  originalAt?: string;
  retimed?: boolean;
  /** GRAYSON-SHIFT-TIMELINE-001: recorded by his schedule, not tapped. */
  bySchedule?: true;
}

/**
 * DROP 0 (standing schedule, owner ruling 2026-10-03): what a BeyondDay
 * starting at `dayStartedAt` should start with. Gathers the two facts
 * engine/scheduledContext.ts's deriveStandingWorkContext needs — the stored
 * schedule, and whether an earlier BeyondDay in the same 16:30 lived-day
 * window carries a MANUAL work-context declaration — and lets it decide.
 * Read-only; application/commands.ts's startDay is the only writer.
 */
export async function getStandingWorkContext(dayStartedAt: Date): Promise<StandingWorkContext> {
  const pattern = await getSchedulePattern();
  // SCHEDULE-EXCEPTIONS-001: a confirmed exception for the lived day this day starts in (by its 16:30 start date).
  const livedDate = formatLocalDate(mostRecentBoundaryAtOrBefore(dayStartedAt));
  const confirmedException = (await db.scheduleExceptions.where("date").equals(livedDate).filter((e) => e.status === "ACTIVE").first())?.kind;
  if (!isOperatorSavedSchedule(pattern) && !confirmedException) {
    return deriveStandingWorkContext({ dayStartedAt, pattern, manualCorrectionEarlierThisLivedDay: false });
  }
  // Manual work-context declarations are rare, so start from those (indexed
  // by type) and keep the ones on a day that began earlier in this window.
  const windowStartIso = mostRecentBoundaryAtOrBefore(dayStartedAt).toISOString();
  const dayStartedAtIso = dayStartedAt.toISOString();
  const manualDayIds = new Set(
    (await db.events.where("type").equals("WORK_CONTEXT_SET").toArray())
      .filter((e) => (e.payload as WorkContextSetPayload).source === "MANUAL")
      .flatMap((e) => (e.beyondDayId ? [e.beyondDayId] : [])),
  );
  let manualCorrectionEarlierThisLivedDay = false;
  if (manualDayIds.size > 0) {
    const days = await db.beyondDays.bulkGet([...manualDayIds]);
    manualCorrectionEarlierThisLivedDay = days.some(
      (d) => d !== undefined && d.startedAt >= windowStartIso && d.startedAt < dayStartedAtIso,
    );
  }
  return deriveStandingWorkContext({ dayStartedAt, pattern, manualCorrectionEarlierThisLivedDay, confirmedException });
}

/**
 * DROP 0: where the day's current work context came from — the source on
 * its latest WORK_CONTEXT_SET event, or undefined when it was never set.
 * TODAY uses this to say "per schedule" only while the schedule's value
 * still stands.
 */
export async function getWorkContextSource(beyondDayId: string): Promise<WorkContextSource | undefined> {
  const events = await db.events
    .where("beyondDayId")
    .equals(beyondDayId)
    .filter((e) => e.type === "WORK_CONTEXT_SET")
    .toArray();
  if (events.length === 0) return undefined;
  // Write order decides "latest": seq when both events carry it (every
  // event written by this build does), occurredAt for older imported rows.
  events.sort((a, b) =>
    a.seq !== undefined && b.seq !== undefined
      ? a.seq - b.seq
      : a.occurredAt === b.occurredAt
        ? 0
        : a.occurredAt < b.occurredAt
          ? -1
          : 1,
  );
  return (events[events.length - 1]!.payload as WorkContextSetPayload).source;
}

/**
 * Drop 02b (Explicit Work Transition): the day's one effective
 * WORK_PERIOD_ENDED fact, if any — application/commands.ts's
 * markWorkEnded and shiftBySchedule.ts are its writers, both idempotent, so there is
 * at most one of these per BeyondDay. Returns it regardless of whether a
 * later SHIFT_DOWN_COMPLETED has since cleared the post-shift requirement
 * (see hasUnresolvedPostShift below for that check) — this query answers
 * "did work ever end today," not "is it still unresolved."
 */
/** SHIFT-CHANGE-001: the day's one WORK_PERIOD_STARTED fact, if any. markWorkStarted or, untapped, shiftBySchedule.ts writes it. */
export async function getWorkPeriodStarted(beyondDayId: string): Promise<WorkPeriodEndedInfo | undefined> {
  return (await getWorkMarks(beyondDayId)).started;
}

/** SHIFT-CORRECT-001: the effective mark, after any explicit retime or void (engine/workMarks.ts). */
export async function getWorkPeriodEnded(beyondDayId: string): Promise<WorkPeriodEndedInfo | undefined> {
  return (await getWorkMarks(beyondDayId)).ended;
}

/** SHIFT-CORRECT-001: both effective work marks of a lived day, read once. */
export async function getWorkMarks(beyondDayId: string): Promise<{ started?: WorkPeriodEndedInfo; ended?: WorkPeriodEndedInfo }> {
  const marks = effectiveWorkMarks(await db.events.where("beyondDayId").equals(beyondDayId).toArray());
  const info = (m: EffectiveWorkMark | undefined): WorkPeriodEndedInfo | undefined => (m ? { eventId: m.eventId, occurredAt: m.occurredAt, originalAt: m.originalAt, retimed: m.retimed, ...(m.bySchedule ? { bySchedule: true as const } : {}) } : undefined);
  const started = info(marks.started), ended = info(marks.ended);
  return { ...(started ? { started } : {}), ...(ended ? { ended } : {}) };
}

/**
 * Drop 02b: true exactly when this BeyondDay has a WORK_PERIOD_ENDED fact
 * that no SHIFT_DOWN_COMPLETED has happened after (Decision Register:
 * "SHIFT_DOWN_COMPLETED clears the post-shift requirement"). A
 * SHIFT_DOWN_COMPLETED that happened BEFORE the work-ended fact (an
 * earlier, unrelated shift-down) does not clear a later requirement. Feeds
 * engine/evaluate.ts's EvaluateInput.hasUnresolvedPostShift — the Engine
 * itself stays pure and never touches Dexie.
 */
export async function hasUnresolvedPostShift(beyondDayId: string): Promise<boolean> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  // SHIFT-CORRECT-001: the effective end (a reopened shift has none; a retimed end counts from its corrected time).
  const ended = effectiveWorkMarks(events).ended;
  if (!ended) return false;
  // Harvest Checkpoint 7 (CI-discovered, unrelated to this sprint's own
  // changes — application/queries.ts's own hasUnresolvedPostShift is
  // untouched by anything else this session built): a raw string `>`
  // comparison of occurredAt treats a genuine same-millisecond tie as
  // "not after," so a SHIFT_DOWN_COMPLETED that lands in the exact same
  // millisecond as the WORK_PERIOD_ENDED fact it's meant to clear was
  // incorrectly still counted as unresolved. Same class of flakiness
  // this file already fixed for every other "most recent" query via the
  // seq tie-break (byTimeThenSeq, above) — this is the one query in
  // this file that hadn't been routed through it yet.
  const clearedAfter = events.some(
    (e) => e.type === "SHIFT_DOWN_COMPLETED" && byTimeThenSeq(e.occurredAt, e.seq, ended.occurredAt, ended.seq) > 0,
  );
  return !clearedAfter;
}

/**
 * PLANNED-WORK-001: the operator's own most recent explicit declaration
 * for the day, exactly as they last set it — `undefined` when they've
 * never been asked/answered (a real, distinct state per NO_FAKE_PRECISION,
 * never defaulted to `false`). Read-only truth for the TODAY toggle
 * (PlannedWorkCard) to render "never answered" differently from an
 * explicit "no" — hasActivePlannedWork below additionally factors in
 * same-day resolution, which this function deliberately does not, since
 * the UI's own question is "what did I last say," not "is it still
 * outstanding."
 */
export async function getPlannedWorkDeclaration(beyondDayId: string): Promise<boolean | undefined> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const declarations = events
    .filter((e) => e.type === "PLANNED_WORK_SET")
    .sort((a, b) => byTimeThenSeq(b.occurredAt, b.seq, a.occurredAt, a.seq));
  const latest = declarations[0];
  return latest ? (latest.payload as { planned?: boolean }).planned : undefined;
}

/**
 * PLANNED-WORK-001 (direct owner ruling, 2026-09-20): the sole source of
 * engine/evaluate.ts's `hasPlannedWork` input — see
 * PlannedWorkSetPayload's doc comment (domain/common/types.ts) for the
 * full "explicit, never inferred" doctrine. True exactly when
 * getPlannedWorkDeclaration says `true` AND no WORKOUT_COMPLETED/
 * WORKOUT_ABANDONED event (any session type — a fulfilled or
 * deliberately-stopped session both legitimately resolve the declaration,
 * matching REDUCE_BEFORE_SKIP/BEYOND_MAY_DO_LESS) has happened later than
 * the declaration itself. Deliberately not scoped to
 * engine/trainSuggestion.ts's rotation-advancement rule (STANDARD-
 * COMPLETED/REDUCED-COMPLETED-or-PARTIAL only) — that rule answers "does
 * this session change what TRAIN suggests next," a different question
 * from "did the operator's declared plan for today get addressed."
 */
export async function hasActivePlannedWork(beyondDayId: string): Promise<boolean> {
  const events = await db.events.where("beyondDayId").equals(beyondDayId).toArray();
  const declarations = events
    .filter((e) => e.type === "PLANNED_WORK_SET")
    .sort((a, b) => byTimeThenSeq(b.occurredAt, b.seq, a.occurredAt, a.seq));
  const latest = declarations[0];
  if (!latest) return false;
  if (!(latest.payload as { planned?: boolean }).planned) return false;

  // GRAYSON-REMOVED-COUNTS-001 (L9d): a removed workout's ending no longer resolves the declaration; a moved one resolves
  // it on its new day. A moved ending has no seq: at the declaration's exact instant it counts as resolving.
  const counted = await getWorkoutEventsAsCounted(beyondDayId, events);
  const resolvedAfter = counted.some(
    (e) =>
      (e.type === "WORKOUT_COMPLETED" || e.type === "WORKOUT_ABANDONED") &&
      (isMovedWorkoutEvent(e)
        ? e.occurredAt.localeCompare(latest.occurredAt) >= 0
        : byTimeThenSeq(e.occurredAt, e.seq, latest.occurredAt, latest.seq) > 0),
  );
  return !resolvedAfter;
}

/**
 * Overdrive Phase 10: everything currently open in the inbox, oldest
 * first — reading order matches capture order, not urgency ("inbox age
 * is not urgency" is about not auto-promoting old items, not about how
 * they're listed).
 */
export async function getOpenCaptureItems(): Promise<CaptureItem[]> {
  const items = await db.captureItems.where("status").equals("OPEN").toArray();
  return items.sort((a, b) => byTimeThenSeq(a.capturedAt, a.seq, b.capturedAt, b.seq));
}

/** Every capture regardless of status, oldest first — the full history view. */
export async function getAllCaptureItems(): Promise<CaptureItem[]> {
  const items = await db.captureItems.toArray();
  return items.sort((a, b) => byTimeThenSeq(a.capturedAt, a.seq, b.capturedAt, b.seq));
}

/**
 * SLEEP DRAFT (2026-10-03): the evidence engine/sleepDraft.ts reasons from —
 * read-only. The anchor is the latest SHIFT_DOWN_COMPLETED or
 * WORK_PERIOD_ENDED on this day; the last operator action is the latest
 * thing the operator did on this day before `openedAt` (anything after it is
 * this visit, and doesn't count against the draft).
 *
 * SLEEP-001 (owner, 2026-10-29 "go sleep"): the owner rarely taps WORK ENDED (8 times in his real
 * history), so the draft almost never showed. Without either event, a day not recorded as OFF
 * falls back to its scheduled shift end, once that has passed.
 */
export async function getSleepDraftEvidence(
  beyondDayId: string,
  openedAt: Date,
): Promise<{ anchorAt: string | null; anchorKind: "SHIFT_DOWN" | "WORK_ENDED" | "SHIFT_END" | null; lastOperatorActionAt: string | null }> {
  const openedIso = openedAt.toISOString();
  const events = (await db.events.where("beyondDayId").equals(beyondDayId).toArray()).filter(
    (e) => e.occurredAt <= openedIso,
  );
  let anchor: { occurredAt: string; type: "SHIFT_DOWN_COMPLETED" | "WORK_PERIOD_ENDED" } | undefined;
  let lastOperatorActionAt: string | null = null;
  // SHIFT-CORRECT-001: the work end counts at its effective (corrected) time, and not at all once reopened.
  const ended = effectiveWorkMarks(events).ended;
  if (ended && ended.occurredAt <= openedIso) anchor = { occurredAt: ended.occurredAt, type: "WORK_PERIOD_ENDED" };
  for (const e of events) {
    if (e.type === "SHIFT_DOWN_COMPLETED" && (!anchor || e.occurredAt >= anchor.occurredAt)) {
      anchor = { occurredAt: e.occurredAt, type: "SHIFT_DOWN_COMPLETED" };
    }
    // INSIDE-001: an Inside answer never moves anything else, the sleep draft's timing included. GRAYSON-CAFFEINE-LOG-001:
    // nor does a caffeine log (log only: the sleep plan never reads it).
    if (e.source === "USER" && !e.type.startsWith("INSIDE_") && !e.type.startsWith("TOOL_") && !e.type.startsWith("CAFFEINE_") && (lastOperatorActionAt === null || e.occurredAt > lastOperatorActionAt)) {
      lastOperatorActionAt = e.occurredAt;
    }
  }
  if (anchor) {
    return { anchorAt: anchor.occurredAt, anchorKind: anchor.type === "SHIFT_DOWN_COMPLETED" ? "SHIFT_DOWN" : "WORK_ENDED", lastOperatorActionAt };
  }
  const day = await db.beyondDays.get(beyondDayId);
  const shift = day && day.workContext !== "OFF" ? livedDayShiftWindow(new Date(day.startedAt), await getSchedulePattern()) : null;
  if (shift && shift.end.getTime() <= openedAt.getTime()) {
    return { anchorAt: shift.end.toISOString(), anchorKind: "SHIFT_END", lastOperatorActionAt };
  }
  return { anchorAt: null, anchorKind: null, lastOperatorActionAt };
}
