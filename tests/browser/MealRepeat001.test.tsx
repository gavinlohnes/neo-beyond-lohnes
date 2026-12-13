/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { RecordSheets } from "../../src/ui/components/RecordSheets";
import { NutritionTargetsSettings } from "../../src/ui/screens/more/NutritionTargetsSettings";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { FuelSavedMeals } from "../../src/ui/screens/body/FuelMeals";
import type { SavedMeal } from "../../src/domain/common/types";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { getMealEntries } from "../../src/application/nutritionQueries";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { readMealRepeatWindow, writeMealRepeatWindow } from "../../src/application/mealRepeat";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-SAVED-MEALS-001 L18b: a second Log of a saved meal inside his window asks first ("Logged at 7:42 PM,
 * 6 minutes ago. Log it again?") on every saved-meal Log; KEEP ONE clears repeats on Today's meals and a past day in
 * Food history; the window is his in YOU › Settings. Synthetic meals only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
const NAMES = ["Shift breakfast", "Turkey wrap", "Greek yogurt cup", "Protein shake"];
let today = "";
let yesterday = "";
let ids: Record<string, string> = {};
const clock = (day: number, hour: number, minute: number) => vi.setSystemTime(new Date(2026, 11, day, hour, minute));

const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const todays = (screen: Screen) => screen.getByRole("region", { name: /^Today's meals/ });
const saved = (screen: Screen) => screen.getByRole("region", { name: "Your saved meals", exact: true });
const row = (screen: Screen, name: string) => saved(screen).getByRole("group", { name: `Saved meal ${name}`, exact: true });
const ask = (screen: Screen, name: string) => screen.getByRole("group", { name: `${name} logged already`, exact: true });
const count = async (name: string) => (await getMealEntries(today)).filter((entry) => entry.name === name).length;
const sheet = (target: "meal" | "myMeals") => render(<RecordSheets target={target} open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  localStorage.removeItem("beyond.mealRepeat.v1");
  localStorage.removeItem("beyond.mealRepeatOk.v1");
  await page.viewport(360, 800);
  // Yesterday (Dec 11): Shift breakfast logged twice, five minutes apart.
  clock(11, 18, 0);
  yesterday = (await startDay()).id;
  ids = {};
  for (const [i, name] of NAMES.entries()) ids[name] = (await createSavedMeal({ name, calories: 300 + i * 40, proteinG: 20 + i * 3, carbsG: 30, fatG: 10 })).id;
  clock(11, 19, 0); await logMeal(yesterday, ids["Shift breakfast"]!, 1);
  clock(11, 19, 5); await logMeal(yesterday, ids["Shift breakfast"]!, 1);
  // Tonight (Dec 12): the wrap at 7:42 PM. It is 7:48 PM.
  clock(12, 18, 0);
  today = (await startDay()).id;
  clock(12, 19, 42); await logMeal(today, ids["Turkey wrap"]!, 1);
  clock(12, 19, 48);
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
  await page.viewport(1280, 800);
});

async function openFuel() {
  const screen = await render(<App />);
  await navTab(screen, "FUEL").click();
  await expect.element(todays(screen)).toBeVisible();
  return screen;
}
async function axeClean(element: Element) {
  for (const animation of document.getAnimations()) animation.finish();
  expect((await axe.run(element, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
}

describe("GRAYSON-SAVED-MEALS-001 L18b · the ask before a second log", () => {
  it("on FUEL, Log on a meal logged 6 minutes ago asks first; LOG AGAIN logs exactly one, with no prompt after", async () => {
    const screen = await openFuel();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(ask(screen, "Turkey wrap").getByRole("status")).toHaveTextContent("Logged at 7:42 PM, 6 minutes ago. Log it again?");
    expect(await count("Turkey wrap")).toBe(1);
    await ask(screen, "Turkey wrap").getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 2", exact: true })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(2);
    await expect.poll(() => screen.getByRole("group", { name: "Turkey wrap logged already" }).elements().length).toBe(0);
    expect(fuel().textContent).not.toMatch(/Same meal\?/);
    // A meal not logged tonight logs at once.
    await row(screen, "Greek yogurt cup").getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 3", exact: true })).toBeVisible();
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
  });

  it("FIX THAT ONE opens the earlier log's fix sheet and logs nothing", async () => {
    const screen = await openFuel();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await ask(screen, "Turkey wrap").getByRole("button", { name: "FIX THAT ONE" }).click();
    const fix = screen.getByRole("dialog", { name: /^TURKEY WRAP/ });
    await expect.element(fix).toBeVisible();
    await expect.element(fix.getByText(/19:42|7:42/).first()).toBeVisible();
    expect(await count("Turkey wrap")).toBe(1);
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
  });

  it("logs at once at 61 minutes, and with the window Off", async () => {
    clock(12, 20, 43);
    let screen = await openFuel();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 2", exact: true })).toBeVisible();
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
    await cleanup();
    writeMealRepeatWindow(null);
    clock(12, 20, 44);
    screen = await openFuel();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 2", exact: true })).toBeVisible();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(3);
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
  });

  it("asks on FUEL's FITS NOW LOG", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 3000 });
    // FUEL's FITS NOW carries LOG when FUEL opens on its meal tools.
    const screen = await render(<BodyScreen fuelOnly focus="meal" />);
    await expect.element(screen.getByRole("region", { name: "Fits now" }).getByRole("button", { name: "Log Turkey wrap now" })).toBeVisible();
    await screen.getByRole("region", { name: "Fits now" }).getByRole("button", { name: "Log Turkey wrap now" }).click();
    await expect.element(screen.getByRole("region", { name: "Fits now" }).getByRole("group", { name: "Turkey wrap logged already" })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(1);
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(2);
  });

  it("asks on the MEAL sheet's row LOG, its FITS NOW LOG and the servings page LOG; FIX THAT ONE opens the fix sheet there", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 3000 });
    let screen = await sheet("meal");
    await screen.getByRole("button", { name: "Log Turkey wrap", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("status")).toHaveTextContent("Logged at 7:42 PM, 6 minutes ago. Log it again?");
    expect(await count("Turkey wrap")).toBe(1);
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "FIX THAT ONE" }).click();
    await expect.element(screen.getByRole("dialog", { name: /^TURKEY WRAP/ })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(1);
    await cleanup();

    screen = await sheet("meal");
    await screen.getByRole("region", { name: "Fits now" }).getByRole("button", { name: "Log Turkey wrap now" }).click();
    await expect.element(screen.getByRole("region", { name: "Fits now" }).getByRole("group", { name: "Turkey wrap logged already" })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(1);
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(2);
    await cleanup();

    clock(12, 19, 50);
    screen = await sheet("meal");
    await screen.getByRole("button", { name: "Servings for Turkey wrap" }).click();
    await screen.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("status")).toHaveTextContent("Logged at 7:48 PM, 2 minutes ago. Log it again?");
    expect(await count("Turkey wrap")).toBe(2);
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(3);
  });

  it("closes the sheet's ask when servings or the day change, so LOG AGAIN never logs the first tap's choice", async () => {
    let screen = await sheet("meal");
    await screen.getByRole("button", { name: "Servings for Turkey wrap" }).click();
    await screen.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Turkey wrap logged already" })).toBeVisible();
    await screen.getByRole("spinbutton", { name: "Number of servings" }).fill("3");
    await expect.poll(() => screen.getByRole("group", { name: "Turkey wrap logged already" }).elements().length).toBe(0);
    await screen.getByRole("button", { name: "LOG", exact: true }).click();
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(2);
    expect((await getMealEntries(today)).map((entry) => entry.effectiveCalories)).toEqual([340, 1020]);
    await cleanup();

    screen = await sheet("meal");
    await screen.getByRole("button", { name: "Log Turkey wrap", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Turkey wrap logged already" })).toBeVisible();
    await screen.getByRole("button", { name: "YESTERDAY", exact: true }).click();
    await expect.poll(() => screen.getByRole("group", { name: "Turkey wrap logged already" }).elements().length).toBe(0);
    expect(await count("Turkey wrap")).toBe(2);
  });

  it("closes FUEL's ask when FUEL is left", async () => {
    const screen = await openFuel();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(ask(screen, "Turkey wrap")).toBeVisible();
    await navTab(screen, "TODAY").click();
    await navTab(screen, "FUEL").click();
    await expect.element(todays(screen)).toBeVisible();
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
    expect(await count("Turkey wrap")).toBe(1);
  });

  it("asks on the MY MEALS sheet's row LOG", async () => {
    const screen = await sheet("myMeals");
    await screen.getByRole("button", { name: "Log Turkey wrap", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Turkey wrap logged already" })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(1);
    await screen.getByRole("group", { name: "Turkey wrap logged already" }).getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(2);
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18b · KEEP ONE", () => {
  async function repeatWrap() {
    for (const minute of [44, 45, 47]) { clock(12, 19, minute); await logMeal(today, ids["Turkey wrap"]!, 1); }
    clock(12, 19, 48);
  }

  it("Today's meals says how many times and when; KEEP ONE leaves the first; one UNDO puts every one back", async () => {
    await repeatWrap();
    const screen = await openFuel();
    const line = todays(screen).getByRole("group", { name: "Turkey wrap logged 4 times" });
    await expect.element(line).toHaveTextContent("Turkey wrap is logged 4 times between 7:42 and 7:47 PM.");
    await line.getByRole("button", { name: "KEEP ONE" }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 1", exact: true })).toBeVisible();
    await expect.element(todays(screen).getByRole("status").filter({ hasText: "Kept one Turkey wrap; removed 3." })).toBeVisible();
    expect((await getMealEntries(today)).map((entry) => entry.at)).toEqual([new Date(2026, 11, 12, 19, 42).toISOString()]);
    await todays(screen).getByRole("button", { name: "Undo keep one Turkey wrap" }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 4", exact: true })).toBeVisible();
    expect(await count("Turkey wrap")).toBe(4);
    await expect.element(todays(screen).getByRole("group", { name: "Turkey wrap logged 4 times" })).toBeVisible();
  });

  it("THEY'RE RIGHT hides the line for that meal on that day only", async () => {
    await repeatWrap();
    const screen = await openFuel();
    await todays(screen).getByRole("group", { name: "Turkey wrap logged 4 times" }).getByRole("button", { name: "THEY'RE RIGHT" }).click();
    await expect.poll(() => todays(screen).getByRole("group", { name: /logged 4 times/ }).elements().length).toBe(0);
    expect(await count("Turkey wrap")).toBe(4);
    // Yesterday's line for another meal still shows in Food history.
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    await expect.element(screen.getByRole("region", { name: "Selected food day" }).getByRole("group", { name: "Shift breakfast logged 2 times" })).toBeVisible();
  });

  it("a past day in FUEL's Food history shows the same line and clears the same way", async () => {
    const screen = await openFuel();
    await screen.getByRole("group", { name: "Food and water tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    const history = screen.getByRole("region", { name: "Selected food day" });
    await expect.element(history.getByText(/^Friday, Dec 11/)).toBeVisible();
    const line = history.getByRole("group", { name: "Shift breakfast logged 2 times" });
    await expect.element(line).toHaveTextContent("Shift breakfast is logged 2 times between 7:00 and 7:05 PM.");
    await axeClean(history.element());
    await line.getByRole("button", { name: "KEEP ONE" }).click();
    await expect.poll(async () => (await getMealEntries(yesterday)).length).toBe(1);
    await expect.poll(() => history.getByRole("button", { name: /^Fix Shift breakfast/ }).elements().length).toBe(1);
    await history.getByRole("button", { name: "Undo keep one Shift breakfast" }).click();
    await expect.poll(async () => (await getMealEntries(yesterday)).length).toBe(2);
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18b · #847's note: an edit lets go of the held order", () => {
  it("the saved rows hold their order after a Log, and take LIKELY NOW's latest once an edit lands", async () => {
    const meals = NAMES.map((name, i) => ({ id: `m${i}`, name, calories: 300, proteinG: 20, carbsG: 30, fatG: 10 }) as unknown as SavedMeal);
    const props = { all: meals, entries: [], busy: false, visible: true, onOpenMeal: () => {}, onOpenAll: () => {}, onSearchAllFoods: () => {}, confirmationFor: null, confirmation: null };
    const names = () => [...document.querySelectorAll(".fuel-saved-row")].map((el) => el.getAttribute("aria-label")!.replace("Saved meal ", ""));
    const screen = await render(<FuelSavedMeals {...props} likely={meals} writesElsewhere="0:0" onLog={() => {}} />);
    const before = names();
    await screen.getByRole("group", { name: `Saved meal ${NAMES[2]}`, exact: true }).getByRole("button", { name: "Log", exact: true }).click();
    const reordered = [meals[3]!, meals[2]!, meals[1]!, meals[0]!];
    await screen.rerender(<FuelSavedMeals {...props} likely={reordered} writesElsewhere="0:0" onLog={() => {}} />);
    expect(names()).toEqual(before);
    // A fix or KEEP ONE on FUEL bumps its change count.
    await screen.rerender(<FuelSavedMeals {...props} likely={reordered} writesElsewhere="0:1" onLog={() => {}} />);
    await expect.poll(names).toEqual(reordered.map((meal) => meal.name));
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18b · his window", () => {
  it("YOU › Settings sets it beside Food lookup; it saves and survives a reload", async () => {
    let screen = await render(<NutritionTargetsSettings />);
    await screen.getByRole("button", { name: "Open TARGETS", exact: true }).click();
    const select = screen.getByRole("combobox", { name: "Ask before logging a meal again within" });
    await expect.element(select).toHaveValue("60");
    expect([...(select.element() as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(
      ["15 minutes", "30 minutes", "45 minutes", "1 hour", "1.5 hours", "2 hours", "3 hours", "4 hours", "Off (never ask)"]);
    // Beside Food lookup.
    expect(document.querySelector("[data-food-lookup-settings]")!.nextElementSibling?.hasAttribute("data-meal-repeat-setting")).toBe(true);
    await select.selectOptions("15");
    expect(readMealRepeatWindow()).toBe(15);
    await cleanup();
    screen = await render(<NutritionTargetsSettings />);
    await screen.getByRole("button", { name: "Open TARGETS", exact: true }).click();
    await expect.element(screen.getByRole("combobox", { name: "Ask before logging a meal again within" })).toHaveValue("15");
    await screen.getByRole("combobox", { name: "Ask before logging a meal again within" }).selectOptions("off");
    expect(readMealRepeatWindow()).toBeNull();
  });

  it("a 15-minute window logs a meal logged 16 minutes ago at once", async () => {
    writeMealRepeatWindow(15);
    clock(12, 19, 58);
    const screen = await openFuel();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.poll(() => count("Turkey wrap")).toBe(2);
    expect(document.querySelectorAll("[data-meal-repeat-ask]")).toHaveLength(0);
  });

  for (const width of [320, 360, 412]) it(`is axe clean with no overflow at ${width}px with the ask and the KEEP ONE line showing`, async () => {
    await page.viewport(width, 800);
    for (const minute of [44, 45]) { clock(12, 19, minute); await logMeal(today, ids["Turkey wrap"]!, 1); }
    clock(12, 19, 48);
    const screen = await openFuel();
    await expect.element(todays(screen).getByRole("group", { name: "Turkey wrap logged 3 times" })).toBeVisible();
    await row(screen, "Turkey wrap").getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(ask(screen, "Turkey wrap")).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    for (const button of fuel().querySelectorAll<HTMLElement>(".meal-repeat button")) expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await axeClean(todays(screen).element());
    await axeClean(saved(screen).element());
    if (SHOTS && width === 360) {
      await page.viewport(360, Math.ceil(fuel().getBoundingClientRect().height) + 200);
      window.scrollTo(0, 0);
      await settleVisuals(fuel());
      await page.screenshot({ path: `${SHOTS}/l18b-fuel-ask-keep-one-360.png`, element: fuel() });
    }
  });
});
