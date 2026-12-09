import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { logBodyweight, startDay } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getProgressionSuggestion } from "../../src/application/trainQueries";
import { resolveTemplateExercises } from "../../src/application/customTemplateQueries";
import { getWorkoutPlan, swapExerciseInSession } from "../../src/application/workoutChanges";
import {
  canEditPreviousReview, decideBlockSuggestion, saveReviewAnswers, startNextBlockFromReview, undoReviewDecision, acceptBlockSuggestion, changeBlock, comingMonday, endBlock, getBlockReview, getBlockState, getBlockView, lightWeekSessionIds,
  nextBlock, resetBlockSettings, saveBlockSettings, setNormalThisWeek, startBlock, undoBlockChange, undoBlockSuggestion,
} from "../../src/application/trainingBlock";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { blockStartWeight } from "../../src/application/trainingBlock";
import { blockWeekOf, DEFAULT_BLOCK_SETTINGS, isLightWeek, lightSets, validateBlock } from "../../src/domain/workout/trainingBlock";
import { buildBlockReview, type BlockReviewInput } from "../../src/engine/blockReview";
import { archiveCustomTemplate, createCustomTemplate } from "../../src/application/customTemplateCommands";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { getRoutineExerciseChoices } from "../../src/application/routineEditQueries";
import { DEFAULT_STRENGTH_GUARDRAIL } from "../../src/engine/strengthGuardrail";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { getSavedBlockReview, listBlockReviews, updateBlockReview } from "../../src/application/blockReviewHistory";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { parseTrainingBlockSetPayload } from "../../src/persistence/trainingBlockValidation";
import { latestBlockReviewFact } from "../../src/application/alfred/alfredReview";

/** GRAYSON-BLOCK-CYCLE-001 (Gavin, 2026-11-25). "Now" starts Wednesday 2 Dec 2026, 20:00. */
const at = (y: number, m: number, d: number, h = 20) => new Date(y, m, d, h, 0);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(at(2026, 11, 2)); });
afterEach(() => { vi.useRealTimers(); });

describe("the block (domain)", () => {
  it("starts on the coming Monday; weeks count from it; the light week is the last unless turned normal", () => {
    expect(comingMonday(at(2026, 11, 2))).toBe("2026-12-07");
    expect(comingMonday(at(2026, 11, 7))).toBe("2026-12-07");
    const block = { startDate: "2026-12-07", weeks: 5, focus: [], lightLastWeek: true };
    expect(blockWeekOf(block, at(2026, 11, 6))).toBeNull();
    expect(blockWeekOf(block, at(2026, 11, 7))).toBe(1);
    expect(blockWeekOf(block, at(2027, 0, 10))).toBe(5);
    expect(blockWeekOf(block, at(2027, 0, 11))).toBeNull();
    expect(isLightWeek(block, at(2027, 0, 4))).toBe(true);
    expect(isLightWeek({ ...block, normalWeeks: [5] }, at(2027, 0, 4))).toBe(false);
    expect(isLightWeek({ ...block, lightLastWeek: false }, at(2027, 0, 4))).toBe(false);
    expect([1, 2, 3, 4, 5, 6].map((n) => lightSets(n))).toEqual([1, 2, 2, 3, 4, 4]);
    expect(validateBlock({ ...block, startDate: "2026-12-08" })).toMatch(/Monday/);
    expect(validateBlock({ ...block, weeks: 7 })).toMatch(/4 to 6/);
    expect(validateBlock({ ...block, focus: ["Chest", "Back", "Legs", "Core"] })).toMatch(/up to 3/);
  });
});

