import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getActiveWorkoutSession, getPerformedSets } from "../../src/application/trainQueries";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";

/**
 * GYM-FOUNDATION-001 (Gavin, 2026-11-19: "1A"; HARVEST-001 #8): the live workout and gym mode on BEYOND's visual
 * foundation (the display face is the HUD's Chakra Petch, as on BODY). GRAYSON-TRAIN-LAYOUT-001: the live workout is Gym
 * Mode, so its foundation treatment lives there: the routine and a mono "/// EXERCISE 1 OF 4", a thin red progress
 * line, big condensed numerals for weight and reps, and one red DONE SET. Nothing spills from 320 to 1024 px, every text in TRAIN stays 16 px or larger, and
 * axe passes. Synthetic data only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
const NOW = new Date(2026, 10, 14, 18, 0).getTime();
beforeEach(async () => { try { localStorage.clear(); } catch { /* ignore */ } vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const settle = async () => {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
};
const shot = async (name: string, full = false) => {
  if (!SHOTS) return;
  if (full) { await page.viewport(360, 2000); await settle(); }
  await page.screenshot({ path: `${SHOTS}/gym-foundation-${name}.png` });
  if (full) { await page.viewport(360, 800); await settle(); }
};

/** Workout A done three days ago (chest press 135 × 10, 140 × 8), then TRAIN opened with workout B in progress. */
async function openLiveWorkout(width = 360) {
  vi.setSystemTime(NOW - 3 * 86_400_000);
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  const past = await startWorkout(day.id, "A", "STANDARD");
  await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
  await logSet(day.id, past.id, "machine-chest-press", 2, 140, 8);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  vi.setSystemTime(NOW);
  await page.viewport(width, 800);
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "TRAIN", exact: true }).click();
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();
  return screen;
}
const gym = () => document.querySelector<HTMLElement>(".gym-mode")!;

function checkLayout(label: string) {
  const root = gym();
  const spill = [root, ...root.querySelectorAll<HTMLElement>(".gym-mode__top, .gym-mode__stepper, .gym-mode__peek")]
    .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className);
  // The workout's own text stays 16 px or larger (TRAIN-OPERATOR-001).
  const small: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent?.trim(), el = n.parentElement!;
    if (!t || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden" || el.closest(".visually-hidden, [hidden], dialog")) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 16) small.push(`${t} (${getComputedStyle(el).fontSize})`);
  }
  expect({ spill, small, page: document.documentElement.scrollWidth <= window.innerWidth }, label).toEqual({ spill: [], small: [], page: true });
}

describe("GYM-FOUNDATION-001: the live workout on the foundation", () => {
  it("GRAYSON-TRAIN-LAYOUT-001: the workout is Gym Mode on the foundation: big numerals, mono labels, one red DONE SET", async () => {
    const screen = await openLiveWorkout();
    const root = gym();
    expect(root.classList.contains("bf")).toBe(true);
    expect(root.querySelector(".gym-mode__routine")!.textContent).toBe("WORKOUT B");
    expect(root.querySelector(".gym-mode__count")!.textContent).toBe("Exercise 1 of 4");
    expect(getComputedStyle(root.querySelector(".gym-mode__count")!, "::before").content).toContain("///");
    // The thin progress line in the foundation red.
    expect(getComputedStyle(root.querySelector(".gym-mode__progress > span")!).backgroundColor).toBe("rgb(208, 20, 27)");
    // Weight and reps: Chakra Petch numerals, 48 px or more (live numbers at arm's length).
    for (const n of root.querySelectorAll(".gym-mode__number")) {
      expect(getComputedStyle(n).fontFamily).toMatch(/Chakra Petch/);
      expect(parseFloat(getComputedStyle(n).fontSize)).toBeGreaterThanOrEqual(48);
    }
    expect(getComputedStyle(root.querySelector(".gym-mode__name")!).fontFamily).toMatch(/Chakra Petch/);
    // DONE SET is the one red action (read once TRAIN's advisory read has settled and it is enabled).
    await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeEnabled();
    expect(getComputedStyle(screen.getByRole("button", { name: "DONE SET" }).element()).backgroundColor).toBe("rgb(208, 20, 27)");
    expect([...root.querySelectorAll(".btn-primary")].filter((b) => b.checkVisibility())).toHaveLength(1);
    await shot("live", true);
  });

  it("gym mode reads at arm's length and keeps the same flow: type, DONE SET, and the progress moves", async () => {
    const screen = await openLiveWorkout();
    const root = gym();
    // Same flow: type, DONE SET, and the progress moves; nothing else changed about logging.
    await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeEnabled();
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.poll(() => root.querySelector(".gym-mode__progress")!.getAttribute("aria-valuetext")).toBe("1 of 11 sets logged");
    const session = await getActiveWorkoutSession();
    expect((await getPerformedSets(session!.id)).map((s) => [s.weight, s.reps])).toEqual([[100, 10]]);
    await shot("live-logged", true);
  });

  it("nothing spills or shrinks below 16 px, and the workout passes axe, from 320 to 1024 px", async () => {
    await openLiveWorkout(320);
    for (const width of [320, 360, 412, 768, 1024]) {
      await page.viewport(width, 900); await settle();
      checkLayout(`live ${width}`);
    }
    await page.viewport(360, 900); await settle();
    const live = await axe.run(gym(), { runOnly: ["wcag2a", "wcag2aa"] });
    expect(live.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});
