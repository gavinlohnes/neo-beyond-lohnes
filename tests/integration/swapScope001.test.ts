import { describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { resolveTemplateExercises } from "../../src/application/customTemplateQueries";
import { createCustomTemplate } from "../../src/application/customTemplateCommands";
import { undoRoutineEdit } from "../../src/application/routineEditCommands";
import { getRoutineExerciseChoices } from "../../src/application/routineEditQueries";
import {
  addExerciseToSession,
  getChangesToKeep,
  getSwapSaved,
  getSwapScopeOptions,
  getWorkoutPlan,
  keepWorkoutChanges,
  swapExerciseInSession,
  undoSwapSaved,
} from "../../src/application/workoutChanges";
import { routineStillToAsk } from "../../src/domain/workout/workoutChanges";
import { WORKOUT_TEMPLATES, type ExercisePrescription } from "../../src/domain/workout/types";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

/**
 * GRAYSON-SWAP-SCOPE-001 (L11): at the swap he picks TODAY ONLY or FROM NOW ON. FROM NOW ON saves into the routine at
 * once (and into another routine with the same exercise when he says so), with one UNDO. The end card asks only about
 * what he hasn't decided.
 */
const ids = (list: readonly { exerciseId: string }[]) => list.map((ex) => ex.exerciseId);
const choice = async (id: string) => (await getRoutineExerciseChoices()).find((c) => c.exerciseId === id)!;
async function live(templateId: "A" | "B" | "C" = "A", type: "STANDARD" | "REDUCED" = "STANDARD") {
  const day = await startDay();
  const session = await startWorkout(day.id, templateId, type, { overrideConfirmed: true });
  return { day, session };
}
const swapEvents = async () => db.events.where("type").equals("WORKOUT_PLAN_CHANGED").toArray();

describe("TODAY ONLY", () => {
  it("swaps today, leaves the routine as it was, and the end card doesn't ask", async () => {
    const { day, session } = await live();
    await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "TODAY" });
    expect(ids((await getWorkoutPlan(session)).today)).toContain("lib-dumbbell-bench-press");
    for (const [id, n] of [["machine-chest-press", 1], ["pec-deck", 1], ["lib-dumbbell-bench-press", 1], ["triceps-pressdown", 1]] as const) await logSet(day.id, session.id, id, n, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    expect(await getChangesToKeep(session.id)).toBeNull();
    expect((await swapEvents())[0]!.payload).toMatchObject({ change: { kind: "SWAP", scope: "TODAY" } });
  });

  it("an older swap with no choice still asks, as before", async () => {
    const { day, session } = await live();
    await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"));
    await logSet(day.id, session.id, "machine-chest-press", 1, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    expect(ids((await getChangesToKeep(session.id))!)).toContain("lib-dumbbell-bench-press");
  });
});

describe("FROM NOW ON", () => {
  it("saves into the routine in the same slot with its sets and rest, and UNDO puts it back while today's swap stays", async () => {
    const { session } = await live();
    const eventId = await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" });
    const routine = await resolveTemplateExercises("A", "STANDARD");
    expect(ids(routine)).toEqual(["machine-chest-press", "pec-deck", "lib-dumbbell-bench-press", "triceps-pressdown"]);
    const slot = WORKOUT_TEMPLATES.A!.exercises[2]!;
    expect(routine[2]).toMatchObject({ exerciseId: "lib-dumbbell-bench-press", sets: slot.sets });
    expect(routine[2]!.restSeconds).toBe(slot.restSeconds);
    const saved = await getSwapSaved(eventId);
    expect(saved).toEqual([expect.objectContaining({ templateId: "A", name: "Workout A" })]);
    // Today's plan is the swap, once (not twice through the routine change).
    expect(ids((await getWorkoutPlan(session)).today)).toEqual(["machine-chest-press", "pec-deck", "lib-dumbbell-bench-press", "triceps-pressdown"]);

    await undoSwapSaved(saved);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    expect(ids((await getWorkoutPlan(session)).today)).toContain("lib-dumbbell-bench-press");
  });

  it("the end card skips a saved swap, and an undone one counts as today only", async () => {
    const { day, session } = await live();
    const eventId = await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" });
    for (const [id, n] of [["machine-chest-press", 1], ["pec-deck", 1], ["lib-dumbbell-bench-press", 1], ["triceps-pressdown", 1]] as const) await logSet(day.id, session.id, id, n, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");
    expect(await getChangesToKeep(session.id)).toBeNull();
    await undoSwapSaved(await getSwapSaved(eventId));
    expect(await getChangesToKeep(session.id)).toBeNull();
  });

  it("an add still asks at the end, and KEEP keeps the saved swap too", async () => {
    const { day, session } = await live();
    await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" });
    await addExerciseToSession(session.id, await choice("lib-barbell-bench-press"));
    await logSet(day.id, session.id, "machine-chest-press", 1, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    const ask = await getChangesToKeep(session.id);
    expect(ids(ask!)).toEqual(["machine-chest-press", "pec-deck", "lib-dumbbell-bench-press", "triceps-pressdown", "lib-barbell-bench-press"]);
    await keepWorkoutChanges(session.id);
    expect(ids(await resolveTemplateExercises("A", "STANDARD"))).toEqual(ids(ask!));
  });

  it("is refused when the exercise isn't in the routine (an exercise added today), and nothing is written", async () => {
    const { session } = await live();
    await addExerciseToSession(session.id, await choice("lib-barbell-bench-press"));
    expect((await getSwapScopeOptions(session.id, "lib-barbell-bench-press")).todayOnlyBecause).toMatch(/^Not in Workout A's routine/);
    const before = (await swapEvents()).length;
    await expect(swapExerciseInSession(session.id, "lib-barbell-bench-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" })).rejects.toThrow("ROUTINE_SWAP_NOT_IN");
    expect((await swapEvents()).length).toBe(before);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
  });

  it("a REDUCED workout next time takes the saved swap", async () => {
    const { day, session } = await live();
    await swapExerciseInSession(session.id, "machine-chest-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" });
    await logSet(day.id, session.id, "lib-dumbbell-bench-press", 1, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    expect(ids(await resolveTemplateExercises("A", "REDUCED"))[0]).toBe("lib-dumbbell-bench-press");
  });
});

describe("review of #812", () => {
  it("a today-only swap of an exercise added today stays undecided: KEEP saves what he did, not the move swapped away", async () => {
    const { day, session } = await live();
    await addExerciseToSession(session.id, await choice("lib-barbell-bench-press"));
    await swapExerciseInSession(session.id, "lib-barbell-bench-press", await choice("lib-dumbbell-bench-press"), { scope: "TODAY" });
    await logSet(day.id, session.id, "machine-chest-press", 1, 50, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    const ask = ids((await getChangesToKeep(session.id))!);
    expect(ask).toContain("lib-dumbbell-bench-press");
    expect(ask).not.toContain("lib-barbell-bench-press");
  });

  it("FROM NOW ON into a routine with a long name is read back: today's plan, UNDO and History all see it", async () => {
    const name = "My very long routine name ".repeat(4).trim();
    const template = await createCustomTemplate({ name, exercises: WORKOUT_TEMPLATES.A!.exercises });
    const day = await startDay();
    const session = await startWorkout(day.id, template.id, "STANDARD", { overrideConfirmed: true });
    const eventId = await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE" });
    expect(ids((await getWorkoutPlan(session)).today)).toContain("lib-dumbbell-bench-press");
    const saved = await getSwapSaved(eventId);
    expect(saved).toEqual([expect.objectContaining({ templateId: template.id, name })]);
    await undoSwapSaved(saved);
    expect(ids(await resolveTemplateExercises(template.id, "STANDARD"))).toContain("leg-press");
  });
});

describe("also in another routine", () => {
  it("offers \"Also in Workout C\" only when the exercise is in another routine", async () => {
    const { session } = await live();
    expect((await getSwapScopeOptions(session.id, "triceps-pressdown")).alsoIn).toEqual([{ templateId: "C", name: "Workout C" }]);
    expect((await getSwapScopeOptions(session.id, "leg-press")).alsoIn).toEqual([]);
  });

  it("JUST A changes A only; A AND C changes both; one UNDO puts both back", async () => {
    const pick = await choice("lib-dumbbell-bench-press");
    const first = await live();
    await swapExerciseInSession(first.session.id, "triceps-pressdown", pick, { scope: "ROUTINE" });
    expect(ids(await resolveTemplateExercises("C", "STANDARD"))).toEqual(ids(WORKOUT_TEMPLATES.C!.exercises));
    await undoSwapSaved(await getSwapSaved((await swapEvents()).at(-1)!.id));
    await logSet(first.day.id, first.session.id, "machine-chest-press", 1, 50, 10);
    await completeWorkout(first.day.id, first.session.id, "STANDARD", "PARTIAL");

    const second = await live();
    const eventId = await swapExerciseInSession(second.session.id, "triceps-pressdown", pick, { scope: "ROUTINE", alsoIn: ["C"] });
    expect(ids(await resolveTemplateExercises("A", "STANDARD"))).toContain("lib-dumbbell-bench-press");
    expect(ids(await resolveTemplateExercises("C", "STANDARD"))).toEqual(["machine-shoulder-press", "preacher-curl", "lib-dumbbell-bench-press", "reverse-pec-deck"]);
    const saved = await getSwapSaved(eventId);
    expect(saved.map((s) => s.name)).toEqual(["Workout A", "Workout C"]);
    await undoSwapSaved(saved);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    expect(await resolveTemplateExercises("C", "STANDARD")).toEqual(WORKOUT_TEMPLATES.C!.exercises);
  });

  it("UNDO is refused once a routine changed since, and nothing goes back", async () => {
    const { session } = await live();
    const eventId = await swapExerciseInSession(session.id, "triceps-pressdown", await choice("lib-dumbbell-bench-press"), { scope: "ROUTINE", alsoIn: ["C"] });
    const saved = await getSwapSaved(eventId);
    const c = saved.find((s) => s.templateId === "C")!;
    await undoRoutineEdit(c.eventId);
    await expect(undoSwapSaved(saved)).rejects.toThrow("ROUTINE_UNDO_STALE");
    expect(ids(await resolveTemplateExercises("A", "STANDARD"))).toContain("lib-dumbbell-bench-press");
  });
});

describe("History", () => {
  it("marks a swap today only, or saved to its routines", async () => {
    const { session } = await live();
    await swapExerciseInSession(session.id, "leg-press", await choice("lib-dumbbell-bench-press"), { scope: "TODAY" });
    await swapExerciseInSession(session.id, "triceps-pressdown", await choice("lib-barbell-bench-press"), { scope: "ROUTINE", alsoIn: ["C"] });
    const [today, saved] = (await swapEvents()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    expect(describeEvent(today!)).toMatch(/\(today only\)\.$/);
    expect(describeEvent(saved!)).toMatch(/\(saved to Workout A and Workout C\)\.$/);
  });
});

describe("routineStillToAsk (pure)", () => {
  const ex = (exerciseId: string): ExercisePrescription => ({ exerciseId, name: exerciseId, sets: 3, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5 });
  const base = [ex("a"), ex("b"), ex("c")];
  const set = (exerciseId: string, minute: number) => ({ exerciseId, recordedAt: `2026-12-07T10:${String(minute).padStart(2, "0")}:00.000Z` });

  it("a chain of today-only swaps keeps the first exercise's place in the order", () => {
    const changes = [
      { kind: "SWAP" as const, fromExerciseId: "b", exercise: ex("x"), keptSets: 0, scope: "TODAY" as const },
      { kind: "SWAP" as const, fromExerciseId: "x", exercise: ex("y"), keptSets: 0, scope: "TODAY" as const },
    ];
    expect(routineStillToAsk(base, changes, [set("a", 1), set("y", 2), set("c", 3)], () => true)).toBeNull();
  });

  it("order done still asks", () => {
    const changes = [{ kind: "SWAP" as const, fromExerciseId: "b", exercise: ex("x"), keptSets: 0, scope: "TODAY" as const }];
    expect(ids(routineStillToAsk(base, changes, [set("c", 1), set("x", 2), set("a", 3)], () => true)!)).toEqual(["c", "b", "a"]);
  });
});