describe("the review rules (engine)", () => {
  const base: BlockReviewInput = {
    settings: DEFAULT_BLOCK_SETTINGS, focus: [], sessions: { done: 12, planned: 15, skippedByWeekday: { "4": 2, "6": 1 }, weeksRun: 5 },
    mainLifts: [{ routineName: "Workout A", name: "Machine Chest Press", start: 150, end: 160 }], stalls: [], weight: null, focusSets: [],
  };
  it("gives the lines from fixed data, weight only with both weeks", () => {
    const r = buildBlockReview(base);
    expect(r.lines.map((l) => l.text)).toEqual(["Sessions: 12 of 15 planned (80%).", "Main lifts (estimated): Machine Chest Press 150 → 160 lb (up).", "Stalls: none."]);
    expect(buildBlockReview({ ...base, weight: { start: 210, end: 206.5 } }).lines.find((line) => line.kind === "WEIGHT")!.text).toContain("Trend weight: 210 lb → 206.5 lb");
  });
  it("uses the noise band and requires evidence before changing pace", () => {
    const lift = { routineName: "Workout A", name: "Bench", start: 1000 };
    for (const [end, direction] of [[1024, "held"], [1026, "up"], [974, "down"]] as const) {
      expect(buildBlockReview({ ...base, mainLifts: [{ ...lift, end }] }).lines[1]?.text).toContain(`(${direction})`);
    }
    const pace = { target: 0.75, settings: DEFAULT_STRENGTH_GUARDRAIL, finishedWeeks: 5, guardrailFired: false, proteinMet: true };
    const fast = { ...base, pace, weight: { start: 200, end: 190 }, mainLifts: [{ ...lift, end: 950 }, { ...lift, name: "Squat", end: 950 }] };
    expect(buildBlockReview(fast).suggestions[0]).toMatchObject({ kind: "PACE", pace: 0.5 });
    expect(buildBlockReview({ ...fast, weight: null }).suggestions).toEqual([]);
    const higherFloor = { ...pace, target: 0.6, settings: { ...pace.settings, minimumPacePercent: 0.75 } };
    expect(buildBlockReview({ ...fast, pace: higherFloor }).suggestions).toEqual([]);
    expect(buildBlockReview({ ...fast, pace: { ...higherFloor, settings: { ...higherFloor.settings, minimumPacePercent: 0.25 } } }).suggestions[0]).toMatchObject({ kind: "PACE", pace: 0.5 });
    expect(buildBlockReview({ ...fast, pace: { ...pace, target: undefined, settings: { ...pace.settings, slowByPoints: 0.5 } } }).suggestions[0]).toMatchObject({ kind: "PACE", pace: 0.75 });
    expect(buildBlockReview({ ...fast, pace: { ...pace, finishedWeeks: 2 } }).suggestions).toEqual([]);
    expect(buildBlockReview({ ...fast, pace: { ...pace, settings: { ...pace.settings, strengthGuardrailOn: false } } }).suggestions).toEqual([]);
    const steady = { ...fast, weight: { start: 200, end: 196 }, mainLifts: [{ ...lift, end: 1000 }] };
    expect(buildBlockReview(steady).suggestions[0]).toMatchObject({ kind: "PACE", pace: 1 });
    expect(buildBlockReview({ ...steady, pace: { ...pace, guardrailFired: true } }).suggestions).toEqual([]);
    expect(buildBlockReview({ ...steady, pace: { ...pace, proteinMet: false } }).suggestions).toEqual([]);
  });

  it("each rule fires, ranked stalls, sessions, keep, focus; at most three", () => {
    const stall = { routineId: "A", routineName: "Workout A", exerciseId: "pec-deck", name: "Pec Deck", swapTo: { exerciseId: "lib-cable-crossover", name: "Cable Crossover" } };
    const dropStall = { ...stall, exerciseId: "leg-press", name: "Leg Press", swapTo: null };
    const r = buildBlockReview({ ...base, sessions: { done: 9, planned: 15, skippedByWeekday: { "4": 4, "6": 2 }, weeksRun: 5 }, stalls: [stall, dropStall], focus: ["Chest"],
      focusSets: [{ area: "Chest", setsPerWeek: 6, firstExercise: { routineId: "A", exerciseId: "machine-chest-press", name: "Machine Chest Press" } }] });
    expect(r.suggestions.map((s) => s.kind)).toEqual(["SWAP", "DROP", "FEWER_DAYS"]);
    expect(r.suggestions[2]!.text).toBe("One fewer planned day a week: make Thursday a rest day.");
    expect(r.suggestions[2]!.why).toMatch(/9 of 15 .*60%.*under 75%/);
    const keep = buildBlockReview({ ...base, focus: ["Chest"], focusSets: [{ area: "Chest", setsPerWeek: 5, firstExercise: { routineId: "A", exerciseId: "machine-chest-press", name: "Machine Chest Press" } }] });
    // Never "keep as they are" beside a change: KEEP only when nothing else is suggested.
    expect(keep.suggestions.map((s) => s.kind)).toEqual(["ADD_SET"]);
    expect(keep.suggestions[0]!.why).toBe("Chest: 5 direct sets a week, under its starting range of 8.");
    expect(buildBlockReview(base).suggestions).toEqual([]);
    expect(buildBlockReview(base).closing).toMatch(/Nothing needs changing/);
    // A falling lift: no KEEP. Sessions on plan: no FEWER_DAYS.
    expect(buildBlockReview({ ...base, mainLifts: [{ routineName: "A", name: "X", start: 160, end: 150 }] }).suggestions).toEqual([]);
  });
});

describe("start, change, end, UNDO, settings", () => {
  it("one event per change, latest wins, UNDO puts the previous back", async () => {
    const started = await startBlock();
    expect((await getBlockState()).block).toEqual({ startDate: "2026-12-07", weeks: 5, focus: [], lightLastWeek: true });
    expect((await getBlockView()).line).toBe("Block starts Monday, Dec 7");
    vi.setSystemTime(at(2026, 11, 16));
    expect((await getBlockView()).line).toBe("Block · week 2 of 5");
    const changed = await changeBlock({ weeks: 6, focus: ["Chest"] });
    await undoBlockChange(changed);
    expect((await getBlockState()).block?.weeks).toBe(5);
    await expect(undoBlockChange(started)).rejects.toThrow("BLOCK_UNDO_STALE");
    await endBlock();
    expect((await getBlockView()).reviewReady).toBe(true);
    const next = await nextBlock();
    expect((await getBlockState()).block).toMatchObject({ startDate: "2026-12-21", weeks: 5 });
    await undoBlockChange(next);
    await saveBlockSettings({ ...DEFAULT_BLOCK_SETTINGS, sessionsShare: 0.6, focusRanges: { ...DEFAULT_BLOCK_SETTINGS.focusRanges, Back: [6, 10] } });
    expect((await getBlockState()).settings.sessionsShare).toBe(0.6);
    await expect(saveBlockSettings({ ...DEFAULT_BLOCK_SETTINGS, weightDropPercent: 80 })).rejects.toThrow("BLOCK_SETTINGS_INVALID");
    await resetBlockSettings();
    expect((await getBlockState()).settings).toEqual(DEFAULT_BLOCK_SETTINGS);
    for (const e of await db.events.where("type").equals("TRAINING_BLOCK_SET").toArray()) expect(e).toMatchObject({ source: "USER" });
  });
});

