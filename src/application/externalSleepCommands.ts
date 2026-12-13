import { db } from "../persistence/db";
import { writeAtomically } from "./atomicWrite";
import { applyGarminSleep, GARMIN_SLEEP_TABLES, readSleepMarks } from "./garminSleep";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { parseGarminSleepOverridePayload } from "../persistence/garminSleepOverrideValidation";
import { compareSleepInstants, MAX_SLEEP_FILE_BYTES, ownTimesProblem, parseSleepSnapshot, sleepRecordKey } from "../domain/health/sleepImport";
import type { ExternalSleepRevision, GarminSleepOverrideMode, GarminSleepOverridePayload, GarminSleepOwnTimes, HealthImportReceipt, SleepSnapshot } from "../domain/health/sleepImport";

export async function previewSleepImport(file: Pick<File, "size" | "text">): Promise<SleepSnapshot> {
  if (file.size > MAX_SLEEP_FILE_BYTES) throw new Error("Sleep export is too large. Export a smaller window.");
  return parseSleepSnapshot(await file.text());
}
/**
 * Atomic import. No day creation or Engine calls. GARMIN-003 (owner ruling 2026-10-22): in the same
 * transaction, Garmin sleep that belongs to a lived day fills in that day's sleep entries.
 */
export async function importSleepSnapshot(input: unknown, associations: Readonly<Record<string, string | null>> = {}): Promise<{ inserted: number; revised: number; skipped: number; logged: number; corrected: number }> {
  const snapshot = parseSleepSnapshot(JSON.stringify(input));
  return writeAtomically([...GARMIN_SLEEP_TABLES, "healthImportReceipts"], async () => {
    const receiptId = crypto.randomUUID(), importedAt = new Date().toISOString();
    const result = { inserted: 0, revised: 0, skipped: 0 };
    for (const evidence of snapshot.records) {
      const key = sleepRecordKey(evidence);
      const existing = await db.externalSleepRecords.get(key);
      const prior = existing ? await db.externalSleepRevisions.get(existing.revisionId) : undefined;
      if (existing && !prior) throw new Error("Imported sleep history is incomplete. Restore a verified backup before importing again.");
      if (prior) {
        const age = compareSleepInstants(evidence.lastModifiedTime, prior.sourceVersion);
        if (age < 0) { result.skipped++; continue; }
        if (age === 0) {
          if (JSON.stringify(prior.evidence) !== JSON.stringify(evidence)) throw new Error("A source record changed without a newer source version. Nothing was imported. Export again from Health Connect.");
          result.skipped++; continue;
        }
      }
      const associatedDayId = Object.hasOwn(associations, evidence.id) ? associations[evidence.id] : (prior?.associatedDayId ?? null);
      if (associatedDayId !== null && (typeof associatedDayId !== "string" || !(await db.beyondDays.get(associatedDayId)))) throw new Error("The selected lived day no longer exists. Preview again.");
      const revision: ExternalSleepRevision = { id: crypto.randomUUID(), recordKey: key, sourceVersion: evidence.lastModifiedTime,
        evidence, importedAt, receiptId, associatedDayId };
      await db.externalSleepRevisions.add(revision);
      await db.externalSleepRecords.put({ id: key, revisionId: revision.id, startTime: evidence.startTime, lastModifiedTime: evidence.lastModifiedTime });
      if (existing) result.revised++; else result.inserted++;
    }
    if (result.inserted || result.revised) {
      const receipt: HealthImportReceipt = { id: receiptId, importedAt, exportedAt: snapshot.exportedAt, producerVersion: snapshot.producer.version, ...result };
      await db.healthImportReceipts.add(receipt);
    }
    return { ...result, ...(await applyGarminSleep()) };
  });
}

/** What UNDO needs: the event a mark wrote and the state from before it. */
export interface GarminSleepOverrideUndo {
  eventId: string;
  recordKey: string;
  before: { mode: GarminSleepOverrideMode; own?: GarminSleepOwnTimes | undefined };
}

/**
 * GRAYSON-SLEEP-WRONG-001: NOT RIGHT? on a Garmin night. SET_ASIDE leaves it out everywhere, OWN_TIMES puts his start,
 * end and asleep minutes in its place everywhere, GARMIN uses Garmin's night again. His day's sleep entry follows in
 * the same write (applyGarminSleep). Saves at once; UNDO calls this again with `before` and the event it undoes.
 */
export async function setGarminSleepOverride(recordKey: string, mode: GarminSleepOverrideMode, own?: GarminSleepOwnTimes, undoesEventId?: string): Promise<GarminSleepOverrideUndo> {
  if (mode === "OWN_TIMES") {
    if (!own) throw new Error("OWN_TIMES_MISSING: Enter your start, end and minutes asleep.");
    const problem = ownTimesProblem(own);
    if (problem) throw new Error(`OWN_TIMES_INVALID: ${problem}`);
  }
  return writeAtomically(GARMIN_SLEEP_TABLES, async () => {
    const pointer = await db.externalSleepRecords.get(recordKey);
    const revision = pointer ? await db.externalSleepRevisions.get(pointer.revisionId) : undefined;
    if (!revision) throw new Error("SLEEP_NOT_FOUND: That Garmin night could not be found.");
    const current = (await readSleepMarks()).get(recordKey);
    const before = current ? { mode: current.mode, ...(current.own ? { own: current.own } : {}) } : { mode: "GARMIN" as const };
    const commandId = newId();
    const payload: GarminSleepOverridePayload = {
      commandId, recordKey, sourceVersion: revision.sourceVersion, nightStartTime: revision.evidence.startTime, mode,
      ...(mode === "OWN_TIMES" && own ? { own: { startTime: own.startTime, endTime: own.endTime, asleepMinutes: own.asleepMinutes } } : {}),
      ...(undoesEventId ? { undoesEventId } : {}),
    };
    if (!parseGarminSleepOverridePayload(payload)) throw new Error("OWN_TIMES_INVALID: Those times can't be saved.");
    const eventId = await logIntentEvent("GARMIN_SLEEP_OVERRIDE_SET", payload, "USER", commandId, {}, undoesEventId);
    await applyGarminSleep();
    return { eventId, recordKey, before };
  });
}

/** UNDO on a mark: the state from before, as a new event naming the one it undoes. */
export function undoGarminSleepOverride(undo: GarminSleepOverrideUndo): Promise<GarminSleepOverrideUndo> {
  return setGarminSleepOverride(undo.recordKey, undo.before.mode, undo.before.own, undo.eventId);
}
