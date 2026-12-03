import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets, getProgressionSuggestion } from "../../src/application/trainQueries";
import { getLiftRecentSessions, getTrainingHistory, getWorkoutSessionRecord } from "../../src/application/trainHistoryQueries";
import { getBestRecords } from "../../src/application/personalRecordQueries";
import { getStrengthReview } from "../../src/application/strengthReviewQueries";
import { getWorkoutRecordMismatches } from "../../src/application/workoutIntegrityQueries";
import { getRecordMismatches } from "../../src/application/recordIntegrityQueries";
import { getDaySummaries } from "../../src/application/dayLedgerQueries";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { getGarminTraining } from "../../src/application/garminTrainingQueries";
import { importWorkoutSnapshot } from "../../src/application/externalWorkouts";
import { addSetToSession } from "../../src/application/trainFixCommands";
import { previewWorkoutRemoval, removeWorkout, retimeWorkout, undoWorkoutFix } from "../../src/application/workoutFixCommands";
import { createCustomTemplateSet } from "../../src/application/customTemplateCommands";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { buildSequenceProgramme, getProgrammeView } from "../../src/application/trainingProgrammeQueries";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { garminRun, garminWorkoutSnapshot } from "../helpers/syntheticGarminWorkouts";

/**
 * GRAYSON-OLD-RECORDS-001 L9b: remove a finished workout, or change its start, end and lived day; UNDO either. Every
 * time here is local, so the file runs the same in both test zones. November 2026: the 17th is a Tuesday.
 */
const CHEST = "machine-chest-press";
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);
const go = (d: Date) => vi.setSystemTime(d);
const iso = (d: Date) => d.toISOString();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(at(16, 17));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

