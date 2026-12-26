import { afterEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay, logProtein, logBodyweight, endDay, logEvent } from "../../src/application/commands";
import { saveWeeklyReview } from "../../src/application/weeklyReviewCommands";
import { getWeeklyFocusSoFar, getWeeklyReviewRecords, getWeeklyReviewState } from "../../src/application/weeklyReviewQueries";
import { setFoodDayPartial } from "../../src/application/foodDayMark";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { latestReviewWeek } from "../../src/engine/weeklyReview";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import "dexie-export-import";

/** GRAYSON-WEEKLY-ACTION-001 (build order row 7) against real records. Invented data. Mon Oct 19 2026, 20:00. */
afterEach(() => vi.useRealTimers());
const at = (d: number, h = 20) => new Date(2026, 9, d, h);
const active = async () => (await db.beyondDays.where("status").equals("ACTIVE").first())!;
/** Lived days Oct 12–18 (the reviewed week as of Oct 19): weight on two, protein on each of `protein`. */
async function liveWeek(protein: number[]) {
  vi.useFakeTimers({ toFake: ["Date"] });
  for (let i = 0; i < 7; i++) {
    vi.setSystemTime(at(12 + i));
    if (i) await endDay((await active()).id);
    const day = await startDay();
    if (i < 2) await logBodyweight(day.id, 200);
    if (protein[i]) await logProtein(day.id, protein[i]!);
  }
  await endDay((await active()).id);
  vi.setSystemTime(at(19)); await startDay();
}

it("an old saved review (no suggested marker) still parses and counts as before", async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(at(12));
  const day = await startDay();
  const week = latestReviewWeek(at(12));
  await logEvent(day.id, "WEEKLY_REVIEW_SAVED", { weekStart: week.start, weekEnd: week.end, note: "old", focus: { kind: "PROTEIN_DAYS", target: 3, text: "Record protein on 3 days" } }, "USER", crypto.randomUUID());
  await logProtein(day.id, 40);
  await endDay(day.id);
  vi.setSystemTime(at(19)); await startDay();
  const state = await getWeeklyReviewState();
  expect(state.previousFocus).toEqual({ kind: "PROTEIN_DAYS", target: 3, text: "Record protein on 3 days" });
  expect(state.previousFocusCount).toBe(1);
});

it("protein target days use the diary's target and leave out days marked Not fully logged; the suggestion follows his plan", async () => {
  await updateNutritionTargets({ ...(await getNutritionTargets()), proteinMultiplierGPerLb: 0.8, strengthSessionsTargetPerWeek: 3 } as never);
  // Target 160 g (0.8 × 200 lb): three days reach it, one of them marked Not fully logged.
  await liveWeek([170, 165, 160, 100, 0, 0, 0]);
  const third = (await db.beyondDays.toArray()).sort((a, b) => a.startedAt.localeCompare(b.startedAt))[2]!;
  await setFoodDayPartial(third.id, true);
  const state = await getWeeklyReviewState();
  expect(state.rows.filter((r) => r.proteinTargetMet).length).toBe(2);
  expect(state.options.map((f) => f.text)).toEqual(["Train 3 times", "Reach your protein target on 5 days", "Log weight on 4 days", "Record protein on 4 days"]);
  // Weigh-ins (2) come first in the order.
  expect(state.suggestion).toMatchObject({ focus: { kind: "WEIGHT_DAYS", target: 4, suggested: true } });
  expect(state.options.some((f) => f.suggested)).toBe(false);
});

it("a suggested focus saves with its marker and his number, survives the native backup, and its count so far is next week's count", async () => {
  await liveWeek([0, 0, 0, 0, 0, 0, 0]);
  const state = await getWeeklyReviewState();
  const focus = { ...state.suggestion!.focus, target: 3, text: "Log weight on 3 days" };
  await saveWeeklyReview({ weekStart: state.week.start, weekEnd: state.week.end, note: "", focus, expectedPreviousId: null });
  expect((await getWeeklyReviewRecords())[0]!.focus).toEqual({ kind: "WEIGHT_DAYS", target: 3, text: "Log weight on 3 days", suggested: true });

  // During the week: two weigh-ins so far.
  await logBodyweight((await active()).id, 199);
  for (const d of [20, 21]) { await endDay((await active()).id); vi.setSystemTime(at(d)); const day = await startDay(); if (d === 20) await logBodyweight(day.id, 198.5); }
  expect(await getWeeklyFocusSoFar()).toEqual({ focus: expect.objectContaining({ kind: "WEIGHT_DAYS" }), count: 2 });

  // Next week's review counts the same days the same way.
  for (const d of [22, 23, 24, 25]) { await endDay((await active()).id); vi.setSystemTime(at(d)); await startDay(); }
  await endDay((await active()).id); vi.setSystemTime(at(26)); await startDay();
  expect((await getWeeklyReviewState()).previousFocusCount).toBe(2);

  const blob = await db.export({ prettyJson: true });
  const file = new File([blob], "weekly-action.json", { type: "application/json" });
  await previewAnyRestore(file);
  await db.events.where("type").equals("WEEKLY_REVIEW_SAVED").delete();
  await applyAnyRestore(file);
  expect((await getWeeklyReviewRecords())[0]!.focus).toMatchObject({ suggested: true, target: 3 });
});

it("no focus chosen means no line on REVIEW; a written focus shows only its words", async () => {
  await liveWeek([0, 0, 0, 0, 0, 0, 0]);
  expect(await getWeeklyFocusSoFar()).toBeNull();
  const week = latestReviewWeek(new Date());
  await saveWeeklyReview({ weekStart: week.start, weekEnd: week.end, note: "", focus: { kind: "CUSTOM", text: "Walk after work" }, expectedPreviousId: null });
  expect(await getWeeklyFocusSoFar()).toEqual({ focus: { kind: "CUSTOM", text: "Walk after work" }, count: undefined });
});
