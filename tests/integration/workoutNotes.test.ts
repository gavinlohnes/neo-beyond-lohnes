import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { setWorkoutNote, undoWorkoutNote } from "../../src/application/workoutNoteCommands";
import {
  describeWorkoutNotesForAsk, getSessionNotes, getWorkoutNote, getWorkoutNotesBetween, getWorkoutNotesBySession, getNotedExercises,
} from "../../src/application/workoutNoteQueries";
import { removeWorkout } from "../../src/application/workoutFixCommands";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { parseWorkoutNoteSetPayload } from "../../src/persistence/workoutNoteValidation";
import { applySettingsBlock, readTravellingSettings, TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import { db } from "../../src/persistence/db";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { checkWorkoutNote, projectWorkoutNotes, workoutNoteUndo, WORKOUT_NOTE_MAX, type WorkoutNoteSave } from "../../src/domain/workout/workoutNotes";
import { readExerciseNote, writeExerciseNote } from "../../src/ui/screens/train/exerciseNotesStore";
import { readRoutineNote, ROUTINE_NOTES_KEY, writeRoutineNote } from "../../src/ui/screens/train/routineNotesStore";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

/** GRAYSON-WORKOUT-NOTES-001 (L14): the brief's test list, one block each. "Now" is December 2026, lived days from 16:30. */
const dec = (d: number, h = 20, min = 0) => new Date(2026, 11, d, h, min);
const go = (d: Date) => vi.setSystemTime(d);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(dec(9));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

const B = WORKOUT_TEMPLATES.B!;
const latPulldown = B.exercises[0]!.exerciseId;

/** A finished Workout B on lived day `day` (December). */
async function workout(day: number) {
  go(dec(day, 16, 31));
  const d = await startDay(dec(day, 16, 31).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(dec(day, 18));
  const s = await startWorkout(d.id, "B", "STANDARD");
  go(dec(day, 18, 5));
  await logSet(d.id, s.id, latPulldown, 1, 100, 8);
  go(dec(day, 19));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  go(dec(day + 1, 16, 29));
  await endDay(d.id);
  return { day: d, session: s };
}

describe("today's notes (domain)", () => {
  const save = (id: string, seq: number, exerciseId: string | null, text: string): WorkoutNoteSave =>
    ({ eventId: id, seq, recordedAt: `2026-12-09T0${seq}:00:00.000Z`, payload: { commandId: id, sessionId: "s1", exerciseId, text } });

  it("latest wins per target, empty clears, and only the newest save can be undone", () => {
    const saves = [save("e1", 1, null, "First"), save("e2", 2, "latPulldown", "Shoulder"), save("e3", 3, null, "Second"), save("e4", 4, "latPulldown", "")];
    expect(projectWorkoutNotes(saves).map((n) => [n.exerciseId, n.text])).toEqual([[null, "Second"]]);
    expect(workoutNoteUndo(saves, "e3")).toEqual({ ok: true, sessionId: "s1", exerciseId: null, text: "First" });
    expect(workoutNoteUndo(saves, "e4")).toEqual({ ok: true, sessionId: "s1", exerciseId: "latPulldown", text: "Shoulder" });
    expect(workoutNoteUndo(saves, "e1")).toEqual({ ok: false, reason: "STALE" });
    expect(workoutNoteUndo(saves, "nope")).toEqual({ ok: false, reason: "NOT_FOUND" });
  });

  it("keeps a note to 140 characters, trimmed", () => {
    expect(checkWorkoutNote("  went lighter  ")).toBe("went lighter");
    expect(() => checkWorkoutNote("x".repeat(WORKOUT_NOTE_MAX + 1))).toThrow(/NOTE_TOO_LONG/);
  });

  it("skips a malformed stored save", () => {
    expect(parseWorkoutNoteSetPayload({ commandId: "c", sessionId: "s", exerciseId: null, text: "ok" })).not.toBeNull();
    for (const bad of [null, {}, { commandId: "c", sessionId: "s", text: "no target" }, { commandId: "c", sessionId: "s", exerciseId: null, text: "x".repeat(141) },
      { commandId: "c", sessionId: "s", exerciseId: null, text: " untrimmed" }, { commandId: "c", sessionId: "", exerciseId: null, text: "a" }]) {
      expect(parseWorkoutNoteSetPayload(bad)).toBeNull();
    }
  });
});

describe("today's notes (record)", () => {
  it("JUST TODAY saves to this workout only and leaves the pinned note alone", async () => {
    writeExerciseNote(latPulldown, "Seat 4");
    const first = await workout(9);
    const second = await workout(10);
    const saved = await setWorkoutNote(first.session.id, latPulldown, "  Shoulder tight, went lighter ");
    expect(saved?.text).toBe("Shoulder tight, went lighter");
    expect((await getWorkoutNote(first.session.id, latPulldown))?.text).toBe("Shoulder tight, went lighter");
    expect(await getWorkoutNote(second.session.id, latPulldown)).toBeNull();
    expect(await getWorkoutNote(first.session.id, null)).toBeNull();
    expect(readExerciseNote(latPulldown)).toBe("Seat 4");
    const event = (await db.events.where("type").equals("WORKOUT_NOTE_SET").toArray())[0]!;
    expect(event.beyondDayId).toBe(first.day.id);
    expect(event.source).toBe("USER");
  });

  it("the workout note from the end card; latest wins, empty clears, UNDO restores", async () => {
    const { session } = await workout(9);
    const one = await setWorkoutNote(session.id, null, "Short on sleep");
    const two = await setWorkoutNote(session.id, null, "Short on sleep, kept it light");
    expect((await getSessionNotes(session.id)).workout?.text).toBe("Short on sleep, kept it light");
    await expect(undoWorkoutNote(one!.eventId)).rejects.toThrow(/NOTE_CHANGED_SINCE/);
    await undoWorkoutNote(two!.eventId);
    expect((await getSessionNotes(session.id)).workout?.text).toBe("Short on sleep");
    const cleared = await setWorkoutNote(session.id, null, "   ");
    expect(cleared?.text).toBe("");
    expect((await getSessionNotes(session.id)).workout).toBeNull();
    await undoWorkoutNote(cleared!.eventId);
    expect((await getSessionNotes(session.id)).workout?.text).toBe("Short on sleep");
    // Nothing changed: nothing written.
    const before = await db.events.where("type").equals("WORKOUT_NOTE_SET").count();
    expect(await setWorkoutNote(session.id, null, "Short on sleep")).toBeNull();
    expect(await db.events.where("type").equals("WORKOUT_NOTE_SET").count()).toBe(before);
    await expect(setWorkoutNote(session.id, null, "x".repeat(141))).rejects.toThrow(/NOTE_TOO_LONG/);
    expect(describeEvent((await db.events.get(cleared!.eventId))!)).toBe("Workout note cleared.");
  });

  it("History shows both, and a removed workout's notes leave every list", async () => {
    const { session } = await workout(9);
    await setWorkoutNote(session.id, null, "Days off only");
    const lighter = await setWorkoutNote(session.id, latPulldown, "Went lighter");
    const notes = await getSessionNotes(session.id);
    expect(notes.workout?.text).toBe("Days off only");
    expect(notes.byExercise[latPulldown]?.text).toBe("Went lighter");
    expect(await getWorkoutNotesBySession()).toEqual({ [session.id]: "Days off only" });
    const noted = await getNotedExercises(session.id);
    expect(noted.map((n) => n.exerciseId)).toEqual([latPulldown]);
    expect(noted[0]!.name).not.toBe(latPulldown);
    expect((await getWorkoutNotesBetween("2026-12-07", "2026-12-13")).map((n) => [n.date, n.exerciseId, n.text]))
      .toEqual([["2026-12-09", null, "Days off only"], ["2026-12-09", latPulldown, "Went lighter"]]);
    expect(await getWorkoutNotesBetween("2026-12-10", "2026-12-13")).toEqual([]);
    await removeWorkout(session.id);
    expect(await getWorkoutNotesBetween("2026-12-07", "2026-12-13")).toEqual([]);
    await expect(setWorkoutNote(session.id, null, "Later")).rejects.toThrow(/WORKOUT_REMOVED/);
    await expect(undoWorkoutNote(lighter!.eventId)).rejects.toThrow(/WORKOUT_REMOVED/);
  });

  it("Delta reads today's notes for that workout", async () => {
    const { session } = await workout(9);
    const other = await workout(10);
    expect(await describeWorkoutNotesForAsk(session.id)).toBe("");
    await setWorkoutNote(session.id, latPulldown, "Shoulder tight");
    await setWorkoutNote(session.id, null, "Short on sleep");
    await setWorkoutNote(other.session.id, null, "Not this one");
    expect(await describeWorkoutNotesForAsk(session.id)).toBe(`My notes from it: "Short on sleep"; on ${B.exercises[0]!.name}, "Shoulder tight".`);
  });

  it("the backup round-trips the event", async () => {
    const { session } = await workout(9);
    await setWorkoutNote(session.id, latPulldown, "Shoulder tight");
    const backup = new File([await db.export()], "synthetic-notes.json", { type: "application/json" });
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    expect(await getWorkoutNote(session.id, latPulldown)).toBeNull();
    await previewAnyRestore(backup);
    await applyAnyRestore(backup);
    expect((await getWorkoutNote(session.id, latPulldown))?.text).toBe("Shoulder tight");
  });
});

describe("routine notes", () => {
  it("save, clear, bad storage reads as no note, and travel with settings", () => {
    expect(readRoutineNote("B")).toBeNull();
    expect(writeRoutineNote("B", "  Days off only ")).toBeNull();
    expect(readRoutineNote("B")).toBe("Days off only");
    expect(readRoutineNote("A")).toBeNull();
    expect(writeRoutineNote("B", "")).toBe("Days off only");
    expect(readRoutineNote("B")).toBeNull();
    expect(() => writeRoutineNote("B", "x".repeat(141))).toThrow(/NOTE_TOO_LONG/);
    for (const bad of ["not json", "[1]", JSON.stringify({ B: { text: 5 } }), JSON.stringify({ B: { text: "", updatedAt: "x" } }), JSON.stringify({ B: { text: "x".repeat(141), updatedAt: "x" } })]) {
      localStorage.setItem(ROUTINE_NOTES_KEY, bad);
      expect(readRoutineNote("B")).toBeNull();
    }
    expect(TRAVELLING_SETTINGS[ROUTINE_NOTES_KEY]).toBe("Routine notes");
    localStorage.clear();
    writeRoutineNote("B", "Superset the curls");
    const block = readTravellingSettings();
    localStorage.clear();
    applySettingsBlock(block);
    expect(readRoutineNote("B")).toBe("Superset the curls");
  });
});
