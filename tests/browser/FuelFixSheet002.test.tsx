/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { LogEntrySheet } from "../../src/ui/components/LogEntrySheet";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logManualMeal, logMeal } from "../../src/application/nutritionCommands";
import { getPutAwaySavedMeals, getSavedMeals } from "../../src/application/nutritionQueries";
import { correctLogEntry, getDayLogEntry } from "../../src/application/logEntries";

/**
 * GRAYSON-POLISH-001 P-FUEL slice 4, FP-M10: SAVE FOR NEXT TIME in a logged one-off meal's fix sheet (quick add,
 * search, voice), saving the meal as it stands now (after any fix), with UNDO, which puts it away (L18c's one way to
 * take a saved meal off the list; BRING BACK is in My meals). Not offered for a meal logged from a saved meal, or a
 * one-off whose name is already a saved meal. Synthetic meals only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let dayId = "";
const sheetFor = (rootEventId: string) => render(<LogEntrySheet target={{ beyondDayId: dayId, rootEventId }} onClose={() => {}} onChanged={() => {}} />);
const SAVE = { name: "SAVE FOR NEXT TIME", exact: true } as const;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 14, 19, 0));
  dayId = (await startDay()).id;
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("FP-M10 · SAVE FOR NEXT TIME", () => {
  it("saves a one-off meal as it stands now, in one tap; UNDO puts it away", async () => {
    const { eventId } = await logManualMeal(dayId, { name: "Gas station burrito", calories: 610, proteinG: 24, carbsG: 70, fatG: 25 });
    // A fix first: what he saves is the meal as it stands, not as first typed.
    await correctLogEntry((await getDayLogEntry(dayId, eventId))!, { calories: 580 });
    const screen = await sheetFor(eventId);
    const save = screen.getByRole("button", SAVE);
    await expect.element(save).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect((await axe.run(document.querySelector(".log-entry")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/fix-sheet-save-for-next-time-360.png` });
    await save.click();
    await expect.element(screen.getByText("Saved for next time as Gas station burrito, with these amounts. It's in My meals.")).toBeVisible();
    await expect.element(save).not.toBeInTheDocument();
    const saved = (await getSavedMeals()).find((m) => m.name === "Gas station burrito")!;
    expect([saved.calories, saved.proteinG, saved.carbsG, saved.fatG]).toEqual([580, 24, 70, 25]);
    // The logged meal itself is unchanged.
    expect((await getDayLogEntry(dayId, eventId))?.calories).toBe(580);

    await screen.getByRole("button", { name: "Undo saving it for next time" }).click();
    await expect.element(screen.getByText("Not saved. It's put away; BRING BACK is in My meals.")).toBeVisible();
    expect((await getSavedMeals()).some((m) => m.name === "Gas station burrito")).toBe(false);
    expect((await getPutAwaySavedMeals()).some((m) => m.id === saved.id)).toBe(true);
    await expect.element(screen.getByRole("button", SAVE)).toBeVisible();
    // #910 review note 2: saving again brings that copy back; no second "Gas station burrito".
    await screen.getByRole("button", SAVE).click();
    await expect.element(screen.getByText("Saved for next time as Gas station burrito, with these amounts. It's in My meals.")).toBeVisible();
    expect((await getSavedMeals()).filter((m) => m.name === "Gas station burrito").map((m) => m.id)).toEqual([saved.id]);
    expect((await getPutAwaySavedMeals()).some((m) => m.name === "Gas station burrito")).toBe(false);
  });

  it("#910 review note 1: a looked-up meal keeps its source and record id; once he changed the numbers, they're his own", async () => {
    const usda = { name: "Greek yogurt, plain", calories: 150, proteinG: 20, carbsG: 8, fatG: 4, source: "usda" as const, sourceId: "171304" };
    const { eventId: kept } = await logManualMeal(dayId, usda);
    const { eventId: fixed } = await logManualMeal(dayId, { ...usda, name: "Kodiak cup", source: "off" as const, sourceId: "0705599012345" });
    await correctLogEntry((await getDayLogEntry(dayId, fixed))!, { proteinG: 14 });
    for (const id of [kept, fixed]) {
      const screen = await sheetFor(id);
      await screen.getByRole("button", SAVE).click();
      await expect.element(screen.getByText(/^Saved for next time as/)).toBeVisible();
      await cleanup();
    }
    const meals = await getSavedMeals();
    const yogurt = meals.find((m) => m.name === "Greek yogurt, plain")!, cup = meals.find((m) => m.name === "Kodiak cup")!;
    expect([yogurt.source, yogurt.sourceId]).toEqual(["usda", "171304"]);
    expect([cup.source, cup.sourceId, cup.proteinG]).toEqual([undefined, undefined, 14]);
  });

  it("isn't offered for a meal logged from a saved meal", async () => {
    const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 51, fatG: 13 });
    const { eventId } = await logMeal(dayId, bowl.id, 1);
    const screen = await sheetFor(eventId);
    await expect.element(screen.getByRole("button", { name: "RENAME", exact: true })).toBeVisible();
    expect(document.body.textContent).not.toContain("SAVE FOR NEXT TIME");
  });

  it("isn't offered for a one-off whose name is already a saved meal", async () => {
    await createSavedMeal({ name: "Protein shake", calories: 160, proteinG: 30, carbsG: 4, fatG: 2 });
    const { eventId } = await logManualMeal(dayId, { name: "protein shake", calories: 170, proteinG: 31, carbsG: 5, fatG: 2 });
    const screen = await sheetFor(eventId);
    await expect.element(screen.getByRole("button", { name: "RENAME", exact: true })).toBeVisible();
    await new Promise((r) => setTimeout(r, 100));
    expect(document.body.textContent).not.toContain("SAVE FOR NEXT TIME");
  });
});
