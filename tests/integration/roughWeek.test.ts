import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endDay, logBodyweight, startDay, submitCheckIn } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getProgressionSuggestion } from "../../src/application/trainQueries";
import { getWorkoutPlan } from "../../src/application/workoutChanges";
import { getBlockReview, getBlockState, startBlock } from "../../src/application/trainingBlock";
import { createCustomTemplate } from "../../src/application/customTemplateCommands";
import { saveNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { getBodyweightHistory } from "../../src/application/bodyTrendQueries";
import { getStrengthGuardrail } from "../../src/application/strengthGuardrailQueries";
import { getEffectiveWorkoutSessions } from "../../src/application/effectiveSessions";
import { changeRoughWeek, endRoughWeekNow, leaveOutSoreArea, removeRoughWeek, saveRoughWeek, undoRoughWeek } from "../../src/application/roughWeekCommands";
import {
  getEaseBack, getRepeatTemplate, getRoughWeekState, getRoughWeekToday, listRoughWeeks, livedToday, offerRoughWeekDraft, roughAreaOf, roughWeekFact,
  roughWeekSessionIds, takeRoughWeekDraft,
} from "../../src/application/roughWeekQueries";
import { getRoughWeekPlan } from "../../src/application/roughWeekPlan";
import { REGISTRY } from "../../src/application/alfred/alfredTools";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { db } from "../../src/persistence/db";
import { blockLastDay, blockWeekOf } from "../../src/domain/workout/trainingBlock";
import {
  addRoughDays, coveredDays, coversDay, defaultRoughWeek, lastCoveredDay, ROUGH_COME_BACK_LABEL, ROUGH_DEFAULTS, ROUGH_KEEP_LABEL, ROUGH_KEEP_WHY,
  ROUGH_NEVER_WORDS, ROUGH_REASONS, ROUGH_REASON_LABEL, roughWeekLine, validateRoughWeek, type RoughWeek,
} from "../../src/domain/workout/roughWeek";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): plan a rough week. "Now" starts Wednesday 9 Dec 2026, 20:00 (lived day Dec 9).
 * The brief's test list, one block each.
 */
const at = (y: number, m: number, d: number, h = 20, min = 0) => new Date(y, m, d, h, min);
const dec = (d: number, h = 20, min = 0) => at(2026, 11, d, h, min);
const go = (d: Date) => vi.setSystemTime(d);
let n = 0;
const rough = (reason: RoughWeek["reason"], over: Partial<RoughWeek> = {}): RoughWeek => ({ ...defaultRoughWeek(`rw-${++n}`, reason, livedToday(new Date())), ...over });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(dec(9));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

const A = WORKOUT_TEMPLATES.A!;

