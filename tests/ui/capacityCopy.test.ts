import { describe, expect, it } from "vitest";
import { deriveCapacity } from "../../src/engine/capacity";
import { describeCapacity, describePlanBecause } from "../../src/ui/screens/today/capacityCopy";
import type { StateCheckIn } from "../../src/domain/common/types";

function checkIn(overrides: Partial<Omit<StateCheckIn, "id" | "beyondDayId" | "recordedAt">>): StateCheckIn {
  return {
    id: "t",
    beyondDayId: "d",
    recordedAt: new Date().toISOString(),
    energy: 3,
    stress: 3,
    mood: 3,
    soreness: 1,
    alcoholUrge: 0,
    ...overrides,
  };
}

describe("describeCapacity", () => {
  it("names the real driving reason for a single-cause RED", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ stress: 5 }));
    expect(describeCapacity(capacity, reasonCodes)).toBe("Today's plan keeps to the basics because you said stress is very high.");
  });

  it("names every driving reason for a multi-cause RED, joined naturally", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ energy: 1, mood: 1 }));
    expect(describeCapacity(capacity, reasonCodes)).toBe(
      "Today's plan keeps to the basics because you said energy is very low and mood is very low.",
    );
  });

  it("names a single-cause YELLOW", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ soreness: 4 }));
    expect(describeCapacity(capacity, reasonCodes)).toBe("Today's plan is lighter because you said soreness is high.");
  });

  it("oxford-comma-joins three or more reasons", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ stress: 4, mood: 2, soreness: 4 }));
    expect(describeCapacity(capacity, reasonCodes)).toBe(
      "Today's plan is lighter because you said stress is high, mood is low, and soreness is high.",
    );
  });

  it("describes GREEN without implying anything was wrong", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({}));
    expect(describeCapacity(capacity, reasonCodes)).toBe(
      "Today's plan stays as you set it, since nothing in your check-in needs care.",
    );
  });

  it("falls back to the raw code for an unrecognized reason rather than hiding it", () => {
    expect(describeCapacity("RED", ["some new rule fires"])).toBe(
      "Today's plan keeps to the basics because some new rule fires.",
    );
  });

  it("INSIDE-014: mood 1 reads as a plan kept to the basics with its reason, and no screen word says critically", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ mood: 1 }));
    expect(capacity).toBe("RED");
    const line = describeCapacity(capacity, reasonCodes);
    expect(line).toBe("Today's plan keeps to the basics because you said mood is very low.");
    expect(line).not.toMatch(/critically|RED|YELLOW|GREEN/);
    expect(describePlanBecause("YELLOW", "")).toBe("Today's plan is lighter because of your check-in.");
  });

  it("INSIDE-014: every reason is still named", () => {
    const { capacity, reasonCodes } = deriveCapacity(checkIn({ energy: 2, stress: 4, mood: 2, soreness: 4, alcoholUrge: 2 }));
    expect(capacity).toBe("YELLOW");
    const line = describeCapacity(capacity, reasonCodes);
    for (const word of ["energy", "stress", "mood", "soreness", "alcohol urge"]) expect(line).toContain(word);
  });
});
