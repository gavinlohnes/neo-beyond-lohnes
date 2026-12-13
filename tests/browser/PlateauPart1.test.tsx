import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { logBodyweight, logSleep, setWorkContext, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { saveNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { getBodyweightHistory } from "../../src/application/bodyTrendQueries";
import { NutritionTargetsSettings } from "../../src/ui/screens/more/NutritionTargetsSettings";
import { WeeklyCheckInScreen } from "../../src/ui/screens/weekly/WeeklyCheckInScreen";
import "../../src/ui/styles/global.css";
import { openWeightDetails } from "./helpers/dataReadings";

const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const clock = (day: number, hour = 19) => { const date = new Date(2026, 11, day, hour); vi.setSystemTime(date); return date; };
async function capture(name: string, element: HTMLElement) {
  if (shots) await page.screenshot({ path: `${shots}/360-${name}.png`, element });
}
async function access(element: HTMLElement) {
  expect((await axe.run(element, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
}

beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("shows the neutral water line and after-sleep work label, and excludes or restores the weigh-in", async () => {
  for (let n = 1; n <= 10; n++) {
    clock(n);
    const day = await startDay();
    if (n === 10) {
      await setWorkContext(day.id, "WORK", "MANUAL");
      await logSleep(day.id, 430);
      clock(n, 20);
    }
    await logBodyweight(day.id, n === 10 ? 204 : 200 + n % 2);
    await logManualMeal(day.id, { name: "Dinner", calories: 2200, carbsG: n === 9 ? 290 : 150, proteinG: 150, fatG: 60 });
  }
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  await openWeightDetails();
  const water = screen.getByText(/Yesterday's carbs were higher than usual/);
  await expect.element(water).toBeVisible();
  await capture("water", water.element().closest(".data-weight-instrument")!);
  await screen.getByText("Weigh-ins", { exact: true }).click();
  await expect.element(screen.getByText("after sleep · work night", { exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "DOESN'T COUNT", exact: true }).first().click();
  await expect.element(water).not.toBeInTheDocument();
  await expect.element(screen.getByText("after sleep · work night · Doesn't count", { exact: true })).toBeVisible();
  expect(await getBodyweightHistory()).toHaveLength(9);
  await capture("excluded", screen.getByRole("button", { name: "COUNT IT", exact: true }).element().closest("li")!);
  await screen.getByRole("button", { name: "COUNT IT", exact: true }).click();
  await expect.element(water).toBeVisible();
  expect(await getBodyweightHistory()).toHaveLength(10);
  await access(water.element().closest(".data-weight-instrument")!);
});

async function seedStrength(withPace = true) {
  for (let n = 1; n <= 13; n++) {
    const timestamp = clock(n).toISOString();
    const day = await startDay();
    await logBodyweight(day.id, n <= 6 ? 206 : 206 - (n - 6) * 1.5);
    if (n >= 7 && n <= 12 && n !== 8 && n !== 10) await logManualMeal(day.id, { name: "Dinner", calories: n === 12 ? 700 : 2200, carbsG: 150, proteinG: 150, fatG: 60 });
    if ([7, 10, 12].includes(n)) {
      const id = `session-${n}`;
      await db.workoutSessions.put({ id, beyondDayId: day.id, templateId: "A", sessionType: "STANDARD", schemaVersion: 1, status: "COMPLETED", startedAt: timestamp, endedAt: timestamp });
      await db.performedSets.put({ id: `set-${n}`, beyondDayId: day.id, sessionId: id, exerciseId: "machine-chest-press", setNumber: 1, weight: 225 - n * 2, reps: 10, skipped: false, recordedAt: timestamp });
    }
  }
  await saveNutritionTargets({ goalWeightLbs: 185, calorieTargetKcal: 2300, ...(withPace ? { weightChangeTargetPercentPerWeek: 0.8 } : {}) });
  return clock(14);
}

it("withholds the calorie offer and lets the operator accept, undo or keep his pace", async () => {
  const now = await seedStrength();
  const screen = await render(<WeeklyCheckInScreen now={now} />);
  await expect.element(screen.getByText(/Food is logged on 4 of the last 7 days/)).toBeVisible();
  await screen.getByText("SHOW THE DAYS", { exact: true }).click();
  await expect.element(screen.getByText(/700 kcal logged/)).toBeVisible();
  const guard = screen.getByRole("group", { name: "Strength guardrail" });
  await expect.element(guard.getByText(/Machine Chest Press fell on your last 2 sessions/)).toBeVisible();
  await expect.element(guard.getByText(/early drop is likely water/)).toBeVisible();
  expect(document.querySelector("[data-calorie-proposal]")).toBeNull();
  await capture("weekly-guardrail", guard.element() as HTMLElement);
  await access(guard.element() as HTMLElement);
  await guard.getByRole("button", { name: "SET MY OWN" }).click();
  await expect.element(guard.getByRole("spinbutton")).toHaveValue(0.55);
  await guard.getByRole("button", { name: "ACCEPT", exact: true }).click();
  await expect.element(guard.getByText(/pace is 0.55%/)).toBeVisible();
  expect((await getNutritionTargets()).calorieTargetKcal).toBe(2300);
  expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBe(0.55);
  await guard.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(guard.getByText(/previous pace is back/)).toBeVisible();
  expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBe(0.8);
  await cleanup();
  const kept = await render(<WeeklyCheckInScreen now={now} />);
  await kept.getByRole("button", { name: "KEEP LAST WEEK", exact: true }).click();
  expect((await getNutritionTargets()).weightChangeTargetPercentPerWeek).toBe(0.8);
});

it("offers 0.75% with no pace and lets the strength guardrail be turned off and reset", async () => {
  const now = await seedStrength(false);
  const screen = await render(<WeeklyCheckInScreen now={now} />);
  await expect.element(screen.getByText("Set your pace to 0.75% a week.")).toBeVisible();
  await cleanup();
  const settings = await render(<NutritionTargetsSettings />);
  await settings.getByText("TARGETS", { exact: true }).click();
  const group = settings.getByRole("group", { name: "STRENGTH GUARDRAIL" });
  await group.getByRole("combobox", { name: "Sessions falling", exact: true }).selectOptions("3");
  await expect.poll(async () => (await getNutritionTargets()).plateau?.fallingSessions).toBe(3);
  await group.getByRole("switch").click();
  await expect.poll(async () => (await getNutritionTargets()).plateau?.strengthGuardrailOn).toBe(false);
  await capture("targets", group.element() as HTMLElement);
  await cleanup();
  const disabled = await render(<WeeklyCheckInScreen now={now} />);
  await expect.element(disabled.getByText(/A proposal needs your burn estimate/)).toBeVisible();
  expect(disabled.getByRole("group", { name: "Strength guardrail" }).elements()).toHaveLength(0);
  await cleanup();
  const reset = await render(<NutritionTargetsSettings />);
  await reset.getByText("TARGETS", { exact: true }).click();
  await reset.getByRole("button", { name: "RESET STRENGTH GUARDRAIL", exact: true }).click();
  await expect.poll(async () => (await getNutritionTargets()).plateau?.fallingSessions).toBe(2);
});
