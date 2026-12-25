/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { LogEntrySheet } from "../../src/ui/components/LogEntrySheet";
import { startDay } from "../../src/application/commands";
import { createSavedMeal, logManualMeal, logMeal } from "../../src/application/nutritionCommands";
import { getDayLogEntry } from "../../src/application/logEntries";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-POLISH-001 P-FUEL slice 1, the fix sheet. FP-M1 (his pick): one tap for ½ ("Ate half"), 1, 1½ and 2
 * ("Double") servings, scaling all four numbers from the meal as first logged, with UNDO. FP-T8: today's SAVE TIME gets
 * UNDO like every other fix. FP-M4: amount boxes select on tap and open the decimal pad; SAVE AMOUNT is the main button.
 * Synthetic meals only. VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
let dayId = ""; let rootEventId = "";
const sheetOf = () => render(<LogEntrySheet target={{ beyondDayId: dayId, rootEventId }} onClose={() => {}} onChanged={() => {}} />);
const amounts = async () => { const e = (await getDayLogEntry(dayId, rootEventId))!; return [e.calories, e.proteinG, e.carbsG, e.fatG]; };
const servings = (screen: Screen) => screen.getByRole("group", { name: "Servings, as first logged" });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 14, 19, 0));
  dayId = (await startDay()).id;
  const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 51, fatG: 13 });
  vi.setSystemTime(new Date(2026, 11, 14, 19, 30));
  rootEventId = (await logMeal(dayId, bowl.id, 1)).eventId;
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("FP-M1 · one-tap servings", () => {
  it("Ate half halves all four numbers in one tap; UNDO puts them back", async () => {
    const screen = await sheetOf();
    await expect.element(servings(screen).getByRole("button", { name: "1 serving" })).toHaveAttribute("aria-pressed", "true");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/fix-sheet-servings-before-360.png` });
    await servings(screen).getByRole("button", { name: "Ate half, ½ serving" }).click();
    await expect.poll(amounts).toEqual([260, 22.5, 25.5, 6.5]);
    await expect.element(screen.getByText("Ate half: 260 kcal, 22.5 g protein. The original stays in HISTORY.")).toBeVisible();
    await expect.element(servings(screen).getByRole("button", { name: "Ate half, ½ serving" })).toHaveAttribute("aria-pressed", "true");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/fix-sheet-servings-after-360.png` });
    await screen.getByRole("button", { name: "Undo the amount fix" }).click();
    await expect.poll(amounts).toEqual([520, 45, 51, 13]);
  });

  it("#896 review: a caption says 1 is the meal as first logged; a meal logged with all-zero numbers shows no servings row", async () => {
    const screen = await sheetOf();
    await expect.element(screen.getByText("Servings · 1 is the meal as first logged", { exact: true })).toBeVisible();
    await cleanup();
    rootEventId = (await logManualMeal(dayId, { name: "Black coffee", calories: 0, proteinG: 0, carbsG: 0, fatG: 0 })).eventId;
    const coffee = await sheetOf();
    await expect.element(coffee.getByRole("button", { name: "EDIT AMOUNT" })).toBeVisible();
    expect(coffee.getByRole("group", { name: "Servings, as first logged" }).elements()).toHaveLength(0);
    expect(document.body.textContent).not.toContain("Servings · 1 is");
  });

  it("scales from the meal as first logged: Ate half, then Double, is 2×, not 1×", async () => {
    const screen = await sheetOf();
    await servings(screen).getByRole("button", { name: "Ate half, ½ serving" }).click();
    await expect.poll(amounts).toEqual([260, 22.5, 25.5, 6.5]);
    await servings(screen).getByRole("button", { name: "Double, 2 servings" }).click();
    await expect.poll(amounts).toEqual([1040, 90, 102, 26]);
    await servings(screen).getByRole("button", { name: "1½ servings" }).click();
    await expect.poll(amounts).toEqual([780, 67.5, 76.5, 19.5]);
    await servings(screen).getByRole("button", { name: "1 serving" }).click();
    await expect.poll(amounts).toEqual([520, 45, 51, 13]);
  });

  it("tapping the size it already is saves nothing", async () => {
    const screen = await sheetOf();
    const head = (await getDayLogEntry(dayId, rootEventId))!.headEventId;
    await servings(screen).getByRole("button", { name: "1 serving" }).click();
    await new Promise((r) => setTimeout(r, 100));
    expect((await getDayLogEntry(dayId, rootEventId))!.headEventId).toBe(head);
  });

  it("a meal first logged at 1½ servings of an odd-calorie meal shows 1 as pressed, and tapping it saves nothing", async () => {
    const soup = await createSavedMeal({ name: "Lentil soup", calories: 347, proteinG: 21, carbsG: 49, fatG: 7 });
    rootEventId = (await logMeal(dayId, soup.id, 1.5)).eventId;
    const [calories] = await amounts();
    expect(calories).toBe(520.5);
    const screen = await sheetOf();
    await expect.element(servings(screen).getByRole("button", { name: "1 serving" })).toHaveAttribute("aria-pressed", "true");
    const head = (await getDayLogEntry(dayId, rootEventId))!.headEventId;
    await servings(screen).getByRole("button", { name: "1 serving" }).click();
    await new Promise((r) => setTimeout(r, 100));
    expect((await getDayLogEntry(dayId, rootEventId))!.headEventId).toBe(head);
    await servings(screen).getByRole("button", { name: "Double, 2 servings" }).click();
    await expect.poll(amounts).toEqual([1041, 63, 147, 21]);
  });

  it("from FUEL it's 2 taps: the meal, then Ate half; one line at 320 to 412 px; axe clean", async () => {
    const screen = await render(<App />);
    await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "FUEL", exact: true }).click();
    let taps = 0;
    await screen.getByRole("region", { name: /^Today's meals/ }).getByRole("button", { name: "Fix Chicken rice bowl", exact: true }).click(); taps++;
    await servings(screen).getByRole("button", { name: "Ate half, ½ serving" }).click(); taps++;
    await expect.poll(amounts).toEqual([260, 22.5, 25.5, 6.5]);
    expect(taps).toBe(2);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      const buttons = [...servings(screen).element().querySelectorAll("button")];
      expect(new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size).toBe(1);
      for (const b of buttons) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await page.viewport(360, 800);
    await settleVisuals();
    expect((await axe.run(screen.getByRole("dialog").element())).violations).toEqual([]);
  });
});

