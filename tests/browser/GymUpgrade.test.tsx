import { closeSheet, openExerciseList, openExerciseSheet } from "./helpers/trainLayout";
import { afterEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { holdToConfirm } from "./helpers/hold";

afterEach(() => vi.restoreAllMocks());

async function start() {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const session = await startWorkout(day.id, "A", "STANDARD");
  return { session, screen: await render(<TrainScreen />) };
}

it("Gym preserves warm-up and effort drafts through remount and finishes honestly", async () => {
  const { session, screen } = await start();
  await openExerciseSheet(screen, "Machine Chest Press");
  await screen.getByRole("radio", { name: "Warm-up", exact: true }).click();
  await closeSheet(screen);
  await screen.getByLabelText("Set 1 weight in pounds").fill("45");
  await screen.getByLabelText("Set 1 repetitions").fill("10");
  await screen.getByRole("button", { name: "LOG WARM-UP", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id))[0]?.setKind).toBe("WARMUP");
  await expect.element(screen.getByText("Set 1 of 3 · 8-12 reps", { exact: true })).toBeVisible();
  await screen.getByRole("button", { name: /Fix warm-up/ }).click();
  await holdToConfirm(screen.getByRole("button", { name: "REMOVE SET", exact: true }));
  await expect.poll(async () => (await getPerformedSets(session.id)).length).toBe(0);
  await openExerciseSheet(screen, "Machine Chest Press");
  await screen.getByRole("radio", { name: "Working", exact: true }).click();
  await screen.getByRole("combobox", { name: "How many reps left? (optional)", exact: true }).selectOptions("0");
  await closeSheet(screen);
  const weight = screen.getByLabelText("Set 1 weight in pounds");
  (weight.element() as HTMLInputElement).focus();
  await expect.element(weight).toHaveValue(null);
  await weight.fill("95");
  await screen.getByLabelText("Set 1 repetitions").fill("10");
  await cleanup();
  const resumed = await render(<TrainScreen />);
  await expect.element(resumed.getByLabelText("Set 1 weight in pounds")).toHaveValue(95);
  await openExerciseSheet(resumed, "Machine Chest Press");
  await expect.element(resumed.getByRole("combobox", { name: "How many reps left? (optional)", exact: true })).toHaveValue("0");
  await closeSheet(resumed);
  await resumed.getByRole("button", { name: "DONE SET", exact: true }).click();
  await expect.poll(async () => (await getPerformedSets(session.id))[0]?.repsInReserve).toBe(0);
  await openExerciseSheet(resumed, "Machine Chest Press");
  await expect.element(resumed.getByRole("combobox", { name: "How many reps left? (optional)", exact: true })).toHaveValue("");
  await closeSheet(resumed);
  await holdToConfirm((await openExerciseList(resumed)).getByRole("button", { name: "PARTIAL", exact: true }));
  await expect.element(resumed.getByText(/Workout A saved, partial/i)).toBeVisible();
});

it.each([320, 375, 768, 1024])("optional controls fit %spx and keep accessible labels", async (width) => {
  await page.viewport(width, 850);
  const { screen } = await start();
  await openExerciseSheet(screen, "Machine Chest Press");
  await expect.element(screen.getByRole("group", { name: "Set type", exact: true })).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  // GRAYSON-SET-TYPES-001: the set type is four one-tap chips now (was a select).
  expect(getComputedStyle(screen.getByRole("radio", { name: "Warm-up", exact: true }).element().closest("label")!).fontSize).toBe("16px");
  for (const animation of document.getAnimations()) animation.finish();
  const results = await axe.run(document.body, { rules: { region: { enabled: false } } });
  expect(results.violations).toEqual([]);
  await closeSheet(screen);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const animation of document.getAnimations()) animation.finish();
  const gymResults = await axe.run(screen.getByRole("dialog", { name: "Workout" }).element(), { rules: { region: { enabled: false } } });
  expect(gymResults.violations).toEqual([]);
});


it("removing a warm-up after remount keeps the working set regardless of storage order", async () => {
  const { session } = await start();
  await cleanup();
  let serial = 999999999999;
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${serial--}`);
  await logSet(session.beyondDayId, session.id, "machine-chest-press", 1, 100, 8);
  await logSet(session.beyondDayId, session.id, "machine-chest-press", 2, 45, 10, undefined, { setKind: "WARMUP" });
  expect((await getPerformedSets(session.id))[0]?.setKind).toBe("WARMUP");
  const resumed = await render(<TrainScreen />);
  await resumed.getByRole("button", { name: /Fix warm-up/ }).click();
  await holdToConfirm(resumed.getByRole("button", { name: "REMOVE SET", exact: true }));
  await expect.poll(async () => (await getPerformedSets(session.id)).length).toBe(1);
  expect((await getPerformedSets(session.id))[0]).toMatchObject({ weight: 100, setNumber: 1 });
});
