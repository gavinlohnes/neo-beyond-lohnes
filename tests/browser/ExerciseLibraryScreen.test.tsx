import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { ExerciseLibraryScreen } from "../../src/ui/screens/more/ExerciseLibraryScreen";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";

/**
 * TRAIN-CREATE-001 (Personal Exercise Library). Real-browser smoke
 * coverage for the one dedicated management surface, same treatment as
 * JournalScreen.test.tsx — proves it actually mounts and drives real
 * commands, not just that the underlying commands/queries work in
 * isolation (already covered by tests/integration/exerciseLibrary.test.ts).
 */

let consoleErrors: unknown[];
let restoreConsoleError: () => void;

beforeEach(() => {
  consoleErrors = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    consoleErrors.push(args);
    original(...args);
  };
  restoreConsoleError = () => {
    console.error = original;
  };
});

afterEach(() => {
  cleanup();
  restoreConsoleError();
});

/** GRAYSON-TRAIN-LAYOUT-001: one list; his saved exercises are the rows tagged MINE. */
const mine = (name: string) => [...document.querySelectorAll<HTMLElement>(".library-row")]
  .find((r) => r.querySelector(".library-row__name")?.textContent === name && r.querySelector(".library-row__tag")?.textContent === "MINE");

describe("ExerciseLibraryScreen (real browser)", () => {
  it("renders with no saved exercises and no console errors", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await expect.element(screen.getByText("No exercises saved yet.")).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  it("can add an exercise from the reference library in two taps (the row, then ADD TO MY EXERCISES)", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await screen.getByRole("searchbox", { name: "Search exercises" }).fill("Barbell Bench Press");
    await screen.getByRole("button", { name: /^Barbell Bench Press.*LIBRARY$/ }).click();
    await screen.getByRole("button", { name: "ADD TO MY EXERCISES", exact: true }).click();
    // The saved one is tagged MINE (the reference entry steps aside once it's his).
    await expect.poll(() => Boolean(mine("Barbell Bench Press"))).toBe(true);
    expect(consoleErrors).toEqual([]);
  });

  it("can add a fully custom exercise through the manual form", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await screen.getByRole("button", { name: "ADD EXERCISE" }).first().click();
    await screen.getByPlaceholder("Exercise name").fill("Reverse Lunge to Press");
    await screen.getByPlaceholder("Equipment (e.g. Barbell, Bodyweight)").fill("Kettlebell");
    await screen.getByRole("button", { name: "ADD EXERCISE" }).last().click();
    await expect.poll(() => Boolean(mine("Reverse Lunge to Press"))).toBe(true);
    expect(consoleErrors).toEqual([]);
  });

  it("archiving an exercise removes it from the visible list", async () => {
    await createCustomExercise({ name: "Seated Cable Row", muscleGroup: "Back", equipment: "Cable", repRangeLow: 8, repRangeHigh: 12 });
    const screen = await render(<ExerciseLibraryScreen />);
    // "Seated Cable Row" is also a reference-list entry; the saved one is the row tagged MINE.
    await expect.poll(() => Boolean(mine("Seated Cable Row"))).toBe(true);
    mine("Seated Cable Row")!.click();
    await screen.getByRole("button", { name: "ARCHIVE" }).click();
    await expect.element(screen.getByText("No exercises saved yet.")).toBeVisible();
    expect(mine("Seated Cable Row")).toBeUndefined();
    expect(consoleErrors).toEqual([]);
  });
});
