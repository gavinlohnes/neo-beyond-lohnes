/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { db } from "../../src/persistence/db";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-SAVED-MEALS-001 L18d (Design 1 item 14a): FUEL's first row is four buttons, sentence case: Log a meal, Scan
 * barcode, My meals, Food history. Targets is a quiet link under the totals that opens the editor in YOU; Water lives
 * in the water section; Protein only, Meal tools and Food lookup are rows; Plan my meals is one section with one name.
 * No FUEL path passes two taps (AUDIT-1: opening a sheet or saving counts, scrolling doesn't). Logs nothing.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const tools = (screen: Screen) => screen.getByRole("group", { name: "Food tools", exact: true });

async function openFuel(lookup = false) {
  setHiddenFeature("foodLookup", lookup);
  const screen = await render(<App />);
  await navTab(screen, "FUEL").click();
  await expect.element(tools(screen)).toBeVisible();
  return screen;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 13, 12, 0));
  await startDay();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  setHiddenFeature("foodLookup", false);
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("GRAYSON-SAVED-MEALS-001 L18d · FUEL's first row", () => {
  it("is exactly four buttons in one row at 360px, sentence case, with nothing else in it", async () => {
    const screen = await openFuel(true);
    const buttons = [...tools(screen).element().querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Log a meal", "Scan barcode", "My meals", "Food history"]);
    const tops = buttons.map((b) => Math.round(b.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
    for (const b of buttons) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    for (const gone of ["TARGETS", "Water", "PROTEIN ONLY", "Meal tools", "Meal plan + grocery list", "FOOD LOOKUP", "MEAL", "MY MEALS"]) {
      expect(buttons.some((b) => b.textContent === gone)).toBe(false);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  });

  it.each([
    ["Log a meal", "MEAL"],
    ["Scan barcode", "SCAN BARCODE"],
    ["My meals", "MY MEALS"],
  ] as const)("%s opens its sheet in one tap and stays in FUEL", async (label, dialog) => {
    const screen = await openFuel();
    const events = await db.events.count();
    await tools(screen).getByRole("button", { name: label, exact: true }).click();
    await expect.element(screen.getByRole("dialog", { name: dialog, exact: true })).toBeVisible();
    await expect.element(navTab(screen, "FUEL")).toHaveAttribute("aria-current", "page");
    expect(await db.events.count()).toBe(events);
  });

  it("Food history opens inside FUEL in one tap", async () => {
    const screen = await openFuel();
    await tools(screen).getByRole("button", { name: "Food history", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: /^Food history/ })).toBeVisible();
    await expect.element(navTab(screen, "FUEL")).toHaveAttribute("aria-current", "page");
  });

  it("Change targets in YOU sits under the totals and opens the targets editor in one tap; WHY THIS TARGET stays", async () => {
    const screen = await openFuel();
    const link = screen.getByRole("button", { name: "Change targets in YOU", exact: true });
    await expect.element(link).toBeVisible();
    const top = (el: Element) => el.getBoundingClientRect().top;
    expect(top(link.element())).toBeLessThan(top(tools(screen).element()));
    await link.click();
    await expect.element(navTab(screen, "YOU")).toHaveAttribute("aria-current", "page");
    await expect.poll(() => document.activeElement?.id).toBe("command-nutrition-targets");
  });

  it("#903 review note 4: WHY THIS TARGET sits right under the totals it explains, above water", async () => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
    await updateNutritionTargets({ calorieTargetKcal: 2000, dayTargets: { on: true, adjustKcal: { WORK: 100, RECOVERY: 200, OFF: -100, LIFT: 150 } } });
    const screen = await openFuel();
    const why = screen.getByRole("button", { name: "WHY THIS TARGET", exact: true });
    await expect.element(why).toBeVisible();
    const top = (el: Element) => el.getBoundingClientRect().top;
    expect(top(fuel().querySelector('[data-dash="nutrition"]')!)).toBeLessThan(top(why.element()));
    expect(top(why.element())).toBeLessThan(top(fuel().querySelector('[data-dash="water"]')!));
    expect(screen.getByRole("button", { name: "WHY THIS TARGET", exact: true }).elements()).toHaveLength(1);
    await why.click();
    await expect.element(screen.getByText(/^Weekly target 2000 · /)).toBeVisible();
    if (SHOTS) { await settleVisuals(fuel()); await page.screenshot({ path: `${SHOTS}/fuel/why-this-target-under-totals-360.png`, element: fuel() }); }
  });

  it("Protein only, Meal tools and Food lookup are rows, each one tap to its sheet", async () => {
    const screen = await openFuel(true);
    for (const [row, dialog] of [["Protein only", "PROTEIN ONLY"], ["Meal tools", "MEAL TOOLS"], ["Food lookup", "FOOD LOOKUP"]] as const) {
      const button = screen.getByRole("button", { name: new RegExp(`^${row}`) });
      expect(button.element().classList.contains("fuel-row")).toBe(true);
      await button.click();
      await expect.element(screen.getByRole("dialog", { name: dialog, exact: true })).toBeVisible();
      await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
      await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
    }
  });

  it("Food lookup's row is gone when Food lookup is off", async () => {
    const screen = await openFuel(false);
    await expect.element(screen.getByRole("button", { name: /^Food lookup/ })).not.toBeInTheDocument();
  });

  it("Plan my meals has one name, once, and its button says Draft a plan", async () => {
    const screen = await openFuel();
    // P-FUEL (Layout A): a plain row names it once and opens the draft below; the panel doesn't repeat the name.
    const row = screen.getByRole("button", { name: /^Plan my meals/ });
    await expect.element(row).toHaveAttribute("aria-expanded", "false");
    await row.click();
    await expect.element(row).toHaveAttribute("aria-expanded", "true");
    const plan = fuel().querySelector('[aria-label="Meal plan"]')!;
    expect(plan.querySelector("h2")).toBeNull();
    expect([...fuel().querySelectorAll("h2, button")].filter((h) => /plan my meals/i.test(h.textContent ?? "")).length).toBe(1);
    await expect.element(screen.getByRole("button", { name: "Draft a plan", exact: true })).toBeVisible();
    expect(fuel().textContent).not.toContain("Meal plan + grocery list");
  });

  it("water stays within two taps: the water card's + opens WATER (1), Custom amount & entries is 2", async () => {
    const screen = await openFuel();
    await expect.element(screen.getByRole("group", { name: "Add water" }).getByRole("button", { name: "+8 oz", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Log water", exact: true }).click();
    await expect.element(screen.getByRole("dialog", { name: "WATER", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Custom amount & entries", exact: true }).click();
    await expect.element(screen.getByRole("dialog", { name: "WATER", exact: true }).getByRole("button", { name: "SHOW MANUAL ENTRY", exact: true })).toBeVisible();
    await expect.element(navTab(screen, "FUEL")).toHaveAttribute("aria-current", "page");
  });

  it("+LOG lists PROTEIN, one tap to the Protein only sheet", async () => {
    const screen = await openFuel();
    await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
    const sheet = screen.getByRole("dialog", { name: "LOG", exact: true });
    await sheet.getByRole("button", { name: "PROTEIN", exact: true }).click();
    await expect.element(screen.getByRole("dialog", { name: "PROTEIN ONLY", exact: true })).toBeVisible();
  });

  it.each([320, 360, 412])("has no axe violations at %ipx and keeps inside the screen", async (width) => {
    await page.viewport(width, 800);
    await openFuel(true);
    await settleVisuals();
    expect((await axe.run(fuel())).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (SHOTS && width === 360) {
      fuel().scrollIntoView({ block: "start" });
      await page.screenshot({ path: `${SHOTS}/l18d-fuel-four-buttons-360.png`, element: fuel() });
    }
  });
});
