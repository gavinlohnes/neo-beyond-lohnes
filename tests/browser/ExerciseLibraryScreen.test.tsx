import { captureDesignSurface } from "./helpers/designAudit";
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

describe("ExerciseLibraryScreen (real browser)", () => {
  it("renders with no saved exercises and no console errors", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await expect.element(screen.getByRole("list", { name: "Exercises" })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  it("can add a reference exercise from its sheet", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await screen.getByRole("searchbox", { name: "Search exercises" }).fill("Barbell Bench Press");
    await screen.getByRole("button", { name: /^Barbell Bench Press.*LIBRARY/i }).click();
    await screen.getByRole("button", { name: "ADD TO MY EXERCISES" }).click();
    await expect.element(screen.getByRole("button", { name: /^Barbell Bench Press.*MINE/i })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  it("can add a fully custom exercise through the manual form", async () => {
    const screen = await render(<ExerciseLibraryScreen />);
    await screen.getByRole("button", { name: "ADD EXERCISE" }).first().click();
    await screen.getByPlaceholder("Exercise name").fill("Reverse Lunge to Press");
    await captureDesignSurface("TRAIN · custom exercise");
    await screen.getByPlaceholder("Equipment (e.g. Barbell, Bodyweight)").fill("Kettlebell");
    await screen.getByRole("button", { name: "ADD EXERCISE" }).last().click();
    await expect.element(screen.getByRole("button", { name: /^Reverse Lunge to Press.*MINE/i })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  it("archiving an exercise removes it from the visible list", async () => {
    await createCustomExercise({ name: "Seated Cable Row", muscleGroup: "Back", equipment: "Cable", repRangeLow: 8, repRangeHigh: 12 });
    const screen = await render(<ExerciseLibraryScreen />);
    const saved = screen.getByRole("button", { name: /^Seated Cable Row.*MINE/i });
    await saved.click();
    await screen.getByRole("button", { name: "ARCHIVE", exact: true }).click();
    await expect.element(saved).not.toBeInTheDocument();
    expect(consoleErrors).toEqual([]);
  });
});