/** A finished workout on lived day `day` (December): every exercise at its top reps, so each would go up. */
async function workout(day: number, templateId = "A", weight = 100) {
  go(dec(day, 16, 31));
  const d = await startDay(dec(day, 16, 31).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  go(dec(day, 18));
  const s = await startWorkout(d.id, templateId, "STANDARD");
  const exercises = WORKOUT_TEMPLATES[templateId]!.exercises;
  let minute = 1;
  for (const ex of exercises) for (let set = 1; set <= ex.sets; set++) { go(dec(day, 18, minute++)); await logSet(d.id, s.id, ex.exerciseId, set, weight, ex.repRangeHigh); }
  go(dec(day, 19, 30));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  go(dec(day + 1, 16, 29));
  await endDay(d.id);
  return s;
}

describe("the record (domain)", () => {
  it("each reason's defaults", () => {
    const expected = { SICK: [5, "REST", "EASE_BACK"], SORE: [7, "AROUND", "EASE_BACK"], SLAMMED: [7, "SHORT", "PICK_UP"], AWAY: [7, "HOME", "PICK_UP"], ROUGH: [5, "SHORT", "PICK_UP"] } as const;
    for (const reason of ROUGH_REASONS) {
      const rw = defaultRoughWeek("x", reason, "2026-12-09");
      expect([coveredDays(rw), rw.keep, rw.comeBack]).toEqual(expected[reason]);
      expect(rw.startDate).toBe("2026-12-09");
      expect(rw.pushBlockEnd).toBe(false);
    }
    expect(ROUGH_DEFAULTS.AWAY.pickDates).toBe(true);
  });

  it("covers lived days, 16:30 to 16:30, across a DST change", () => {
    // US clocks spring forward on Sunday 14 March 2027.
    const rw = { ...defaultRoughWeek("x", "SICK", "2027-03-12"), endDate: addRoughDays("2027-03-12", 4) };
    expect(rw.endDate).toBe("2027-03-16");
    expect(coveredDays(rw)).toBe(5);
    expect(["2027-03-11", "2027-03-12", "2027-03-14", "2027-03-16", "2027-03-17"].map((d) => coversDay(rw, d))).toEqual([false, true, true, true, false]);
    // Before 16:30 it's still the lived day before, on either side of the change.
    expect(livedToday(at(2027, 2, 14, 10))).toBe("2027-03-13");
    expect(livedToday(at(2027, 2, 14, 17))).toBe("2027-03-14");
    expect(livedToday(at(2027, 2, 17, 16, 29))).toBe("2027-03-16");
    expect(coversDay(rw, livedToday(at(2027, 2, 17, 16, 29)))).toBe(true);
    expect(coversDay(rw, livedToday(at(2027, 2, 17, 16, 31)))).toBe(false);
  });

  it("checks the plan in plain words", () => {
    expect(validateRoughWeek({ ...defaultRoughWeek("x", "SORE", "2026-12-09") })).toMatch(/sore area/);
    expect(validateRoughWeek({ ...defaultRoughWeek("x", "SICK", "2026-12-09"), endDate: "2026-12-23" })).toMatch(/up to 14 days/);
    expect(validateRoughWeek({ ...defaultRoughWeek("x", "SICK", "2026-12-09"), keep: "AROUND" })).toMatch(/AROUND IT needs the sore area/);
    expect(validateRoughWeek({ ...defaultRoughWeek("x", "SORE", "2026-12-09"), areas: ["Chest"] })).toBeNull();
  });

  it("copy holds none of the words under Never", () => {
    const copy = [
      ...Object.values(ROUGH_KEEP_WHY), ...Object.values(ROUGH_KEEP_LABEL), ...Object.values(ROUGH_COME_BACK_LABEL), ...Object.values(ROUGH_REASON_LABEL),
      ...ROUGH_REASONS.map((reason) => roughWeekLine(defaultRoughWeek("x", reason, "2026-12-09"), "2026-12-09")!),
      ...["SAVE", "CHANGE", "REMOVE", "UNDO"].map((action) => describeEvent({ type: "ROUGH_WEEK_SET", payload: { action } } as never)),
      describeEvent({ type: "ROUGH_WEEK_ENDED", payload: {} } as never),
    ];
    for (const text of copy) for (const never of ROUGH_NEVER_WORDS) expect(text).not.toMatch(never);
    expect(roughWeekLine(defaultRoughWeek("x", "SICK", "2026-12-09"), "2026-12-09")).toBe("Rough week (sick) until Sun. Rest, then ease back.");
    expect(roughWeekLine(defaultRoughWeek("x", "ROUGH", "2026-12-09"), "2026-12-09")).toBe("Rough week until Sun. Short forms, then pick up where you were.");
  });
});

describe("SAVE, CHANGE, END IT NOW, REMOVE and UNDO", () => {
  it("each writes one event; UNDO puts the plan back", async () => {
    const first = await saveRoughWeek(rough("SICK"));
    const today = await getRoughWeekToday();
    expect(today).toMatchObject({ line: "Rough week (sick) until Sun. Rest, then ease back.", plan: { keep: "REST" } });
    expect((await getRoughWeekPlan("A")).rest).toBe(true);

    // Two rough weeks can't cover the same day, and none starts in the past.
    await expect(saveRoughWeek(rough("SLAMMED", { startDate: "2026-12-12", endDate: "2026-12-14" }))).rejects.toThrow("ROUGH_WEEK_OVERLAP");
    await expect(saveRoughWeek(rough("SLAMMED", { startDate: "2026-12-08", endDate: "2026-12-08" }))).rejects.toThrow("ROUGH_WEEK_PAST");

    const id = today!.roughWeek.id;
    const changed = await changeRoughWeek({ ...today!.roughWeek, keep: "SHORT" });
    expect((await getRoughWeekToday())!.plan).toEqual({ keep: "SHORT" });
    await undoRoughWeek(changed);
    expect((await getRoughWeekToday())!.plan).toEqual({ keep: "REST" });

    go(dec(11));
    const ended = await endRoughWeekNow(id);
    const after = (await listRoughWeeks())[0]!.roughWeek;
    expect(lastCoveredDay(after)).toBe("2026-12-10");
    expect(await getRoughWeekToday()).toBeNull();
    await undoRoughWeek(ended);
    expect(lastCoveredDay((await listRoughWeeks())[0]!.roughWeek)).toBe("2026-12-13");
    await expect(undoRoughWeek(ended)).rejects.toThrow("ROUGH_WEEK_UNDO_STALE");

    const removed = await removeRoughWeek(id);
    expect(await listRoughWeeks()).toEqual([]);
    await undoRoughWeek(removed);
    expect(await listRoughWeeks()).toHaveLength(1);

    // UNDO of the very first SAVE (once nothing else changed it) removes it.
    const { history } = await getRoughWeekState();
    expect(history.map((row) => row.type === "SET" ? row.payload.action : "ENDED")).toEqual(["SAVE", "CHANGE", "UNDO", "ENDED", "UNDO", "REMOVE", "UNDO"]);
    const another = await saveRoughWeek(rough("AWAY", { startDate: "2026-12-20", endDate: "2026-12-22" }));
    await undoRoughWeek(another);
    expect((await listRoughWeeks()).map(({ roughWeek }) => roughWeek.reason)).toEqual(["SICK"]);
    void first;
  });

  it("the backup round-trips both events", async () => {
    const saved = await saveRoughWeek(rough("SORE", { areas: ["Chest", "Shoulders"], pushBlockEnd: false }));
    go(dec(10));
    await endRoughWeekNow((await listRoughWeeks())[0]!.roughWeek.id);
    const version = db.verno;
    const backup = new File([await db.export()], "synthetic-rough-week.json", { type: "application/json" });
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    expect(await listRoughWeeks()).toEqual([]);
    await previewAnyRestore(backup);
    await applyAnyRestore(backup);
    const [row] = await listRoughWeeks();
    expect(row!.roughWeek).toMatchObject({ reason: "SORE", areas: ["Chest", "Shoulders"], keep: "AROUND", endedOn: "2026-12-10" });
    expect((await getRoughWeekState()).history.map((h) => h.type)).toEqual(["SET", "ENDED"]);
    expect(db.verno).toBe(version);
    void saved;
  });
});

describe("what TRAIN plans on covered days, always at full weight", () => {
  it("SHORT plans the short form for up to 2 sessions, then rest", async () => {
    await saveRoughWeek(rough("SLAMMED"));
    expect(await getRoughWeekPlan("A")).toMatchObject({ rest: false, variant: "REDUCED", templateId: null });
    expect((await getRoughWeekToday())!.why).toBe("Short form: two main lifts, same weight. That's enough to keep strength for a week.");
    await workout(9); await workout(10, "B");
    go(dec(11));
    expect(await getRoughWeekPlan("C")).toMatchObject({ rest: true, variant: null });
  });

  it("HOME plans his home form, or says there isn't one yet", async () => {
    await saveRoughWeek(rough("AWAY"));
    expect(await getRoughWeekPlan("A")).toMatchObject({ templateId: null, noHomeForm: true });
    const twin = await createCustomTemplate({ name: "Workout A · HOME", homeTwinSourceTemplateId: "A",
      exercises: [{ exerciseId: "home-push-up", name: "Push-up", sets: 3, repRangeLow: 8, repRangeHigh: 15, incrementLbs: 0 }] });
    expect(await getRoughWeekPlan("A")).toMatchObject({ templateId: twin.id, noHomeForm: false });
  });

  it("AROUND IT leaves out only the sore area's exercises; the rest keep their weights", async () => {
    await workout(7);
    go(dec(9));
    await saveRoughWeek(rough("SORE", { areas: ["Chest"] }));
    const plan = await getRoughWeekPlan("A");
    expect(plan.leaveOut).toEqual(["Chest"]);
    const groups = await Promise.all(A.exercises.map(async (ex) => [ex.exerciseId, await roughAreaOf(ex.exerciseId)] as const));
    const chest = groups.filter(([, g]) => g === "Chest").map(([id]) => id);
    const kept = groups.filter(([, g]) => g !== "Chest").map(([id]) => id);
    expect(chest.length).toBeGreaterThan(0);
    expect(kept.length).toBeGreaterThan(0);
    const before = await Promise.all(kept.map((id) => getProgressionSuggestion("A", "STANDARD", id)));
    const day = await startDay(dec(9, 20).toISOString());
    const session = await startWorkout(day.id, "A", "STANDARD");
    const out = await leaveOutSoreArea(session.id, ["Chest"]);
    expect(out).toHaveLength(chest.length);
    expect((await getWorkoutPlan(session)).today.map((e) => e.exerciseId)).toEqual(kept);
    // Same load on what's left (no easing during the rough week itself).
    const during = await Promise.all(kept.map((id) => getProgressionSuggestion("A", "STANDARD", id)));
    expect(during.map((s) => s.suggestedNextWeight)).toEqual(before.map((s) => s.suggestedNextWeight));
    expect(during.every((s) => s.recommendation !== "RE_ENTRY")).toBe(true);
  });
});

describe("how he comes back", () => {
  it("EASE BACK uses RE_ENTRY's loads on the first session back, under 14 days; PICK UP doesn't", async () => {
    await workout(7);
    go(dec(9));
    const [first] = A.exercises;
    const saved = await saveRoughWeek(rough("SICK", { endDate: "2026-12-11" }));
    go(dec(12));
    expect(await getEaseBack()).toBe("ALL");
    const eased = await getProgressionSuggestion("A", "STANDARD", first!.exerciseId);
    expect(eased.recommendation).toBe("RE_ENTRY");
    expect(eased.reason).toMatch(/^Easing back after your rough week — suggests \d+lb \(about 90% of 100lb\)/);
    expect(eased.daysSinceLastPerformed).toBe(5);
    // PICK UP WHERE I WAS: the usual suggestion.
    const id = (await listRoughWeeks())[0]!.roughWeek.id;
    await changeRoughWeek({ ...(await listRoughWeeks())[0]!.roughWeek, id, comeBack: "PICK_UP" });
    expect((await getProgressionSuggestion("A", "STANDARD", first!.exerciseId)).recommendation).toBe("INCREASE");
    // After the first session back it's over.
    await changeRoughWeek({ ...(await listRoughWeeks())[0]!.roughWeek, comeBack: "EASE_BACK" });
    await workout(12, "B");
    go(dec(13));
    expect(await getEaseBack()).toBeNull();
    expect((await getProgressionSuggestion("A", "STANDARD", first!.exerciseId)).recommendation).toBe("INCREASE");
    void saved;
  });

  it("for SORE OR HURT only the sore area eases back", async () => {
    await workout(7);
    go(dec(9));
    await saveRoughWeek(rough("SORE", { areas: ["Chest"], endDate: "2026-12-11" }));
    go(dec(12));
    expect(await getEaseBack()).toEqual(["Chest"]);
    const results = await Promise.all(A.exercises.map(async (ex) => [await roughAreaOf(ex.exerciseId), (await getProgressionSuggestion("A", "STANDARD", ex.exerciseId)).recommendation] as const));
    expect(results.filter(([g]) => g === "Chest").every(([, r]) => r === "RE_ENTRY")).toBe(true);
    expect(results.filter(([g]) => g !== "Chest").every(([, r]) => r === "INCREASE")).toBe(true);
  });

  it("REPEAT LAST WEEK runs last full week's routines again, in order, then on", async () => {
    await workout(2, "B"); await workout(4, "C"); await workout(6, "A");
    go(dec(9));
    await saveRoughWeek(rough("SICK", { endDate: "2026-12-11", comeBack: "REPEAT" }));
    go(dec(10));
    expect(await getRepeatTemplate()).toBeNull();
    go(dec(12));
    expect(await getRepeatTemplate()).toBe("B");
    expect((await getRoughWeekPlan("A")).templateId).toBe("B");
    await workout(12, "B");
    expect(await getRepeatTemplate()).toBe("C");
    await workout(13, "C"); await workout(14, "A");
    expect(await getRepeatTemplate()).toBeNull();
  });
});

describe("the block", () => {
  it("PUSH THE BLOCK END BACK moves the end and review; END IT NOW shortens it; UNDO puts them back", async () => {
    go(dec(2));
    await startBlock();
    const plainEnd = formatLocalDate(blockLastDay((await getBlockState()).block!));
    expect(plainEnd).toBe("2027-01-10");
    go(dec(9));
    const saved = await saveRoughWeek(rough("SICK", { pushBlockEnd: true }));
    expect(saved.blockEventId).not.toBeNull();
    let block = (await getBlockState()).block!;
    expect(block.pushed).toEqual([{ from: "2026-12-09", to: "2026-12-13" }]);
    expect(formatLocalDate(blockLastDay(block))).toBe("2027-01-15");
    // The days after it count on from where the block left off; the light week moves with the end.
    // Dec 7–8 and Dec 14–18 are week 1's seven days.
    expect(blockWeekOf(block, at(2026, 11, 13))).toBe(1);
    expect(blockWeekOf(block, at(2026, 11, 18))).toBe(1);
    expect(blockWeekOf(block, at(2026, 11, 19))).toBe(2);
    expect(blockWeekOf(block, at(2027, 0, 15))).toBe(5);
    go(dec(11));
    await endRoughWeekNow((await listRoughWeeks())[0]!.roughWeek.id);
    expect((await getBlockState()).block!.pushed).toEqual([{ from: "2026-12-09", to: "2026-12-10" }]);
    await undoRoughWeek(saved).catch(() => undefined); // stale: it changed since
    const { history } = await getRoughWeekState();
    await undoRoughWeek({ eventId: history.at(-1)!.eventId, blockEventId: null });
    block = (await getBlockState()).block!;
    expect(block.pushed).toEqual([{ from: "2026-12-09", to: "2026-12-13" }]);
    await removeRoughWeek((await listRoughWeeks())[0]!.roughWeek.id);
    block = (await getBlockState()).block!;
    expect(block.pushed).toBeUndefined();
    expect(formatLocalDate(blockLastDay(block))).toBe(plainEnd);
  });

  it("off by default: the block ends as planned and the review shows the days as a rough week", async () => {
    go(dec(2));
    await startBlock();
    go(dec(9));
    await saveRoughWeek(rough("SICK"));
    expect((await getBlockState()).block!.pushed).toBeUndefined();
    go(dec(20));
    const review = (await getBlockReview())!;
    expect(review.lines.find((line) => line.kind === "ROUGH")?.text).toBe("Rough week: Dec 9–13 (sick, REST).");
  });

  it("the review compares lifts from full weeks only, leaving rough-week sessions out", async () => {
    go(dec(2));
    await startBlock({ weeks: 4, lightLastWeek: false });
    await workout(8, "A", 100);
    go(dec(9));
    await workout(9, "A", 100);
    go(dec(14));
    // Week 3 (Dec 21–27) is a rough week; its lower session isn't the comparison's end.
    await workout(15, "A", 110);
    go(dec(21));
    await saveRoughWeek(rough("SICK", { endDate: "2026-12-27", keep: "SHORT" }));
    await workout(22, "A", 80);
    go(dec(28, 20));
    expect([...await roughWeekSessionIds()]).toHaveLength(1);
    const review = (await getBlockReview(dec(28, 20)))!;
    const lifts = review.lines.find((line) => line.kind === "LIFTS")!.text;
    expect(lifts).toContain("(up)");
    expect(lifts).not.toMatch(/down/);
  });
});

describe("the strength guardrail", () => {
  /** Plateau Part 1's own scenario: Machine Chest Press falls on two sessions while he loses fast. */
  async function seed(roughDays: boolean) {
    const clock = (day: number) => { const date = dec(day, 19); go(date); return date; };
    for (let d = 1; d <= 13; d++) {
      const timestamp = clock(d).toISOString();
      if (roughDays && d === 9) await saveRoughWeek(rough("SICK", { startDate: "2026-12-10", endDate: "2026-12-12" }));
      const day = await startDay();
      await logBodyweight(day.id, d <= 6 ? 206 : 206 - (d - 6) * 1.5);
      if (d >= 7 && d <= 12 && d !== 8 && d !== 10) await logManualMeal(day.id, { name: "Dinner", calories: 2200, carbsG: 150, proteinG: 150, fatG: 60 });
      if ([7, 10, 12].includes(d)) {
        const id = `session-${d}`;
        await db.workoutSessions.put({ id, beyondDayId: day.id, templateId: "A", sessionType: "STANDARD", schemaVersion: 1, status: "COMPLETED", startedAt: timestamp, endedAt: timestamp });
        await db.performedSets.put({ id: `set-${d}`, beyondDayId: day.id, sessionId: id, exerciseId: "machine-chest-press", setNumber: 1, weight: 225 - d * 2, reps: 10, skipped: false, recordedAt: timestamp });
      }
    }
    await saveNutritionTargets({ goalWeightLbs: 185, calorieTargetKcal: 2300, weightChangeTargetPercentPerWeek: 0.8 });
    return clock(14);
  }
  const guardrail = async (now: Date) => getStrengthGuardrail(now, await getBodyweightHistory(), await getNutritionTargets(), await getEffectiveWorkoutSessions(), await db.performedSets.toArray() as never);

  it("fires without a rough week", async () => {
    expect(await guardrail(await seed(false))).toMatchObject({ fallingSessions: 2 });
  });
  it("skips sessions inside a rough week (a lift dipping while sick isn't a cut signal)", async () => {
    expect(await guardrail(await seed(true))).toBeNull();
  });
});

describe("Delta", () => {
  it("reads his rough weeks", async () => {
    expect(await roughWeekFact()).toBe("");
    await saveRoughWeek(rough("SLAMMED"));
    expect(await roughWeekFact()).toMatch(/^ROUGH WEEKS \(planned by him; don't push training on covered days\): .*"reason":"SLAMMED".*"keep":"SHORT"/);
  });

  it("a card fills in the sheet and saves nothing without SAVE", async () => {
    const spec = REGISTRY.rough_week;
    const proposal = spec.parse!({ reason: "SORE", days: 3, areas: ["Shoulders", "Nose"] })!;
    expect(proposal).toEqual({ kind: "rough_week", reason: "SORE", days: 3, areas: ["Shoulders"] });
    expect(spec.parse!({ reason: "BORED" })).toBeNull();
    expect(spec.autonomy).toBe("confirm");
    expect(spec.label).toBe("OPEN");
    expect(await spec.confirm(proposal)).toEqual({ open: "TRAIN" });
    expect(await listRoughWeeks()).toEqual([]);
    expect(await db.events.where("type").anyOf(["ROUGH_WEEK_SET", "ROUGH_WEEK_ENDED"]).count()).toBe(0);
    expect(takeRoughWeekDraft()).toEqual({ reason: "SORE", days: 3, areas: ["Shoulders"] });
    expect(takeRoughWeekDraft()).toBeNull();
    offerRoughWeekDraft({ reason: "SICK" });
    expect(takeRoughWeekDraft()).toEqual({ reason: "SICK" });
  });
});
