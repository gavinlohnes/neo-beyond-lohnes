/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { endRunningSession, setRunningPosition, startRunningSession } from "../../src/application/runningCommands";
import { db } from "../../src/persistence/db";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { openTrainOptions } from "./helpers/trainLayout";

/**
 * GRAYSON-RUN-LEVEL-001: RUN asks his level once before his first run (with UNDO), the Garmin line is a hint only,
 * and the finish card offers STEP BACK TO WEEK N after two stopped runs in the same week.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let clock = new Date(2026, 10, 30, 18).getTime();
const advance = (seconds: number) => { clock += seconds * 1000; vi.setSystemTime(clock); };
const QUESTION = "How long can you run without stopping right now?";

async function settle() {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((resolve) => setTimeout(resolve, 300));
}
async function shot(name: string, selector: string) {
  if (!SHOTS) return;
  await settle();
  const el = document.querySelector(selector) as HTMLElement | null;
  await page.screenshot({ path: `${SHOTS}/${name}.png`, ...(el ? { element: el } : {}) });
}
async function axeClean(label: string, selector: string) {
  await settle();
  const root = document.querySelector(selector);
  expect(root, label).not.toBeNull();
  const r = await axe.run(root!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
async function noOverflow(label: string, selector: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width} px`).toBeLessThanOrEqual(width);
    await shot(`${width}-${label}`, selector);
  }
  await page.viewport(360, 900);
}
const visibleText = () => document.body.innerText.toLowerCase();

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  clock = new Date(2026, 10, 30, 18).getTime();
  vi.setSystemTime(clock);
  localStorage.clear();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

describe("GRAYSON-RUN-LEVEL-001 start at his level", () => {
  it("RUN asks once; ABOUT 5 MINUTES puts him at Week 4, run 1; UNDO puts it back; the Garmin line is only a hint", async () => {
    await startDay();
    const start = new Date(2026, 10, 28, 7).toISOString().replace(/\.\d+Z$/, ".000Z");
    await db.externalWorkouts.add({
      id: "g-1", dataOriginPackage: "com.garmin.android.apps.connectmobile", lastModifiedTime: start, exerciseType: 56, kind: "RUN",
      title: null, startTime: start, endTime: new Date(Date.parse(start) + 24 * 60_000).toISOString(), startZoneOffsetSeconds: null,
      endZoneOffsetSeconds: null, distanceMeters: null, averageSpeedMetersPerSecond: null, heartRateAvgBpm: null, heartRateMaxBpm: null,
      elevationGainedMeters: null, activeCaloriesKcal: null, exportedAt: start,
    });
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "Start the next run" }).click();
    const question = screen.getByRole("heading", { name: QUESTION });
    await expect.element(question).toBeVisible();
    await expect.poll(() => document.activeElement?.textContent).toBe(QUESTION);
    await expect.element(screen.getByText("Your Garmin runs: longest 24 min (Nov 28).")).toBeVisible();
    expect(await db.runningSessions.count()).toBe(0); // RUN asked first: nothing started
    await axeClean("question", "[data-running-plan]");
    await noOverflow("run-level-question", "[data-running-level]");

    await screen.getByRole("button", { name: "ABOUT 5 MINUTES" }).click();
    await expect.element(screen.getByText("Starting at Week 4, run 1: runs of 3 and 5 minutes. Too easy or too hard? Change it any time in the plan.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "START WEEK 4, RUN 1" })).toBeVisible();
    await axeClean("started", "[data-running-plan]");
    await noOverflow("run-level-started", "[data-running-level-started]");

    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: QUESTION })).toBeVisible();

    await screen.getByRole("button", { name: "ABOUT 5 MINUTES" }).click();
    await screen.getByRole("button", { name: "BACK", exact: true }).click();
    await openTrainOptions(screen);
    await expect.element(screen.getByText("Next run · Week 4, run 1 · 31 min 30 s")).toBeVisible();
    for (const word of ["failed", "behind"]) expect(visibleText()).not.toContain(word);
  });

  it("after a run there's no question; START AT MY LEVEL brings it back, and KEEP MY PLACE changes nothing", async () => {
    const day = await startDay();
    const s = await startRunningSession(day.id);
    advance(600);
    await endRunningSession(s.id, "STOPPED");
    const screen = await render(<TrainScreen />);
    await openTrainOptions(screen);
    await screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: /^Running plan/ }).click();
    await expect.element(screen.getByRole("heading", { name: /^Running plan/ })).toBeVisible();
    expect(screen.getByRole("heading", { name: QUESTION }).elements()).toHaveLength(0);
    await screen.getByRole("button", { name: "START AT MY LEVEL" }).click();
    await expect.element(screen.getByRole("heading", { name: QUESTION })).toBeVisible();
    await screen.getByRole("button", { name: "KEEP MY PLACE" }).click();
    await expect.element(screen.getByRole("button", { name: "START AT MY LEVEL" })).toBeVisible();
    await expect.poll(() => document.activeElement?.textContent).toBe("START AT MY LEVEL");
    await screen.getByRole("button", { name: "START AT MY LEVEL" }).click();
    await screen.getByRole("button", { name: "ABOUT 20 MINUTES" }).click();
    await expect.element(screen.getByText(/^Starting at Week 5, run 1: runs of 5 minutes\./)).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText("Back to Week 1, run 1.")).toBeVisible();
    await expect.poll(() => document.activeElement?.textContent).toBe("Back to Week 1, run 1.");
  });
});

describe("GRAYSON-RUN-LEVEL-001 step back", () => {
  async function secondStop(reason: "END" | "PAIN") {
    await setRunningPosition({ week: 3, run: 2 });
    const day = await startDay();
    const s = await startRunningSession(day.id);
    advance(600);
    await endRunningSession(s.id, "STOPPED");
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "Start the next run" }).click();
    await expect.element(screen.getByRole("button", { name: "PAUSE" })).toBeVisible();
    advance(600);
    if (reason === "PAIN") await screen.getByRole("button", { name: "PAIN OR SOMETHING WRONG" }).click();
    else {
      await screen.getByRole("button", { name: "END", exact: true }).click();
      await screen.getByRole("button", { name: "END RUN" }).click();
    }
    await expect.element(screen.getByRole("heading", { name: /^Week 3, run 2 stopped at/ })).toBeVisible();
    return screen;
  }

  it("offers STEP BACK TO WEEK 2 after a second stop in Week 3, with UNDO", async () => {
    const screen = await secondStop("END");
    await expect.element(screen.getByRole("button", { name: "STEP BACK TO WEEK 2" })).toBeVisible();
    await axeClean("finish with step back", "[data-running-finish]");
    await noOverflow("finish-step-back", "[data-running-finish]");
    for (const word of ["failed", "behind"]) expect(visibleText()).not.toContain(word);
    await screen.getByRole("button", { name: "STEP BACK TO WEEK 2" }).click();
    await expect.element(screen.getByRole("heading", { name: "Next: Week 2, run 1." })).toBeVisible();
    await shot("360-finish-stepped-back", "[data-running-finish]");
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "STEP BACK TO WEEK 2" })).toBeVisible();
    await screen.getByRole("button", { name: "STEP BACK TO WEEK 2" }).click();
    await screen.getByRole("button", { name: "DONE" }).click();
    await openTrainOptions(screen);
    await expect.element(screen.getByText(/^Next run · Week 2, run 1/)).toBeVisible();
  });

  it("after pain: the pain line, and no step back", async () => {
    const screen = await secondStop("PAIN");
    await expect.element(screen.getByText(/No diagnosis here/)).toBeVisible();
    expect(screen.getByRole("button", { name: /STEP BACK/ }).elements()).toHaveLength(0);
  });
});
