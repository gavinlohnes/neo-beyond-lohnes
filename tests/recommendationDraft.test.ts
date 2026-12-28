import { describe, expect, it } from "vitest";
import { deriveRecommendationDraft } from "../src/engine/recommendationDraft";
const nights = ["2026-11-17T16:30:00Z", "2026-11-18T16:30:00Z"].map(livedDayStart => ({ livedDayStart, minutes: 300, kind: "WORK" as const, low: 405, high: 435 }));
const input = { hasCheckIn: false, hasRecommendation: false, hasUnresolvedPostShift: false, shortSleep: { streak: true, nights } };
describe("provisional recommendation policy", () => {
  it("suggests recovery only from the existing two-night signal, without claiming capacity", () => {
    expect(deriveRecommendationDraft(input)).toMatchObject({ kind: "RECOVER", nights, trace: { capacity: "UNKNOWN", rule: "TWO_SHORT_MAIN_SLEEPS" } });
    expect(deriveRecommendationDraft({ ...input, shortSleep: { streak: false, nights } })).toBeNull();
    expect(deriveRecommendationDraft({ ...input, shortSleep: { streak: true, nights: nights.slice(0, 1) } })).toBeNull();
  });
  it("preserves post-shift precedence and abstains without evidence", () => {
    expect(deriveRecommendationDraft({ ...input, hasUnresolvedPostShift: true })).toMatchObject({ kind: "POST_SHIFT_TRANSITION", nights: [] });
    expect(deriveRecommendationDraft({ ...input, shortSleep: { streak: false, nights: [] } })).toBeNull();
  });
  it("never competes with an actual check-in or issued recommendation", () => {
    expect(deriveRecommendationDraft({ ...input, hasCheckIn: true })).toBeNull();
    expect(deriveRecommendationDraft({ ...input, hasRecommendation: true })).toBeNull();
  });
  it("GRAYSON-YOUR-NUMBERS-001: his night count, in the words too", () => {
    const three = [...nights, { ...nights[0]!, livedDayStart: "2026-11-19T16:30:00Z" }];
    expect(deriveRecommendationDraft({ ...input, shortSleep: { streak: true, nights: three }, nightsNeeded: 3 }))
      .toMatchObject({ kind: "RECOVER", reason: "Your last three main sleeps were below your usual range for those kinds of day." });
    expect(deriveRecommendationDraft({ ...input, shortSleep: { streak: true, nights: three } })).toBeNull();
    expect(deriveRecommendationDraft(input)).toMatchObject({ reason: "Your last two main sleeps were below your usual range for those kinds of day." });
  });
});
