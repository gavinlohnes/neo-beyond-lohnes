import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getActiveWorkoutSession, getExerciseCues, getPerformedSets } from "../../src/application/trainQueries";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { createCustomTemplate } from "../../src/application/customTemplateCommands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";

/**
 * GYM-001: the gym screen over an active TRAIN workout. Same logSet path,
 * nothing lost on HIDE, the screen kept awake while open, plate math and the
 * warm-up ramp for barbell lifts only. GRAYSON-TRAIN-LAYOUT-001: Gym Mode IS the workout now (no GYM MODE button):
 * it opens with the workout, HIDE goes to TRAIN's list, RESUME WORKOUT comes back, and DONE SET logs.
 */

const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
const nav = navigator as Navigator & { wakeLock?: unknown };
const realWakeLock = nav.wakeLock;

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, "wakeLock", { value: realWakeLock, configurable: true });
});

function stubWakeLock() {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }));
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  return { request, release };
}

/** A barbell squat done once at 185 × 5, then a fresh session with it open. */
async function barbellSessionWithHistory() {
  const squat = await createCustomExercise({ name: "Back Squat", muscleGroup: "Legs", equipment: "Barbell", repRangeLow: 3, repRangeHigh: 6 });
  const template = await createCustomTemplate({
    name: "Legs",
    exercises: [{ exerciseId: squat.id, name: "Back Squat", sets: 2, repRangeLow: 3, repRangeHigh: 6, incrementLbs: 5 }],
  });
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  const past = await startWorkout(day.id, template.id, "STANDARD", { overrideConfirmed: true });
  await logSet(day.id, past.id, squat.id, 1, 185, 5);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  const session = await startWorkout(day.id, template.id, "STANDARD", { overrideConfirmed: true });
  return { session };
}

