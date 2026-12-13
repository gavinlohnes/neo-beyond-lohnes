import { db } from "../persistence/db";
import { activeVoidedIds } from "../domain/logVoids";
import { compareSleepInstants } from "../domain/health/sleepImport";
import { classifyGarminSleep, effectiveSleeps, type ExternalSleepRevision, type GarminSleepMark, type GarminSleepUnfiled } from "../domain/health/sleepImport";
import { getWorkedShiftWindows, readSleepMarks } from "./garminSleep";

export { readSleepMarks };

async function readRecordedSleep(): Promise<ExternalSleepRevision[]> {
  const pointers = await db.externalSleepRecords.orderBy("startTime").reverse().toArray();
  const revisions = await db.externalSleepRevisions.bulkGet(pointers.map((p) => p.revisionId));
  if (revisions.some((r) => !r)) throw new Error("Imported sleep history could not be read.");
  return revisions as ExternalSleepRevision[];
}

/**
 * Every Garmin night as he has left it, newest first: a night he set aside is left out, and a night he gave his own
 * times carries them (`ownerTimes: true`, no stages). Every reader of Garmin nights goes through here.
 */
export async function getImportedSleep(): Promise<ExternalSleepRevision[]> {
  return db.transaction("r", [db.externalSleepRecords, db.externalSleepRevisions, db.events], async () => {
    const [revisions, marks] = await Promise.all([readRecordedSleep(), readSleepMarks()]);
    return effectiveSleeps(revisions, marks);
  });
}

/** Garmin's nights exactly as recorded, for the GARMIN SLEEP evidence view and the importer. */
export async function getImportedSleepAsRecorded(): Promise<ExternalSleepRevision[]> {
  return db.transaction("r", [db.externalSleepRecords, db.externalSleepRevisions], readRecordedSleep);
}

/** A Garmin night with his mark on it, and whether Garmin sent a newer version after he marked it. */
export interface GarminNight {
  revision: ExternalSleepRevision;
  mark: GarminSleepMark | null;
  changedSinceMark: boolean;
}

export async function getGarminNights(): Promise<GarminNight[]> {
  return db.transaction("r", [db.externalSleepRecords, db.externalSleepRevisions, db.events], async () => {
    const [revisions, marks] = await Promise.all([readRecordedSleep(), readSleepMarks()]);
    return revisions.map((revision) => {
      const mark = marks.get(revision.recordKey) ?? null;
      return { revision, mark, changedSinceMark: mark !== null && compareSleepInstants(revision.sourceVersion, mark.sourceVersion) > 0 };
    });
  });
}
export async function getSleepRevisionHistory(recordKey: string): Promise<ExternalSleepRevision[]> {
  return (await db.externalSleepRevisions.where("recordKey").equals(recordKey).toArray())
    .sort((a, b) => compareSleepInstants(b.sourceVersion, a.sourceVersion));
}
/** Only existing days are offered. Importing never creates a lived day. */
export async function getSleepImportDays() {
  return (await db.beyondDays.toArray()).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
/**
 * SLEEP-FILING-001: which imported Garmin sleeps are not counted as sleep, and why, by record key. A
 * sleep that still has an active Garmin-filled entry (for example one you corrected) counts and isn't
 * listed, so the note never contradicts what is logged.
 */
export async function getUnfiledGarminSleep(): Promise<Map<string, GarminSleepUnfiled>> {
  return db.transaction("r", [db.beyondDays, db.externalSleepRecords, db.externalSleepRevisions, db.schedulePatterns, db.events], async () => {
    const [days, pointers, sleepEvents] = await Promise.all([db.beyondDays.toArray(), db.externalSleepRecords.toArray(),
      db.events.where("type").anyOf(["SLEEP_LOGGED", "SLEEP_LOG_VOIDED", "LOG_VOID_UNDONE"]).toArray()]);
    const voided = activeVoidedIds(sleepEvents, "SLEEP_LOG_VOIDED");
    const counted = new Set(sleepEvents.flatMap((e) => {
      const source = (e.payload as { source?: { kind: string; recordKey: string } }).source;
      return e.type === "SLEEP_LOGGED" && source?.kind === "GARMIN" && !voided.has(e.id) ? [source.recordKey] : [];
    }));
    const revisions = await db.externalSleepRevisions.bulkGet(pointers.map((p) => p.revisionId));
    const records = revisions.flatMap((r) => (r ? [{ recordKey: r.recordKey, sourceVersion: r.sourceVersion, evidence: r.evidence, associatedDayId: r.associatedDayId }] : []));
    const { unfiled } = classifyGarminSleep(days, records, await getWorkedShiftWindows(days));
    // A night he set aside says so itself; it isn't listed as not counted for another reason.
    const marks = await readSleepMarks();
    return new Map(unfiled.filter((u) => !counted.has(u.recordKey) && marks.get(u.recordKey)?.mode !== "SET_ASIDE").map((u) => [u.recordKey, u]));
  });
}

