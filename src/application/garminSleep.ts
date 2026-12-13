import { db } from "../persistence/db";
import { activeVoids } from "../domain/logVoids";
import { logEvent, newId } from "./commands";
import { assignGarminSleep, sleepMarks, type GarminSleepMark, type GarminSleepSource, type ShiftWindow } from "../domain/health/sleepImport";
import { parseGarminSleepOverridePayload } from "../persistence/garminSleepOverrideValidation";
import { livedDayShiftWindow } from "../engine/scheduledContext";
import { getSchedulePattern } from "./queries";
import type { BeyondDay } from "../domain/common/types";
import type { DomainEvent, SleepLoggedPayload } from "../domain/common/types";

/** Tables applyGarminSleep reads or writes, beyond the sequence tables writeAtomically always adds. */
export const GARMIN_SLEEP_TABLES = ["beyondDays", "externalSleepRecords", "externalSleepRevisions", "schedulePatterns"] as const;

/**
 * SLEEP-FILING-001: the shifts BEYOND knows you actually worked — lived days recorded as WORK, with
 * the scheduled shift that day owns. Days off and days without a recorded work context have none.
 */
export async function getWorkedShiftWindows(days: readonly BeyondDay[]): Promise<ShiftWindow[]> {
  const pattern = await getSchedulePattern();
  return days.flatMap((day) => {
    if (day.workContext !== "WORK") return [];
    const window = livedDayShiftWindow(new Date(day.startedAt), pattern);
    return window ? [{ dayId: day.id, start: window.start.getTime(), end: window.end.getTime() }] : [];
  });
}

/**
 * GRAYSON-SLEEP-WRONG-001: his standing mark on each Garmin night, by record key. Reads db.events, so a caller inside
 * a transaction must hold it.
 */
export async function readSleepMarks(): Promise<Map<string, GarminSleepMark>> {
  const events = (await db.events.where("type").equals("GARMIN_SLEEP_OVERRIDE_SET").toArray())
    .filter((e) => e.source === "USER")
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.recordedAt.localeCompare(b.recordedAt));
  return sleepMarks(events.flatMap((e) => { const payload = parseGarminSleepOverridePayload(e.payload); return payload ? [{ eventId: e.id, payload }] : []; }));
}

type Kind = SleepLoggedPayload["kind"];
const garminSource = (e: DomainEvent) => (e.payload as SleepLoggedPayload).source;
/**
 * The effective minutes of a sleep entry and whether the owner (not Garmin) corrected it. `ownerCounts` says which USER
 * corrections count: GRAYSON-SLEEP-WRONG-001's own-times correction counts only while that night keeps his times.
 */
function chainOf(events: DomainEvent[], root: DomainEvent, ownerCounts: (c: DomainEvent) => boolean = () => true): { minutes: number; headId: string; ownerCorrected: boolean } {
  const corrections = events.filter((e) => e.type === "SLEEP_LOG_CORRECTED" && (e.payload as { originalEventId: string }).originalEventId === root.id)
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const head = corrections.at(-1);
  return {
    minutes: head ? (head.payload as { durationMinutes: number }).durationMinutes : (root.payload as SleepLoggedPayload).durationMinutes,
    headId: head?.id ?? root.id,
    ownerCorrected: corrections.some((c) => c.source === "USER" && ownerCounts(c)),
  };
}
async function voidAsSystem(dayId: string, rootId: string, causationId?: string) {
  const commandId = newId();
  await logEvent(dayId, "SLEEP_LOG_VOIDED", { commandId, loggedEventId: rootId }, "SYSTEM", commandId, causationId ?? rootId);
}

/**
 * GARMIN-003 (owner ruling 2026-10-22, approach A): Garmin fills in the owner's sleep. Run inside the
 * confirmed import's transaction; safe to repeat. For each Garmin sleep that belongs to a lived day:
 * - no entry yet and no owner entry of that kind on the day → log it (source SYSTEM, payload source
 *   GARMIN, occurred at wake time);
 * - Garmin entry still active and never corrected by the owner → follow a newer Garmin value with a
 *   correction, or move it between main sleep and nap;
 * - an entry the owner deleted, replaced or corrected is never re-added or overwritten;
 * - an untouched entry whose sleep moved to another day, or fell below the minimum, is withdrawn.
 */
