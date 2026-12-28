import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { RecordSheets } from "../../src/ui/components/RecordSheets";
import { startDay } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";

/**
 * Dec 26 regression sweep: a saved meal's servings chips (0.5, 1, 1.5, 2 servings) were cut off four to a row at
 * 360 px. Each label now shows whole at 320, 360 and 412 px, and the water amounts keep their row of four.
 * Synthetic meal only.
 */
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 12, 17)); await startDay(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });

const sheet = (target: "meal" | "water") => render(<RecordSheets target={target} open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);
const clipped = (el: Element) => el.scrollWidth > el.clientWidth + 1;

it("each servings chip shows its whole label at 320, 360 and 412 px", async () => {
  await createSavedMeal({ name: "Synthetic bowl", calories: 600, proteinG: 40, carbsG: 60, fatG: 15 });
  await page.viewport(360, 800);
  const screen = await sheet("meal");
  await screen.getByRole("button", { name: "Servings for Synthetic bowl" }).click();
  const chip = screen.getByRole("button", { name: "1.5 servings", exact: true });
  await expect.element(chip).toBeVisible();
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await new Promise((r) => setTimeout(r, 50));
    const chips = [...document.querySelectorAll(".cc-amounts > .chip")];
    expect(chips.map((c) => c.textContent)).toEqual(["0.5 servings", "1 serving", "1.5 servings", "2 servings"]);
    expect(chips.filter(clipped).map((c) => c.textContent)).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
});

it("the water amounts stay four across", async () => {
  await page.viewport(360, 800);
  await sheet("water");
  await expect.poll(() => document.querySelectorAll(".cc-amounts > button").length).toBe(4);
  const tops = new Set([...document.querySelectorAll(".cc-amounts > button")].map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(tops.size).toBe(1);
});
