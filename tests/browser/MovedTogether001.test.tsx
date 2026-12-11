import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";
import "../../src/ui/screens/train/routineEditor.css";
import { startDay } from "../../src/application/commands";
import { answerCheck, getDailyChecks, setUpDailyChecks } from "../../src/application/dailyChecks";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { MovedTogetherFold } from "../../src/ui/screens/more/MovedTogether";

/**
 * GRAYSON-DAILY-CHECKS-001 L16i · "Moved together" on Daily checks' 4w and 12w views and in the block review fold.
 * 27 lived days in Oct 2026 with a check answered and protein logged: more protein on the days it was done. 1d and 7d
 * show no lines. 320/360/412 px with axe. Invented data.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const at = (day: number, hour = 17) => new Date(2026, 9, day, hour);
const q = (sel: string) => document.querySelector(sel);

async function seed() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(1));
  await setUpDailyChecks();
  const habit = (await getDailyChecks()).rows.find((r) => r.kind === "HABIT") as { habitId: string; name: string };
  const big = await createSavedMeal({ name: "Big bowl", calories: 900, proteinG: 70, carbsG: 80, fatG: 25 });
  const small = await createSavedMeal({ name: "Small bowl", calories: 500, proteinG: 30, carbsG: 50, fatG: 15 });
  for (let d = 1; d <= 27; d++) {
    vi.setSystemTime(at(d));
    const day = await startDay(at(d).toISOString());
    await logMeal(day.id, (d % 2 === 0 ? big : small).id, 2, at(d, 19).toISOString());
    await answerCheck(habit.habitId, d % 2 === 0 ? "DONE" : "NOT_DONE", day.id);
  }
  vi.setSystemTime(at(27, 18));
  return habit;
}

beforeEach(() => { localStorage.clear(); localStorage.setItem("beyond.orientation.v1", "seen"); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

describe("L16i · moved together", () => {
  for (const width of [320, 360, 412]) it(`${width} px: 4w shows the line with counts under the counts; 1d and 7d don't; axe clean`, async () => {
    await page.viewport(width, 900);
    const habit = await seed();
    const screen = await render(<section className="daily-checks-host"><DailyChecksScreen active /></section>);
    await expect.element(screen.getByRole("button", { name: "4w" })).toBeVisible();
    expect(q("[data-moved-together]")).toBeNull();
    await screen.getByRole("button", { name: "4w" }).click();
    await expect.element(screen.getByRole("heading", { name: "Moved together" })).toBeVisible();
    const section = q("[data-moved-together]")!;
    expect(section.textContent).toContain("A pattern, not proof");
    expect(section.textContent).toMatch(new RegExp(`On \\d+ (work days|days off|days) with ${habit.name}, you ate 80 g more protein than on \\d+ (work days|days off|days) without \\(could be chance\\)\\.`));
    expect(section.textContent).not.toMatch(/streak|score|success|in a row/i);
    // Under the counts.
    const counts = [...document.querySelectorAll(".dc-counts")].at(-1)!;
    expect(counts.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.querySelector(".btn-primary")).toBeNull();
    for (const el of section.querySelectorAll<HTMLElement>("h3, p, li")) expect(parseFloat(getComputedStyle(el).fontSize), el.textContent!).toBeGreaterThanOrEqual(16);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const r = await axe.run(section, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    if (SHOTS && width === 360) await page.screenshot({ path: `${SHOTS}/l16i-moved-together-360.png`, element: section as HTMLElement });
    await screen.getByRole("button", { name: "7d" }).click();
    await expect.poll(() => q("[data-moved-together]")).toBeNull();
  });

  it("the block review fold shows the same line once opened", async () => {
    await seed();
    const screen = await render(<MovedTogetherFold from="2026-10-01" through="2026-10-27" />);
    const fold = document.querySelector<HTMLDetailsElement>("[data-moved-together-fold]")!;
    expect(fold.open).toBe(false);
    await screen.getByText("What moved together this block").click();
    await expect.element(screen.getByText(/you ate 80 g more protein than on/)).toBeVisible();
    const summary = fold.querySelector("summary")!;
    expect(summary.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/l16i-block-fold-360.png`, element: fold });
  });
});
