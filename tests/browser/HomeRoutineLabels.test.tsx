import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { prepareHomeTemplates } from "../../src/application/homeStart";
import { saveRoutineEdit } from "../../src/application/routineEditCommands";
import { db } from "../../src/persistence/db";
import { openTrainRow } from "./helpers/trainLayout";

/**
 * GRAYSON-TRAIN-LAYOUT-002 add-on (Gavin, 2026-11-30): his three home routines read "HOME A", "HOME B" and "HOME C"
 * wherever TRAIN names them. Display only: the saved names stay "Grayson HOME A/B/C"; a name he types shows as typed.
 */
beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 2, 17));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const savedNames = async () => (await db.customWorkoutTemplates.toArray()).map((t) => t.name).sort();
const routineNames = () => [...document.querySelectorAll(".routine-list__name")].map((el) => el.childNodes[0]?.textContent);

describe("HOME A, B and C on TRAIN", () => {
  it("shows the saved home routines as HOME A, B and C without changing what is stored", async () => {
    await prepareHomeTemplates();
    const stored = await db.customWorkoutTemplates.toArray();
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Routines");
    await expect.poll(routineNames).toEqual(expect.arrayContaining(["HOME A", "HOME B", "HOME C"]));
    expect(routineNames().some((name) => name?.includes("Grayson"))).toBe(false);
    await expect.element(screen.getByRole("button", { name: "Edit HOME A", exact: true })).toBeVisible();
    // Nothing stored changed: same rows, same names, same everything.
    expect(await db.customWorkoutTemplates.toArray()).toEqual(stored);
    expect(await savedNames()).toEqual(["Grayson HOME A", "Grayson HOME B", "Grayson HOME C"]);
  });

  it("names the started home routine HOME A on the workout", async () => {
    await prepareHomeTemplates();
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "Workout HOME A", exact: true }).click();
    await screen.getByRole("button", { name: /^START/ }).first().click();
    const workout = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(workout.getByText("WORKOUT HOME A", { exact: true })).toBeVisible();
    expect(await savedNames()).toEqual(["Grayson HOME A", "Grayson HOME B", "Grayson HOME C"]);
  });

  it("shows a home routine he renamed exactly as he typed it", async () => {
    const [, homeB] = await prepareHomeTemplates();
    await saveRoutineEdit(homeB!.id, { name: "Garage B", exercises: homeB!.exercises });
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Routines");
    await expect.poll(routineNames).toEqual(expect.arrayContaining(["HOME A", "Garage B", "HOME C"]));
    expect(await savedNames()).toEqual(["Garage B", "Grayson HOME A", "Grayson HOME C"]);
  });
});