/** A finished A workout at `hour`:00–:30 on the lived day starting `day` 16:30, one chest press set a minute. */
async function pastWorkout(day: number, sets: [number, number][], hour = 18, end = true) {
  go(at(day, 16, 30));
  const d = await startDay(at(day, 16, 30).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(at(day, hour));
  const s = await startWorkout(d.id, "A", "STANDARD");
  for (const [i, [w, r]] of sets.entries()) { go(at(day, hour, i + 1)); await logSet(d.id, s.id, CHEST, i + 1, w, r); }
  go(at(day, hour, 30));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  if (end) { go(at(day + 1, 16, 29)); await endDay(d.id); }
  return { day: d, session: s };
}
const summaryOf = async (dayId: string) => (await getDaySummaries()).find((s) => s.beyondDayId === dayId)!;
const historyIds = async () => (await getTrainingHistory()).map((e) => e.id);
const best = async () => (await getBestRecords()).find((r) => r.exerciseId === CHEST);
const clean = async () => {
  expect(await getWorkoutRecordMismatches()).toEqual([]);
  expect(await getRecordMismatches()).toEqual([]);
};

/** Everything a removed workout must leave, read in one go so before and after compare whole. */
async function readers(now: Date) {
  return {
    history: await getTrainingHistory(),
    best: await best(),
    progression: await getProgressionSuggestion("A", "STANDARD", CHEST),
    lift: await getLiftRecentSessions(CHEST),
    strength: await getStrengthReview(now),
  };
}

describe("GRAYSON-OLD-RECORDS-001 L9b whole-workout fixes", () => {
  it("REMOVE takes a workout out of history, PRs, progression, lift history, sets per muscle, the Day Ledger and search; UNDO brings all of it back", async () => {
    await pastWorkout(2, [[125, 10], [125, 10], [125, 10]]);
    await pastWorkout(9, [[135, 10], [135, 10], [135, 10]]);
    const readAt = at(18, 12);
    go(readAt);
    const without = await readers(readAt);
    const { day, session } = await pastWorkout(16, [[145, 12], [145, 12], [145, 12]]);
    go(readAt);
    const withIt = await readers(readAt);
    expect(withIt.best!.record).toMatchObject({ weight: 145 });
    expect(await searchRecords("145")).toContain("145");
    expect((await summaryOf(day.id)).burden.trainingSets).toBe(3);
    expect((await summaryOf(day.id)).workouts.map((w) => w.sessionId)).toEqual([session.id]);

    const removal = await removeWorkout(session.id);
    expect(removal.keptNext).toBe(false);
    // Each reader is back to exactly what it was before that workout: PRs fall back to the earlier best.
    expect(await readers(readAt)).toEqual(without);
    expect((await best())!.record).toMatchObject({ weight: 135 });
    expect(await searchRecords("145")).not.toContain("145 lb");
    const ledger = await summaryOf(day.id);
    expect(ledger.workouts).toEqual([]);
    expect(ledger.burden.trainingSets).toBe(0);
    expect(ledger.burden.corrections).toBeGreaterThan(0);
    // Nothing stored was edited or deleted.
    expect(await db.workoutSessions.get(session.id)).toMatchObject({ status: "COMPLETED" });
    expect(await db.performedSets.where("sessionId").equals(session.id).count()).toBe(3);
    await clean();
    // A removed workout can't be changed until the removal is undone.
    await expect(retimeWorkout(session.id, { beyondDayId: day.id, startedAt: iso(at(16, 19)), endedAt: iso(at(16, 19, 30)) })).rejects.toThrow(/^WORKOUT_REMOVED/);
    await expect(removeWorkout(session.id)).rejects.toThrow(/^WORKOUT_REMOVED/);
    await expect(addSetToSession(session.id, CHEST, { weight: 100, reps: 5, setKind: "WORKING" })).rejects.toThrow(/^SET_WORKOUT_REMOVED/);

    await undoWorkoutFix(removal.fixEventId);
    expect(await readers(readAt)).toEqual(withIt);
    expect((await summaryOf(day.id)).workouts.map((w) => w.sessionId)).toEqual([session.id]);
    expect((await summaryOf(day.id)).burden.trainingSets).toBe(3);
    await expect(undoWorkoutFix(removal.fixEventId)).rejects.toThrow(/^WORKOUT_FIX_ALREADY_UNDONE/);
    await clean();
  });

  it("EDIT moves a Tuesday workout to Wednesday: history and the Day Ledger show it there, its sets keep their spacing, UNDO puts it back", async () => {
    const { day: tue, session } = await pastWorkout(17, [[135, 10], [135, 10], [135, 10]]);
    go(at(18, 16, 30));
    const wed = await startDay(at(18, 16, 30).toISOString());
    go(at(18, 22));
    const before = (await getPerformedSets(session.id)).map((s) => Date.parse(s.recordedAt));

    const move = await retimeWorkout(session.id, { beyondDayId: wed.id, startedAt: iso(at(18, 19)), endedAt: iso(at(18, 19, 40)) });
    const entry = (await getTrainingHistory()).find((e) => e.id === session.id)!;
    expect(entry).toMatchObject({ beyondDayId: wed.id, startedAt: iso(at(18, 19)), endedAt: iso(at(18, 19, 40)), durationMinutes: 40, moved: true, newestSessionFixEventId: move.fixEventId });
    const after = (await getPerformedSets(session.id)).map((s) => Date.parse(s.recordedAt));
    const shift = Date.parse(iso(at(18, 19))) - Date.parse(iso(at(17, 18)));
    expect(after).toEqual(before.map((t) => t + shift));
    expect((await getPerformedSets(session.id)).every((s) => s.beyondDayId === wed.id)).toBe(true);
    expect((await summaryOf(tue.id)).workouts).toEqual([]);
    expect((await summaryOf(tue.id)).burden.trainingSets).toBe(0);
    expect((await summaryOf(wed.id)).workouts.map((w) => [w.sessionId, w.startedAt])).toEqual([[session.id, iso(at(18, 19))]]);
    expect((await summaryOf(wed.id)).burden.trainingSets).toBe(3);
    expect((await getWorkoutSessionRecord(session.id))).toBeTruthy();
    // The stored row keeps what was stored.
    expect(await db.workoutSessions.get(session.id)).toMatchObject({ beyondDayId: tue.id, startedAt: iso(at(17, 18)) });
    await clean();

    await undoWorkoutFix(move.fixEventId);
    const back = (await getTrainingHistory()).find((e) => e.id === session.id)!;
    expect(back).toMatchObject({ beyondDayId: tue.id, startedAt: iso(at(17, 18)) });
    expect(back.moved).toBeFalsy();
    expect((await getPerformedSets(session.id)).map((s) => Date.parse(s.recordedAt))).toEqual(before);
    expect((await summaryOf(tue.id)).burden.trainingSets).toBe(3);
    expect((await summaryOf(wed.id)).workouts).toEqual([]);
    await clean();
  });

  it("refuses an edit that would cut off a set, ends in the future, ends before it starts, starts outside the day, names a missing day, or changes a live workout", async () => {
    const { day: tue, session } = await pastWorkout(17, [[135, 10], [135, 10], [135, 10]]);
    go(at(18, 16, 30));
    const wed = await startDay(at(18, 16, 30).toISOString());
    go(at(18, 22));
    const times = (day: string, from: Date, to: Date) => ({ beyondDayId: day, startedAt: iso(from), endedAt: iso(to) });
    // Its third set lands at 19:03 once it starts at 19:00.
    await expect(retimeWorkout(session.id, times(wed.id, at(18, 19), at(18, 19, 2)))).rejects.toThrow(/^WORKOUT_CUTS_SETS/);
    await expect(retimeWorkout(session.id, times(wed.id, at(18, 21), at(18, 23)))).rejects.toThrow(/^WORKOUT_TIME_FUTURE/);
    await expect(retimeWorkout(session.id, times(wed.id, at(18, 20), at(18, 19)))).rejects.toThrow(/^WORKOUT_TIME_ORDER/);
    await expect(retimeWorkout(session.id, times(wed.id, at(17, 19), at(17, 19, 30)))).rejects.toThrow(/^WORKOUT_TIME_OUTSIDE_DAY/);
    await expect(retimeWorkout(session.id, times("no-such-day", at(18, 19), at(18, 19, 30)))).rejects.toThrow(/^WORKOUT_DAY_MISSING/);
    await expect(retimeWorkout(session.id, times(tue.id, at(17, 18), at(17, 18, 30)))).rejects.toThrow(/^WORKOUT_NO_CHANGE/);
    await expect(retimeWorkout(session.id, { beyondDayId: wed.id, startedAt: "not a time", endedAt: iso(at(18, 19)) })).rejects.toThrow(/^WORKOUT_TIME_INVALID/);
    // A 03:00 start on Wednesday morning still belongs to Tuesday's lived day.
    const late = await retimeWorkout(session.id, times(tue.id, at(18, 3), at(18, 3, 30)));
    expect((await getTrainingHistory()).find((e) => e.id === session.id)).toMatchObject({ beyondDayId: tue.id, startedAt: iso(at(18, 3)) });
    // Only the newest standing fix can be undone.
    const removal = await removeWorkout(session.id);
    await expect(undoWorkoutFix(late.fixEventId)).rejects.toThrow(/^WORKOUT_FIX_STALE/);
    await undoWorkoutFix(removal.fixEventId);
    await undoWorkoutFix(late.fixEventId);

    const live = await startWorkout(wed.id, "A", "STANDARD");
    await expect(removeWorkout(live.id)).rejects.toThrow(/^WORKOUT_NOT_FINISHED/);
    await expect(retimeWorkout(live.id, times(wed.id, at(18, 19), at(18, 19, 30)))).rejects.toThrow(/^WORKOUT_NOT_FINISHED/);
    await expect(removeWorkout("no-such-workout")).rejects.toThrow(/^WORKOUT_NOT_FOUND/);
    await expect(undoWorkoutFix("no-such-fix")).rejects.toThrow(/^WORKOUT_FIX_NOT_FOUND/);
    // Refusals write nothing.
    expect(await db.events.where("type").anyOf(["WORKOUT_REMOVED", "WORKOUT_RETIMED", "WORKOUT_FIX_UNDONE"]).count()).toBe(4);
    await clean();
  });

  describe("A, B, C", () => {
    async function sequenceAfterA() {
      go(at(16, 17));
      const templates = await createCustomTemplateSet(["A", "B", "C"].map((key) => ({ name: `Synthetic ${key}`, exercises: WORKOUT_TEMPLATES[key]!.exercises })));
      await saveTrainingProgramme(buildSequenceProgramme([templates[0]!.id, templates[1]!.id, templates[2]!.id], templates), null);
      const day = await startDay(at(16, 16, 30).toISOString());
      go(at(16, 18));
      const a = await startWorkout(day.id, templates[0]!.id, "STANDARD", { overrideConfirmed: true });
      go(at(16, 18, 1));
      await logSet(day.id, a.id, templates[0]!.exercises[0]!.exerciseId, 1, 100, 10);
      go(at(16, 18, 30));
      await completeWorkout(day.id, a.id, "STANDARD", "COMPLETED");
      go(at(16, 19));
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
      return { templates, day, a };
    }

    it("removing the newest A offers a change; KEEP B NEXT keeps B, and its UNDO leaves him at B", async () => {
      const { templates, a } = await sequenceAfterA();
      expect(await previewWorkoutRemoval(a.id)).toEqual({ now: templates[1]!.id, after: templates[0]!.id, nowKey: "B", afterKey: "A" });
      const removal = await removeWorkout(a.id, { keepNext: true });
      expect(removal.keptNext).toBe(true);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
      expect((await getTrainingHistory()).map((e) => e.id)).not.toContain(a.id);
      await undoWorkoutFix(removal.fixEventId);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
      expect(await historyIds()).toContain(a.id);
      await clean();
    });

    it("MAKE IT A: removing without keeping moves his next back to A, and UNDO returns it to B", async () => {
      const { a } = await sequenceAfterA();
      const programmeRevisions = await db.events.where("type").equals("TRAIN_PROGRAM_SET").count();
      const removal = await removeWorkout(a.id);
      expect(removal.keptNext).toBe(false);
      expect(await db.events.where("type").equals("TRAIN_PROGRAM_SET").count()).toBe(programmeRevisions);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
      await undoWorkoutFix(removal.fixEventId);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
    });

    it("KEEP refuses while a workout is live, and changes nothing", async () => {
      const { templates, day, a } = await sequenceAfterA();
      await startWorkout(day.id, templates[1]!.id, "STANDARD", { overrideConfirmed: true });
      await expect(removeWorkout(a.id, { keepNext: true })).rejects.toThrow(/^WORKOUT_IN_PROGRESS/);
      expect(await db.events.where("type").equals("WORKOUT_REMOVED").count()).toBe(0);
    });

    it("with no A, B, C sequence there's nothing to keep", async () => {
      const { session } = await pastWorkout(9, [[135, 10]]);
      expect(await previewWorkoutRemoval(session.id)).toEqual({ now: null, after: null });
    });
  });

  it("Garmin: a removed workout's match comes undone and the Garmin record is untouched; a move that still overlaps keeps it, one that doesn't drops it", async () => {
    const { session } = await pastWorkout(9, [[135, 10]], 18, false);
    const garmin = { ...garminRun("garmin-strength", iso(at(9, 18)), iso(at(9, 18, 30)), null), kind: "STRENGTH" as const };
    go(at(9, 21));
    await importWorkoutSnapshot(garminWorkoutSnapshot([garmin], Date.now()));
    const stored = await db.externalWorkouts.get(garmin.id);
    expect((await getGarminTraining()).matches.get(garmin.id)).toBe(session.id);

    const removal = await removeWorkout(session.id);
    expect((await getGarminTraining()).matches.has(garmin.id)).toBe(false);
    expect(await db.externalWorkouts.get(garmin.id)).toEqual(stored);
    await undoWorkoutFix(removal.fixEventId);
    expect((await getGarminTraining()).matches.get(garmin.id)).toBe(session.id);

    const dayId = session.beyondDayId;
    const nudge = await retimeWorkout(session.id, { beyondDayId: dayId, startedAt: iso(at(9, 18, 5)), endedAt: iso(at(9, 18, 35)) });
    expect((await getGarminTraining()).matches.get(garmin.id)).toBe(session.id);
    await undoWorkoutFix(nudge.fixEventId);
    await retimeWorkout(session.id, { beyondDayId: dayId, startedAt: iso(at(9, 19, 30)), endedAt: iso(at(9, 20)) });
    expect((await getGarminTraining()).matches.has(garmin.id)).toBe(false);
    expect(await db.externalWorkouts.get(garmin.id)).toEqual(stored);
  });

  it("a backup round-trip keeps removals, moves and their UNDO", async () => {
    const { session: removed } = await pastWorkout(9, [[135, 10]]);
    const { session: moved } = await pastWorkout(16, [[140, 10]]);
    go(at(17, 22));
    await removeWorkout(removed.id);
    await retimeWorkout(moved.id, { beyondDayId: moved.beyondDayId, startedAt: iso(at(16, 20)), endedAt: iso(at(16, 20, 45)) });
    const history = await getTrainingHistory();
    const blob = await exportNativeBackup(false);
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(new File([blob], "beyond.json"));
    expect(await getTrainingHistory()).toEqual(history);
    expect(history.map((e) => e.id)).toEqual([moved.id]);
    expect(history[0]).toMatchObject({ moved: true, startedAt: iso(at(16, 20)) });
    const fixId = history[0]!.newestSessionFixEventId!;
    await undoWorkoutFix(fixId);
    expect((await getTrainingHistory()).find((e) => e.id === moved.id)!.moved).toBeFalsy();
    await clean();
  });
});
