import { describe, expect, it } from "vitest";
import { plainLifeLabel, plainLifeLine } from "../../src/ui/screens/today/plainShiftWords";

describe("T1 (polish audit): plain words on TODAY", () => {
  it("names the life states in plain words and leaves the rest alone", () => {
    expect(plainLifeLabel("WORK RUN")).toBe("SHIFTS");
    expect(plainLifeLabel("RECOVERY")).toBe("REST DAY");
    expect(plainLifeLabel("FLIP")).toBe("FLIP");
    expect(plainLifeLabel("FREE")).toBe("FREE");
  });
  it("says what the run's basics do, not that they carry the run", () => {
    expect(plainLifeLine("Shift 2 of 3. Fuel, water and sleep between shifts carry the run.")).toBe("Shift 2 of 3. Fuel, water and sleep between shifts keep you going.");
    expect(plainLifeLine("The first day off after the run.")).toBe("The first day off after the run.");
  });
});