export async function applyGarminSleep(): Promise<{ logged: number; corrected: number; removed: number }> {
  const [days, pointers] = await Promise.all([db.beyondDays.toArray(), db.externalSleepRecords.toArray()]);
  const revisions = await db.externalSleepRevisions.bulkGet(pointers.map((p) => p.revisionId));
  const result = { logged: 0, corrected: 0, removed: 0 };

  // GRAYSON-SLEEP-WRONG-001: his marks. A night he set aside is never filed; a night with his times gets his minutes.
  const marks = await readSleepMarks();
  const markEvents = (await db.events.where("type").equals("GARMIN_SLEEP_OVERRIDE_SET").toArray()).filter((e) => e.source === "USER")
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const markKey = new Map(markEvents.flatMap((e) => { const p = parseGarminSleepOverridePayload(e.payload); return p ? [[e.id, p.recordKey] as const] : []; }));
  const latestMark = new Map([...markKey].map(([id, key]) => [key, id] as const));
  const modeOf = (key: string) => marks.get(key)?.mode ?? "GARMIN";
  const markCaused = (e: DomainEvent) => e.causationId !== undefined && markKey.has(e.causationId);
  /** Which mark-caused change belongs to which night. */
  const markKeyOf = (e: DomainEvent) => (e.causationId !== undefined ? markKey.get(e.causationId) : undefined);

  const readSleepEvents = () => db.events.where("type").anyOf(["SLEEP_LOGGED", "SLEEP_LOG_CORRECTED", "SLEEP_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray();
  // Put back an entry a set-aside withdrew once that night is no longer set aside, as a put-back, not his removal.
  for (const v of activeVoids(await readSleepEvents())) {
    const key = v.type === "SLEEP_LOG_VOIDED" && v.source === "SYSTEM" ? markKeyOf(v) : undefined;
    if (!key || modeOf(key) === "SET_ASIDE" || !v.beyondDayId) continue;
    const root = await db.events.get((v.payload as { loggedEventId: string }).loggedEventId);
    if (!root || !garminSource(root)) continue;
    const commandId = newId();
    await logEvent(v.beyondDayId, "LOG_VOID_UNDONE", { commandId, voidEventId: v.id, voidedType: "SLEEP_LOG_VOIDED" }, "SYSTEM", commandId, latestMark.get(key));
  }

  const setAside = (key: string) => modeOf(key) === "SET_ASIDE";
  const records = revisions.flatMap((r) => (r && !setAside(r.recordKey) ? [{ recordKey: r.recordKey, sourceVersion: r.sourceVersion, evidence: r.evidence, associatedDayId: r.associatedDayId }] : []));
  const assignments = assignGarminSleep(days, records, await getWorkedShiftWindows(days));
  const assignedDay = new Map(assignments.map((a) => [a.recordKey, a.dayId]));
  // Every sleep log, correction and void, across days: a Garmin sleep can move between days.
  const events = await readSleepEvents();
  // GRAYSON-FIX-UNDO-001: a removal that was put back no longer counts, so a put-back entry reads as never removed.
  const voids = activeVoids(events).filter((e) => e.type === "SLEEP_LOG_VOIDED");
  const voided = new Set(voids.map((e) => (e.payload as { loggedEventId: string }).loggedEventId));
  const garminLogs = events.filter((e) => e.type === "SLEEP_LOGGED" && garminSource(e));
  const keyOf = (e: DomainEvent) => garminSource(e)!.recordKey;
  // The owner deleted it (a USER void) or replaced it with their own entry (a SYSTEM void caused by
  // that entry): never filled in again.
  const ownerSettled = new Set(garminLogs.filter((e) => voids.some((v) => (v.payload as { loggedEventId: string }).loggedEventId === e.id
    && (v.source === "USER" || v.causationId !== e.id))).map(keyOf));
  // His own correction always counts; the one his times wrote counts only while the night keeps his times.
  const counts = (key: string) => (c: DomainEvent) => !markCaused(c) || modeOf(key) === "OWN_TIMES";
  const realOwner = (root: DomainEvent) => chainOf(events, root, (c) => !markCaused(c)).ownerCorrected;
  const withdraw = async (e: DomainEvent, causationId: string | undefined) => {
    await voidAsSystem(e.beyondDayId!, e.id, causationId);
    voided.add(e.id);
    result.removed++;
  };

  // A night he set aside: its untouched entry is withdrawn (caused by his mark) and never filled again while it stands.
  for (const e of garminLogs) {
    const key = keyOf(e);
    if (setAside(key) && e.beyondDayId && !voided.has(e.id) && !realOwner(e)) await withdraw(e, marks.get(key)!.eventId);
  }
  // The entry his times logged goes when the night no longer keeps his times, unless he corrected it himself.
  const markLogs = events.filter((e) => e.type === "SLEEP_LOGGED" && !garminSource(e) && markCaused(e));
  for (const e of markLogs) {
    const key = markKeyOf(e)!;
    if (modeOf(key) !== "OWN_TIMES" && e.beyondDayId && !voided.has(e.id) && !realOwner(e)) await withdraw(e, latestMark.get(key));
  }

  // A newer Garmin version can move a sleep to another day or below the minimum: withdraw the
  // untouched entry it left behind, so one sleep never counts on two days.
  for (const e of garminLogs) {
    if (!e.beyondDayId || voided.has(e.id) || setAside(keyOf(e)) || assignedDay.get(keyOf(e)) === e.beyondDayId || chainOf(events, e, counts(keyOf(e))).ownerCorrected) continue;
    await voidAsSystem(e.beyondDayId, e.id);
    voided.add(e.id);
    result.removed++;
  }

  for (const dayId of new Set(assignments.map((a) => a.dayId))) {
    const logs = garminLogs.filter((e) => e.beyondDayId === dayId);
    const ownerKinds = new Set(events.filter((e) => e.beyondDayId === dayId && e.type === "SLEEP_LOGGED" && !voided.has(e.id) && !garminSource(e))
      .map((e) => (e.payload as SleepLoggedPayload).kind ?? "PRIMARY"));
    for (const a of assignments.filter((x) => x.dayId === dayId)) {
      if (ownerSettled.has(a.recordKey)) continue;
      const active = logs.find((e) => keyOf(e) === a.recordKey && !voided.has(e.id));
      const own = marks.get(a.recordKey)?.mode === "OWN_TIMES" ? marks.get(a.recordKey) : undefined;
      if (own?.own) {
        // His times: the filled entry (or the one his times logged) takes his minutes as his correction; with no entry
        // at all, his minutes are logged as his own. An entry he corrected or removed himself is left as it is.
        const ownLog = markLogs.find((e) => markKeyOf(e) === a.recordKey && !voided.has(e.id));
        const entry = active ?? ownLog;
        if (entry) {
          const chain = chainOf(events, entry);
          if (!realOwner(entry) && chain.minutes !== own.own.asleepMinutes) {
            const commandId = newId();
            await logEvent(entry.beyondDayId!, "SLEEP_LOG_CORRECTED",
              { commandId, originalEventId: entry.id, supersedesEventId: chain.headId, durationMinutes: own.own.asleepMinutes }, "USER", commandId, own.eventId);
            result.corrected++;
          }
        } else if (!garminLogs.some((e) => keyOf(e) === a.recordKey) && !ownerKinds.has(a.kind)) {
          const commandId = newId();
          const payload: SleepLoggedPayload = { commandId, durationMinutes: own.own.asleepMinutes, kind: a.kind };
          await logEvent(dayId, "SLEEP_LOGGED", payload, "USER", commandId, own.eventId, own.own.endTime);
          result.logged++;
        }
        continue;
      }
      const source: GarminSleepSource = { kind: "GARMIN", recordKey: a.recordKey, sourceVersion: a.sourceVersion };
      const log = async (kind: Kind, causationId?: string) => {
        const commandId = newId();
        const payload: SleepLoggedPayload = { commandId, durationMinutes: a.minutes, kind, source };
        await logEvent(dayId, "SLEEP_LOGGED", payload, "SYSTEM", commandId, causationId, a.endTime);
        result.logged++;
      };
      if (!active) {
        if (!ownerKinds.has(a.kind)) await log(a.kind);
        continue;
      }
      const chain = chainOf(events, active, counts(a.recordKey));
      if (chain.ownerCorrected) continue;
      const activeKind = (active.payload as SleepLoggedPayload).kind ?? "PRIMARY";
      if (activeKind !== a.kind) {
        await voidAsSystem(dayId, active.id);
        if (!ownerKinds.has(a.kind)) await log(a.kind, active.id);
        continue;
      }
      if (chain.minutes !== a.minutes) {
        const commandId = newId();
        await logEvent(dayId, "SLEEP_LOG_CORRECTED",
          { commandId, originalEventId: active.id, supersedesEventId: chain.headId, durationMinutes: a.minutes, source }, "SYSTEM", commandId, chain.headId);
        result.corrected++;
      }
    }
  }
  return result;
}