describe("FP-T8 · SAVE TIME has UNDO today", () => {
  it("moves the time, shows UNDO, and UNDO puts the first time back", async () => {
    const screen = await sheetOf();
    const first = (await getDayLogEntry(dayId, rootEventId))!.at;
    await screen.getByRole("button", { name: /^Change the time of Chicken rice bowl/ }).click();
    await screen.getByLabelText("New time for Chicken rice bowl").fill("19:10");
    await screen.getByRole("button", { name: "SAVE TIME", exact: true }).click();
    await expect.poll(async () => (await getDayLogEntry(dayId, rootEventId))!.at).toBe(new Date(2026, 11, 14, 19, 10).toISOString());
    await screen.getByRole("button", { name: "Undo the time change" }).click();
    await expect.poll(async () => Date.parse((await getDayLogEntry(dayId, rootEventId))!.at)).toBe(Date.parse(first));
    await expect.element(screen.getByText("Back to the time before the fix.")).toBeVisible();
  });
});

describe("FP-M4 · amount boxes", () => {
  it("select their number on tap, open the decimal pad, and SAVE AMOUNT is the main button", async () => {
    const screen = await sheetOf();
    await screen.getByRole("button", { name: "EDIT AMOUNT", exact: true }).click();
    const calories = screen.getByRole("spinbutton", { name: /^Calories/ });
    await calories.click();
    const input = calories.element() as HTMLInputElement;
    expect(input.inputMode).toBe("decimal");
    // Selected on tap: typing replaces 520 instead of adding to it.
    await userEvent.keyboard("480");
    expect(input.value).toBe("480");
    expect(screen.getByRole("button", { name: "SAVE AMOUNT", exact: true }).element().classList.contains("btn-primary")).toBe(true);
    await screen.getByRole("button", { name: "SAVE AMOUNT", exact: true }).click();
    await expect.poll(amounts).toEqual([480, 45, 51, 13]);
  });
});
