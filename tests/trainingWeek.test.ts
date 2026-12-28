import { describe, expect, it } from "vitest";
import { findBackToBack, layRunDays, resolveWeekPlanAlso, type RunLayoutDay } from "../src/engine/trainingWeek";
import { trainingProgrammeSchema } from "../src/persistence/trainingProgrammeValidation";

/** TDP-2: where runs go on a week, and when legs and intervals sit together. */
const d = (o: Partial<RunLayoutDay> = {}): RunLayoutDay => ({ lift: false, legs: false, work: false, beforeShift: false, ...o });
const week = (o: Record<number, Partial<RunLayoutDay>> = {}) => Array.from({ length: 7 }, (_, i) => d(o[i]));

describe("layRunDays", () => {
  it("takes days off from lifting, spread out", () => {
    expect(layRunDays(week({ 0: { lift: true }, 2: { lift: true }, 4: { lift: true } }), 2)).toEqual([1, 3]);
    const picks = layRunDays(week(), 3);
    for (const i of picks) expect(picks).not.toContain(i + 1);
  });
  it("keeps away from leg days when another day is as good", () => {
    // Legs on Tuesday: Monday and Wednesday are free but next to it.
    expect(layRunDays(week({ 1: { lift: true, legs: true } }), 2)).toEqual([3, 5]);
  });
  it("doesn't put runs on a Sunday and the Monday after it when another day is free", () => {
    // Week A lifts Thu (legs) and Sat; Week B the same, working Wed and Thu.
    const a = week({ 0: { work: true }, 1: { work: true }, 3: { lift: true, legs: true }, 5: { lift: true } });
    const b = week({ 1: { beforeShift: true }, 2: { work: true }, 3: { work: true, lift: true, legs: true }, 5: { lift: true }, 6: { beforeShift: true } });
    const picks = layRunDays([...a, ...b], 2);
    expect(picks).toEqual([2, 4, 7, 11]);
  });
  it("never uses the night before a run of shifts, even when that means fewer runs", () => {
    const days = week({ 0: { beforeShift: true }, 1: { work: true, lift: true }, 2: { work: true, lift: true } });
    for (let n = 1; n <= 4; n++) expect(layRunDays(days, n)).not.toContain(0);
    expect(layRunDays(week(Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, { beforeShift: true }]))), 3)).toEqual([6]);
  });
  it("uses a day off with a lift only when nothing else is left", () => {
    const days = week(Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, { lift: true }])));
    expect(layRunDays(days, 2)).toHaveLength(2);
    expect(layRunDays(days, 2)).toContain(6);
  });
  it("prefers days off shift to work days", () => {
    expect(layRunDays(week({ 0: { work: true }, 1: { work: true }, 2: { work: true } }), 2)).toEqual([3, 5]);
  });
});

describe("findBackToBack", () => {
  const days = (legs: number[], fast: number[]) => Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-0${i + 1}`, legs: legs.includes(i), intervals: fast.includes(i) }));
  it("finds the same day, the day before and the day after; not two days apart", () => {
    expect(findBackToBack(days([2], [2]), "2026-12-01", [])).toEqual({ runDate: "2026-12-03", legsDate: "2026-12-03" });
    expect(findBackToBack(days([2], [3]), "2026-12-01", [])?.runDate).toBe("2026-12-04");
    expect(findBackToBack(days([2], [1]), "2026-12-01", [])?.runDate).toBe("2026-12-02");
    expect(findBackToBack(days([2], [4]), "2026-12-01", [])).toBeNull();
  });
  it("leaves past runs and the ones he kept alone", () => {
    expect(findBackToBack(days([2], [3]), "2026-12-05", [])).toBeNull();
    expect(findBackToBack(days([2], [3]), "2026-12-01", ["2026-12-04"])).toBeNull();
  });
});

describe("the stored shape", () => {
  const base = { mode: "WEEK_PLAN", weeks: [{ "1": "A" }] };
  it("reads weeks saved before runs, and refuses unknown days and kinds", () => {
    expect(trainingProgrammeSchema.parse(base)).toEqual(base);
    expect(resolveWeekPlanAlso({}, "2026-12-01", 2, 0)).toEqual({ also: "NONE", source: "WEEK" });
    expect(trainingProgrammeSchema.safeParse({ ...base, also: [{ "2": "RUN" }], alsoOverrides: { "2026-12-01": "STRETCH" } }).success).toBe(true);
    expect(trainingProgrammeSchema.safeParse({ ...base, also: [{ "9": "RUN" }] }).success).toBe(false);
    expect(trainingProgrammeSchema.safeParse({ ...base, also: [{ "2": "SWIM" }] }).success).toBe(false);
  });
});
