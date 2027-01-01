import { beforeEach, describe, expect, it } from "vitest";
import { addPlanForIt, findPlanForIt, getPlanForItNow, PLAN_FOR_IT_KEY, PLAN_FOR_IT_MAX, plansOn, readPlanForIt, removePlanForIt } from "../src/application/planForIt";

/** GRAYSON-WEEKLY-REVIEW-V2-001 slice B: PLAN FOR IT carries a notice into the week ahead's 16:30 briefings. */
const LINE = "Out after the scheduled end on 3 of the 4 nights you marked, by 40 min at most (out at 06:40).";
beforeEach(() => localStorage.clear());

describe("PLAN FOR IT", () => {
  it("adds the line for its dates once; the same tap again is the same plan; TAKE IT OFF removes it", () => {
    const id = addPlanForIt(LINE, "2027-01-04", "2027-01-10");
    expect(addPlanForIt(LINE, "2027-01-04", "2027-01-10")).toBe(id);
    expect(readPlanForIt()).toHaveLength(1);
    expect(findPlanForIt(readPlanForIt(), LINE, "2027-01-04", "2027-01-10")?.id).toBe(id);
    expect(removePlanForIt(id)).toBe(true);
    expect(removePlanForIt(id)).toBe(false);
    expect(readPlanForIt()).toEqual([]);
  });

  it("review of #1123: the next day's week ahead (past midnight, or a day later) still finds the same plan; no second line", () => {
    // Added at 23:00 Jan 11 for Jan 11–17; at 01:00 Jan 12 the week ahead is Jan 12–18.
    const id = addPlanForIt(LINE, "2027-01-11", "2027-01-17");
    expect(findPlanForIt(readPlanForIt(), LINE, "2027-01-12", "2027-01-18")?.id).toBe(id);
    expect(addPlanForIt(LINE, "2027-01-12", "2027-01-18")).toBe(id);
    expect(plansOn(readPlanForIt(), "2027-01-13").map((p) => p.line)).toEqual([LINE]);
    // TAKE IT OFF from the moved week reaches it.
    expect(removePlanForIt(findPlanForIt(readPlanForIt(), LINE, "2027-01-13", "2027-01-19")!.id)).toBe(true);
    expect(readPlanForIt()).toEqual([]);
    // A later week that doesn't overlap is a new plan; another notice is its own plan.
    const a = addPlanForIt(LINE, "2027-01-11", "2027-01-17");
    expect(addPlanForIt(LINE, "2027-01-18", "2027-01-24")).not.toBe(a);
    expect(addPlanForIt("Another notice.", "2027-01-11", "2027-01-17")).not.toBe(a);
  });

  it("shows on the lived days inside its dates only, by the 16:30 boundary", () => {
    addPlanForIt(LINE, "2027-01-04", "2027-01-10");
    expect(plansOn(readPlanForIt(), "2027-01-03")).toEqual([]);
    expect(plansOn(readPlanForIt(), "2027-01-10").map((p) => p.line)).toEqual([LINE]);
    // Jan 11 at 10:00 is still Jan 10's lived day; at 16:30 Jan 11's begins.
    expect(getPlanForItNow(new Date(2027, 0, 11, 10))).toHaveLength(1);
    expect(getPlanForItNow(new Date(2027, 0, 11, 16, 30))).toHaveLength(0);
  });

  it("a damaged store reads as empty, bad rows are skipped, and only the newest are kept", () => {
    localStorage.setItem(PLAN_FOR_IT_KEY, "{not json");
    expect(readPlanForIt()).toEqual([]);
    localStorage.setItem(PLAN_FOR_IT_KEY, JSON.stringify([{ id: "x", line: "", from: "2027-01-04", until: "2027-01-10" }, { id: "y" }]));
    expect(readPlanForIt()).toEqual([]);
    for (let i = 0; i < PLAN_FOR_IT_MAX + 3; i++) addPlanForIt(`line ${i}`, "2027-01-04", "2027-01-10");
    const kept = readPlanForIt();
    expect(kept).toHaveLength(PLAN_FOR_IT_MAX);
    expect(kept[0]!.line).toBe("line 3");
  });
});
