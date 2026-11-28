import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { createCustomTemplate, createCustomTemplateSet, updateCustomTemplate } from "../../src/application/customTemplateCommands";
import { buildSequenceProgramme, getProgrammeView, linkSequenceShortForms, shortDraftInputs } from "../../src/application/trainingProgrammeQueries";
import { getTrainingProgramme, saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { getHomeMoveChoices, getHomeTwinView, proposeHomeTwin, saveHomeTwin } from "../../src/application/homeTwin";
import { getHomeStart } from "../../src/application/homeStart";
import { groupForExercise } from "../../src/application/exerciseByMuscle";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { logIntentEvent } from "../../src/application/intentCommands";
import { startDay } from "../../src/application/commands";
import { startWorkout } from "../../src/application/trainCommands";
import type { SequenceTrainingProgramme } from "../../src/domain/workout/trainingProgramme";

/** GRAYSON-HOME-STRETCH-001 slice C through the application layer. */
beforeEach(async () => { await db.open(); });
afterEach(() => db.close());

describe("the home twin", () => {
  it("BUILD TWIN on Workout A: each lift maps to a home move of the same muscle group; nothing saves until SAVE TWIN", async () => {
    const rows = await proposeHomeTwin("A");
    for (const row of rows) {
      expect(row.to, row.from.name).not.toBeNull();
      expect(groupForExercise(row.to!.exerciseId, []), row.from.name).toBe(groupForExercise(row.from.exerciseId, []));
      expect(row.to!.exerciseId).toMatch(/^home-/);
      expect(row.to!.sets).toBe(row.from.sets);
    }
    expect(rows.map((r) => r.to!.name)).toEqual(["Incline Push-Up", "Incline Push-Up", "Bodyweight Squat", "Close-Grip Push-Up"]);
    expect(await db.customWorkoutTemplates.count()).toBe(0);
    const before = await db.events.count();
    expect((await getHomeTwinView("A"))?.twin).toBeNull();
    expect(await db.events.count()).toBe(before);
  });

  it("SAVE TWIN for a routine outside a sequence: his own bodyweight routine, offered by TRAIN's HOME choice", async () => {
    const { text } = await saveHomeTwin("A", await proposeHomeTwin("A"));
    expect(text).toBe("Workout A · HOME saved. Start it from HOME on TRAIN.");
    const twin = (await getHomeTwinView("A"))!.twin!;
    expect(twin).toMatchObject({ name: "Workout A · HOME", linked: false });
    // The two chest lifts share the one chest home move, sets added: 3 + 3.
    expect(twin.exercises.map((e) => [e.name, e.sets])).toEqual([["Incline Push-Up", 6], ["Bodyweight Squat", 3], ["Close-Grip Push-Up", 2]]);
    expect(await getHomeStart()).toMatchObject({ kind: "DIRECT", homes: [{ name: "Workout A · HOME" }] });
  });

  it("for a sequence member it's that member's HOME form; after an edit, UPDATE TWIN updates it and keeps the programme in step", async () => {
    const gym = await createCustomTemplateSet((["Gym A", "Gym B", "Gym C"] as const).map((name, i) => ({ name, exercises: WORKOUT_TEMPLATES[(["A", "B", "C"] as const)[i]!]!.exercises })));
    await saveTrainingProgramme(buildSequenceProgramme(gym.map((t) => t.id) as [string, string, string], gym), null);
    const rows = await proposeHomeTwin(gym[0]!.id);
    // He changes one pick: the squat becomes a split squat.
    const split = (await getHomeMoveChoices()).find((m) => m.exerciseId === "home-split-squat")!;
    const changed = rows.map((r) => (r.to?.exerciseId === "home-bodyweight-squat" ? { ...r, to: { ...r.to, exerciseId: split.exerciseId, name: split.name } } : r));
    expect((await saveHomeTwin(gym[0]!.id, changed)).text).toBe("Gym A · HOME saved as your HOME A.");
    const view = await getProgrammeView();
    const home = view.sequence!.nextMember!.home!;
    expect(home).toMatchObject({ name: "Gym A · HOME", issue: null });
    expect(await getHomeStart()).toMatchObject({ kind: "LINKED", key: "A", templateId: home.templateId });

    // He edits Gym A (drops the pec deck); UPDATE TWIN rebuilds and saves through the routine editor, in step.
    await saveRoutineEdit(gym[0]!.id, { exercises: gym[0]!.exercises.filter((e) => e.exerciseId !== "pec-deck") });
    const revisionBefore = (await getTrainingProgramme()).id;
    await saveHomeTwin(gym[0]!.id, await proposeHomeTwin(gym[0]!.id));
    const twin = (await getHomeTwinView(gym[0]!.id))!.twin!;
    expect(twin).toMatchObject({ templateId: home.templateId, linked: true });
    expect(twin.exercises.find((e) => e.exerciseId === "home-incline-push-up")!.sets).toBe(3);
    expect((await getTrainingProgramme()).id).not.toBe(revisionBefore);
    expect((await getProgrammeView()).sequence!.nextMember!.home!.issue).toBeNull();
  });

  it("dropping every row saves nothing", async () => {
    await expect(saveHomeTwin("A", [])).rejects.toThrow("A twin needs at least one home move.");
    expect(await db.customWorkoutTemplates.count()).toBe(0);
  });

  it("a refused programme save rolls the new twin back atomically", async () => {
    const gym = await createCustomTemplateSet((["Gym A", "Gym B", "Gym C"] as const).map((name, i) => ({ name, exercises: WORKOUT_TEMPLATES[(["A", "B", "C"] as const)[i]!]!.exercises })));
    await saveTrainingProgramme(buildSequenceProgramme(gym.map((t) => t.id) as [string, string, string], gym), null);
    await updateCustomTemplate(gym[0]!.id, { name: "Gym A changed elsewhere" });
    const before = await db.customWorkoutTemplates.count();
    await expect(saveHomeTwin(gym[0]!.id, await proposeHomeTwin(gym[0]!.id))).rejects.toThrow("A sequence template changed");
    expect(await db.customWorkoutTemplates.count()).toBe(before);
    expect((await db.customWorkoutTemplates.toArray()).some((t) => t.homeTwinSourceTemplateId === gym[0]!.id)).toBe(false);
  });

  it("refuses to invent the next member when the sequence is UNKNOWN", async () => {
    const gym = await createCustomTemplateSet((["Gym A", "Gym B", "Gym C"] as const).map((name, i) => ({ name, exercises: WORKOUT_TEMPLATES[(["A", "B", "C"] as const)[i]!]!.exercises })));
    await saveTrainingProgramme(buildSequenceProgramme(gym.map((t) => t.id) as [string, string, string], gym), null);
    await logIntentEvent("WORKOUT_COMPLETED", { incomplete: true }, "USER", "unknown-sequence-test", {});
    expect((await getProgrammeView()).sequence?.status).toBe("UNKNOWN");
    const before = await db.customWorkoutTemplates.count();
    await expect(saveHomeTwin(gym[0]!.id, await proposeHomeTwin(gym[0]!.id))).rejects.toThrow("next workout is unknown");
    expect(await db.customWorkoutTemplates.count()).toBe(before);
  });

  it("refuses a member twin while a linked workout is in progress", async () => {
    const gym = await createCustomTemplateSet((["Gym A", "Gym B", "Gym C"] as const).map((name, i) => ({ name, exercises: WORKOUT_TEMPLATES[(["A", "B", "C"] as const)[i]!]!.exercises })));
    const activation = await saveTrainingProgramme(buildSequenceProgramme(gym.map((t) => t.id) as [string, string, string], gym), null);
    const shorts = await createCustomTemplateSet(shortDraftInputs(activation.programme as SequenceTrainingProgramme));
    const linked = await saveTrainingProgramme(linkSequenceShortForms(activation.programme as SequenceTrainingProgramme, shorts.map((t) => t.id) as [string, string, string], shorts), activation.id);
    const day = await startDay();
    await startWorkout(day.id, shorts[0]!.id, "STANDARD", { overrideConfirmed: true, programmeContext: { programmeRevisionId: linked.id!, memberKey: "A", parentTemplateId: gym[0]!.id, form: "SHORT" } });
    const before = await db.customWorkoutTemplates.count();
    await expect(saveHomeTwin(gym[1]!.id, await proposeHomeTwin(gym[1]!.id))).rejects.toThrow("ROUTINE_WORKOUT_IN_PROGRESS");
    expect(await db.customWorkoutTemplates.count()).toBe(before);
  });

  it("keeps a non-member twin linked by source id when the source is renamed", async () => {
    const source = await createCustomTemplate({ name: "Push Day", exercises: WORKOUT_TEMPLATES.A!.exercises });
    const first = await saveHomeTwin(source.id, await proposeHomeTwin(source.id));
    await updateCustomTemplate(source.id, { name: "Push" });
    expect((await getHomeTwinView(source.id))!.twin!.templateId).toBe(first.twinTemplateId);
    await saveHomeTwin(source.id, await proposeHomeTwin(source.id));
    const twins = (await db.customWorkoutTemplates.toArray()).filter((t) => t.homeTwinSourceTemplateId === source.id);
    expect(twins).toHaveLength(1);
    expect(twins[0]).toMatchObject({ id: first.twinTemplateId, name: "Push · HOME" });
  });

  it("adopts a pre-provenance Slice C twin without duplicating it, but never claims a loaded name collision", async () => {
    const source = await createCustomTemplate({ name: "Push Day", exercises: WORKOUT_TEMPLATES.A!.exercises });
    const oldTwin = await createCustomTemplate({ name: "Push Day · HOME", exercises: (await proposeHomeTwin(source.id)).flatMap((row) => row.to ? [row.to] : []) });
    expect((await getHomeTwinView(source.id))!.twin).toMatchObject({ templateId: oldTwin.id, legacy: true });
    await saveHomeTwin(source.id, await proposeHomeTwin(source.id));
    expect((await db.customWorkoutTemplates.toArray()).filter((t) => t.homeTwinSourceTemplateId === source.id)).toHaveLength(1);
    expect(await db.customWorkoutTemplates.count()).toBe(2);

    const loadedSource = await createCustomTemplate({ name: "Pull Day", exercises: WORKOUT_TEMPLATES.B!.exercises });
    const collision = await createCustomTemplate({ name: "Pull Day · HOME", exercises: WORKOUT_TEMPLATES.C!.exercises });
    expect((await getHomeTwinView(loadedSource.id))!.twin).toBeNull();
    await saveHomeTwin(loadedSource.id, await proposeHomeTwin(loadedSource.id));
    expect((await db.customWorkoutTemplates.get(collision.id))!.exercises).toEqual(WORKOUT_TEMPLATES.C!.exercises);
  });
});
