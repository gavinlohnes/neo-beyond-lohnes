import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { logBodyweight, logProtein, startDay, updateSchedulePattern } from "../../src/application/commands";
import { getEatingWindowSettings, getEatingWindowView, pauseEatingWindowDays, saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { getKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import { EatingWindowSetup } from "../../src/ui/screens/body/EatingWindowSetup";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 L16e · protect protein and the heads-up. The alert's lead time is his; in the hour before
 * the window opens TODAY says the protein to go and shows the meals that fit; short of his usual, the plain fact with
 * WIDEN TODAY and PROTEIN FIRST; the alert's tap lands on FUEL's meals that fit. Sat Nov 14 2026 is a Week A work night;
 * its window opens 14:00 on Nov 15. 320/360/412 px with axe. VITE_WALKTHROUGH_SHOTS=<dir> saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "14:00" }, safetyCheckedAt: at(1, 16).toISOString() };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(1, 12));
  localStorage.setItem("beyond.orientation.v1", "seen");
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await page.viewport(320, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

async function fits(root: Element, width: number, selector: string) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const control of root.querySelectorAll<HTMLElement>(selector)) {
    if (!control.getClientRects().length) continue;
    expect(control.getBoundingClientRect().height, control.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(root, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
}
async function shot(name: string, width: number) {
  if (!SHOTS) return;
  await page.viewport(width, Math.ceil(document.documentElement.scrollHeight));
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  await page.viewport(width, 900);
}

/** Ten finished days at 60 g (his usual: 6 g a window hour), then Nov 14 with a 200 g target and four saved meals. */
async function tenDaysThenToday() {
  await saveEatingWindowSettings(on);
  for (let i = 10; i >= 1; i--) {
    vi.setSystemTime(at(14 - i, 17));
    const day = await startDay(at(14 - i, 16, 30).toISOString());
    await logProtein(day.id, 60);
  }
  vi.setSystemTime(at(14, 17));
  const today = await startDay(at(14, 16, 30).toISOString());
  await logBodyweight(today.id, 200);
  await updateNutritionTargets({ proteinMultiplierGPerLb: 1, calorieTargetKcal: 2400 });
  await createSavedMeal({ name: "Rice bowl", calories: 600, proteinG: 20, carbsG: 90, fatG: 10 });
  await createSavedMeal({ name: "Steak plate", calories: 700, proteinG: 60, carbsG: 20, fatG: 30 });
  await createSavedMeal({ name: "Shake", calories: 300, proteinG: 45, carbsG: 10, fatG: 5 });
  await createSavedMeal({ name: "Toast", calories: 250, proteinG: 8, carbsG: 40, fatG: 6 });
  return today;
}

describe("KEY-MOMENT ALERTS: the eating window's lead time", () => {
  it("30 minutes before by default; 120 and 0 save; fits 320 to 412", async () => {
    const screen = await render(<KeyMomentAlerts />);
    const lead = screen.getByLabelText("Eating window alert lead time");
    await expect.element(lead).toHaveValue("30");
    await lead.selectOptions("120");
    await expect.poll(async () => (await getKeyMomentAlerts()).windowLeadMinutes).toBe(120);
    await lead.selectOptions("When it opens");
    await expect.poll(async () => (await getKeyMomentAlerts()).windowLeadMinutes).toBe(0);
    for (const width of [320, 360, 412]) await fits(document.querySelector("[aria-label='Key-moment alerts']")!, width, "button, select");
    await shot("l16e-alerts-lead", 360);
    // Turning the kind off hides the lead time; on again keeps what he chose.
    await screen.getByRole("button", { name: "Eating window opens alert" }).click();
    await expect.element(screen.getByLabelText("Eating window alert lead time")).not.toBeInTheDocument();
    await screen.getByRole("button", { name: "Eating window opens alert" }).click();
    await expect.element(screen.getByLabelText("Eating window alert lead time")).toHaveValue("0");
  });
});

describe("TODAY: protein before the window opens", () => {
  for (const width of [320, 360, 412]) {
    it(`${width} px: the protein to go, the meals that fit, the floor fact, WIDEN TODAY with UNDO, PROTEIN FIRST; no blame, no red`, async () => {
      await tenDaysThenToday();
      await page.viewport(width, 900);
      vi.setSystemTime(at(15, 13, 10));
      const screen = await render(<TodayScreen onOpenLife={() => {}} />);
      const card = screen.getByRole("region", { name: "Eating window" });
      const protein = card.getByRole("group", { name: "Protein for today's window" });
      await expect.element(protein.getByText("Window opens at 14:00.", { exact: true })).toBeVisible();
      await expect.element(protein.getByText("200 g protein left and 10 hours of window.")).toBeVisible();
      const meals = protein.getByRole("list", { name: "Meals that fit" });
      await expect.element(meals).toBeVisible();
      expect(meals.element().querySelectorAll("li")).toHaveLength(3);
      expect(card.element().textContent).not.toMatch(/fail|miss|behind|should|cheat|guilt|narrow|skip a meal|muscle|metaboli/i);
      expect([...card.element().querySelectorAll("button")].some((b) => getComputedStyle(b).backgroundColor === "rgb(208, 20, 27)")).toBe(false);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      for (const b of protein.element().querySelectorAll<HTMLElement>("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect((await axe.run(card.element(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
      await shot("l16e-today-protein", width);

      await protein.getByRole("button", { name: "PROTEIN FIRST" }).click();
      const sorted = protein.getByRole("list", { name: "Meals that fit, most protein first" });
      await expect.element(sorted).toBeVisible();
      await expect.poll(() => [...sorted.element().querySelectorAll("li b")].map((b) => b.textContent)).toEqual(["Steak plate", "Shake", "Rice bowl"]);
      await protein.getByRole("button", { name: "USUAL ORDER" }).click();

      await protein.getByRole("button", { name: "WIDEN TODAY +1 H" }).click();
      await expect.element(card.getByText(/^Today's window is 11 hours now\. Only today\./)).toBeVisible();
      await expect.element(card.getByText("Today's plan: eat 13:10–00:10.")).toBeVisible();
      expect((await getEatingWindowSettings())!).toMatchObject({ opensAt: { WORK: "14:00" }, eatingHours: 10 });
      await card.getByRole("button", { name: "UNDO" }).click();
      await expect.element(card.getByText("Today's plan: eat 14:00–00:00.")).toBeVisible();
      expect((await getEatingWindowView(at(15, 13, 10)))!.plan.source).toBe("PLAN");
    });
  }

  it("more than an hour out: nothing extra yet", async () => {
    await tenDaysThenToday();
    vi.setSystemTime(at(15, 12, 30));
    const screen = await render(<TodayScreen onOpenLife={() => {}} />);
    const card = screen.getByRole("region", { name: "Eating window" });
    await expect.element(card.getByText("Today's plan: eat 14:00–00:00.")).toBeVisible();
    await expect.element(card.getByRole("group", { name: "Protein for today's window" })).not.toBeInTheDocument();
  });
});

describe("FUEL: where the alert's tap lands", () => {
  it("?go=meal shows the meals that fit, best for protein first, each with LOG", async () => {
    await tenDaysThenToday();
    vi.setSystemTime(at(15, 13, 40));
    const screen = await render(<BodyScreen focus="meal" />);
    const block = screen.getByRole("region", { name: "Fits now" });
    await expect.element(block).toBeVisible();
    await expect.poll(() => block.element().querySelectorAll(".fits-now__row").length).toBe(3);
    await expect.element(block.getByRole("button", { name: "Log Steak plate now" })).toBeVisible();
    for (const width of [320, 412]) await fits(document.getElementById("body-meal-memory")!, width, ".fits-now button");
    await shot("l16e-fuel-fits", 360);
  });
});

describe("FUEL setup: a pause set for later days", () => {
  it("doesn't hide pausing today, and can be called off", async () => {
    await saveEatingWindowSettings(on);
    vi.setSystemTime(at(14, 17));
    await startDay(at(14, 16, 30).toISOString());
    await pauseEatingWindowDays("2026-11-20", "2026-11-22");
    const screen = await render(<EatingWindowSetup active />);
    await screen.getByText(/EATING WINDOW · ON · 14:10/).click();
    await expect.element(screen.getByText("Paused from Fri, Nov 20 to Sun, Nov 22.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "TODAY" })).toBeVisible();
    await screen.getByRole("button", { name: "TODAY" }).click();
    await expect.poll(async () => (await getEatingWindowSettings())!.pauses?.length).toBe(2);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await screen.getByRole("button", { name: "CANCEL THAT PAUSE" }).click();
    await expect.poll(async () => (await getEatingWindowSettings())!.pauses ?? []).toEqual([]);
  });
});
