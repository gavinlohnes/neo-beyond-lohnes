import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logPastWorkout, logSet, startWorkout, type PastWorkoutInput } from "../../src/application/trainCommands";
import { getPerformedSets, getProgressionSuggestion } from "../../src/application/trainQueries";
import { getLiftRecentSessions, getRemovedWorkouts, getTrainingHistory, getWorkoutSessionRecord } from "../../src/application/trainHistoryQueries";
import { getBestRecords } from "../../src/application/personalRecordQueries";
import { getStrengthReview } from "../../src/application/strengthReviewQueries";
import { getWorkoutRecordMismatches } from "../../src/application/workoutIntegrityQueries";
import { getRecordMismatches } from "../../src/application/recordIntegrityQueries";
import { getDaySummaries } from "../../src/application/dayLedgerQueries";
import { getGarminTraining } from "../../src/application/garminTrainingQueries";
import { importWorkoutSnapshot } from "../../src/application/externalWorkouts";
import { addSetToSession, undoSetFix } from "../../src/application/trainFixCommands";
import { removeWorkout, retimeWorkout, undoLoggedPastWorkout, undoWorkoutFix, workoutTimesAt } from "../../src/application/workoutFixCommands";
import { getPastWorkoutChoices, getPastWorkoutDraft, previewPastWorkoutNext } from "../../src/application/pastWorkoutQueries";
import { createCustomTemplateSet } from "../../src/application/customTemplateCommands";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { buildSequenceProgramme, getProgrammeView } from "../../src/application/trainingProgrammeQueries";
import { getExerciseNames } from "../../src/application/exerciseLibraryQueries";
import { getRoutineExerciseChoices } from "../../src/application/routineEditQueries";
import { GRAYSON_HOME_TEMPLATE_INPUTS } from "../../src/domain/workout/homeTemplates";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { garminRun, garminWorkoutSnapshot } from "../helpers/syntheticGarminWorkouts";

/**
 * GRAYSON-OLD-RECORDS-001 L9c: log a workout after the fact; add an exercise to a past one. Every time here is local,
 * so the file runs the same in both test zones.
 */
const CHEST = "machine-chest-press";
const DIPS = "lib-dip";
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

