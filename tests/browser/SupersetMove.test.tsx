/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { startWorkout } from "../../src/application/trainCommands";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { openExerciseList } from "./helpers/trainLayout";

/**
 * GRAYSON-SUPERSETS-001 (PR B): the phone check. In the exercise list, DO LAST puts Pec Deck at the end and the Next
 * peek names the one after the chest press; UNDO puts it back; DO NEXT. A superset group moves whole, and the one he's
 * on can't move. 320 / 360 / 412 px and axe on the list. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const settle = (ms = 300) => new Promise<void>((r) => setTimeout(r, ms));
const rows = () => [...document.querySelectorAll(".live-list .live-list__name")].map((el) => el.textContent);
const nextPeek = () => document.querySelector(".gym-mode__next")?.textContent;
async function fits(label: string, name: string) {
  const sheet = () => document.querySelector(".live-list")!.closest("[role='dialog']")!;
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const small = [...sheet().querySelectorAll<HTMLElement>("button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44).map((b) => b.textContent);
    expect(small, `${label} small targets at ${width}`).toEqual([]);
    const r = await axe.run(sheet(), { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}-${name}.png` });
  }
  await page.viewport(360, 800);
}
async function started(superset = false) {
  if (superset) {
    const [chest, pec, ...rest] = structuredClone(WORKOUT_TEMPLATES.A!.exercises);
    await saveRoutineEdit("A", { exercises: [{ ...chest!, supersetWithNext: true }, pec!, ...rest] });
  }
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  return startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
}

beforeEach(async () => { await page.viewport(360, 800); localStorage.clear(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("GRAYSON-SUPERSETS-001 DO NEXT and DO LAST", { timeout: 120_000 }, () => {
  it("DO LAST, UNDO, DO NEXT, and the Next peek follows", async () => {
    await started();
    const screen = await render(<TrainScreen />);
    await expect.poll(nextPeek).toMatch(/^Next: Pec Deck · /);
    let list = await openExerciseList(screen);
    // The one he's on can't move; Pec Deck is already next, so it offers DO LAST only.
    expect(list.getByRole("button", { name: "Do Machine Chest Press last" }).elements()).toHaveLength(0);
    expect(list.getByRole("button", { name: "Do Pec Deck next" }).elements()).toHaveLength(0);
    await fits("exercise list with DO NEXT and DO LAST", "move-list");

    await list.getByRole("button", { name: "Do Pec Deck last" }).click();
    await expect.poll(rows).toEqual(["Machine Chest Press", "Leg Press", "Triceps Pressdown", "Pec Deck"]);
    await expect.element(list.getByText("Moved Pec Deck to the end.")).toBeVisible();
    await expect.poll(() => document.activeElement?.textContent).toBe("UNDO");
    await fits("after DO LAST, with UNDO", "move-undo");
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(nextPeek).toMatch(/^Next: Leg Press · /);

    list = await openExerciseList(screen);
    await list.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(rows).toEqual(["Machine Chest Press", "Pec Deck", "Leg Press", "Triceps Pressdown"]);
    await expect.element(list.getByText("Order put back.")).toBeVisible();

    await list.getByRole("button", { name: "Do Triceps Pressdown next" }).click();
    await expect.poll(rows).toEqual(["Machine Chest Press", "Triceps Pressdown", "Pec Deck", "Leg Press"]);
    await screen.getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(nextPeek).toMatch(/^Next: Triceps Pressdown · /);
  });

  it("a superset group moves whole, and the group he's on offers no move", async () => {
    await started(true);
    const screen = await render(<TrainScreen />);
    await expect.poll(nextPeek).toBe("Next: Pec Deck · set 1");
    const list = await openExerciseList(screen);
    expect(list.getByRole("button", { name: "Do Pec Deck last" }).elements()).toHaveLength(0);
    // Leg Press is already right after the pair.
    expect(list.getByRole("button", { name: "Do Leg Press next" }).elements()).toHaveLength(0);
    await list.getByRole("button", { name: "Do Triceps Pressdown next" }).click();
    await expect.poll(rows).toEqual(["Machine Chest Press", "Pec Deck", "Triceps Pressdown", "Leg Press"]);
    await fits("a superset in the list", "move-superset");
  });
});
