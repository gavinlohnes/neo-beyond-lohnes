/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { RecordSheets } from "../../src/ui/components/RecordSheets";
import { useRepeatAsk } from "../../src/ui/components/MealRepeat";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import type { SavedMeal } from "../../src/domain/common/types";
import { startDay } from "../../src/application/commands";
import { archiveSavedMeal, createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { getLikelySavedMeals, getMealEntries } from "../../src/application/nutritionQueries";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { db } from "../../src/persistence/db";
import { settleVisuals } from "./helpers/settleVisuals";
import { holdToConfirm } from "./helpers/hold";

/**
 * GRAYSON-SAVED-MEALS-001 L18c: SAVE CHANGES on a saved meal shows "Saved." with UNDO, which puts back every field and
 * the source; Put away (was ARCHIVE) has UNDO; MY MEALS ends with "Put away (n)", each with BRING BACK; a put-away meal
 * is offered nowhere until it's back. Synthetic meals only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
const NAMES = ["Shift breakfast", "Turkey wrap", "Greek yogurt cup", "Protein shake"];
let today = "";
let meals: Record<string, SavedMeal> = {};
const clock = (day: number, hour: number, minute: number) => vi.setSystemTime(new Date(2026, 11, day, hour, minute));

const navTab = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });
const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const todays = (screen: Screen) => screen.getByRole("region", { name: /^Today's meals/ });
const saved = (screen: Screen) => screen.getByRole("region", { name: "Your saved meals", exact: true });
const fuelRows = () => [...fuel().querySelectorAll(".fuel-saved-row")].map((el) => el.getAttribute("aria-label")!.replace("Saved meal ", ""));
const sheet = (target: "meal" | "myMeals") => render(<RecordSheets target={target} open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);
const row = async (id: string) => (await db.savedMeals.get(id))!;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  clock(12, 18, 0);
  today = (await startDay()).id;
  await updateNutritionTargets({ calorieTargetKcal: 2400 });
  meals = {};
  for (const [i, name] of NAMES.entries()) {
    meals[name] = await createSavedMeal({ name, calories: 300 + i * 40, proteinG: 20 + i * 3, carbsG: 30, fatG: 10,
      ...(name === "Greek yogurt cup" ? { source: "usda" as const, sourceId: "171304", fiberG: 1, sodiumMg: 60 } : {}) });
  }
  clock(12, 19, 42); await logMeal(today, meals["Turkey wrap"]!.id, 1);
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

describe("GRAYSON-SAVED-MEALS-001 L18c · saved meal edit UNDO", () => {
  it("from FUEL in 3 taps, SAVE CHANGES says Saved. with UNDO; UNDO puts back every field and the source", async () => {
    const yogurt = meals["Greek yogurt cup"]!;
    const screen = await openFuel();
    let taps = 0;
    await saved(screen).getByRole("button", { name: "Open Greek yogurt cup", exact: true }).click(); taps++;
    const dialog = screen.getByRole("dialog", { name: /^SERVINGS/ });
    await dialog.getByRole("button", { name: "EDIT SAVED MEAL" }).click(); taps++;
    const edit = screen.getByRole("dialog", { name: /^EDIT SAVED MEAL/ });
    await edit.getByRole("textbox", { name: /name/i }).fill("Yogurt, big tub");
    await edit.getByRole("spinbutton", { name: /calories/i }).fill("520");
    await edit.getByRole("button", { name: "SAVE CHANGES" }).click(); taps++;
    expect(taps).toBe(3);
    await expect.element(screen.getByRole("button", { name: "UNDO Saved Yogurt, big tub.", exact: true })).toBeVisible();
    expect(await row(yogurt.id)).toMatchObject({ name: "Yogurt, big tub", calories: 520 });
    expect((await row(yogurt.id)).source).toBeUndefined();
    // FUEL under the sheet shows the edit at once.
    await expect.poll(fuelRows).toContain("Yogurt, big tub");

    await screen.getByRole("button", { name: "UNDO Saved Yogurt, big tub.", exact: true }).click();
    await expect.element(screen.getByText("Greek yogurt cup is back as it was.", { exact: true })).toBeVisible();
    expect(await row(yogurt.id)).toEqual(yogurt);
    await expect.poll(fuelRows).toContain("Greek yogurt cup");
  });

  it("UNDO goes away after the fix-undo window", async () => {
    const screen = await sheet("myMeals");
    await screen.getByRole("button", { name: "Servings for Turkey wrap", exact: true }).click();
    await screen.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    await screen.getByRole("spinbutton", { name: /calories/i }).fill("401");
    await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
    await expect.element(screen.getByRole("button", { name: "UNDO Saved Turkey wrap.", exact: true })).toBeVisible();
    await expect.poll(() => document.querySelectorAll("[data-saved-meal-undo]").length, { timeout: 10_000 }).toBe(0);
    expect((await row(meals["Turkey wrap"]!.id)).calories).toBe(401);
  });

  it("a change made since the edit is never undone", async () => {
    const screen = await sheet("myMeals");
    await screen.getByRole("button", { name: "Servings for Turkey wrap", exact: true }).click();
    await screen.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    await screen.getByRole("spinbutton", { name: /calories/i }).fill("401");
    await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
    // UNDO shows once the save has landed. Changing the row before then let the save overwrite 777 with 401, so UNDO
    // found nothing changed and put the meal back (CI on the Delta debrief PR, Dec 25). Change it after the save, as a second
    // edit would.
    await expect.element(screen.getByRole("button", { name: "UNDO Saved Turkey wrap.", exact: true })).toBeVisible();
    await db.savedMeals.update(meals["Turkey wrap"]!.id, { calories: 777 });
    await screen.getByRole("button", { name: "UNDO Saved Turkey wrap.", exact: true }).click();
    await expect.element(screen.getByText("It changed again since, so nothing was undone.", { exact: true })).toBeVisible();
    expect((await row(meals["Turkey wrap"]!.id)).calories).toBe(777);
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18c · Put away and BRING BACK", () => {
  it("Put away from FUEL's sheet takes the meal off FUEL at once; UNDO brings it back; past logs stay", async () => {
    const wrap = meals["Turkey wrap"]!;
    const screen = await openFuel();
    await expect.poll(fuelRows).toContain("Turkey wrap");
    await saved(screen).getByRole("button", { name: "Open Turkey wrap", exact: true }).click();
    await screen.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    expect(document.body.textContent).not.toMatch(/ARCHIVE MEAL/);
    // P-FUEL FP-M12: a tap alone puts nothing away; it's a hold.
    await screen.getByRole("button", { name: "PUT AWAY", exact: true }).click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/put-away-hold-hint-360.png`, element: document.querySelector<HTMLElement>("dialog[open]")! });
    expect((await row(wrap.id)).archivedAt).toBeUndefined();
    await holdToConfirm(screen.getByRole("button", { name: "PUT AWAY", exact: true }));
    const undo = screen.getByRole("button", { name: "UNDO Turkey wrap put away. Past logs stay.", exact: true });
    await expect.element(undo).toBeVisible();
    expect((await row(wrap.id)).archivedAt).toBeDefined();
    await expect.poll(fuelRows).not.toContain("Turkey wrap");
    // Tonight's log is still there.
    expect((await getMealEntries(today)).map((entry) => entry.name)).toEqual(["Turkey wrap"]);
    await undo.click();
    await expect.element(screen.getByText("Turkey wrap is back.", { exact: true })).toBeVisible();
    expect(await row(wrap.id)).toEqual(wrap);
    await expect.poll(fuelRows).toContain("Turkey wrap");
  });

  it("MY MEALS ends with Put away (n); BRING BACK returns a meal, with UNDO; a put-away meal is offered nowhere", async () => {
    await archiveSavedMeal(meals["Protein shake"]!.id);
    clock(12, 19, 49);
    await archiveSavedMeal(meals["Shift breakfast"]!.id);
    let screen = await sheet("meal");
    await expect.element(screen.getByRole("heading", { name: "LIKELY NOW" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Log Protein shake" }).elements()).toHaveLength(0);
    expect(screen.getByRole("button", { name: /Put away \(/ }).elements()).toHaveLength(0); // MY MEALS only
    await screen.getByRole("searchbox", { name: "Search your meals and foods" }).fill("shake");
    await expect.element(screen.getByText("No matching meals.")).toBeVisible();
    expect(await getLikelySavedMeals(new Date(), 10)).not.toContainEqual(expect.objectContaining({ name: "Protein shake" }));
    await cleanup();

    screen = await sheet("myMeals");
    const listEnd = screen.getByRole("button", { name: "Put away (2)", exact: true });
    await expect.element(listEnd).toBeVisible();
    expect(listEnd.element().getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("button", { name: "Log Protein shake" }).elements()).toHaveLength(0);
    await listEnd.click();
    const away = screen.getByRole("list", { name: "Put away meals" });
    expect([...away.element().querySelectorAll("strong")].map((el) => el.textContent)).toEqual(["Shift breakfast", "Protein shake"]);
    await axeClean(document.body);
    if (SHOTS) { away.element().scrollIntoView({ block: "end" }); await settleVisuals(); await page.screenshot({ path: `${SHOTS}/l18c-my-meals-put-away-360.png` }); }

    await away.getByRole("button", { name: "Bring back Protein shake", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "UNDO Protein shake is back.", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Log Protein shake", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Put away (1)", exact: true })).toBeVisible();
    expect((await row(meals["Protein shake"]!.id))).toEqual(meals["Protein shake"]);
    await screen.getByRole("button", { name: "UNDO Protein shake is back.", exact: true }).click();
    await expect.element(screen.getByText("Protein shake put away again.", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Put away (2)", exact: true })).toBeVisible();
    expect((await row(meals["Protein shake"]!.id)).archivedAt).toBeDefined();
  });

  it("BODY's saved meal list says PUT AWAY and SAVE MEAL, each with UNDO", async () => {
    const shake = meals["Protein shake"]!;
    const screen = await render(<BodyScreen />);
    await screen.getByRole("button", { name: "OPEN MEALS" }).click();
    const card = screen.getByRole("group", { name: "Saved meal Protein shake", exact: true });
    await card.getByRole("button", { name: "EDIT", exact: true }).click();
    await card.getByRole("spinbutton", { name: "Edit meal calories" }).fill("610");
    await card.getByRole("button", { name: "SAVE MEAL" }).click();
    await expect.element(screen.getByRole("button", { name: "UNDO Saved Protein shake.", exact: true })).toBeVisible();
    expect((await row(shake.id)).calories).toBe(610);
    await screen.getByRole("button", { name: "UNDO Saved Protein shake.", exact: true }).click();
    await expect.element(screen.getByText("Protein shake is back as it was.", { exact: true })).toBeVisible();
    expect(await row(shake.id)).toEqual(shake);

    await holdToConfirm(screen.getByRole("group", { name: "Saved meal Protein shake", exact: true }).getByRole("button", { name: "PUT AWAY", exact: true }));
    await expect.poll(() => screen.getByRole("group", { name: "Saved meal Protein shake", exact: true }).elements().length).toBe(0);
    await screen.getByRole("button", { name: "UNDO Protein shake put away. Past logs stay.", exact: true }).click();
    await expect.element(screen.getByRole("group", { name: "Saved meal Protein shake", exact: true })).toBeVisible();
    expect(await row(shake.id)).toEqual(shake);
  });

  it("#895 review note 4: a meal another screen already put away says so at once, even while an earlier UNDO is up", async () => {
    const screen = await render(<BodyScreen />);
    await screen.getByRole("button", { name: "OPEN MEALS" }).click();
    const card = (name: string) => screen.getByRole("group", { name: `Saved meal ${name}`, exact: true });
    await holdToConfirm(card("Protein shake").getByRole("button", { name: "PUT AWAY", exact: true }));
    await expect.element(screen.getByRole("button", { name: "UNDO Protein shake put away. Past logs stay.", exact: true })).toBeVisible();
    // R10: the UNDO shows before MEALS re-reads its list (handleArchiveSavedMeal awaits refresh() after it). If another
    // screen puts the wrap away before that re-read, the re-read drops the wrap's card and there is nothing to tap
    // (master, 2026-12-26). Wait for the re-read (the shake's card leaves) and for MEALS to be free again.
    await expect.poll(() => card("Protein shake").elements().length).toBe(0);
    await expect.element(card("Turkey wrap").getByRole("button", { name: "PUT AWAY", exact: true })).toBeEnabled();
    await archiveSavedMeal(meals["Turkey wrap"]!.id);
    await holdToConfirm(card("Turkey wrap").getByRole("button", { name: "PUT AWAY", exact: true }));
    // Well inside the first UNDO's 8 s: the note mustn't wait for that window to run out.
    await expect.element(screen.getByText("Turkey wrap was already put away.", { exact: true }), { timeout: 2000 }).toBeVisible();
    expect(screen.getByRole("button", { name: "UNDO Protein shake put away. Past logs stay.", exact: true }).elements()).toHaveLength(0);
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18c · the L18b re-review's note 4, through FUEL itself", () => {
  it("FUEL holds the saved rows' order after a Log there, and a fix on Today's meals lets go of it", async () => {
    const screen = await openFuel();
    await expect.poll(() => fuelRows().length).toBe(4);
    const before = fuelRows();
    const pick = before.at(-1)!;
    await saved(screen).getByRole("group", { name: `Saved meal ${pick}`, exact: true }).getByRole("button", { name: "Log", exact: true }).click();
    await expect.element(todays(screen).getByRole("heading", { name: "Today's meals · 2", exact: true })).toBeVisible();
    const latest = (await getLikelySavedMeals(new Date(), 5)).map((meal) => meal.name);
    expect(latest).not.toEqual(before); // the Log changed LIKELY NOW, so the hold is doing something
    expect(fuelRows()).toEqual(before);

    await todays(screen).getByRole("button", { name: "Fix Turkey wrap", exact: true }).click();
    const fix = screen.getByRole("dialog", { name: /^TURKEY WRAP/ });
    await fix.getByRole("button", { name: "EDIT AMOUNT" }).click();
    await fix.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("410");
    await fix.getByRole("button", { name: "SAVE AMOUNT" }).click();
    await expect.poll(async () => (await getMealEntries(today)).find((m) => m.name === "Turkey wrap")?.effectiveCalories).toBe(410);
    await expect.poll(fuelRows).toEqual((await getLikelySavedMeals(new Date(), 5)).map((meal) => meal.name));
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18c · the L18b re-review's note 1: a check overtaken by a change does nothing", () => {
  it("a dismiss while the check reads stops both the ask and the log", async () => {
    let ask: ReturnType<typeof useRepeatAsk> | null = null;
    function Harness() { ask = useRepeatAsk(); return <p>{ask.pending ? "asking" : "quiet"}</p>; }
    const screen = await render(<Harness />);
    const runs: string[] = [];
    // A meal logged 6 minutes ago would ask; one never logged would log. Inputs change while each check reads.
    const asking = ask!.guard("row:wrap", today, meals["Turkey wrap"]!.id, () => { runs.push("wrap"); });
    ask!.dismiss();
    await asking;
    const logging = ask!.guard("row:shake", today, meals["Protein shake"]!.id, () => { runs.push("shake"); });
    ask!.dismiss();
    await logging;
    await expect.element(screen.getByText("quiet")).toBeVisible();
    expect(runs).toEqual([]);
    // Left alone, the same checks ask and log as before.
    await ask!.guard("row:shake", today, meals["Protein shake"]!.id, () => { runs.push("shake"); });
    expect(runs).toEqual(["shake"]);
    await ask!.guard("row:wrap", today, meals["Turkey wrap"]!.id, () => { runs.push("wrap"); });
    await expect.element(screen.getByText("asking")).toBeVisible();
  });
});

describe("GRAYSON-SAVED-MEALS-001 L18c · the review's note: App's re-render never closes the ask", () => {
  it("an open \"Log it again?\" stays when App passes a new open function (its once-a-minute tick)", async () => {
    const props = { target: "meal" as const, close: () => {}, onSaved: () => {}, onBusy: () => {}, onHistory: () => {}, onWorkout: () => {}, onNotes: () => {} };
    const screen = await render(<RecordSheets {...props} open={() => {}} />);
    await screen.getByRole("button", { name: "Log Turkey wrap", exact: true }).click();
    const asked = screen.getByRole("group", { name: "Turkey wrap logged already", exact: true });
    await expect.element(asked).toBeVisible();
    await screen.rerender(<RecordSheets {...props} open={() => {}} />);
    await expect.element(asked).toBeVisible();
    await asked.getByRole("button", { name: "LOG AGAIN" }).click();
    await expect.poll(async () => (await getMealEntries(today)).filter((entry) => entry.name === "Turkey wrap").length).toBe(2);
  });
});
