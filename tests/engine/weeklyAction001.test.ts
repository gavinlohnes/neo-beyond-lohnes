import { describe, expect, it } from "vitest";
import { focusRange, focusWeekCounts, goalFocusOptions, suggestWeeklyFocus, weeklyFocusOptions, withTarget } from "../../src/engine/weeklyReview";
import type { ReviewRow } from "../../src/engine/reviewOverview";

/** GRAYSON-WEEKLY-ACTION-001 (build order row 7): options tied to his targets and one suggestion, in the Mission order. */
const row = (i: number, o: Partial<ReviewRow> = {}): ReviewRow => ({ start: new Date(2026, 9, 12 + i, 16, 30).toISOString(), dayIds: [`d${i}`], context: "OFF", weights: [], ambiguousSleep: false, sessions: 0, ...o });
const week = (n: number, o: (i: number) => Partial<ReviewRow>) => Array.from({ length: n }, (_, i) => row(i, o(i)));

describe("options tied to his targets", () => {
  it("Train uses his plan, else last week's count; protein target and weigh-ins at their defaults; brisk only with data", () => {
    const rows = week(7, (i) => ({ sessions: i < 2 ? 1 : 0, protein: 120 }));
    const texts = (t: Parameters<typeof goalFocusOptions>[1]) => goalFocusOptions(rows, t).map((f) => f.text);
    expect(texts({ sessionsPerWeek: 4, proteinTargetG: 150 })).toEqual(["Train 4 times", "Reach your protein target on 5 days", "Log weight on 4 days", "Record protein on 7 days"]);
    expect(texts({})).toEqual(["Train 2 times", "Log weight on 4 days", "Record protein on 7 days"]);
    expect(texts({ briskGoal: 20 })).toContain("Reach brisk 20 on 5 days");
    // No plan and no sessions last week: no training option (no number to offer).
    expect(goalFocusOptions(week(7, () => ({})), {}).map((f) => f.kind)).toEqual(["WEIGHT_DAYS"]);
  });

  it("old callers without targets still get the old list", () => {
    expect(weeklyFocusOptions([row(0, { weight: 180, protein: 30, sessions: 2 })]).map((f) => "target" in f && f.target)).toEqual([1, 1, 2]);
  });

  it("his number on each, within the saved bounds", () => {
    const train = goalFocusOptions([], { sessionsPerWeek: 4 })[0]!;
    expect(withTarget(train, 6)).toMatchObject({ target: 6, text: "Train 6 times" });
    expect(withTarget(train, 20).target).toBe(focusRange("TRAINING_SESSIONS").max);
    const weigh = goalFocusOptions([], {}).find((f) => f.kind === "WEIGHT_DAYS")!;
    expect(withTarget(weigh, 9).target).toBe(7);
    expect(withTarget(weigh, 0)).toMatchObject({ target: 1, text: "Log weight on 1 day" });
    expect(withTarget({ ...weigh, suggested: true }, 3).suggested).toBe(true);
  });
});

describe("one suggestion, in order, never more", () => {
  const targets = { sessionsPerWeek: 4, proteinTargetG: 150, briskGoal: 20, goalWeightLbs: 168 };
  it("weigh-ins first, then sessions, then protein target days, then brisk; none when all are met", () => {
    const s = (c: Parameters<typeof suggestWeeklyFocus>[0]) => suggestWeeklyFocus(c, targets);
    expect(s({ weightDays: 2, sessions: 1, proteinTargetDays: 0, briskDays: 0 })).toMatchObject({ focus: { kind: "WEIGHT_DAYS", target: 4, suggested: true } });
    expect(s({ weightDays: 4, sessions: 2, proteinTargetDays: 0, briskDays: 0 })).toEqual({ focus: { kind: "TRAINING_SESSIONS", target: 4, text: "Train 4 times", suggested: true }, why: "Your plan is 4 a week; you did 2." });
    expect(s({ weightDays: 4, sessions: 4, proteinTargetDays: 3, briskDays: 0 })).toEqual({ focus: { kind: "PROTEIN_TARGET_DAYS", target: 5, text: "Reach your protein target on 5 days", suggested: true }, why: "You reached it on 3 days. It helps keep muscle on the way to 168 lb." });
    expect(s({ weightDays: 4, sessions: 4, proteinTargetDays: 5, briskDays: 2 })).toMatchObject({ focus: { kind: "BRISK_DAYS", goal: 20, text: "Reach brisk 20 on 5 days" }, why: "You reached it on 2 days." });
    expect(s({ weightDays: 7, sessions: 5, proteinTargetDays: 6, briskDays: 5 })).toBeNull();
  });
  it("without his plan, protein target or brisk data, those steps say nothing", () => {
    expect(suggestWeeklyFocus({ weightDays: 4, sessions: 0, proteinTargetDays: 0, briskDays: null }, {})).toBeNull();
    expect(suggestWeeklyFocus({ weightDays: 4, sessions: 0, proteinTargetDays: 1 }, { proteinTargetG: 150 })?.why).toBe("You reached it on 1 day.");
  });
  it("counts protein target days from the marked rows", () => {
    expect(focusWeekCounts(week(7, (i) => ({ proteinTargetMet: i < 3, weight: i < 2 ? 180 : undefined })))).toMatchObject({ weightDays: 2, proteinTargetDays: 3 });
  });
  // MISSION-REVIEW-001's monthly panel (slice B) isn't built, so "on the monthly week the suggestion is the Mission
  // change" has nothing to match yet (build order row 7).
  it.todo("on the monthly week, the suggestion is the same as the Mission review's one change (waits for MISSION-REVIEW-001 slice B)");
});
