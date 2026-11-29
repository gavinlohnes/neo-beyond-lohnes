import { afterEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { holdToConfirm } from "./helpers/hold";
import { openExerciseList, openExerciseSheet } from "./helpers/trainLayout";

afterEach(() => vi.restoreAllMocks());

async function start() {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const session = await startWorkout(day.id, "A", "STANDARD");
  return { session, screen: await render(<TrainScreen />) };
}

// GRAYSON-TRAIN-LAYOUT-001: the workout is Gym Mode; set type and reps left (SET DETAILS) are in the exercise sheet (⋯).
it("normal and Gym share warm-up/effort drafts, survive remount, undo and finish honestly", async () => {
  const { session, screen } = await start();
  let sheet = await openExerciseSheet(screen, "Machine Chest Press");
  await sheet.getByRole("radio", { name: "Warm-up", exact: true }).click();
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  await screen.getByLabelText("Set 1 weight in pounds").fill("45");
  await screen.getByLabelText("Set 1 repetitions").fill("10");
  const gym = screen.getByRole("dialog", { name: "Workout" });
  await gym.getByRole("button", { name: "LOG WARM-UP", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id)).length).toBe(1);
  await expect.element(gym.getByText("Set 1 of 3 · 8-12 reps", { exact: true })).toBeVisible();
  // Undo is the warm-up's own row: one tap, REMOVE SET.
  await gym.getByRole("button", { name: "Fix warm-up 45 lb × 10" }).click();
  await gym.getByRole("button", { name: "REMOVE SET", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id)).length).toBe(0);
  sheet = await openExerciseSheet(screen, "Machine Chest Press");
  await sheet.getByRole("radio", { name: "Working", exact: true }).click();
  await sheet.getByRole("combobox", { name: "How many reps left? (optional)", exact: true }).selectOptions("0");
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  await gym.getByLabelText("Set 1 weight in pounds", { exact: true }).fill("95");
  await gym.getByRole("button", { name: "EXIT", exact: true }).click();
  await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
  await expect.element(screen.getByLabelText("Set 1 weight in pounds")).toHaveValue(95);
  await cleanup();
  const resumed = await render(<TrainScreen />);
  await expect.element(resumed.getByLabelText("Set 1 weight in pounds")).toHaveValue(95);
  sheet = await openExerciseSheet(resumed, "Machine Chest Press");
  await expect.element(sheet.getByRole("combobox", { name: "How many reps left? (optional)", exact: true })).toHaveValue("0");
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  await resumed.getByLabelText("Set 1 repetitions").fill("10");
  await resumed.getByRole("button", { name: "DONE SET", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id))[0]?.repsInReserve).toBe(0);
  sheet = await openExerciseSheet(resumed, "Machine Chest Press");
  await expect.element(sheet.getByRole("combobox", { name: "How many reps left? (optional)", exact: true })).toHaveValue("");
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  await holdToConfirm((await openExerciseList(resumed)).getByRole("button", { name: "PARTIAL", exact: true }));
  await expect.element(resumed.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
  // The recap sits behind Details on the end card (GRAYSON-TRAIN-LAYOUT-001).
  await resumed.getByText("Details ›", { exact: true }).click();
  await expect.element(resumed.getByText("First saved session in this template and workout variant. Your baseline starts here.", { exact: true })).toBeVisible();
});

it.each([320, 375, 768, 1024])("optional controls fit %spx and keep accessible labels", async (width) => {
  await page.viewport(width, 850);
  const { screen } = await start();
  const sheet = await openExerciseSheet(screen, "Machine Chest Press");
  await expect.element(sheet.getByRole("group", { name: "Set type", exact: true })).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  // GRAYSON-SET-TYPES-001: the set type is four one-tap chips now (was a select).
  expect(getComputedStyle(sheet.getByRole("radio", { name: "Warm-up", exact: true }).element().closest("label")!).fontSize).toBe("16px");
  for (const animation of document.getAnimations()) animation.finish();
  const results = await axe.run(sheet.element(), { rules: { region: { enabled: false } } });
  expect(results.violations).toEqual([]);
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const animation of document.getAnimations()) animation.finish();
  const gymResults = await axe.run(screen.getByRole("dialog", { name: "Workout" }).element(), { rules: { region: { enabled: false } } });
  expect(gymResults.violations).toEqual([]);
});


it("removing a warm-up after remount removes that warm-up, not the working set stored before it", async () => {
  const { session } = await start();
  await cleanup();
  let serial = 999999999999;
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${serial--}`);
  await logSet(session.beyondDayId, session.id, "machine-chest-press", 1, 100, 8);
  await logSet(session.beyondDayId, session.id, "machine-chest-press", 2, 45, 10, undefined, { setKind: "WARMUP" });
  expect((await getPerformedSets(session.id))[0]?.setKind).toBe("WARMUP");
  const resumed = await render(<TrainScreen />);
  await resumed.getByRole("button", { name: "Fix warm-up 45 lb × 10" }).click();
  await resumed.getByRole("button", { name: "REMOVE SET", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id)).length).toBe(1);
  expect((await getPerformedSets(session.id))[0]).toMatchObject({ weight: 100, setNumber: 1 });
});
