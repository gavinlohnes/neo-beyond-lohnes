import { openTrainRow } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { advanceRunningPlan, endRunningSession, setRunningPosition, startRunningPhaseTwo, startRunningSession } from "../../src/application/runningCommands";
import { getStandardResults, writeStandardTarget } from "../../src/application/standardTestQueries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";

/** TDP-1: START PHASE TWO, a fast part with his pace, and the 1.5-mile check. VITE_WALKTHROUGH_SHOTS=<dir> saves shots. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let clock = 0;
const advance = (seconds: number) => { clock += seconds * 1000; vi.setSystemTime(clock); };
async function check(name: string, selector: string) {
  for (const width of [320, 412, 360]) {
    await page.viewport(width, 900);
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
    expect(document.documentElement.scrollWidth, `${name} at ${width} px`).toBeLessThanOrEqual(width);
  }
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  const el = document.querySelector(selector) as HTMLElement;
  const r = await axe.run(el, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), name).toEqual([]);
  if (!SHOTS) return;
  // The plan is taller than a phone: a taller window keeps the picture whole.
  await page.viewport(360, Math.max(900, el.scrollHeight + 200));
  await page.screenshot({ path: `${SHOTS}/${name}-360.png`, element: el });
  await page.viewport(360, 900);
}
const kind = () => document.querySelector(".running-live__kind")?.textContent;

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  clock = new Date(2026, 10, 16, 18).getTime();
  vi.setSystemTime(clock);
  localStorage.clear();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("TDP-1 phase two on TRAIN", () => {
  it("week 9's last run ends on START PHASE TWO, with UNDO, and the plan shows it", async () => {
    const day = await startDay();
    await setRunningPosition({ week: 9, run: 3 });
    await startRunningSession(day.id);
    advance(2405);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "FINISH THE FOUNDATION" }).click();
    await expect.element(screen.getByRole("button", { name: "START PHASE TWO" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "STAY ON THE FOUNDATION" })).toBeVisible();
    await check("end-card", "[data-running-finish]");
    await screen.getByRole("button", { name: "START PHASE TWO" }).click();
    await expect.element(screen.getByRole("heading", { name: "Next: Week 10, run 1." })).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();
    await screen.getByRole("button", { name: "STAY ON THE FOUNDATION" }).click();

    // Staying keeps the offer in the plan, with UNDO there too.
    await openTrainRow(screen, "Running plan");
    await screen.getByRole("button", { name: "START PHASE TWO" }).click();
    await expect.element(screen.getByText(/Phase two added\. Next: Week 10, run 1\./)).toBeVisible();
    await expect.element(screen.getByText("PHASE TWO · TOWARD 1.5 MILES")).toBeVisible();
    await expect.element(screen.getByText(/Run 2 · fast and easy · 28 min 30 s/).first()).toBeVisible();
    await expect.element(screen.getByText(/Run 3 · steady · 30 min · optional/).first()).toBeVisible();
    await screen.getByRole("button", { name: "START AT MY LEVEL" }).click();
    await screen.getByRole("button", { name: "ABOUT 35 MINUTES" }).click();
    await expect.element(screen.getByText(/^Starting at Week 11, run 1: one 33-minute run\./)).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await check("plan-phase-two", "[data-running-plan]");
    await screen.getByRole("button", { name: "Edit week 10, run 2" }).click();
    await expect.element(screen.getByRole("combobox", { name: "Interval 3" })).toHaveDisplayValue("Run, fast");
    expect([...document.querySelectorAll("option")].map((o) => o.textContent)).not.toContain("1.5 miles, timed");
    await screen.getByRole("combobox", { name: "Interval 3" }).selectOptions("Run, steady");
    await screen.getByRole("button", { name: "SAVE MY VERSION" }).click();
    await expect.element(screen.getByText(/Week 10, run 2 saved\./)).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await screen.getByRole("button", { name: "Edit week 10, run 2" }).click();
    await expect.element(screen.getByRole("combobox", { name: "Interval 3" })).toHaveDisplayValue("Run, fast");
    await check("edit-fast-run", "[data-running-editor]");
  });

  it("a fast part says his pace, and the 1.5-mile check ends on his tap and saves only when he says", async () => {
    const day = await startDay();
    await setRunningPosition({ week: 9, run: 3 });
    const last = await startRunningSession(day.id);
    advance(2405);
    await endRunningSession(last.id, "FINISHED");
    await advanceRunningPlan(last.id);
    await startRunningPhaseTwo();
    writeStandardTarget("RUN_1_5_MILE", 720);
    const fast = await startRunningSession(day.id, { week: 10, run: 2 });
    advance(615);
    let screen = await render(<TrainScreen />);
    await expect.poll(kind).toBe("FAST");
    await expect.element(screen.getByText("Fast is about 8:00 a mile, your 1.5-mile target's pace.")).toBeVisible();
    await expect.element(screen.getByText("Next: Easy jog for 1 minute 30 seconds")).toBeVisible();
    await check("live-fast", "[data-running-live]");
    await cleanup();
    await endRunningSession(fast.id, "STOPPED");

    await setRunningPosition({ week: 17, run: 2 });
    await startRunningSession(day.id);
    advance(605);
    screen = await render(<TrainScreen />);
    await expect.poll(kind).toBe("1.5 MILES");
    const done = screen.getByRole("button", { name: "1.5 MILES DONE" });
    await expect.element(done).toBeDisabled();
    advance(747);
    await expect.element(done).toBeEnabled();
    expect(document.querySelector(".running-live__left")?.textContent).toBe("12:32");
    await check("live-check", "[data-running-live]");
    await done.click();
    await expect.element(screen.getByRole("heading", { name: "1.5 miles in 12:32." })).toBeVisible();
    expect(await getStandardResults()).toEqual([]);
    await screen.getByRole("button", { name: "SAVE TO STANDARDS" }).click();
    await expect.element(screen.getByText("12:32 is saved in your standards.")).toBeVisible();
    expect((await getStandardResults()).map((r) => [r.test, r.value])).toEqual([["RUN_1_5_MILE", 752]]);
    await check("check-saved", "[data-running-finish]");
    await screen.getByRole("button", { name: "UNDO SAVE" }).click();
    await expect.element(screen.getByRole("button", { name: "SAVE TO STANDARDS" })).toBeVisible();
    expect(await getStandardResults()).toEqual([]);
    await screen.getByRole("button", { name: "FINISH PHASE TWO" }).click();
    await expect.element(screen.getByRole("heading", { name: /^Phase two done/ })).toBeVisible();
  });
});
