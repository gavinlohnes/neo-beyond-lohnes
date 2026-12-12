/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { logBodyweight, startDay } from "../../src/application/commands";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { App } from "../../src/app/App";
import { elementShot } from "./helpers/elementShot";
import { todaySettled } from "./helpers/todaySettled";

/**
 * GRAYSON-BODY-DATA-001 L17b: YOU / Weight lists the next whole steps to his goal with dates from the goal date's own
 * line, a plain "Reached" line, and a 2 / 5 / 10 lb step size beside the trend settings.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const NOW = new Date(2026, 11, 20, 20).getTime();
const DAY = 86_400_000;

async function seed(days: number, start: number, perDay: number) {
  vi.setSystemTime(NOW - days * DAY);
  const day = await startDay();
  for (let i = 0; i < days; i += 1) {
    vi.setSystemTime(NOW - (days - 1 - i) * DAY - 12 * 3_600_000);
    await logBodyweight(day.id, Math.round((start - i * perDay) * 10) / 10);
  }
  vi.setSystemTime(NOW);
}
async function goal(lbs: number | undefined) {
  const current = await getNutritionTargets();
  await updateNutritionTargets({ ...current, goalWeightLbs: lbs } as Parameters<typeof updateNutritionTargets>[0]);
}
async function openWeight() {
  const screen = await render(<App />);
  await screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Your numbers" })).toBeVisible();
  await expect.poll(() => [...document.querySelectorAll("summary")].some((s) => s.textContent === "Today's readings")).toBe(true);
  [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!.click();
  await expect.poll(() => document.querySelector(".data-weight-instrument")).not.toBeNull();
  return screen;
}
const card = () => document.querySelector<HTMLElement>(".data-weight-instrument")!;
const steps = () => card().querySelector<HTMLElement>("[data-next-steps]");
const items = () => [...(steps()?.querySelectorAll("li") ?? [])].map((li) => li.textContent);
async function settle() {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
async function shot(name: string) {
  if (!SHOTS) return;
  await settle();
  await elementShot(`${SHOTS}/${name}.png`, card());
}

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("L17b · the next steps to the goal on YOU / Weight", () => {
  it("lists three dated steps and the goal, says the last step reached plainly; axe clean at 320, 360 and 412", async () => {
    await seed(30, 207.8, 0.25); // latest 200.6, a few days above 200
    await goal(170);
    const screen = await openWeight();
    await expect.poll(items).toHaveLength(4);
    const [first, second, third, last] = items();
    expect(first).toMatch(/^200 lb · about [A-Z][a-z]{2} \d{1,2}$/);
    expect(second).toMatch(/^195 lb · about [A-Z][a-z]{2} \d{1,2}$/);
    expect(third).toMatch(/^190 lb · about [A-Z][a-z]{2} \d{1,2}$/);
    // The goal's date shows once, on the last step (goalSteps.test checks it is projectGoalDate's date); the separate
    // goal-date line hides while the steps show (Gavin, 2026-12-12).
    expect(last).toMatch(/^Goal 170 lb · about [A-Z][a-z]{2} \d{1,2}$/);
    expect(card().textContent).not.toContain("at this pace, about");
    expect(steps()!.textContent).toMatch(/Reached 205 lb on [A-Z][a-z]{2} \d{1,2}\./);
    expect(steps()!.textContent).not.toContain("Dates show once");
    expect(steps()!.textContent).not.toMatch(/great|well done|streak|score|!/i);
    expect(screen.getByRole("heading", { name: "Next steps" }).element()).toBeTruthy();
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 900);
      await settle();
      // L17c (L17b review): best-practice too, so the steps heading's level is checked.
      const r = await axe.run(card(), { runOnly: ["wcag2a", "wcag2aa", "best-practice"] });
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `at ${width}`).toEqual([]);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await page.viewport(360, 900);
    await shot("l17b-steps-360");
  });

  it("step size is his: 10 lb changes the list and survives a reload", async () => {
    await seed(30, 207.8, 0.25);
    await goal(170);
    const screen = await openWeight();
    await expect.poll(items).toHaveLength(4);
    const select = screen.getByRole("combobox", { name: "Step size" });
    await expect.element(select).toHaveValue("5");
    await userEvent.selectOptions(select, "10");
    await expect.poll(() => items().map((t) => t!.split(" · ")[0])).toEqual(["200 lb", "190 lb", "180 lb", "Goal 170 lb"]);
    expect(JSON.parse(localStorage.getItem("beyond:weightTrendPreference")!)).toMatchObject({ stepLbs: 10 });
    // He has never been over 210, so no 10-lb step is reached yet.
    expect(steps()!.textContent).not.toContain("Reached");
    await cleanup();
    await openWeight();
    await expect.poll(() => items().map((t) => t!.split(" · ")[0])).toEqual(["200 lb", "190 lb", "180 lb", "Goal 170 lb"]);
    await shot("l17b-step-10-360");
  });

  it("no projection: the steps without dates, and one line saying why", async () => {
    await seed(6, 201.3, 0.1); // under 14 days: the goal date has no projection
    await goal(170);
    await openWeight();
    await expect.poll(items).toEqual(["200 lb", "195 lb", "190 lb", "Goal 170 lb"]);
    expect(steps()!.textContent).toContain("Dates show once your trend heads toward your goal.");
    await shot("l17b-undated-360");
  });

  it("goal reached: no steps and no step size (L17c, L17b review)", async () => {
    await seed(30, 207.8, 0.25);
    await goal(205);
    const screen = await openWeight();
    await expect.poll(() => [...card().querySelectorAll("p")].some((p) => p.textContent === "At or past your goal of 205 lb")).toBe(true);
    expect(steps()).toBeNull();
    await expect.element(screen.getByRole("combobox", { name: "Step size" })).not.toBeInTheDocument();
  });

  it("the weight metric sheet shows the same steps (L17c, L17b review)", async () => {
    await seed(30, 207.8, 0.25);
    await goal(170);
    await openWeight();
    await expect.poll(items).toHaveLength(4);
    const fromWeight = items();
    await cleanup();
    const screen = await render(<App />);
    await todaySettled();
    await screen.getByRole("button", { name: /^Weight 200\.6 lb/ }).click();
    await expect.element(page.getByRole("dialog", { name: "WEIGHT", exact: true })).toBeVisible();
    const sheetItems = () => [...(document.querySelector("dialog[open] [data-next-steps]")?.querySelectorAll("li") ?? [])].map((li) => li.textContent);
    await expect.poll(sheetItems).toEqual(fromWeight);
  });

  it("no goal saved: no section and no step size", async () => {
    await seed(30, 207.8, 0.25);
    await goal(undefined);
    const screen = await openWeight();
    await expect.poll(() => card().querySelector(".weight-trend")).not.toBeNull();
    expect(steps()).toBeNull();
    await expect.element(screen.getByRole("combobox", { name: "Step size" })).not.toBeInTheDocument();
  });
});