describe("GYM-001 — gym screen", () => {
  it("GYM-POLISH-001: focus moves in on open, Escape goes to TRAIN's list, focus lands on RESUME WORKOUT", async () => {
    stubWakeLock();
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.poll(() => Boolean(document.activeElement?.closest(".gym-mode"))).toBe(true);
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.querySelector(".gym-mode")).toBeNull();
    await expect.poll(() => document.activeElement?.textContent).toBe("RESUME WORKOUT");
  });

  it("GYM-POLISH-001: a wake lock still held is released before a new one is kept", async () => {
    const released: number[] = [];
    let n = 0;
    const request = vi.fn(async () => {
      const id = ++n;
      return { release: vi.fn(async () => void released.push(id)) };
    });
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.poll(() => request.mock.calls.length).toBe(1);
    document.dispatchEvent(new Event("visibilitychange"));
    await expect.poll(() => released).toEqual([1]);
    await screen.getByRole("button", { name: "HIDE" }).click();
    await expect.poll(() => released).toEqual([1, 2]);
  });

  it("GYM-002: add, edit and clear a cue in the gym screen; it stays after closing", async () => {
    stubWakeLock();
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    const dialog = screen.getByRole("dialog", { name: "Workout" });

    await dialog.getByRole("button", { name: "Add a cue for Machine Chest Press" }).click();
    await dialog.getByRole("textbox", { name: "Cue for Machine Chest Press" }).fill("Shoulders down, slow out");
    await dialog.getByRole("button", { name: "SAVE" }).click();
    await expect.element(dialog.getByText("Shoulders down, slow out")).toBeVisible();
    expect((await getExerciseCues()).get("machine-chest-press")).toBe("Shoulders down, slow out");

    // Close and reopen: the cue comes back from storage.
    await dialog.getByRole("button", { name: "HIDE" }).click();
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await expect.element(screen.getByRole("dialog", { name: "Workout" }).getByText("Shoulders down, slow out")).toBeVisible();

    // Saving it empty clears it.
    await screen.getByRole("button", { name: "Edit cue for Machine Chest Press" }).click();
    await screen.getByRole("textbox", { name: "Cue for Machine Chest Press" }).fill("");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("button", { name: "Add a cue for Machine Chest Press" })).toBeVisible();
    expect((await getExerciseCues()).has("machine-chest-press")).toBe(false);
    expect(screen.getByRole("textbox", { name: /Cue for/ }).elements()).toHaveLength(0);
  });

  it("GYM-POLISH-001: a finished exercise offers NEXT EXERCISE instead of a dead end", async () => {
    stubWakeLock();
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const session = await startWorkout(day.id, "A", "STANDARD");
    for (const n of [1, 2, 3]) await logSet(day.id, session.id, "machine-chest-press", n, 135, 10);
    const screen = await render(<TrainScreen />);
    // Jump back to the finished exercise from the list.
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await screen.getByRole("button", { name: /^Machine Chest Press — 3 of 3 sets, complete/ }).click();
    const dialog = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(dialog.getByText("This exercise is done.")).toBeVisible();
    await dialog.getByRole("button", { name: "NEXT EXERCISE" }).click();
    await expect.element(dialog.getByRole("heading", { name: "Pec Deck", exact: true })).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "DONE SET" })).toBeVisible();
  });

  it("shows the lift big, with the ghost set, plates and warm-up; LOG uses TRAIN's own path and advances", async () => {
    const { request, release } = stubWakeLock();
    const { session } = await barbellSessionWithHistory();
    const screen = await render(<TrainScreen />);

    const dialog = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(dialog).toBeVisible();
    await expect.element(screen.getByText("Last time 185 lb × 5")).toBeVisible();
    await expect.element(dialog.getByText("Warm-up: 45 ×10 · 95 ×5 · 130 ×3 · 155 ×1")).toBeVisible();
    await expect.element(dialog.getByText("185 lb = bar + 45 + 25 per side")).toBeVisible();
    expect(request).toHaveBeenCalledWith("screen");

    await screen.getByRole("button", { name: "Increase set 1 weight" }).click();
    await expect.element(dialog.getByText("190 lb = bar + 45 + 25 + 2.5 per side")).toBeVisible();
    await screen.getByRole("button", { name: "DONE SET" }).click();

    await expect.element(dialog.getByRole("spinbutton", { name: "Set 2 weight in pounds" })).toBeVisible();
    await expect.element(dialog.getByText(/Set 2 of 2/)).toBeVisible();
    expect(screen.getByText(/^Warm-up:/).elements()).toHaveLength(0);
    const logged = await getPerformedSets(session.id);
    expect(logged.map((s) => [s.setNumber, s.weight, s.reps])).toEqual([[1, 190, 5]]);

    await screen.getByRole("button", { name: "HIDE" }).click();
    await expect.poll(() => document.querySelector(".gym-mode")).toBeNull();
    expect(release).toHaveBeenCalled();
    // Nothing lost: RESUME WORKOUT comes back to the same session on the next set.
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await expect.element(screen.getByText(/Set 2 of 2/)).toBeVisible();
    expect(screen.getByText(/Set 2 of 2/).elements()).toHaveLength(1);
  });

  it("machine lifts get no plate math or warm-up; big targets, no overflow, AA contrast", async () => {
    stubWakeLock();
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    const dialog = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "DONE SET" })).toBeVisible();
    expect(document.querySelectorAll(".gym-mode__hint")).toHaveLength(0);
    // Measure the settled sheet: mid-rise its transform reads a 56 px button as 55.999996.
    for (const animation of document.getAnimations()) animation.finish();

    for (const name of ["DONE SET", "HIDE", "Increase set 1 weight", "Decrease set 1 weight", "Increase set 1 repetitions", "Decrease set 1 repetitions"]) {
      expect(dialog.getByRole("button", { name, exact: true }).element().getBoundingClientRect().height).toBeGreaterThanOrEqual(56);
    }
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    for (const animation of document.getAnimations()) animation.finish();
    const results = await axe.run(document.querySelector(".gym-mode")!, { runOnly: { type: "rule", values: ["color-contrast"] } });
    expect(results.violations).toEqual([]);

    // A first-ever lift starts empty: type the numbers instead of tapping + fifteen times.
    await dialog.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("150");
    await dialog.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await dialog.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(dialog.getByRole("spinbutton", { name: "Set 2 weight in pounds" })).toBeVisible();
    const active = await getActiveWorkoutSession();
    expect((await getPerformedSets(active!.id)).map((s) => [s.weight, s.reps])).toEqual([[150, 10]]);
  });

  it("works without a wake lock (unsupported browsers)", async () => {
    Object.defineProperty(navigator, "wakeLock", { value: undefined, configurable: true });
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeVisible();
  });
});
