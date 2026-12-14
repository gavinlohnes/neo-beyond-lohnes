import { describe, expect, it } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getChangesToKeep, getWorkoutPlan, moveExerciseBack, moveExerciseInSession } from "../../src/application/workoutChanges";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";

/**
 * GRAYSON-SUPERSETS-001 (PR B): DO NEXT and DO LAST in a live Workout A, with chest press paired with Pec Deck.
 */
const ids = (list: readonly { exerciseId: string }[]) => list.map((ex) => ex.exerciseId);
async function liveA() {
  const [chest, pec, ...rest] = structuredClone(WORKOUT_TEMPLATES.A!.exercises);
  await saveRoutineEdit("A", { exercises: [{ ...chest!, supersetWithNext: true }, pec!, ...rest] });
  const day = await startDay();
  const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
  return { day, session };
}

describe("DO NEXT and DO LAST", () => {
  it("DO LAST moves Leg Press to the end, UNDO puts it back; the event sits under the lived day", async () => {
    const { day, session } = await liveA();
    const { back } = await moveExerciseInSession(session.id, "leg-press", "LAST", "machine-chest-press");
    expect(back).toBe("pec-deck");
    expect(ids((await getWorkoutPlan(session)).today)).toEqual(["machine-chest-press", "pec-deck", "triceps-pressdown", "leg-press"]);
    const event = (await db.events.where("type").equals("WORKOUT_PLAN_CHANGED").toArray()).at(-1)!;
    expect(event).toMatchObject({ source: "USER", beyondDayId: day.id });
    await moveExerciseBack(session.id, "leg-press", back);
    expect(ids((await getWorkoutPlan(session)).today)).toEqual(ids(WORKOUT_TEMPLATES.A!.exercises));
  });

  it("DO NEXT goes after the group he's on, and the superset group moves whole", async () => {
    const { session } = await liveA();
    await moveExerciseInSession(session.id, "triceps-pressdown", "NEXT", "machine-chest-press");
    expect(ids((await getWorkoutPlan(session)).today)).toEqual(["machine-chest-press", "pec-deck", "triceps-pressdown", "leg-press"]);
    // On Leg Press now: the pair goes after it, together.
    await moveExerciseInSession(session.id, "pec-deck", "LAST", "leg-press");
    const plan = await getWorkoutPlan(session);
    expect(ids(plan.today)).toEqual(["triceps-pressdown", "leg-press", "machine-chest-press", "pec-deck"]);
    expect(plan.today[2]!.supersetWithNext).toBe(true);
  });

  it("refuses what can't move, and changes nothing", async () => {
    const { day, session } = await liveA();
    await expect(moveExerciseInSession(session.id, "pec-deck", "LAST", "machine-chest-press")).rejects.toThrow("you're on");
    await expect(moveExerciseInSession(session.id, "leg-press", "LAST", "leg-press")).rejects.toThrow("you're on");
    await logSet(day.id, session.id, "leg-press", 1, 200, 10);
    await expect(moveExerciseInSession(session.id, "leg-press", "LAST", "machine-chest-press")).rejects.toThrow("Sets are done");
    await expect(moveExerciseInSession(session.id, "triceps-pressdown", "LAST", "machine-chest-press")).rejects.toThrow("already last");
    await expect(moveExerciseInSession(session.id, "gone", "LAST", "machine-chest-press")).rejects.toThrow("isn't in this workout");
    expect(await db.events.where("type").equals("WORKOUT_PLAN_CHANGED").count()).toBe(0);
  });

  it("a move he followed asks at the end and keeps the done order; one he didn't asks nothing", async () => {
    const { day, session } = await liveA();
    await moveExerciseInSession(session.id, "leg-press", "LAST", "machine-chest-press");
    for (const id of ["machine-chest-press", "pec-deck", "triceps-pressdown", "leg-press"]) await logSet(day.id, session.id, id, 1, 100, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    expect(ids((await getChangesToKeep(session.id))!)).toEqual(["machine-chest-press", "pec-deck", "triceps-pressdown", "leg-press"]);

    const other = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    await moveExerciseInSession(other.id, "leg-press", "LAST", "machine-chest-press");
    for (const id of ["machine-chest-press", "pec-deck", "leg-press", "triceps-pressdown"]) await logSet(day.id, other.id, id, 1, 100, 10);
    await completeWorkout(day.id, other.id, "STANDARD", "PARTIAL");
    expect(await getChangesToKeep(other.id)).toBeNull();
  });

  it("a MOVE round-trips through the native backup; an older backup without one reads unchanged", async () => {
    const { session } = await liveA();
    const older = new File([await db.export()], "synthetic-before-move.json", { type: "application/json" });
    await moveExerciseInSession(session.id, "leg-press", "LAST", "machine-chest-press");
    const backup = new File([await db.export()], "synthetic-move.json", { type: "application/json" });
    await previewAnyRestore(backup); await applyAnyRestore(backup);
    expect(ids((await getWorkoutPlan((await db.workoutSessions.get(session.id))!)).today).at(-1)).toBe("leg-press");
    await previewAnyRestore(older); await applyAnyRestore(older);
    expect(ids((await getWorkoutPlan((await db.workoutSessions.get(session.id))!)).today)).toEqual(ids(WORKOUT_TEMPLATES.A!.exercises));
  });
});
