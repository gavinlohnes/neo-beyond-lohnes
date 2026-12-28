import { describe, expect, it } from "vitest";
import { HABIT_STARTERS, showsDrinkFreeLine, startersToShow } from "../../src/ui/components/habitStarters";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";

// GRAYSON-STARTER-HABITS-001: the four starters, the hide rule, the NHS line and the travelling switch.
describe("habit starters", () => {
  it("lists the brief's four starters in order, each a valid schedule", () => {
    expect(HABIT_STARTERS.map((s) => [s.name, s.kind, s.perWeek ?? null])).toEqual([
      ["Drink-free day", "TIMES_A_WEEK", 3], ["Evening walk", "ANY_DAY", null], ["Stretch", "DAYS_OFF", null], ["Lights out on time", "WORK_DAYS", null],
    ]);
  });
  it("hides a starter whose name matches an active habit, ignoring case and spaces", () => {
    expect(startersToShow([" drink-FREE day ", "Gym"]).map((s) => s.name)).toEqual(["Evening walk", "Stretch", "Lights out on time"]);
    expect(startersToShow([])).toHaveLength(4);
  });
  it("shows the NHS line only for a Times a week habit named Drink-free day", () => {
    expect(showsDrinkFreeLine({ name: "Drink-free day", kind: "TIMES_A_WEEK" })).toBe(true);
    expect(showsDrinkFreeLine({ name: "Drink-free day", kind: "ANY_DAY" })).toBe(false);
    expect(showsDrinkFreeLine({ name: "Gym", kind: "TIMES_A_WEEK" })).toBe(false);
  });
  it("the starters switch travels with the backup's settings", () => {
    expect(TRAVELLING_SETTINGS["beyond.habitStarters.v1"]).toBe("Habit starters");
  });
});
