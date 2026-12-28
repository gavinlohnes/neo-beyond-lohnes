/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { getLikelySavedMeals, getMealEntries } from "../../src/application/nutritionQueries";
import { holdToConfirm } from "./helpers/hold";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-SAVED-MEALS-001 L18a: FUEL opens on today's meals, one tap from each fix; saved meals are five short rows
 * with a search, a small Log and "Logged 19:42"; the name opens MY MEALS on that meal. Synthetic meals only.
 * Taps follow AUDIT-1: opening a sheet or saving counts, typing and scrolling don't.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
/**
 * FUEL's height from its top to the top of the water section at 360 px with ten saved meals and three logged, measured with
 * the same seed and the same measure on `origin/master` cd2616f before this change (the PR shows both).
 */
const BEFORE_HEIGHT_PX = 3871;
const NAMES = ["Shift breakfast", "Turkey wrap", "Chicken rice bowl", "Greek yogurt cup", "Salmon plate", "Egg muffin",
  "Protein shake", "Tuna salad", "Beef chili", "Overnight oats"];
let dayId = "";
let ids: string[] = [];

const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const today = (screen: Screen) => screen.getByRole("region", { name: /^Today's meals/ });
const saved = (screen: Screen) => screen.getByRole("region", { name: "Your saved meals", exact: true });
const stillFuel = (screen: Screen) => expect.element(navTab(screen, "FUEL")).toHaveAttribute("aria-current", "page");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 12, 18, 0));
  const day = await startDay();
  dayId = day.id;
  ids = [];
  for (const [i, name] of NAMES.entries()) {
    vi.setSystemTime(new Date(2026, 11, 12, 18, i));
    ids.push((await createSavedMeal({ name, calories: 300 + i * 40, proteinG: 20 + i * 3, carbsG: 30, fatG: 10 })).id);
  }
  // Three logged tonight: breakfast at 7:30, the wrap at 7:42, the bowl at 7:55.
  for (const [i, minute] of [[0, 30], [1, 42], [2, 55]] as const) {
    vi.setSystemTime(new Date(2026, 11, 12, 19, minute));
    await logMeal(dayId, ids[i]!, 1);
  }
  vi.setSystemTime(new Date(2026, 11, 12, 20, 0));
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

