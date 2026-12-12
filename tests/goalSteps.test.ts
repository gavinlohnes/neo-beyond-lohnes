import { describe, expect, it } from "vitest";
import { formatShortDate, goalLine, lineReaches, projectGoalDate, type WeighIn } from "../src/application/bodyTrendQueries";
import { goalSteps, goalStepText, UNDATED_FAR, UNDATED_LINE, UNDATED_PAST } from "../src/application/goalSteps";

/** GRAYSON-BODY-DATA-001 L17b: the next whole steps to his goal, dated from the goal date's own line. */
const DAY = 86_400_000;
const start = new Date(2026, 10, 1, 9).getTime();
const w = (day: number, weightLbs: number): WeighIn => ({ recordedAt: new Date(start + day * DAY).toISOString(), weightLbs });
/** Losing 0.25 lb a day from 205.3, weighed every other day for four weeks: latest 201.3 on day 16. */
const cut = [0, 2, 4, 6, 8, 10, 12, 14, 16].map((day) => w(day, 205.3 - day * 0.25));

describe("goalSteps", () => {
  it("lists the next three whole steps below his latest weight, then the goal", () => {
    expect(goalSteps(cut, 170, 5)!.steps.map((s) => [s.lbs, s.goal])).toEqual([[200, false], [195, false], [190, false], [170, true]]);
    expect(goalSteps(cut, 170, 2)!.steps.map((s) => s.lbs)).toEqual([200, 198, 196, 170]);
    expect(goalSteps(cut, 170, 10)!.steps.map((s) => s.lbs)).toEqual([200, 190, 180, 170]);
  });

  it("starts one step down when he sits exactly on a step, and never lists a step at or past the goal", () => {
    const onStep = [...cut.slice(0, -1), w(16, 200)];
    expect(goalSteps(onStep, 170, 5)!.steps[0]!.lbs).toBe(195);
    expect(goalSteps(cut, 195, 5)!.steps.map((s) => s.lbs)).toEqual([200, 195]);
    expect(goalSteps(cut, 197, 5)!.steps.map((s) => s.lbs)).toEqual([200, 197]);
  });

  it("dates each step from the goal date's line; the goal's date is projectGoalDate's exactly", () => {
    const projection = projectGoalDate(cut, 170);
    expect(projection.kind).toBe("DATE");
    const line = goalLine(cut, 170);
    if (projection.kind !== "DATE" || line.kind !== "LINE") throw new Error("expected a projection");
    const steps = goalSteps(cut, 170, 5)!;
    expect(steps.dated).toBe(true);
    expect(steps.steps.at(-1)!.when).toBe(`about ${formatShortDate(projection.date)}`);
    expect(steps.steps[1]!.when).toBe(`about ${formatShortDate(new Date(lineReaches(line, 195)))}`);
    // 0.25 lb a day: 195 is about 25 days after the latest weigh-in.
    expect(Math.round((lineReaches(line, 195) - line.end) / DAY)).toBe(25);
    expect(goalStepText(steps.steps[1]!)).toMatch(/^195 lb · about [A-Z][a-z]{2} \d{1,2}$/);
    expect(goalStepText(steps.steps.at(-1)!)).toMatch(/^Goal 170 lb · about /);
  });

  it("says 'about now' for a step the line has already passed", () => {
    // Losing 0.4 lb a day, then a heavy weigh-in: the scale reads 201 but the line is already under 200.
    const late = [0, 2, 4, 6, 8, 10, 12, 14].map((day) => w(day, 205 - day * 0.4)).concat(w(16, 201));
    const line = goalLine(late, 170);
    if (line.kind !== "LINE") throw new Error("expected a line");
    expect(line.fittedNow).toBeLessThan(200);
    expect(goalSteps(late, 170, 5)!.steps[0]).toMatchObject({ lbs: 200, when: "about now" });
  });

  it("shows the steps without dates, and says why, when there's no projection", () => {
    const few = [w(0, 203), w(3, 202), w(6, 201.3)];
    const steps = goalSteps(few, 170, 5)!;
    expect(steps.dated).toBe(false);
    expect(steps.steps.every((s) => s.when === undefined)).toBe(true);
    expect(goalStepText(steps.steps.at(-1)!)).toBe("Goal 170 lb");
    expect(steps.undated).toBe("Dates show once your trend heads toward your goal.");
    expect(UNDATED_LINE).toBe(steps.undated);
    const rising = [0, 4, 8, 12, 16].map((day) => w(day, 200 + day * 0.2));
    expect(goalSteps(rising, 170, 5)).toMatchObject({ dated: false, undated: UNDATED_LINE });
    expect(goalSteps(cut, 170, 5)!.undated).toBeUndefined();
  });

  it("says why when the trend heads toward the goal yet there's no date (L17c, L17b review)", () => {
    // The line is already under the goal while the scale isn't: a heavy last weigh-in.
    const late = [0, 2, 4, 6, 8, 10, 12, 14].map((day) => w(day, 205 - day * 0.4)).concat(w(16, 201));
    expect(goalLine(late, 200)).toEqual({ kind: "NONE", why: "PAST" });
    expect(goalSteps(late, 200, 5)).toMatchObject({ dated: false, undated: UNDATED_PAST });
    // Heading toward the goal, but more than three years out.
    const slow = [0, 2, 4, 6, 8, 10, 12, 14, 16].map((day) => w(day, 200.3 - day * 0.012));
    expect(goalLine(slow, 170).kind).toBe("LINE");
    expect(projectGoalDate(slow, 170)).toEqual({ kind: "NONE" });
    expect(goalSteps(slow, 170, 5)).toMatchObject({ dated: false, undated: UNDATED_FAR });
  });

  it("is absent with no goal, no weigh-ins, or the goal reached", () => {
    expect(goalSteps(cut, undefined, 5)).toBeNull();
    expect(goalSteps([], 170, 5)).toBeNull();
    expect(goalSteps(cut, 202, 5)).toBeNull();
  });

  it("names the last step passed plainly, dated from the run that has stayed past it", () => {
    // 205.3 down to 201.3: he crossed 205 at day 2 (204.8) and stayed under.
    expect(goalSteps(cut, 170, 5)!.reached).toBe(`Reached 205 lb on ${formatShortDate(cut[1]!.recordedAt)}.`);
    // A bounce back over 205 resets it to the later crossing.
    const bounce = [w(0, 206), w(2, 204.5), w(4, 205.5), w(6, 203)];
    expect(goalSteps(bounce, 170, 5)!.reached).toBe(`Reached 205 lb on ${formatShortDate(bounce[3]!.recordedAt)}.`);
    // Never above the step: nothing reached.
    expect(goalSteps([w(0, 204), w(4, 202)], 170, 5)!.reached).toBeUndefined();
  });

  it("mirrors for a gain goal", () => {
    const gain = [0, 2, 4, 6, 8, 10, 12, 14, 16].map((day) => w(day, 159.8 + day * 0.25));
    const steps = goalSteps(gain, 180, 5)!;
    expect(steps.steps.map((s) => s.lbs)).toEqual([165, 170, 175, 180]);
    expect(steps.dated).toBe(true);
    expect(steps.reached).toBe(`Reached 160 lb on ${formatShortDate(gain[1]!.recordedAt)}.`);
  });
});
