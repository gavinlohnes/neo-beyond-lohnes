import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { startDay, endDay, logProtein } from "../../src/application/commands";
import { getWeeklyReviewRecords } from "../../src/application/weeklyReviewQueries";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getNutritionTargets } from "../../src/application/nutritionTargetQueries";
import { WeeklyReviewPanel } from "../../src/ui/screens/review/WeeklyReviewPanel";
import { WeeklyFocusSoFar } from "../../src/ui/screens/review/WeeklyFocusSoFar";

/** GRAYSON-WEEKLY-ACTION-001 (build order row 7) on screen: one suggestion, USE THIS, his number, the honest receipt. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); await page.viewport(1280, 800); });

async function seed() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 20)); const d = await startDay(); await logProtein(d.id, 50); await endDay(d.id);
  vi.setSystemTime(new Date(2026, 9, 19, 20)); await startDay();
  await updateNutritionTargets({ ...(await getNutritionTargets()), strengthSessionsTargetPerWeek: 4 } as never);
}

it("one suggestion, never preselected; USE THIS, a changed number, the receipt says it was suggested; the switch hides it", async () => {
  await seed();
  const screen = await render(<><WeeklyFocusSoFar /><WeeklyReviewPanel /></>);
  const root = screen.container as HTMLElement;
  const select = screen.getByRole("combobox", { name: /Your focus for the week starting/ });
  await expect.element(screen.getByText("SUGGESTED FOR YOUR GOAL")).toBeVisible();
  await expect.element(screen.getByText(/^Log weight on 4 days\. Your weight trend needs 8 weigh-ins over 14 days; you logged weight on 0 days\.$/)).toBeVisible();
  await expect.element(select).toHaveValue("NONE");
  await expect.element(select).toHaveTextContent("Train 4 times");

  await userEvent.click(screen.getByRole("button", { name: "USE THIS" }));
  await expect.element(screen.getByRole("group", { name: "YOUR NUMBER" })).toHaveTextContent("Suggested for your goal");
  // The suggested entry takes its plain twin's place: one "Log weight on 4 days" in the list, not two.
  const texts = () => [...(select.element() as HTMLSelectElement).options].map((o) => o.text);
  expect(texts().filter((t) => t.startsWith("Log weight on 4 days"))).toEqual(["Log weight on 4 days · suggested"]);
  await userEvent.click(screen.getByRole("button", { name: "One fewer" }));
  await expect.element(select).toHaveTextContent("Log weight on 3 days · suggested");
  // The number sits level with its −/+ buttons.
  const mid = (el: Element) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  const stepper = root.querySelector(".weekly-focus-number")!;
  expect(Math.abs(mid(stepper.querySelector("output")!) - mid(stepper.querySelector("button")!))).toBeLessThanOrEqual(2);
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 1800); await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("[data-weekly-suggestion] button, .weekly-focus-number button")) {
      const r = b.getBoundingClientRect();
      expect(Math.min(r.width, r.height), `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/weekly-focus-${width}.png`, element: root });
  }
  expect((await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);

  await userEvent.click(screen.getByRole("button", { name: "SAVE WEEKLY REVIEW" }));
  await expect.element(screen.getByText("Weekly review saved on this device. Your focus is your choice, not a recommendation. This one was suggested for your goal.")).toBeVisible();
  expect((await getWeeklyReviewRecords())[0]!.focus).toEqual({ kind: "WEIGHT_DAYS", target: 3, text: "Log weight on 3 days", suggested: true });
  await expect.element(screen.getByText("This week's focus: Log weight on 3 days. 0 so far.")).toBeVisible();
});

it("the switch hides the suggestion and remembers it", async () => {
  await seed();
  const screen = await render(<WeeklyReviewPanel />);
  await userEvent.click(screen.getByRole("checkbox", { name: "Suggest a focus for my goal" }));
  expect(screen.getByText("SUGGESTED FOR YOUR GOAL").query()).toBeNull();
  expect(localStorage.getItem("beyond.weeklySuggest.v1")).toBe(JSON.stringify({ on: false }));
});
