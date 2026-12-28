/// <reference types="@vitest/browser-playwright" />
import { openTrainRow } from "./helpers/trainLayout";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { advanceRunningPlan, endRunningSession, setRunningPosition, setRunningWeekSettings, startRunningPhaseTwo, startRunningSession } from "../../src/application/runningCommands";
import { getActiveRunningSession } from "../../src/application/runningQueries";
import { getActiveWorkoutSession } from "../../src/application/trainQueries";
import { setTrainingWeekDay } from "../../src/application/trainingWeek";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { startWeekPlan } from "../../src/application/weekPlan";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";

/**
 * TDP-2: the brief's phone check in a real browser. Now is Wednesday 2 Dec 2026, Week A (works Mon, Tue; Week B Wed,
 * Thu); week 9 is done and phase two started. VITE_WALKTHROUGH_SHOTS=<dir> saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const settle = (ms = 120) => new Promise<void>((r) => setTimeout(r, ms));
async function check(label: string, selector: string) {
  const root = document.querySelector(selector)!;
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
  for (const width of [320, 412, 360]) {
    await page.viewport(width, SHOTS ? 2000 : 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/360-${label}.png`, element: root as HTMLElement });
  await page.viewport(360, 900);
}
const rest = () => Object.fromEntries(["0", "1", "2", "3", "4", "5", "6"].map((d) => [d, "REST"]));
const lifts = () => startWeekPlan({ mode: "WEEK_PLAN", weeks: [{ ...rest(), "4": "A", "6": "C" }, { ...rest(), "5": "B", "0": "C" }] }, null);

beforeEach(async () => {
  await page.viewport(360, 900);
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 17, 0));
  await updateSchedulePattern({ anchorMonday: "2026-11-30", weeks: [{ workdays: [1, 2] }, { workdays: [3, 4] }], shiftStartHour: 18, shiftEndHour: 6, postWorkTailHours: 6 });
  const day = await startDay(new Date(2026, 11, 1, 16, 30).toISOString());
  await setRunningPosition({ week: 9, run: 3 });
  const s = await startRunningSession(day.id);
  vi.setSystemTime(Date.now() + s.segments.reduce((t, x) => t + x.seconds, 0) * 1000 + 1000);
  await advanceRunningPlan((await endRunningSession(s.id, "FINISHED")).id);
  await startRunningPhaseTwo();
  vi.setSystemTime(new Date(2026, 11, 2, 20, 0));
  await startDay(new Date(2026, 11, 2, 16, 30).toISOString());
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("TDP-2 one training week", () => {
  it("shows his runs on the week first, USE THIS WEEK, then moves one and undoes it", async () => {
    await lifts();
    await setRunningWeekSettings({ runsPerWeek: 3, showOptional: true, weekStartsOn: 1 });
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "This week");
    await expect.element(screen.getByRole("group", { name: "Your runs on this week" })).toBeVisible();
    // Until he looks, his lifts can be changed as before.
    await expect.element(screen.getByRole("button", { name: /^Sunday Dec 6: Rest\. Change$/ })).toBeEnabled();
    await screen.getByRole("button", { name: "SEE THEM ON IT" }).click();
    await expect.element(screen.getByRole("button", { name: /^Sunday Dec 6: Run\. Week 10, run \d/ })).toBeDisabled();
    await check("first-look", "[data-week-plan]");
    await screen.getByRole("button", { name: "NOT NOW" }).click();
    await expect.element(screen.getByRole("button", { name: /^Sunday Dec 6: Rest/ })).toBeEnabled();
    await screen.getByRole("button", { name: "SEE THEM ON IT" }).click();
    await screen.getByRole("button", { name: "USE THIS WEEK" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Your week is saved.");
    await expect.element(screen.getByRole("group", { name: "Your runs on this week" })).not.toBeInTheDocument();
    await check("week-a-two-runs", "[data-week-plan]");

    // Three taps: the day, MOVE TO, the other day.
    await screen.getByRole("button", { name: /^Sunday Dec 6: Run/ }).click();
    await screen.getByRole("button", { name: "MOVE TO…" }).click();
    await screen.getByRole("button", { name: /^Sat Dec 5/ }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Run moved to Saturday. Sunday is Rest.");
    await expect.element(screen.getByRole("button", { name: /^Saturday Dec 5: Workout C \+ run, just this day/ })).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByRole("button", { name: /^Sunday Dec 6: Run/ })).toBeVisible();
  });

  it("the very first week lays his setup and his runs together, with the runs his to leave out", async () => {
    await saveTrainingProgramme({ mode: "WEEKDAYS", slots: { "4": "A", "6": "C" } }, null);
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "This week");
    await expect.element(screen.getByRole("checkbox", { name: /Include my runs/ })).toBeChecked();
    await expect.poll(() => screen.getByRole("button", { name: /: Run\. Week 10/ }).elements().length).toBeGreaterThan(0);
    await check("first-week", "[data-week-plan]");
    await screen.getByRole("checkbox", { name: /Include my runs/ }).click();
    await expect.poll(() => screen.getByRole("button", { name: /: Run/ }).elements().length).toBe(0);
    await screen.getByRole("checkbox", { name: /Include my runs/ }).click();
    await screen.getByRole("button", { name: "USE THIS WEEK" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Your week is saved.");
    await expect.element(screen.getByRole("group", { name: "Your runs on this week" })).not.toBeInTheDocument();
  });

  it("legs next to intervals is one line: MOVE THE RUN opens its days, KEEP IT puts it away", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "RUN" }, "DAY");
    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "RUN" }, "EVERY_WEEK");
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "This week");
    await expect.element(screen.getByText("Thursday Dec 3 and Friday Dec 4: Legs and intervals back to back. Keep it, or move the run?")).toBeVisible();
    await check("back-to-back", "[data-week-plan]");
    await screen.getByRole("button", { name: "MOVE THE RUN" }).click();
    await expect.element(screen.getByText("Move the run to…")).toBeVisible();
    await check("move-run", "[data-week-day]");
    await screen.getByRole("button", { name: "BACK" }).click();
    await screen.getByRole("button", { name: "KEEP IT" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Kept.");
    await expect.element(screen.getByText(/Legs and intervals back to back/)).not.toBeInTheDocument();
    await screen.getByRole("button", { name: /^Friday Dec 4: Run/ }).click();
    await check("day", "[data-week-day]");
  });

  it("START opens today's run on a day with no lift; a routine he taps takes START back", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "RUN" }, "DAY");
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("heading", { name: "Run", exact: true })).toBeVisible();
    await expect.element(screen.getByText("Week 10, run 1 · easy · about 40 min")).toBeVisible();
    if (SHOTS) { await settle(300); await page.screenshot({ path: `${SHOTS}/360-start-run.png` }); }
    await screen.getByRole("button", { name: "Workout B", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "Workout B" })).toBeVisible();
    await cleanup();
    const again = await render(<TrainScreen />);
    await again.getByRole("button", { name: "START RUN", exact: true }).click();
    await expect.poll(async () => (await getActiveRunningSession())?.week).toBe(10);
    expect(await getActiveWorkoutSession()).toBeUndefined();
  });

  it("the card names the run START opens after his place in the plan changes", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "RUN" }, "DAY");
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByText("Week 10, run 1 · easy · about 40 min")).toBeVisible();
    await openTrainRow(screen, "Running plan");
    // Any change in the plan: his place moves while the plan is open.
    await setRunningPosition({ week: 11, run: 1 });
    await screen.getByRole("button", { name: "BACK", exact: true }).click();
    await expect.element(screen.getByText(/^Week 11, run 1 · /)).toBeVisible();
    await screen.getByRole("button", { name: "START RUN", exact: true }).click();
    await expect.poll(async () => (await getActiveRunningSession())?.week).toBe(11);
  });

  it("with a lift and a run today, START opens the lift and names the run after it", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-02", { value: "B", also: "RUN" }, "DAY");
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByText("Then your run: Week 10, run 1 · easy · about 40 min.")).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Workout B" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });
});
