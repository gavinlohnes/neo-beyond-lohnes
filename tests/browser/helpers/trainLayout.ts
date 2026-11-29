import { expect } from "vitest";
import type { render } from "vitest-browser-react";

type Screen = Awaited<ReturnType<typeof render>>;

/**
 * GRAYSON-TRAIN-LAYOUT-001: the paths TRAIN's tests take now. TRAIN's views open from one list (PLAN, LOOK BACK,
 * LEARN); a workout is Gym Mode with one red DONE SET, an exercise sheet (⋯) and an exercise list (the Next peek).
 */

/** A row of TRAIN's list ("History", "Routines", "Library", ...). */
export async function openTrainRow(screen: Screen, label: string): Promise<void> {
  await screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

/** The live workout's ⋯ sheet for the exercise on screen: HOW TO, NOTE, HISTORY, SWAP, set details, SKIP SET, ADD DROP. */
export async function openExerciseSheet(screen: Screen, exerciseName: string) {
  await screen.getByRole("button", { name: `More for ${exerciseName}` }).click();
  const sheet = screen.getByRole("dialog", { name: exerciseName.toUpperCase(), exact: true });
  await expect.element(sheet).toBeVisible();
  return sheet;
}

/** The live workout's exercise list: every exercise, ADD EXERCISE and FINISH (COMPLETE, PARTIAL, STOP). */
export async function openExerciseList(screen: Screen) {
  await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
  const list = screen.getByRole("dialog", { name: "EXERCISES" });
  await expect.element(list).toBeVisible();
  return list;
}

/** Closes whichever sheet is open over the workout. */
export async function closeSheet(screen: Screen): Promise<void> {
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1);
  const close = open ? [...open.querySelectorAll<HTMLButtonElement>("header button")].find((b) => b.textContent === "CLOSE") : null;
  close?.click();
  await expect.poll(() => (open ? open.open : false)).toBe(false);
  void screen;
}

/** Routines (with MY PROGRAMME) from TRAIN's list, then one routine's editor ("Workout A", or his routine's name). */
export async function openRoutineEditor(screen: Screen, label: string): Promise<void> {
  await openTrainRow(screen, "Routines");
  await screen.getByRole("button", { name: `Edit ${label}`, exact: true }).click();
}