async function openFuel() {
  const screen = await render(<App />);
  await navTab(screen, "FUEL").click();
  await expect.element(today(screen)).toBeVisible();
  return screen;
}
async function axeClean(element: Element) {
  for (const animation of document.getAnimations()) animation.finish();
  expect((await axe.run(element, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
}
/** The top of each FUEL part, to check their order. */
function top(selector: string): number {
  const el = fuel().querySelector(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el.getBoundingClientRect().top;
}
/** FUEL from its top to the top of the water section (the section holding Add water). */
function fuelHeight(): number {
  return fuel().querySelector('[aria-label="Add water"]')!.closest("section")!.getBoundingClientRect().top - fuel().getBoundingClientRect().top;
}

describe("GRAYSON-SAVED-MEALS-001 L18a", () => {
  it("puts Today's meals, open, under the saved meals and water and above the button row; no MY MEALS label", async () => {
    const screen = await openFuel();
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 3", exact: true })).toBeVisible();
    // Newest first: the name and clock, then the numbers and a short source.
    const rows = [...fuel().querySelectorAll(".fuel-meal-row")].map((row) => row.textContent);
    expect(rows).toEqual([
      "Chicken rice bowl19:55380 kcal · 26 g protein · saved mealFix ›",
      "Turkey wrap19:42340 kcal · 23 g protein · saved mealFix ›",
      "Shift breakfast19:30300 kcal · 20 g protein · saved mealFix ›",
    ]);
    // Two lines each at 360 px: the name and time, then the numbers and source.
    for (const row of fuel().querySelectorAll<HTMLElement>(".fuel-meal-row__text")) {
      for (const part of [row.querySelector("strong")!, row.querySelector(":scope > .meta")!]) {
        // One line: shorter than two font sizes (two lines of any line height would pass it).
        expect(part.getBoundingClientRect().height).toBeLessThan(2 * parseFloat(getComputedStyle(part).fontSize));
      }
    }
    // P-FUEL Layout A, with the Dec 28 sweep's change (Gavin, 2026-12-25): the totals, then the saved meals, then water
    // (its one-tap add) and the eating window, then Today's meals, then the buttons.
    expect(top('[data-dash="nutrition"]')).toBeLessThan(top("#fuel-saved-meals"));
    expect(top("#fuel-saved-meals")).toBeLessThan(top('[aria-label="Add water"]'));
    expect(top('[aria-label="Add water"]')).toBeLessThan(top("#fuel-today-meals"));
    expect(top("#fuel-today-meals")).toBeLessThan(top('[aria-label="Food tools"]'));
    // Not a disclosure, and the old label and count are gone from FUEL.
    expect(fuel().textContent).not.toMatch(/TODAY'S MEALS \(/);
    expect(fuel().textContent).not.toMatch(/meals? logged today/);
    expect([...fuel().querySelectorAll(".tool-label")].map((label) => label.textContent)).not.toContain("MY MEALS");
  });

  it("fixes a meal eaten today in 1 tap to the sheet (3 with the save), with RENAME, hold REMOVE and UNDO, staying in FUEL", async () => {
    const screen = await openFuel();
    let taps = 0;
    await today(screen).getByRole("button", { name: "Fix Turkey wrap", exact: true }).click(); taps++;
    const sheet = screen.getByRole("dialog", { name: /^TURKEY WRAP/ }); // the title follows a rename
    await expect.element(sheet).toBeVisible();
    expect(taps).toBe(1);
    await stillFuel(screen);
    await sheet.getByRole("button", { name: "EDIT AMOUNT" }).click(); taps++;
    await sheet.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("410");
    await sheet.getByRole("button", { name: "SAVE AMOUNT" }).click(); taps++;
    expect(taps).toBe(3);
    await expect.poll(async () => (await getMealEntries(dayId)).find((m) => m.name === "Turkey wrap")?.effectiveCalories).toBe(410);
    await sheet.getByRole("button", { name: "Undo the amount fix" }).click();
    await expect.poll(async () => (await getMealEntries(dayId)).find((m) => m.name === "Turkey wrap")?.effectiveCalories).toBe(340);
    await sheet.getByRole("button", { name: "RENAME" }).click();
    await sheet.getByRole("textbox", { name: "Meal name" }).fill("Turkey wrap, large");
    await sheet.getByRole("button", { name: "SAVE NAME" }).click();
    await expect.poll(async () => (await getMealEntries(dayId)).map((m) => m.name)).toContain("Turkey wrap, large");
    await sheet.getByRole("button", { name: "Undo the rename" }).click();
    await expect.poll(async () => (await getMealEntries(dayId)).map((m) => m.name)).toContain("Turkey wrap");
    await holdToConfirm(sheet.getByRole("button", { name: "REMOVE", exact: true }));
    await expect.poll(async () => (await getMealEntries(dayId)).length).toBe(2);
    await sheet.getByRole("button", { name: "Undo the removal" }).click();
    await expect.poll(async () => (await getMealEntries(dayId)).length).toBe(3);
    await sheet.getByRole("button", { name: "CLOSE" }).click();
    await stillFuel(screen);
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 3", exact: true })).toBeVisible();
  });

  it("shows five saved meals in LIKELY NOW's order with a small unfilled Log and Logged <time>; no filled button in the list", async () => {
    const screen = await openFuel();
    const likely = (await getLikelySavedMeals(new Date(), 5)).map((meal) => meal.name);
    await expect.poll(() => [...fuel().querySelectorAll(".fuel-saved-row")].map((row) => row.getAttribute("aria-label"))).toEqual(likely.map((name) => `Saved meal ${name}`));
    const list = saved(screen).element();
    expect(list.querySelectorAll(".btn-primary")).toHaveLength(0);
    // Search comes first.
    expect(list.querySelector("input[type=search]")!.compareDocumentPosition(list.querySelector(".fuel-saved-row")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const log of list.querySelectorAll<HTMLElement>(".fuel-saved-row__log")) {
      const box = log.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeLessThan(list.getBoundingClientRect().width / 2);
    }
    await expect.element(saved(screen).getByRole("group", { name: "Saved meal Turkey wrap", exact: true })).toHaveTextContent("Logged 19:42");
    await expect.element(saved(screen).getByRole("button", { name: "All saved meals (10)", exact: true })).toBeVisible();
  });

  it("logs a saved meal in 1 tap from its row; Today's meals and its Logged mark update at once, with no UNDO", async () => {
    const screen = await openFuel();
    const first = (await getLikelySavedMeals(new Date(), 5)).find((meal) => meal.name !== "Turkey wrap" && meal.name !== "Shift breakfast" && meal.name !== "Chicken rice bowl")!;
    await saved(screen).getByRole("group", { name: `Saved meal ${first.name}`, exact: true }).getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 4", exact: true })).toBeVisible();
    await expect.element(saved(screen).getByRole("group", { name: `Saved meal ${first.name}`, exact: true })).toHaveTextContent("Logged 20:00");
    expect(saved(screen).getByRole("button", { name: /UNDO/ }).elements()).toHaveLength(0);
    await stillFuel(screen);
  });

  it("opens a saved meal's servings page in MY MEALS from its name, and the full list from All saved meals", async () => {
    const screen = await openFuel();
    await saved(screen).getByRole("button", { name: "Open Turkey wrap", exact: true }).click();
    const servings = screen.getByRole("dialog", { name: "SERVINGS", exact: true });
    await expect.element(servings.getByRole("heading", { name: "Turkey wrap", exact: true })).toBeVisible();
    await expect.element(servings.getByRole("button", { name: "EDIT SAVED MEAL" })).toBeVisible();
    await servings.getByRole("button", { name: "CLOSE" }).click();
    await expect.poll(() => screen.getByRole("dialog", { name: "SERVINGS" }).elements().length).toBe(0);
    await saved(screen).getByRole("button", { name: "All saved meals (10)", exact: true }).click();
    const list = screen.getByRole("dialog", { name: "MY MEALS", exact: true });
    await expect.element(list.getByRole("button", { name: "Servings for Overnight oats", exact: true })).toBeVisible();
    await stillFuel(screen);
  });

  it("opens a meal saved since MY MEALS last opened (a closed sheet keeps no stale read)", async () => {
    const screen = await openFuel();
    // MY MEALS reads its meals, then closes.
    await saved(screen).getByRole("button", { name: "All saved meals (10)", exact: true }).click();
    const list = screen.getByRole("dialog", { name: "MY MEALS", exact: true });
    await expect.element(list.getByRole("button", { name: "Servings for Overnight oats", exact: true })).toBeVisible();
    await list.getByRole("button", { name: "CLOSE" }).click();
    await expect.poll(() => screen.getByRole("dialog", { name: "MY MEALS" }).elements().length).toBe(0);
    // A new meal saved for next time, through a search miss and NEW MEAL.
    const search = saved(screen).getByRole("searchbox", { name: "Search your meals", exact: true });
    await search.fill("Pad thai");
    await saved(screen).getByRole("button", { name: "Search all foods", exact: true }).click();
    const meal = screen.getByRole("dialog", { name: "MEAL", exact: true });
    await meal.getByRole("button", { name: /^NEW MEAL/ }).click();
    const form = screen.getByRole("dialog", { name: "NEW MEAL", exact: true });
    await form.getByRole("textbox", { name: "New meal name" }).fill("Pad thai");
    await form.getByRole("spinbutton", { name: "New meal Calories", exact: true }).fill("620");
    await form.getByRole("spinbutton", { name: "New meal Protein (g)", exact: true }).fill("24");
    await expect.element(form.getByRole("checkbox", { name: "Save for next time" })).toBeChecked(); // P-LOG-2 L3: ticked by default
    await form.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 4", exact: true })).toBeVisible();
    await expect.poll(() => screen.getByRole("dialog").elements().length).toBe(0); // LOG closes the sheet
    // With the search cleared, the new meal is among the five, in LIKELY NOW's latest order.
    await search.fill("");
    const likelyNow = (await getLikelySavedMeals(new Date(), 5)).map((m) => `Saved meal ${m.name}`);
    expect(likelyNow).toContain("Saved meal Pad thai");
    await expect.poll(() => [...fuel().querySelectorAll(".fuel-saved-row")].map((row) => row.getAttribute("aria-label"))).toEqual(likelyNow);
    await saved(screen).getByRole("button", { name: "Open Pad thai", exact: true }).click();
    const servings = screen.getByRole("dialog", { name: "SERVINGS", exact: true });
    await expect.element(servings.getByRole("heading", { name: "Pad thai", exact: true })).toBeVisible();
    expect(servings.getByText(/unavailable/).elements()).toHaveLength(0);
  });

  it("keeps the saved rows in place after a Log, so the next tap lands where it was aimed", async () => {
    const screen = await openFuel();
    const order = () => [...fuel().querySelectorAll(".fuel-saved-row")].map((row) => row.getAttribute("aria-label"));
    await expect.poll(() => order().length).toBe(5);
    const before = order();
    const last = before[4]!.replace("Saved meal ", "");
    await saved(screen).getByRole("group", { name: `Saved meal ${last}`, exact: true }).getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 4", exact: true })).toBeVisible();
    await expect.element(saved(screen).getByRole("group", { name: `Saved meal ${last}`, exact: true })).toHaveTextContent("Logged 20:00");
    expect(order()).toEqual(before);
    // A meal saved and logged from the MEAL sheet over FUEL lets the rows go back to LIKELY NOW's latest order.
    await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
    await screen.getByRole("dialog").getByRole("button", { name: "MEAL", exact: true }).click();
    const meal = screen.getByRole("dialog", { name: "MEAL", exact: true });
    await meal.getByRole("button", { name: /^NEW MEAL/ }).click();
    const form = screen.getByRole("dialog", { name: "NEW MEAL", exact: true });
    await form.getByRole("textbox", { name: "New meal name" }).fill("Pad thai");
    await form.getByRole("spinbutton", { name: "New meal Calories", exact: true }).fill("620");
    await form.getByRole("spinbutton", { name: "New meal Protein (g)", exact: true }).fill("24");
    await expect.element(form.getByRole("checkbox", { name: "Save for next time" })).toBeChecked(); // P-LOG-2 L3: ticked by default
    await form.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.poll(() => screen.getByRole("dialog").elements().length).toBe(0);
    const likelyNow = (await getLikelySavedMeals(new Date(), 5)).map((m) => `Saved meal ${m.name}`);
    expect(likelyNow).toContain("Saved meal Pad thai");
    await expect.poll(order).toEqual(likelyNow);
  });

  it("takes LIKELY NOW's latest order when FUEL comes back after a meal is logged elsewhere", async () => {
    const screen = await openFuel();
    const order = () => [...fuel().querySelectorAll(".fuel-saved-row")].map((row) => row.getAttribute("aria-label"));
    await expect.poll(() => order().length).toBe(5);
    const outside = NAMES.findIndex((name) => !order().includes(`Saved meal ${name}`));
    await navTab(screen, "TODAY").click();
    await logMeal(dayId, ids[outside]!, 1); // a meal not in the five, logged away from FUEL
    await navTab(screen, "FUEL").click();
    const likelyNow = (await getLikelySavedMeals(new Date(), 5)).map((m) => `Saved meal ${m.name}`);
    expect(likelyNow).toContain(`Saved meal ${NAMES[outside]}`);
    await expect.poll(order).toEqual(likelyNow);
  });

  it("searches every saved meal, logs from a match in 2 taps, and a miss opens SEARCH ALL FOODS with the words", async () => {
    const screen = await openFuel();
    const search = saved(screen).getByRole("searchbox", { name: "Search your meals", exact: true });
    await search.fill("oats");
    await expect.poll(() => [...fuel().querySelectorAll(".fuel-saved-row")].map((row) => row.getAttribute("aria-label"))).toEqual(["Saved meal Overnight oats"]);
    let taps = 1; // typing the words
    await saved(screen).getByRole("group", { name: "Saved meal Overnight oats", exact: true }).getByRole("button", { name: "Log", exact: true }).click(); taps++;
    expect(taps).toBe(2);
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 4", exact: true })).toBeVisible();
    await search.fill("pad thai");
    await expect.element(saved(screen).getByText("No saved meal matches.", { exact: true })).toBeVisible();
    await saved(screen).getByRole("button", { name: "Search all foods", exact: true }).click();
    const meal = screen.getByRole("dialog", { name: "MEAL", exact: true });
    await expect.element(meal.getByRole("searchbox", { name: "Search your meals and foods" })).toHaveValue("pad thai");
  });

  it("edits a saved meal in 3 taps from FUEL (name, EDIT SAVED MEAL, SAVE CHANGES)", async () => {
    const screen = await openFuel();
    let taps = 0;
    await saved(screen).getByRole("button", { name: "Open Turkey wrap", exact: true }).click(); taps++;
    await screen.getByRole("dialog", { name: "SERVINGS" }).getByRole("button", { name: "EDIT SAVED MEAL" }).click(); taps++;
    const edit = screen.getByRole("dialog", { name: "EDIT SAVED MEAL" });
    await expect.element(edit).toBeVisible();
    const save = edit.getByRole("button", { name: /^SAVE/ });
    await save.click(); taps++;
    expect(taps).toBe(3);
  });

  it("shows six of today's meals with Show all n, and the empty line on a day with none", async () => {
    for (const [i, id] of ids.slice(3, 7).entries()) { vi.setSystemTime(new Date(2026, 11, 12, 19, 56 + i)); await logMeal(dayId, id, 1); }
    vi.setSystemTime(new Date(2026, 11, 12, 20, 0));
    const screen = await openFuel();
    await expect.element(today(screen).getByRole("heading", { name: "Today's meals · 7", exact: true })).toBeVisible();
    expect(fuel().querySelectorAll(".fuel-meal-row")).toHaveLength(6);
    await today(screen).getByRole("button", { name: "Show all 7", exact: true }).click();
    expect(fuel().querySelectorAll(".fuel-meal-row")).toHaveLength(7);
  });

  for (const width of [320, 360, 412]) it(`is axe clean with no overflow at ${width}px, and at 360 px FUEL is at most half its old height`, async () => {
    await page.viewport(width, 800);
    const screen = await openFuel();
    await expect.poll(() => fuel().querySelectorAll(".fuel-saved-row").length).toBe(5);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await axeClean(today(screen).element());
    await axeClean(saved(screen).element());
    if (width !== 360) return;
    const after = fuelHeight();
    console.info(`L18a FUEL height to water at 360px: before ${BEFORE_HEIGHT_PX}px, after ${Math.round(after)}px`);
    expect(after).toBeLessThanOrEqual(BEFORE_HEIGHT_PX / 2);
    if (SHOTS) {
      await page.viewport(360, Math.ceil(after) + 200);
      await settleVisuals(fuel());
      await page.screenshot({ path: `${SHOTS}/l18a-fuel-after-360.png`, element: fuel() });
    }
  });
});