describe("the light week", () => {
  it("cuts sets by a third (floor 1) and leaves the routine; NORMAL THIS WEEK restores full sets; never a stall or a miss", async () => {
    await startBlock({ weeks: 4 });
    vi.setSystemTime(at(2026, 11, 29));
    expect((await getBlockView()).lightToday).toBe(true);
    const day = await startDay();
    const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    const plan = await getWorkoutPlan(s);
    expect(plan.today.map((e) => e.sets)).toEqual([2, 2, 2, 2].map((_, i) => lightSets(WORKOUT_TEMPLATES.A!.exercises[i]!.sets)));
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    expect(plan.routine).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    await logSet(day.id, s.id, "machine-chest-press", 1, 100, 6);
    await completeWorkout(day.id, s.id, "STANDARD", "PARTIAL");
    expect((await lightWeekSessionIds()).has(s.id)).toBe(true);
    // The light session's short sets aren't a REDUCE or a miss: it's left out, so there's no history yet.
    expect((await getProgressionSuggestion("A", "STANDARD", "machine-chest-press")).recommendation).toBe("NO_HISTORY");

    await setNormalThisWeek();
    expect((await getBlockView()).lightToday).toBe(false);
    const s2 = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    expect((await getWorkoutPlan(s2)).today.map((e) => e.sets)).toEqual(WORKOUT_TEMPLATES.A!.exercises.map((e) => e.sets));
  });
});