/** A lived day starting `day` 16:30, ended at the next boundary. */
async function pastDay(day: number) {
  go(at(day, 16, 30));
  const d = await startDay(at(day, 16, 30).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(at(day + 1, 16, 29));
  await endDay(d.id);
  return d;
}
/** A live A workout at `hour`:00–:30 with chest press sets. */
async function liveWorkout(day: number, sets: [number, number][], hour = 18) {
  go(at(day, 16, 30));
  const d = await startDay(at(day, 16, 30).toISOString());
  go(at(day, hour));
  const s = await startWorkout(d.id, "A", "STANDARD", { overrideConfirmed: true });
  for (const [i, [w, r]] of sets.entries()) { go(at(day, hour, i + 1)); await logSet(d.id, s.id, CHEST, i + 1, w, r); }
  go(at(day, hour, 30));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  go(at(day + 1, 16, 29));
  await endDay(d.id);
  return { day: d, session: s };
}
const chestA = (dayId: string, from: Date, to: Date, sets: [number, number][], extra: Partial<PastWorkoutInput> = {}): PastWorkoutInput => ({
  beyondDayId: dayId, templateId: "A", startedAt: iso(from), endedAt: iso(to),
  exercises: [{ exerciseId: CHEST, name: "Machine Chest Press", sets: sets.map(([weight, reps]) => ({ weight, reps })) }], ...extra,
});
const clean = async () => {
  expect(await getWorkoutRecordMismatches()).toEqual([]);
  expect(await getRecordMismatches()).toEqual([]);
};

describe("GRAYSON-OLD-RECORDS-001 L9c log a past workout", () => {
  it("a back-logged A shows in history with its sets, counts toward PRs, progression, lift history, sets per muscle and the Day Ledger, and is named logged later", async () => {
    await liveWorkout(2, [[125, 10], [125, 10], [125, 10]]);
    const day = await pastDay(10);
    go(at(17, 12));
    const { sessionId, keptNext } = await logPastWorkout(chestA(day.id, at(10, 19), at(10, 19, 45), [[140, 12], [140, 12], [140, 12]]));
    expect(keptNext).toBe(false);

    const entry = (await getTrainingHistory()).find((e) => e.id === sessionId)!;
    expect(entry).toMatchObject({ beyondDayId: day.id, templateId: "A", status: "COMPLETED", startedAt: iso(at(10, 19)), durationMinutes: 45, workingSetCount: 3, loggedLater: true });
    const sets = (await getPerformedSets(sessionId)).sort((a, b) => a.setNumber - b.setNumber);
    expect(sets.map((s) => [s.setNumber, s.weight, s.reps])).toEqual([[1, 140, 12], [2, 140, 12], [3, 140, 12]]);
    // Spread through the workout, in order, inside it.
    expect(sets.every((s) => s.recordedAt > iso(at(10, 19)) && s.recordedAt < iso(at(10, 19, 45)))).toBe(true);
    expect((await getBestRecords()).find((r) => r.exerciseId === CHEST)!.record).toMatchObject({ weight: 140 });
    expect(await getProgressionSuggestion("A", "STANDARD", CHEST)).toMatchObject({ recommendation: "INCREASE" });
    expect((await getLiftRecentSessions(CHEST))[0]).toMatchObject({ sessionId });
    expect(JSON.stringify(await getStrengthReview(at(17, 12)))).toContain(sessionId);
    const ledger = (await getDaySummaries()).find((s) => s.beyondDayId === day.id)!;
    expect(ledger.workouts.map((w) => w.sessionId)).toEqual([sessionId]);
    expect(ledger.burden.trainingSets).toBe(3);
    const backlog = (await db.events.where("type").equals("WORKOUT_BACKLOGGED").toArray())[0]!;
    expect(describeEvent(backlog)).toBe("Workout logged later.");
    // The events a live workout writes, at the past times.
    const started = (await db.events.where("type").equals("WORKOUT_STARTED").toArray()).find((e) => (e.payload as { sessionId: string }).sessionId === sessionId)!;
    expect(started.occurredAt).toBe(iso(at(10, 19)));
    await clean();

    // REMOVE WORKOUT (L9b) takes it back, with UNDO.
    const removal = await removeWorkout(sessionId);
    expect((await getTrainingHistory()).map((e) => e.id)).not.toContain(sessionId);
    await undoWorkoutFix(removal.fixEventId);
    expect((await getTrainingHistory()).map((e) => e.id)).toContain(sessionId);
    await clean();
  });

  it("refuses a future time, an overlap, a missing day, a start outside the day, and nothing to save, and writes nothing", async () => {
    const { day } = await liveWorkout(10, [[135, 10]]);
    go(at(11, 20));
    const today = await startDay(at(11, 16, 30).toISOString());
    const sets: [number, number][] = [[135, 10]];
    await expect(logPastWorkout(chestA(today.id, at(11, 19), at(11, 21), sets))).rejects.toThrow(/^PAST_WORKOUT_TIME_FUTURE/);
    await expect(logPastWorkout(chestA(day.id, at(10, 18, 15), at(10, 19), sets))).rejects.toThrow(/^PAST_WORKOUT_OVERLAP: It overlaps your workout from/);
    await expect(logPastWorkout(chestA("no-such-day", at(10, 20), at(10, 21), sets))).rejects.toThrow(/^PAST_WORKOUT_DAY_MISSING/);
    await expect(logPastWorkout(chestA(day.id, at(9, 20), at(9, 21), sets))).rejects.toThrow(/^PAST_WORKOUT_TIME_OUTSIDE_DAY/);
    await expect(logPastWorkout(chestA(day.id, at(10, 21), at(10, 20), sets))).rejects.toThrow(/^PAST_WORKOUT_TIME_ORDER/);
    await expect(logPastWorkout(chestA(day.id, at(10, 20), at(10, 21), []))).rejects.toThrow(/^PAST_WORKOUT_EMPTY/);
    await expect(logPastWorkout(chestA(day.id, at(10, 20), at(10, 21), [[135, 0]]))).rejects.toThrow(/^SET_REPS_REQUIRED/);
    // A live workout runs until now: a past one can't overlap it either.
    go(at(11, 19, 30));
    const live = await startWorkout(today.id, "B", "STANDARD", { overrideConfirmed: true });
    go(at(11, 20));
    await expect(logPastWorkout(chestA(today.id, at(11, 19), at(11, 19, 45), sets))).rejects.toThrow(/^PAST_WORKOUT_OVERLAP/);
    expect(live.status).toBe("ACTIVE");
    expect(await db.events.where("type").equals("WORKOUT_BACKLOGGED").count()).toBe(0);
    expect(await db.workoutSessions.count()).toBe(2);
    // Right after the earlier one is fine.
    await logPastWorkout(chestA(day.id, at(10, 18, 30), at(10, 19), sets));
    await clean();
  });

  it("ADD EXERCISE on a past workout: the new exercise shows with its name and sets, and UNDO removes it", async () => {
    const { session } = await liveWorkout(10, [[135, 10]]);
    go(at(12, 12));
    const added = await addSetToSession(session.id, DIPS, { weight: 0, reps: 12, setKind: "WORKING" }, { exerciseName: "Chest Dip" });
    const second = await addSetToSession(session.id, DIPS, { weight: 0, reps: 10, setKind: "WORKING" }, { exerciseName: "Chest Dip" });
    let record = (await getWorkoutSessionRecord(session.id))!;
    const dips = record.exercises.find((e) => e.exerciseId === DIPS)!;
    expect(dips.name).toBe("Chest Dip");
    expect(dips.sets.map((s) => [s.setNumber, s.reps])).toEqual([[1, 12], [2, 10]]);
    expect((await getExerciseNames())[DIPS]).toBe("Chest Dip");
    await clean();
    await undoSetFix(second.fixEventId);
    await undoSetFix(added.fixEventId);
    record = (await getWorkoutSessionRecord(session.id))!;
    expect(record.exercises.some((e) => e.exerciseId === DIPS && e.sets.length > 0)).toBe(false);
    await clean();
  });

  it("names a bundled-library exercise held only by a back-logged workout", async () => {
    const day = await pastDay(10);
    go(at(12, 12));
    const { sessionId } = await logPastWorkout({ beyondDayId: day.id, templateId: "", startedAt: iso(at(10, 19)), endedAt: iso(at(10, 19, 30)),
      exercises: [{ exerciseId: DIPS, name: "Chest Dip", sets: [{ weight: 0, reps: 12 }, { weight: 0, reps: 10, setKind: "FAILURE" }] }] });
    const record = (await getWorkoutSessionRecord(sessionId))!;
    expect(record.exercises.map((e) => e.name)).toEqual(["Chest Dip"]);
    expect(record.exercises[0]!.sets[1]).toMatchObject({ setKind: "FAILURE", repsInReserve: 0 });
    await clean();
  });

  it("refuses a drop set and reps left outside 0 to 10; a draft with no last time leaves the weight blank", async () => {
    const day = await pastDay(16);
    go(at(17, 20));
    const one = (extra: object) => ({ ...chestA(day.id, at(16, 19), at(16, 19, 30), []), exercises: [{ exerciseId: CHEST, name: "Machine Chest Press", sets: [{ weight: 100, reps: 10, ...extra }] }] });
    await expect(logPastWorkout(one({ setKind: "DROP" }))).rejects.toThrow(/^SET_KIND_INVALID:/);
    await expect(logPastWorkout(one({ repsInReserve: 11 }))).rejects.toThrow(/^SET_EFFORT_INVALID:/);
    await expect(logPastWorkout(one({ repsInReserve: 1.5 }))).rejects.toThrow(/^SET_EFFORT_INVALID:/);
    expect(await db.workoutSessions.count()).toBe(0);
    const draft = await getPastWorkoutDraft("A");
    expect(draft.every((ex) => ex.sets.every((x) => x.weight === null))).toBe(true);
  });

  it("phone check: a bodyweight exercise starts at 0 lb, in the picker and in a HOME draft, so it saves without typing a weight", async () => {
    const choices = await getRoutineExerciseChoices();
    expect(choices.find((c) => c.exerciseId === DIPS)?.bodyweight).toBe(true);
    expect(choices.find((c) => c.exerciseId === "home-incline-push-up")?.bodyweight).toBe(true);
    expect(choices.find((c) => c.exerciseId === CHEST)?.bodyweight).toBeUndefined();
    // HOME A, B and C, including B's Glute Bridge and Plank, which reach the library through their twins.
    const homes = await createCustomTemplateSet(GRAYSON_HOME_TEMPLATE_INPUTS);
    expect(homes.length).toBe(3);
    for (const home of homes) {
      const draft = await getPastWorkoutDraft(home.id);
      expect(draft.length).toBeGreaterThan(0);
      expect(draft.filter((ex) => ex.sets.some((x) => x.weight !== 0)).map((ex) => ex.name)).toEqual([]);
    }
    // A 0 lb set saves, as the sheet's prefill now sends it.
    const day = await pastDay(16);
    go(at(17, 20));
    await logPastWorkout({ ...chestA(day.id, at(16, 19), at(16, 19, 30), []), exercises: [{ exerciseId: DIPS, name: "Chest Dip", sets: [{ weight: 0, reps: 10 }] }] });
    expect((await getTrainingHistory()).length).toBe(1);
  });

  it("refuses a day older than the last 30, as the sheet offers", async () => {
    const old = await pastDay(1);
    go(at(40, 12));
    await expect(logPastWorkout(chestA(old.id, at(1, 18), at(1, 18, 30), [[100, 10]]), at(40, 12))).rejects.toThrow(/^PAST_WORKOUT_DAY_TOO_OLD:/);
    expect(await db.workoutSessions.count()).toBe(0);
  });

  it("drafts a routine with last time's numbers, and offers days from the last 30", async () => {
    await liveWorkout(10, [[150, 9], [150, 9]]);
    go(at(12, 12));
    const draft = await getPastWorkoutDraft("A");
    expect(draft.length).toBe(WORKOUT_TEMPLATES.A!.exercises.length);
    const chest = draft.find((e) => e.exerciseId === CHEST)!;
    expect(chest.sets[0]).toEqual({ weight: 150, reps: 9 });
    expect(chest.sets.length).toBe(WORKOUT_TEMPLATES.A!.exercises.find((e) => e.exerciseId === CHEST)!.sets);
    const choices = await getPastWorkoutChoices(at(12, 12));
    expect(choices.routines.slice(0, 3).map((r) => r.templateId)).toEqual(["A", "B", "C"]);
    expect(choices.days.length).toBe(1);
    // GRAYSON-POLISH-001 FP-T2: it starts on his next routine (A is done, so B) at his usual 18:00 to 18:30; last time's
    // numbers are marked, so the form shows them as grey hints.
    expect(choices.start).toEqual({ templateId: "B", startHHMM: "18:00", endHHMM: "18:30" });
    expect(chest.lastTime).toBe(true);
  });

  describe("A, B, C", () => {
    async function sequence() {
      go(at(16, 12));
      const templates = await createCustomTemplateSet(["A", "B", "C"].map((key) => ({ name: `Synthetic ${key}`, exercises: WORKOUT_TEMPLATES[key]!.exercises })));
      await saveTrainingProgramme(buildSequenceProgramme([templates[0]!.id, templates[1]!.id, templates[2]!.id], templates), null);
      const day = await pastDay(16);
      go(at(17, 20));
      return { templates, day };
    }
    const withTemplate = (templateId: string, dayId: string): PastWorkoutInput => ({ ...chestA(dayId, at(16, 19), at(16, 19, 40), [[100, 10]]), templateId });

    it("logging a past A offers KEEP A NEXT; KEEP keeps it", async () => {
      const { templates, day } = await sequence();
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
      expect(await previewPastWorkoutNext(templates[0]!.id)).toEqual({ now: templates[0]!.id, after: templates[1]!.id, nowKey: "A", afterKey: "B" });
      const { keptNext } = await logPastWorkout({ ...withTemplate(templates[0]!.id, day.id), keepNext: true });
      expect(keptNext).toBe(true);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
      expect(describeEvent((await db.events.where("type").equals("WORKOUT_BACKLOGGED").toArray())[0]!)).toBe("Workout logged later. Your next workout stayed the same.");
    });

    it("without KEEP the past A moves his next to B", async () => {
      const { templates, day } = await sequence();
      const revisions = await db.events.where("type").equals("TRAIN_PROGRAM_SET").count();
      await logPastWorkout(withTemplate(templates[0]!.id, day.id));
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
      expect(await db.events.where("type").equals("TRAIN_PROGRAM_SET").count()).toBe(revisions);
    });

    it("KEEP is refused while a workout is live (the programme can't change under it), and writes nothing; MAKE IT B still saves", async () => {
      const { templates, day } = await sequence();
      const today = await startDay(at(17, 16, 30).toISOString());
      go(at(17, 20));
      await startWorkout(today.id, templates[0]!.id, "STANDARD", { overrideConfirmed: true });
      go(at(17, 20, 5));
      const revisions = await db.events.where("type").equals("TRAIN_PROGRAM_SET").count();
      const sessions = await db.workoutSessions.count();
      await expect(logPastWorkout({ ...withTemplate(templates[0]!.id, day.id), keepNext: true })).rejects.toThrow(/^WORKOUT_IN_PROGRESS:/);
      expect(await db.events.where("type").equals("TRAIN_PROGRAM_SET").count()).toBe(revisions);
      expect(await db.workoutSessions.count()).toBe(sessions);
      expect(await db.events.where("type").equals("WORKOUT_BACKLOGGED").count()).toBe(0);
      const { keptNext } = await logPastWorkout(withTemplate(templates[0]!.id, day.id));
      expect(keptNext).toBe(false);
      await clean();
    });

    it("FP-T6: UNDO right after a log takes it back cleanly, with his next as it was, after MAKE IT or KEEP", async () => {
      const { templates, day } = await sequence();
      const revisions = await db.events.where("type").equals("TRAIN_PROGRAM_SET").count();
      // MAKE IT B: the log moves his next to B; UNDO puts A back and writes no programme change.
      const made = await logPastWorkout(withTemplate(templates[0]!.id, day.id));
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
      await undoLoggedPastWorkout(made.sessionId);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
      expect(await db.events.where("type").equals("TRAIN_PROGRAM_SET").count()).toBe(revisions);
      // KEEP A NEXT: the log's revision already names A, so UNDO leaves A next and writes nothing more.
      const kept = await logPastWorkout({ ...withTemplate(templates[0]!.id, day.id), keepNext: true });
      const afterKeep = await db.events.where("type").equals("TRAIN_PROGRAM_SET").count();
      await undoLoggedPastWorkout(kept.sessionId);
      expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
      expect(await db.events.where("type").equals("TRAIN_PROGRAM_SET").count()).toBe(afterKeep);
      // Both are gone everywhere, and neither is offered back under Removed workouts.
      expect(await getTrainingHistory()).toEqual([]);
      expect(await getRemovedWorkouts()).toEqual([]);
      await clean();
    });

    it("FP-T6: REMOVE WORKOUT on a logged workout still offers it back; the log's UNDO refuses a live workout and a changed one", async () => {
      const { templates, day } = await sequence();
      const logged = await logPastWorkout(withTemplate(templates[0]!.id, day.id));
      // Moved since it was logged: the log's UNDO no longer applies, and nothing is written.
      await retimeWorkout(logged.sessionId, workoutTimesAt(day, "20:00", "20:40")!);
      const events = await db.events.count();
      await expect(undoLoggedPastWorkout(logged.sessionId)).rejects.toThrow(/^WORKOUT_FIX_STALE:/);
      expect(await db.events.count()).toBe(events);
      // REMOVE WORKOUT is the ordinary removal: it stays under Removed workouts with PUT IT BACK.
      await removeWorkout(logged.sessionId);
      expect((await getRemovedWorkouts()).map((w) => w.id)).toEqual([logged.sessionId]);
      // A workout done live wasn't logged after the fact.
      const live = await liveWorkout(18, [[100, 10]]);
      await expect(undoLoggedPastWorkout(live.session.id)).rejects.toThrow(/^WORKOUT_NOT_LOGGED_LATER:/);
    });

    it("EMPTY or a routine outside the sequence moves nothing", async () => {
      const { templates } = await sequence();
      expect(await previewPastWorkoutNext("")).toEqual({ now: templates[0]!.id, after: templates[0]!.id, nowKey: "A", afterKey: "A" });
    });
  });

  it("Garmin: a Garmin workout at the same time matches the back-logged one", async () => {
    const day = await pastDay(10);
    const garmin = { ...garminRun("garmin-strength", iso(at(10, 19)), iso(at(10, 19, 40)), null), kind: "STRENGTH" as const };
    go(at(12, 12));
    await importWorkoutSnapshot(garminWorkoutSnapshot([garmin], Date.now()));
    expect((await getGarminTraining()).matches.has(garmin.id)).toBe(false);
    const { sessionId } = await logPastWorkout(chestA(day.id, at(10, 19, 5), at(10, 19, 45), [[135, 10]]));
    expect((await getGarminTraining()).matches.get(garmin.id)).toBe(sessionId);
  });

  it("a backup round-trip keeps a back-logged workout, its logged-later mark, and an added exercise", async () => {
    const day = await pastDay(10);
    go(at(12, 12));
    const { sessionId } = await logPastWorkout(chestA(day.id, at(10, 19), at(10, 19, 30), [[135, 10]]));
    await addSetToSession(sessionId, DIPS, { weight: 0, reps: 12, setKind: "WORKING" }, { exerciseName: "Chest Dip" });
    const before = await getWorkoutSessionRecord(sessionId);
    const history = await getTrainingHistory();
    const blob = await exportNativeBackup(false);
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(new File([blob], "beyond.json"));
    expect(await getWorkoutSessionRecord(sessionId)).toEqual(before);
    expect(await getTrainingHistory()).toEqual(history);
    expect(history[0]!.loggedLater).toBe(true);
    await clean();
  });
});
