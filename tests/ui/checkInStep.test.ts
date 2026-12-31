import { describe, expect, it } from "vitest";
import { currentStepTitle, isCheckInStep } from "../../src/domain/oneStep";
import { describeCurrentReason, describeRecommendationTitle } from "../../src/ui/screens/today/recommendationCopy";
import type { Recommendation, StateCheckIn } from "../../src/domain/common/types";

const base = { id: "c", beyondDayId: "d", recordedAt: "2026-10-15T20:00:00.000Z", energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 } as StateCheckIn;
const rec = (kind: Recommendation["kind"], codes: string, over: Partial<Recommendation> = {}) => ({
  kind, title: "Engine title", rationale: "Capacity is constrained.", trace: { derived: [{ key: "reasonCodes", value: codes }] }, ...over }) as unknown as Recommendation;

describe("GRAYSON-CHECKIN-FACTS-001: the one optional step", () => {
  it("only renames the two check-in rules; every other kind keeps the Engine's title", () => {
    expect(describeRecommendationTitle(rec("RECOVER", ""), null)).toBe("Go lighter today, if you want to");
    expect(describeRecommendationTitle(rec("STABILIZE", ""), null)).toBe("Just the basics today, if you want to");
    for (const kind of ["POST_SHIFT_TRANSITION", "EXECUTE_PLANNED_WORK", "NO_ACTION_REQUIRED", "OBLIGATION_DUE"] as const) {
      expect(isCheckInStep(kind)).toBe(false);
      expect(currentStepTitle(kind, "As written")).toBe("As written");
    }
  });
  it("names the answer it came from", () => {
    expect(describeCurrentReason(rec("RECOVER", "energy <= 2"), { ...base, energy: 2 })).toBe("Because you said energy is low (2 of 5).");
    expect(describeCurrentReason(rec("RECOVER", "energy <= 2, stress >= 4"), { ...base, energy: 2, stress: 4 })).toBe("Because you said energy is low (2 of 5) and stress is high (4 of 5).");
    expect(describeCurrentReason(rec("RECOVER", "energy <= 2"), null)).toBe("Because you said energy is low.");
  });
  it("keeps mood and alcohol urge private, alone or with another reason", () => {
    for (const codes of ["mood == 1", "mood <= 2", "alcoholUrge >= 2", "alcoholUrge >= 4", "energy <= 2, mood <= 2", "", "something new"]) {
      expect(describeCurrentReason(rec("RECOVER", codes), { ...base, mood: 1, alcoholUrge: 4, energy: 2 }), codes).toBe("Because of your check-in.");
    }
  });
  it("leaves the other kinds' reasons alone", () => {
    expect(describeCurrentReason(rec("NO_ACTION_REQUIRED", "", { rationale: "No rule requires attention right now." }), base)).toBe("Nothing needs you right now. Your call.");
  });
});
