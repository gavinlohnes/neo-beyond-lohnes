import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { logBodyweight, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { saveNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { getWeeklySummary, type WeeklySummary } from "../../src/application/weeklyQueries";
import { setWeighInExcluded } from "../../src/application/weighInExclusion";
import { plateauSettings, type PlateauFix, type StallState } from "../../src/engine/plateau";
import { db } from "../../src/persistence/db";
import { NutritionTargetsSettings } from "../../src/ui/screens/more/NutritionTargetsSettings";
import { ThisWeek } from "../../src/ui/screens/weekly/ThisWeek";
import { WeeklyCheckInScreen } from "../../src/ui/screens/weekly/WeeklyCheckInScreen";
import "../../src/ui/styles/global.css";

/**
 * GRAYSON-PLATEAU-001 L6b (Part 2): THIS WEEK in the Weekly check-in and the Plateau settings, at 360 px. Synthetic data
 * only. With VITE_WALKTHROUGH_SHOTS set, each state is saved to docs/agent/screenshots/GRAYSON-PLATEAU-001/.
 */
const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const clock = (day: number, hour = 19) => { const date = new Date(2026, 11, day, hour); vi.setSystemTime(date); return date; };
const FORBIDDEN = /deficit|missed|failed|behind|streak|back on track|!/i;
const section = () => page.getByRole("region", { name: "THIS WEEK", exact: true });
async function capture(name: string, element: HTMLElement) {
  if (shots) await page.screenshot({ path: `${shots}/360-l6b-${name}.png`, element });
}
async function access(element: HTMLElement) {
  expect((await axe.run(element, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect(element.textContent ?? "").not.toMatch(FORBIDDEN);
}

beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

/** Dec 1–30: full logging and a trend barely moving, so the last three weeks are under half a 0.75% pace. */
async function seedFlatMonth({ protein = 260, pace = 0.75 as number | null } = {}) {
  const ids: string[] = [];
  for (let n = 1; n <= 30; n++) {
    clock(n); const day = await startDay();
    await logManualMeal(day.id, { name: "Dinner", calories: 2100, carbsG: 220, proteinG: protein, fatG: 60 });
    clock(n, 20); ids.push(await logBodyweight(day.id, Math.round((200 - n * 0.015 + (n % 2 ? 0.2 : -0.2)) * 100) / 100));
  }
  await saveNutritionTargets({ calorieTargetKcal: 2100, goalWeightLbs: 180, ...(pace !== null ? { weightChangeTargetPercentPerWeek: pace } : {}) });
  return { ids, now: clock(31) };
}

describe("THIS WEEK", () => {
  it("a stall shows the calorie fix: ACCEPT (the one red action) saves with UNDO, KEEP LAST WEEK writes nothing", async () => {
    const { now } = await seedFlatMonth();
    const screen = await render(<WeeklyCheckInScreen now={now} />);
    const fix = screen.getByText("Your logging is complete, so the calorie update below is this week's fix.", { exact: true });
    await expect.element(fix).toBeVisible();
    await expect.element(section().getByText("Three weeks in a row under half your pace.", { exact: true })).toBeVisible();
    const accept = section().getByRole("button", { name: "ACCEPT", exact: true });
    expect(accept.element().className).toBe("btn-primary");
    expect(section().element().querySelectorAll(".btn-primary")).toHaveLength(1);
    await capture("this-week-calories", section().element() as HTMLElement);
    await access(section().element() as HTMLElement);
    const before = await db.nutritionTargets.get("current");
    await section().getByRole("button", { name: "KEEP LAST WEEK", exact: true }).click();
    await expect.element(section().getByText("Kept 2,100 kcal a day. Nothing changed.", { exact: true })).toBeVisible();
    expect(await db.nutritionTargets.get("current")).toEqual(before);
    await cleanup();
    await render(<WeeklyCheckInScreen now={now} />);
    await section().getByRole("button", { name: "ACCEPT", exact: true }).click();
    await expect.element(section().getByText("Saved. Your calorie target is now 1,950 kcal a day.", { exact: false })).toBeVisible();
    expect((await getNutritionTargets()).calorieTargetKcal).toBe(1950);
    await section().getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(section().getByText("Undone. Your target is back as it was.", { exact: true })).toBeVisible();
    expect(await db.nutritionTargets.get("current")).toEqual(before);
    await cleanup();
    await render(<WeeklyCheckInScreen now={now} />);
    await section().getByRole("button", { name: "SET MY OWN", exact: true }).click();
    await expect.element(section().getByRole("spinbutton")).toHaveValue(1950);
    await section().getByRole("spinbutton").fill("2000");
    await section().getByRole("button", { name: "SAVE TARGET", exact: true }).click();
    await expect.poll(async () => (await getNutritionTargets()).calorieTargetKcal).toBe(2000);
  });

  it("protein first: GOT IT and KEEP LAST WEEK write nothing, and no cut is offered", async () => {
    const { now } = await seedFlatMonth({ protein: 60 });
    const screen = await render(<WeeklyCheckInScreen now={now} />);
    const group = screen.getByRole("group", { name: "This week's one fix" });
    await expect.element(group.getByText(/^Protein averaged 60 g of your \d+ g\. Getting that up comes before eating less\.$/)).toBeVisible();
    expect(document.querySelector("[data-calorie-proposal]")).toBeNull();
    await capture("this-week-protein", section().element() as HTMLElement);
    await access(section().element() as HTMLElement);
    const before = await db.nutritionTargets.get("current");
    await group.getByRole("button", { name: "GOT IT", exact: true }).click();
    await expect.element(group.getByText("Got it. Nothing changed.", { exact: true })).toBeVisible();
    expect(await db.nutritionTargets.get("current")).toEqual(before);
  });

  it("the data fix comes first when two weigh-ins this week don't count", async () => {
    const { ids, now } = await seedFlatMonth();
    await setWeighInExcluded(ids[27]!, true);
    await setWeighInExcluded(ids[28]!, true);
    vi.setSystemTime(now);
    const screen = await render(<WeeklyCheckInScreen now={now} />);
    await expect.element(screen.getByText("Two weigh-ins this week don't count, so before changing anything, a few more weigh-ins will make the trend right.", { exact: true })).toBeVisible();
    await capture("this-week-data", section().element() as HTMLElement);
    await access(section().element() as HTMLElement);
  });

  it("no pace: Delta suggests 0.75%, ACCEPT saves it with UNDO, SET MY OWN keeps to 0.5–1.0%", async () => {
    const { now } = await seedFlatMonth({ pace: null });
    const screen = await render(<WeeklyCheckInScreen now={now} />);
    const group = screen.getByRole("group", { name: "Set your pace" });
    await expect.element(group.getByText("Set your pace. Delta suggests 0.75% of your body weight a week.", { exact: true })).toBeVisible();
    await capture("this-week-set-pace", section().element() as HTMLElement);
    await access(section().element() as HTMLElement);
    await group.getByRole("button", { name: "SET MY OWN", exact: true }).click();
    expect([...group.getByRole("combobox").element().querySelectorAll("option")].map((o) => o.textContent)).toEqual(["0.5%", "0.75%", "1%"]);
    await group.getByRole("button", { name: "ACCEPT", exact: true }).click();
    await expect.element(group.getByText("Saved. Your pace is 0.75% of your body weight a week.", { exact: false })).toBeVisible();
    expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBe(0.75);
    await group.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.poll(async () => (await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBeUndefined();
  });

  it("every state reads calm at 360 px: on pace, water, watching, and the Garmin-backed fixes", async () => {
    const { now } = await seedFlatMonth();
    const real = await getWeeklySummary(now);
    const week = { lossLbs: 0.2, targetLbs: 1.5, under: true };
    const cases: [string, StallState, PlateauFix, string][] = [
      ["on-pace", { kind: "ON_PACE", week: { ...week, lossLbs: 1.4, under: false } }, { kind: "NONE" }, "On pace. Nothing to change."],
      ["water", { kind: "WATER", week }, { kind: "NONE" }, "Likely water, holding steady."],
      ["watching", { kind: "WATCHING", weeksUnder: 2, weeksLeft: 1, week }, { kind: "NONE" }, "Watching it. One more week tells."],
      ["recovery", { kind: "STALL", weeksUnder: 3, week }, { kind: "RECOVERY", medianBpm: 63, low: 55, high: 59 }, "Your resting heart rate averaged 63 this week, above your usual 55 to 59."],
      ["steps", { kind: "STALL", weeksUnder: 3, week }, { kind: "STEPS", dropPercent: 18, usualSteps: 8400 }, "Your steps are down about 18% from your usual."],
      ["sleep", { kind: "STALL", weeksUnder: 3, week }, { kind: "SLEEP", avgMinutes: 340 }, "Your sleep averaged 5 h 40 m."],
    ];
    for (const [name, state, fix, words] of cases) {
      const summary: Pick<WeeklySummary, "plateau" | "calorieProposal" | "strengthGuardrail" | "logging"> = { ...real, plateau: { state, fix, settings: plateauSettings(undefined) } };
      const screen = await render(<section aria-label="THIS WEEK" className="equipment-row"><p className="tool-label">THIS WEEK</p><ThisWeek summary={summary} onChanged={() => {}} /></section>);
      await expect.element(screen.getByText(words, { exact: false })).toBeVisible();
      await capture(`this-week-${name}`, section().element() as HTMLElement);
      await access(section().element() as HTMLElement);
      await cleanup();
    }
  });
});

describe("Plateau settings", () => {
  it("each value saves with UNDO, RESET PLATEAU restores the defaults, and the guardrail's reset keeps them", async () => {
    clock(5);
    const screen = await render(<NutritionTargetsSettings />);
    await screen.getByText("TARGETS", { exact: true }).click();
    const group = screen.getByRole("group", { name: "PLATEAU" });
    await expect.element(group.getByRole("combobox", { name: "Stall after", exact: true })).toHaveValue("3");
    await capture("plateau-settings", group.element() as HTMLElement);
    await access(group.element() as HTMLElement);
    await group.getByRole("combobox", { name: "Stall after", exact: true }).selectOptions("4");
    await expect.poll(async () => (await getNutritionTargets()).plateau?.stallWeeks).toBe(4);
    await group.getByRole("combobox", { name: "Fix order", exact: true }).selectOptions("SLEEP_STEPS_FIRST");
    await expect.poll(async () => (await getNutritionTargets()).plateau?.fixOrder).toBe("SLEEP_STEPS_FIRST");
    await screen.getByRole("button", { name: "RESET STRENGTH GUARDRAIL", exact: true }).click();
    await expect.poll(async () => (await getNutritionTargets()).plateau).toMatchObject({ fallingSessions: 2, stallWeeks: 4, fixOrder: "SLEEP_STEPS_FIRST" });
    await group.getByRole("button", { name: "RESET PLATEAU", exact: true }).click();
    await expect.poll(async () => (await getNutritionTargets()).plateau?.stallWeeks).toBeUndefined();
    expect((await getNutritionTargets()).plateau).toEqual({ strengthGuardrailOn: true, fallingSessions: 2, slowByPoints: 0.25, minimumPacePercent: 0.5 });
  });
});