describe("the review and ACCEPT", () => {
  it("assembles sessions, lifts and weight from his records; ACCEPT saves with UNDO; SKIP and no answer change nothing", async () => {
    await startBlock({ weeks: 4, focus: ["Chest"] });
    for (const [d, w] of [[8, 100], [15, 105], [22, 110], [29, 115]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
      await logSet(day.id, s.id, "machine-chest-press", 1, w, 10);
      await completeWorkout(day.id, s.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    const review = (await getBlockReview())!;
    expect(review.lines[0]!.text).toBe("Sessions: 4 done.");
    expect(review.lines[1]!.text).toBe(`Main lifts (estimated): Machine Chest Press ${Math.round(100 * (1 + 10 / 30))} → ${Math.round(110 * (1 + 10 / 30))} lb (up).`);
    expect(review.lines.some((l) => l.kind === "WEIGHT")).toBe(false);
    const add = review.suggestions.find((s) => s.kind === "ADD_SET")!;
    expect(add.text).toBe("Add one set to Machine Chest Press.");
    const before = await db.events.count();
    const undo = await acceptBlockSuggestion(add);
    expect((await resolveTemplateExercises("A", "STANDARD"))[0]!.sets).toBe(4);
    await undoBlockSuggestion(undo);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    const saved = await saveReviewAnswers(review, { joint: [], dislike: [] });
    const kept = await decideBlockSuggestion({ ...review, saved }, add, "KEPT");
    expect(kept.payload.decisions[0]).toMatchObject({ decision: "KEPT" });
    expect((await getBlockReview())?.saved?.payload.decisions).toEqual(kept.payload.decisions);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
    expect(await db.events.count()).toBeGreaterThan(before);
  });

  it("counts the weeks between weigh-ins by lived dates across fall-back", async () => {
    vi.setSystemTime(at(2026, 9, 25));
    await startBlock({ weeks: 4 });
    for (const [month, date, weight] of [[9, 27, 200], [10, 18, 194]] as const) {
      vi.setSystemTime(at(2026, month, date));
      await logBodyweight((await startDay()).id, weight);
    }
    vi.setSystemTime(at(2026, 10, 22));
    const line = (await getBlockReview())!.lines.find((row) => row.kind === "WEIGHT")!.text;
    expect(line).toContain("200 lb → 194 lb, about 1% lost a week");
  });

  it("compares the old and replacement main lifts within the same block after FROM NOW ON", async () => {
    await startBlock({ weeks: 4, lightLastWeek: false });
    const replacement = (await getRoutineExerciseChoices()).find((row) => row.exerciseId === "lib-dumbbell-bench-press")!;
    for (const [d, w] of [[8, 100], [17, 110], [23, 50], [31, 60]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
      if (d === 23) await swapExerciseInSession(session.id, "machine-chest-press", replacement, { scope: "ROUTINE" });
      await logSet(day.id, session.id, d < 23 ? "machine-chest-press" : replacement.exerciseId, 1, w, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    const line = (await getBlockReview())!.lines.find((row) => row.kind === "LIFTS")!.text;
    expect(line).toContain("Machine Chest Press 117 → 128 lb (up)");
    expect(line).toContain(`${replacement.name} 58 → 70 lb (up)`);
  });

  it("uses the permanent swap date even if the old lift last qualified weeks before it", async () => {
    await startBlock({ weeks: 4, lightLastWeek: false });
    const replacement = (await getRoutineExerciseChoices()).find((row) => row.exerciseId === "lib-dumbbell-bench-press")!;
    for (const [d, weight] of [[8, 100], [16, 110], [31, 60]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
      if (d === 31) await swapExerciseInSession(session.id, "machine-chest-press", replacement, { scope: "ROUTINE" });
      await logSet(day.id, session.id, d === 31 ? replacement.exerciseId : "machine-chest-press", 1, weight, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    const line = (await getBlockReview())!.lines.find((row) => row.kind === "LIFTS")!.text;
    expect(line).toContain("Machine Chest Press 117 lb (too few sets to compare)");
    expect(line).not.toContain("117 → 128");
  });

  it("closes the second routine at the same permanent swap without another session on that routine", async () => {
    const oldLift = WORKOUT_TEMPLATES.A!.exercises[0]!;
    const replacement = (await getRoutineExerciseChoices()).find((row) => row.exerciseId === "lib-dumbbell-bench-press")!;
    await saveRoutineEdit("B", { exercises: [oldLift, ...WORKOUT_TEMPLATES.B!.exercises] });
    await startBlock({ weeks: 4, lightLastWeek: false });
    for (const [d, weight] of [[8, 100], [16, 110]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, "B", "STANDARD", { overrideConfirmed: true });
      await logSet(day.id, session.id, oldLift.exerciseId, 1, weight, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2026, 11, 17));
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    await swapExerciseInSession(session.id, oldLift.exerciseId, replacement, { scope: "ROUTINE", alsoIn: ["B"] });
    await logSet(day.id, session.id, replacement.exerciseId, 1, 60, 5);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    vi.setSystemTime(at(2027, 0, 3));
    expect((await getBlockReview())!.lines.find((row) => row.kind === "LIFTS")!.text).toContain("Machine Chest Press 117 → 128 lb (up)");
  });

  it("keeps an archived custom routine's historical main lift in the comparison", async () => {
    const exercise = WORKOUT_TEMPLATES.A!.exercises[0]!;
    const routine = await createCustomTemplate({ name: "Test chest routine", exercises: [exercise] });
    await startBlock({ weeks: 4, lightLastWeek: false });
    for (const [d, weight] of [[8, 100], [29, 110]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, routine.id, "STANDARD", { overrideConfirmed: true });
      await logSet(day.id, session.id, exercise.exerciseId, 1, weight, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    await archiveCustomTemplate(routine.id);
    expect(await resolveTemplateExercises(routine.id, "STANDARD")).toEqual([]);
    expect((await getBlockReview())!.lines.find((row) => row.kind === "LIFTS")!.text).toContain("Machine Chest Press 117 → 128 lb (up)");
  });

  it("keeps review decisions editable until the scheduled block's first lived day", async () => {
    await startBlock({ weeks: 4 });
    vi.setSystemTime(at(2027, 0, 3));
    const review = (await getBlockReview())!;
    const drop = { id: "DROP:leg-press", kind: "DROP" as const, exerciseId: "leg-press", percent: 10, text: "Start lighter", why: "Test drop" };
    const accepted = await decideBlockSuggestion(review, drop, "ACCEPTED");
    await startNextBlockFromReview({ ...review, saved: accepted }, { weekLater: true });
    expect((await getBlockState()).block).toMatchObject({ startDate: "2027-01-11", weightDrops: { "leg-press": 10 } });
    expect(await canEditPreviousReview(review.block.startDate)).toBe(true);
    const prior = (await getBlockReview(undefined, review.block.startDate))!;
    const undone = await undoReviewDecision(prior, drop.id);
    expect((await getBlockState()).block?.weightDrops?.["leg-press"]).toBeUndefined();
    const edited = await decideBlockSuggestion({ ...prior, saved: undone }, { ...drop, percent: 7 }, "EDITED");
    expect((await getBlockState()).block?.weightDrops?.["leg-press"]).toBe(7);
    vi.setSystemTime(at(2027, 0, 11));
    expect(await canEditPreviousReview(review.block.startDate)).toBe(false);
    await expect(undoReviewDecision({ ...prior, saved: edited }, drop.id)).rejects.toThrow("BLOCK_REVIEW_STALE");
    expect((await getBlockState()).block?.weightDrops?.["leg-press"]).toBe(7);
  });

  it("undoes scheduling after editing a drop during the gap and keeps that decision reversible", async () => {
    await startBlock({ weeks: 4 });
    vi.setSystemTime(at(2027, 0, 3));
    const review = (await getBlockReview())!;
    const next = await startNextBlockFromReview(review, { weekLater: true });
    const prior = (await getBlockReview(undefined, review.block.startDate))!;
    const edited = await decideBlockSuggestion(prior, {
      id: "DROP:leg-press", kind: "DROP", exerciseId: "leg-press", percent: 7, text: "Start lighter", why: "Test drop",
    }, "EDITED");
    await undoBlockChange(next);
    expect((await getBlockState()).block).toMatchObject({ startDate: review.block.startDate, pendingDrops: { "leg-press": 7 } });
    await undoReviewDecision({ ...prior, saved: edited }, "DROP:leg-press");
    expect((await getBlockState()).block?.pendingDrops?.["leg-press"]).toBeUndefined();
  });

  it("saves the facts computed with the new answer on the same tap", async () => {
    await startBlock({ weeks: 4, lightLastWeek: false });
    const exercise = WORKOUT_TEMPLATES.A!.exercises[0]!;
    for (const [d, weight] of [[8, 100], [29, 110]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
      await logSet(day.id, session.id, exercise.exerciseId, 1, weight, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    const review = (await getBlockReview())!;
    expect(review.closing).toContain("Nothing needs changing");
    const saved = await saveReviewAnswers(review, { joint: [exercise.exerciseId], dislike: [] });
    expect(saved.payload.closing).toBeUndefined();
    expect((await listBlockReviews())[0]?.payload).toMatchObject({ answers: { joint: [exercise.exerciseId] }, exerciseNames: { [exercise.exerciseId]: exercise.name } });
  });

  it("edits and undoes pace with a saved review, including after a backup round trip", async () => {
    await startBlock();
    vi.setSystemTime(at(2027, 0, 10));
    const review = (await getBlockReview())!;
    const saved = await saveReviewAnswers(review, { joint: [], dislike: [] });
    const edited = await decideBlockSuggestion({ ...review, saved }, {
      id: "PACE", kind: "PACE", pace: 0.6, text: "Set your pace to 0.6% a week.", why: "Test pace decision.",
    }, "EDITED");
    expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBe(0.6);
    const backup = new File([await db.export()], "synthetic-block-review.json", { type: "application/json" });
    await previewAnyRestore(backup);
    await applyAnyRestore(backup);
    expect((await listBlockReviews())[0]?.payload.decisions[0]).toMatchObject({ decision: "EDITED" });
    await undoReviewDecision({ ...review, saved: edited }, "PACE");
    expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBeUndefined();
    expect((await listBlockReviews())[0]?.payload.decisions).toEqual([]);
  });

  it("applies and undoes accepted and edited swaps with their saved decisions", async () => {
    await startBlock();
    vi.setSystemTime(at(2027, 0, 10));
    const review = (await getBlockReview())!;
    const original = WORKOUT_TEMPLATES.A!.exercises[0]!;
    const choices = await getRoutineExerciseChoices();
    let current = review;
    for (const [decision, id] of [["ACCEPTED", "lib-dumbbell-bench-press"], ["EDITED", "lib-barbell-bench-press"]] as const) {
      const to = choices.find((choice) => choice.exerciseId === id)!;
      const saved = await decideBlockSuggestion(current, {
        id: "SWAP:A:chest", kind: "SWAP", routineId: "A", exerciseId: original.exerciseId, to,
        text: `Swap ${original.name} for ${to.name}.`, why: "Test swap",
      }, decision);
      expect(saved.payload.decisions[0]).toMatchObject({ decision, applied: { kind: "ROUTINE" } });
      expect((await resolveTemplateExercises("A", "STANDARD"))[0]?.exerciseId).toBe(id);
      const undone = await undoReviewDecision({ ...current, saved }, "SWAP:A:chest");
      expect((await resolveTemplateExercises("A", "STANDARD"))[0]).toEqual(original);
      expect(undone.payload.decisions).toEqual([]);
      current = { ...review, saved: undone };
    }
  });

  it("rejects an add-set edit that would apply fewer sets than the saved decision says", async () => {
    await startBlock({ weeks: 4, focus: ["Chest"] });
    const original = await resolveTemplateExercises("A", "STANDARD");
    await saveRoutineEdit("A", { exercises: original.map((exercise, index) => index === 0 ? { ...exercise, sets: 8 } : exercise) });
    vi.setSystemTime(at(2026, 11, 8));
    const day = await startDay();
    const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    await logSet(day.id, session.id, original[0]!.exerciseId, 1, 100, 5);
    await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    vi.setSystemTime(at(2027, 0, 3));
    const review = (await getBlockReview())!;
    const add = review.suggestions.find((suggestion) => suggestion.kind === "ADD_SET")!;
    expect(add.maxCount).toBe(2);
    await expect(decideBlockSuggestion(review, { ...add, count: 3 }, "EDITED")).rejects.toThrow("BLOCK_SETS");
    expect((await resolveTemplateExercises("A", "STANDARD"))[0]?.sets).toBe(8);
    expect(await listBlockReviews()).toEqual([]);
  });

  it("undoes two decisions on distinct exercises of the same routine out of order", async () => {
    const [chest, row] = (await resolveTemplateExercises("A", "STANDARD"));
    const first = await acceptBlockSuggestion({ id: "ADD:first", kind: "ADD_SET", routineId: "A", exerciseId: chest!.exerciseId, text: "First", why: "Test decision" });
    const second = await acceptBlockSuggestion({ id: "ADD:second", kind: "ADD_SET", routineId: "A", exerciseId: row!.exerciseId, text: "Second", why: "Test decision" });
    await undoBlockSuggestion(first);
    expect((await resolveTemplateExercises("A", "STANDARD")).slice(0, 2).map((exercise) => exercise.sets)).toEqual([chest!.sets, row!.sets + 1]);
    await undoBlockSuggestion(second);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
  });

  it("undoes accepted lighter starts independently and retains unrelated block changes", async () => {
    await startBlock();
    const first = await acceptBlockSuggestion({ id: "DROP:A", kind: "DROP", exerciseId: "a", percent: 10, text: "A", why: "Test drop" });
    const second = await acceptBlockSuggestion({ id: "DROP:B", kind: "DROP", exerciseId: "b", percent: 15, text: "B", why: "Test drop" });
    await changeBlock({ focus: ["Chest"] });
    await undoBlockSuggestion(first);
    expect((await getBlockState()).block).toMatchObject({ pendingDrops: { b: 15 }, focus: ["Chest"] });
    await undoBlockSuggestion(second);
    expect((await getBlockState()).block).toMatchObject({ pendingDrops: {}, focus: ["Chest"] });
  });

  it("round-trips through the native backup; an older backup imports with no block", async () => {
    const older = new File([await db.export()], "synthetic-before-blocks.json", { type: "application/json" });
    const version = db.verno;
    await startBlock({ weeks: 6, focus: ["Chest", "Triceps"], lightLastWeek: false });
    expect(db.verno).toBe(version);
    const backup = new File([await db.export()], "synthetic-block.json", { type: "application/json" });
    await previewAnyRestore(older); await applyAnyRestore(older);
    expect((await getBlockState()).block).toBeNull();
    await previewAnyRestore(backup); await applyAnyRestore(backup);
    expect((await getBlockState()).block).toMatchObject({ weeks: 6, focus: ["Chest", "Triceps"], lightLastWeek: false });
  });
});

describe("review of #746", () => {
  async function lightWorkout() {
    vi.setSystemTime(at(2026, 11, 29));
    const day = await startDay();
    const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    return { day, s, sets: (await getWorkoutPlan(s)).today.map((e) => e.sets) };
  }
  const full = WORKOUT_TEMPLATES.A!.exercises.map((e) => e.sets);

  it("light week off, the block ended early, or START undone: full sets, and the session counts", async () => {
    await startBlock({ weeks: 4 });
    await changeBlock({ lightLastWeek: false });
    let w = await lightWorkout();
    expect(w.sets).toEqual(full);
    expect((await lightWeekSessionIds()).has(w.s.id)).toBe(false);
    await completeWorkout(w.day.id, w.s.id, "STANDARD", "PARTIAL");
    await db.events.clear(); await db.workoutSessions.clear(); vi.setSystemTime(at(2026, 11, 2));

    await startBlock({ weeks: 4 });
    vi.setSystemTime(at(2026, 11, 16));
    await endBlock();
    w = await lightWorkout();
    expect(w.sets).toEqual(full);
    await completeWorkout(w.day.id, w.s.id, "STANDARD", "PARTIAL");
    await db.events.clear(); await db.workoutSessions.clear(); vi.setSystemTime(at(2026, 11, 2));

    const started = await startBlock({ weeks: 4 });
    await undoBlockChange(started);
    w = await lightWorkout();
    expect(w.sets).toEqual(full);
    expect((await lightWeekSessionIds()).size).toBe(0);
  });

  it("a finished block's light week still counts as light after NEXT BLOCK; UNDO of NEXT keeps it", async () => {
    await startBlock({ weeks: 4 });
    const w = await lightWorkout();
    await completeWorkout(w.day.id, w.s.id, "STANDARD", "PARTIAL");
    vi.setSystemTime(at(2027, 0, 3));
    const next = await nextBlock();
    expect((await lightWeekSessionIds()).has(w.s.id)).toBe(true);
    await undoBlockChange(next);
    expect((await lightWeekSessionIds()).has(w.s.id)).toBe(true);
  });

  it("START A BLOCK after a finished block keeps that block's light week out of progression, and carries its lighter starts", async () => {
    await startBlock({ weeks: 4 });
    const w = await lightWorkout();
    await completeWorkout(w.day.id, w.s.id, "STANDARD", "PARTIAL");
    vi.setSystemTime(at(2027, 0, 3));
    await acceptBlockSuggestion({ id: "DROP:leg-press", kind: "DROP", exerciseId: "leg-press", percent: 10, text: "", why: "" });
    expect((await lightWeekSessionIds()).has(w.s.id)).toBe(true);
    await startBlock({ weeks: 5 });
    expect((await lightWeekSessionIds()).has(w.s.id)).toBe(true);
    vi.setSystemTime(at(2027, 0, 5));
    expect(await blockStartWeight("leg-press", 100, 10)).toBe(90);
  });

  it("an accepted lighter start applies to the next block only, once", async () => {
    await startBlock({ weeks: 4 });
    vi.setSystemTime(at(2027, 0, 3));
    await acceptBlockSuggestion({ id: "DROP:leg-press", kind: "DROP", exerciseId: "leg-press", percent: 10, text: "", why: "" });
    expect(await blockStartWeight("leg-press", 100, 10)).toBeNull();
    await nextBlock();
    vi.setSystemTime(at(2027, 0, 5));
    expect(await blockStartWeight("leg-press", 100, 10)).toBe(90);
    const day = await startDay();
    const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
    await logSet(day.id, s.id, "leg-press", 1, 90, 10);
    expect(await blockStartWeight("leg-press", 100, 10)).toBeNull();
    await completeWorkout(day.id, s.id, "STANDARD", "PARTIAL");
    vi.setSystemTime(at(2027, 1, 1));
    await nextBlock();
    vi.setSystemTime(at(2027, 1, 3));
    expect(await blockStartWeight("leg-press", 100, 10)).toBeNull();
  });

  it("fewer days needs two weeks run and the same day skipped twice", () => {
    const base: BlockReviewInput = { settings: DEFAULT_BLOCK_SETTINGS, focus: [], mainLifts: [], stalls: [], weight: null, focusSets: [],
      sessions: { done: 0, planned: 2, skippedByWeekday: { "4": 1, "6": 1 }, weeksRun: 1 } };
    expect(buildBlockReview(base).suggestions).toEqual([]);
    expect(buildBlockReview({ ...base, sessions: { done: 1, planned: 6, skippedByWeekday: { "4": 2 }, weeksRun: 2 } }).suggestions.map((x) => x.kind)).toEqual(["FEWER_DAYS"]);
  });
});

/** Review of #817: the brief's test list, item by item, where it had no test yet. */
describe("GRAYSON-BLOCK-REVIEW-001 the rest of the test list", () => {
  const lift = { routineName: "Workout A", name: "Bench", exerciseId: "bench", start: 1000 };
  const squat = { routineName: "Workout B", name: "Squat", exerciseId: "squat", start: 1000 };
  const pace = { target: 0.75, settings: DEFAULT_STRENGTH_GUARDRAIL, finishedWeeks: 5, guardrailFired: false, proteinMet: true };
  const base: BlockReviewInput = {
    settings: DEFAULT_BLOCK_SETTINGS, focus: [], sessions: { done: 15, planned: 15, skippedByWeekday: {}, weeksRun: 5 },
    mainLifts: [{ ...lift, end: 1000 }], stalls: [], weight: null, focusSets: [],
  };
  const liftsLine = (input: BlockReviewInput) => buildBlockReview(input).lines.find((line) => line.kind === "LIFTS")!.text;

  it("a non-default noise band changes up, held and down", () => {
    const at4 = { ...base, mainLifts: [{ ...lift, end: 1040 }] };
    expect(liftsLine(at4)).toContain("(up)");
    expect(liftsLine({ ...at4, settings: { ...DEFAULT_BLOCK_SETTINGS, noiseBandPercent: 5 } })).toContain("(held)");
    expect(liftsLine({ ...base, mainLifts: [{ ...lift, end: 985 }], settings: { ...DEFAULT_BLOCK_SETTINGS, noiseBandPercent: 1 } })).toContain("(down)");
  });

  it("the joint and dislike questions switched off give no answer-based rows", () => {
    const moves = [{ exerciseId: "dumbbell-bench", name: "Dumbbell Bench" }];
    const concerns = [
      { kind: "JOINT" as const, routineId: "A", exerciseId: "bench", name: "Bench", moves },
      { kind: "DISLIKE" as const, routineId: "B", exerciseId: "squat", name: "Squat", moves: [{ exerciseId: "leg-press", name: "Leg Press" }] },
    ];
    expect(buildBlockReview({ ...base, concerns }).suggestions.map((s) => s.kind)).toEqual(["JOINT", "DISLIKE"]);
    expect(buildBlockReview({ ...base, concerns, settings: { ...DEFAULT_BLOCK_SETTINGS, askJoint: false } }).suggestions.map((s) => s.kind)).toEqual(["DISLIKE"]);
    expect(buildBlockReview({ ...base, concerns, settings: { ...DEFAULT_BLOCK_SETTINGS, askDislike: false } }).suggestions.map((s) => s.kind)).toEqual(["JOINT"]);
    expect(buildBlockReview({ ...base, concerns, settings: { ...DEFAULT_BLOCK_SETTINGS, askJoint: false, askDislike: false } }).suggestions).toEqual([]);
  });

  it("ranks joint, pace, stall, fewer days, dislike, add set; at most three", () => {
    const all: BlockReviewInput = {
      ...base, pace, weight: { start: 200, end: 190 },
      mainLifts: [{ ...lift, end: 950 }, { ...squat, end: 950 }],
      sessions: { done: 9, planned: 15, skippedByWeekday: { "4": 3 }, weeksRun: 5 },
      stalls: [{ routineId: "A", routineName: "Workout A", exerciseId: "pec-deck", name: "Pec Deck", swapTo: { exerciseId: "lib-cable-crossover", name: "Cable Crossover" } }],
      concerns: [
        { kind: "JOINT", routineId: "A", exerciseId: "bench", name: "Bench", moves: [{ exerciseId: "dumbbell-bench", name: "Dumbbell Bench" }] },
        { kind: "DISLIKE", routineId: "B", exerciseId: "squat", name: "Squat", moves: [{ exerciseId: "leg-press", name: "Leg Press" }] },
      ],
      focus: ["Chest"],
      focusSets: [{ area: "Chest", setsPerWeek: 4, firstExercise: { routineId: "A", exerciseId: "machine-chest-press", name: "Machine Chest Press" } }],
    };
    expect(buildBlockReview(all).suggestions.map((s) => s.kind)).toEqual(["JOINT", "PACE", "SWAP"]);
    // Take the top ones away and the rest follow in order.
    const noJoint = { ...all, concerns: all.concerns!.filter((c) => c.kind !== "JOINT") };
    expect(buildBlockReview(noJoint).suggestions.map((s) => s.kind)).toEqual(["PACE", "SWAP", "FEWER_DAYS"]);
    const { pace: _pace, ...noPace } = noJoint;
    expect(buildBlockReview(noPace).suggestions.map((s) => s.kind)).toEqual(["SWAP", "FEWER_DAYS", "DISLIKE"]);
    expect(buildBlockReview({ ...noPace, stalls: [] }).suggestions.map((s) => s.kind)).toEqual(["FEWER_DAYS", "DISLIKE", "ADD_SET"]);
  });

  it("gives no pace change when the evidence isn't there", () => {
    const two = [{ ...lift, end: 950 }, { ...squat, end: 950 }];
    const fast = { ...base, pace, weight: { start: 200, end: 190 }, mainLifts: two };
    expect(buildBlockReview(fast).suggestions[0]).toMatchObject({ kind: "PACE", pace: 0.5 });
    const kinds = (input: BlockReviewInput) => buildBlockReview(input).suggestions.map((s) => s.kind);
    // Only one of two lifts down.
    expect(kinds({ ...fast, mainLifts: [two[0]!, { ...squat, end: 1000 }] })).toEqual([]);
    // Lifts down, but losing at or under his pace.
    expect(kinds({ ...fast, weight: { start: 200, end: 198 } })).toEqual([]);
    // Already at the floor: nothing slower to offer.
    expect(kinds({ ...fast, pace: { ...pace, target: 0.5 } })).toEqual([]);
    // Faster: held lifts but losing under half his pace, or already at 1.0%, or gaining.
    const held = { ...fast, mainLifts: [{ ...lift, end: 1000 }] };
    expect(kinds({ ...held, weight: { start: 200, end: 199.5 } })).toEqual([]);
    expect(kinds({ ...held, weight: { start: 200, end: 194 }, pace: { ...pace, target: 1 } })).toEqual([]);
    expect(kinds({ ...held, weight: { start: 200, end: 202 } })).toEqual([]);
    // Faster (review 2 of #817): lifts held but already losing faster than his pace (1.25% a week against 0.75%).
    expect(kinds({ ...held })).toEqual([]);
    // Faster: losing inside his band, but a lift fell.
    expect(kinds({ ...fast, weight: { start: 200, end: 195 }, mainLifts: [two[0]!, { ...squat, end: 1000 }] })).toEqual([]);
    // No main lift with data: no pace row either way.
    expect(kinds({ ...fast, mainLifts: [{ ...lift, end: null }] })).toEqual([]);
  });

  it("his lifts-down setting counts only the lifts that have data (review of #817)", () => {
    const fast = { ...base, pace, weight: { start: 200, end: 190 }, settings: { ...DEFAULT_BLOCK_SETTINGS, liftsDownForPace: 3 } };
    // Two lifts compared, both down, his setting 3: every compared lift is down, so the pace row shows.
    expect(buildBlockReview({ ...fast, mainLifts: [{ ...lift, end: 950 }, { ...squat, end: 950 }] }).suggestions[0]).toMatchObject({ kind: "PACE" });
    // Three compared, two down: under his 3.
    const row = { routineName: "Workout C", name: "Row", exerciseId: "row", start: 1000, end: 1000 };
    expect(buildBlockReview({ ...fast, mainLifts: [{ ...lift, end: 950 }, { ...squat, end: 950 }, row] }).suggestions).toEqual([]);
  });

  it("shows sleep only with Garmin coverage and notes partly logged food from 2 weeks", () => {
    const withWeight = { ...base, weight: { start: 210, end: 206 } };
    const line = (input: BlockReviewInput, kind: "SLEEP" | "WEIGHT") => buildBlockReview(input).lines.find((l) => l.kind === kind)?.text;
    expect(line(withWeight, "SLEEP")).toBeUndefined();
    expect(line({ ...withWeight, sleep: { averageHours: 6.84, coveredWeeks: 4, shortWeeks: 2 } }, "SLEEP")).toBe("Sleep averaged 6.8 h a day (Garmin). 2 of 4 weeks under 6.5 h.");
    expect(line({ ...withWeight, sleep: { averageHours: 7, coveredWeeks: 4, shortWeeks: 1 }, settings: { ...DEFAULT_BLOCK_SETTINGS, shortSleepHours: 7.5 } }, "SLEEP")).toContain("under 7.5 h");
    expect(line({ ...withWeight, loggingWeeks: 1 }, "WEIGHT")).not.toContain("partly logged");
    expect(line({ ...withWeight, loggingWeeks: 2 }, "WEIGHT")).toContain("Food was partly logged in 2 weeks.");
  });

  it("a noise band edited in Block settings changes his review, and reset puts 2.5% back", async () => {
    await startBlock({ weeks: 4, lightLastWeek: false });
    const exercise = WORKOUT_TEMPLATES.A!.exercises[0]!;
    // e1RM 117 → 121: +3.4%, up at 2.5%, held at 5%.
    for (const [d, weight] of [[8, 100], [29, 104]] as const) {
      vi.setSystemTime(at(2026, 11, d));
      const day = await startDay();
      const session = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
      await logSet(day.id, session.id, exercise.exerciseId, 1, weight, 5);
      await completeWorkout(day.id, session.id, "STANDARD", "PARTIAL");
    }
    vi.setSystemTime(at(2027, 0, 3));
    const lifts = async () => (await getBlockReview())!.lines.find((l) => l.kind === "LIFTS")!.text;
    expect(await lifts()).toContain("117 → 121 lb (up)");
    await saveBlockSettings({ ...(await getBlockState()).settings, noiseBandPercent: 5 });
    expect((await getBlockState()).settings.noiseBandPercent).toBe(5);
    expect(await lifts()).toContain("117 → 121 lb (held)");
    await resetBlockSettings();
    expect((await getBlockState()).settings).toEqual(DEFAULT_BLOCK_SETTINGS);
    expect(await lifts()).toContain("117 → 121 lb (up)");
  });

  it("an older block-settings payload, from before the review's settings, reads with the defaults", () => {
    const { noiseBandPercent: _n, liftsDownForPace: _l, shortSleepHours: _s, askJoint: _j, askDislike: _d, ...older } = DEFAULT_BLOCK_SETTINGS;
    const parsed = parseTrainingBlockSetPayload({ commandId: "c1", block: null, settings: older, reason: "SETTINGS" });
    expect(parsed?.settings).toMatchObject({ noiseBandPercent: 2.5, liftsDownForPace: 2, shortSleepHours: 6.5, askJoint: true, askDislike: true });
  });

  it("Delta reads the saved review's decisions and note", async () => {
    expect(await latestBlockReviewFact()).toBe("");
    await startBlock();
    vi.setSystemTime(at(2027, 0, 10));
    const review = (await getBlockReview())!;
    const saved = await saveReviewAnswers(review, { joint: [], dislike: [] });
    await decideBlockSuggestion({ ...review, saved }, { id: "PACE", kind: "PACE", pace: 0.6, text: "Set your pace to 0.6% a week.", why: "Test pace decision." }, "EDITED");
    const fact = await latestBlockReviewFact();
    expect(fact).toMatch(/^BLOCK REVIEW RECORD 2026-12-07 to /);
    expect(fact).toContain('"decision":"EDITED"');
    expect(fact).toContain("Set your pace to 0.6% a week.");
    // His one note, saved the way PAST REVIEWS saves it, reaches Delta's fact line.
    const latest = (await getSavedBlockReview("2026-12-07"))!;
    await updateBlockReview(latest.payload, latest.eventId, (current) => ({ ...current, note: "Keep the same split next block." }));
    expect(await latestBlockReviewFact()).toContain('"note":"Keep the same split next block."');
  });
});
