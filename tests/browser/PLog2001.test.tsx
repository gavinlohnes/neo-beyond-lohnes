import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { performDueDayRollover, startDay, updateSchedulePattern } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { getMealEntries } from "../../src/application/nutritionQueries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import { openLogTarget } from "./helpers/logSheet";

/**
 * GRAYSON-POLISH-001 P-LOG-2, +LOG's MEAL sheet: L2 (LOG pinned), L3 (save ticked), L5 (TALK beside search), FP-M7 (the
 * receipt says when and which night), FP-M8 (LOG grey on an earlier day until a time), FP-M9 (one NOW chip, EARLIER
 * behind it) and FP-M13 (decimal pad, select on tap). VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let yesterdayId: string, todayId: string;
const w = window as unknown as { SpeechRecognition?: unknown };
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 27, 16, 35));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  yesterdayId = (await startDay()).id;
  vi.setSystemTime(new Date(2026, 9, 28, 16, 40));
  todayId = (await performDueDayRollover())!.id;
  await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 60, fatG: 10 });
  w.SpeechRecognition = class { start() {} stop() {} abort() {} };
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); delete w.SpeechRecognition; });

async function openMeal(width: number) {
  await page.viewport(width, 800);
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  vi.setSystemTime(new Date(2026, 9, 28, 19, 42));
  await openLogTarget(screen, "MEAL");
  return { screen, sheet: screen.getByRole("dialog", { name: "MEAL", exact: true }) };
}

for (const width of [320, 360, 412]) {
  it(`FP-M9 and L5 at ${width}px: one NOW chip with EARLIER behind it, and TALK in line with search`, async () => {
    const { sheet } = await openMeal(width);
    const when = sheet.getByRole("group", { name: "When" });
    await expect.element(when.getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
    const earlier = when.getByRole("button", { name: "EARLIER", exact: true });
    await expect.element(earlier).toHaveAttribute("aria-expanded", "false");
    expect(when.getByRole("button", { name: "30 MIN AGO", exact: true }).query()).toBeNull();
    expect(when.getByRole("textbox", { name: "Pick a time" }).query()).toBeNull();
    expect(sheet.getByRole("group", { name: "Shift" }).query()).toBeNull();
    // TALK sits on the search box's row, at its right.
    const search = sheet.getByRole("searchbox", { name: "Search your meals and foods" }).element().getBoundingClientRect();
    const talk = sheet.getByRole("button", { name: "TALK to log meals" }).element().getBoundingClientRect();
    expect(Math.abs(talk.bottom - search.bottom)).toBeLessThanOrEqual(2);
    expect(talk.left).toBeGreaterThanOrEqual(search.right);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id)).toEqual([]);
    if (SHOTS && width === 360) await page.screenshot({ path: `${SHOTS}/log/meal-sheet-now-earlier-360.png` });
    // EARLIER opens the rest; a time picked keeps them open; folding again goes back to NOW.
    await earlier.click();
    await expect.element(earlier).toHaveAttribute("aria-expanded", "true");
    await when.getByRole("button", { name: "30 MIN AGO", exact: true }).click();
    await expect.element(when.getByRole("button", { name: "30 MIN AGO", exact: true })).toHaveAttribute("aria-pressed", "true");
    await earlier.click();
    await expect.element(when.getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(when.getByRole("button", { name: "30 MIN AGO", exact: true }).query()).toBeNull();
  });
}

it("FP-M7: the receipt says when and which night, and an EARLIER time lands where it says", async () => {
  const { screen, sheet } = await openMeal(360);
  await sheet.getByRole("button", { name: "EARLIER", exact: true }).click();
  await sheet.getByRole("textbox", { name: "Pick a time" }).fill("1815");
  await sheet.getByRole("button", { name: "Log Chicken rice bowl" }).click();
  await expect.element(screen.getByText("Chicken rice bowl logged 18:15, Wed, Oct 28.", { exact: true })).toBeVisible();
  expect((await getMealEntries(todayId)).map((e) => e.at)).toEqual([new Date(2026, 9, 28, 18, 15).toISOString()]);
});

it("FP-M8: on yesterday a saved meal's LOG stays grey until a time is picked, with the reason above it", async () => {
  const { screen, sheet } = await openMeal(360);
  await sheet.getByRole("group", { name: "Day" }).getByRole("button", { name: "YESTERDAY", exact: true }).click();
  // An earlier day has no NOW, so its times show at once.
  expect(sheet.getByRole("button", { name: "EARLIER", exact: true }).query()).toBeNull();
  const log = sheet.getByRole("button", { name: "Log Chicken rice bowl" });
  await expect.element(log).toBeDisabled();
  await expect.element(sheet.getByText("Pick when on yesterday first, above.", { exact: true })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log/meal-yesterday-needs-time-360.png` });
  await sheet.getByRole("group", { name: "Shift" }).getByRole("button", { name: "Shift end, 06:00", exact: true }).click();
  await expect.element(log).toBeEnabled();
  expect(sheet.getByText("Pick when on yesterday first, above.").query()).toBeNull();
  await log.click();
  await expect.element(screen.getByText("Chicken rice bowl logged 06:00, Tue, Oct 27.", { exact: true })).toBeVisible();
  expect((await getMealEntries(yesterdayId)).map((e) => e.at)).toEqual([new Date(2026, 9, 28, 6).toISOString()]);
  expect(await getMealEntries(todayId)).toEqual([]);
});

it("L2, L3 and FP-M13: NEW MEAL saves for next time by default, its boxes open the decimal pad, and LOG stays pinned", async () => {
  const { screen, sheet } = await openMeal(360);
  await page.viewport(360, 520);
  await sheet.getByRole("button", { name: "NEW MEAL", exact: true }).click();
  const form = screen.getByRole("dialog", { name: "NEW MEAL", exact: true });
  await expect.element(form.getByRole("checkbox", { name: "Save for next time" })).toBeChecked();
  const calories = form.getByRole("spinbutton", { name: "New meal Calories", exact: true });
  await expect.element(calories).toHaveAttribute("inputmode", "decimal");
  await form.getByRole("textbox", { name: "New meal name" }).fill("Pad thai");
  await calories.fill("620");
  (calories.element() as HTMLInputElement).blur();
  // Selected on tap: typing replaces 620 instead of adding to it.
  await calories.click();
  await userEvent.keyboard("640");
  expect((calories.element() as HTMLInputElement).value).toBe("640");
  await form.getByRole("spinbutton", { name: "New meal Protein (g)", exact: true }).fill("24");
  const log = form.getByRole("button", { name: "LOG", exact: true });
  expect(getComputedStyle(log.element()).position).toBe("sticky");
  // With the sheet scrolled to its top, LOG is still on screen at the sheet's bottom.
  const dialog = form.element() as HTMLElement;
  dialog.scrollTop = 0;
  const r = log.element().getBoundingClientRect();
  expect(r.bottom).toBeLessThanOrEqual(dialog.getBoundingClientRect().bottom + 1);
  expect(r.top).toBeGreaterThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log/new-meal-log-pinned-360.png` });
  await log.click();
  await expect.element(screen.getByText("Pad thai logged 19:42, Wed, Oct 28.", { exact: true })).toBeVisible();
  expect((await db.savedMeals.toArray()).map((m) => m.name).sort()).toEqual(["Chicken rice bowl", "Pad thai"]);
});
