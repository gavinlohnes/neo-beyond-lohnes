import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { createCustomTemplate } from "../../src/application/customTemplateCommands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";

/**
 * GRAYSON-POLISH-001 R7: in the workout, the logged set row says lb, a barbell lift done for the first time starts at
 * the bar, and the rest ring isn't red and comes into view when the rest starts.
 */

const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };

afterEach(() => cleanup());

/** A barbell squat never done before, in a fresh session. */
async function firstEverBarbellSession() {
  const squat = await createCustomExercise({ name: "Back Squat", muscleGroup: "Legs", equipment: "Barbell", repRangeLow: 3, repRangeHigh: 6 });
  const template = await createCustomTemplate({
    name: "Legs",
    exercises: [{ exerciseId: squat.id, name: "Back Squat", sets: 3, repRangeLow: 3, repRangeHigh: 6, incrementLbs: 5 }],
  });
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  return startWorkout(day.id, template.id, "STANDARD", { overrideConfirmed: true });
}

describe("GRAYSON-POLISH-001 R7: the set in front of him", () => {
  it("a first-ever barbell lift starts at the bar; the row says lb; the ring isn't red and is in view", async () => {
    await page.viewport(360, 640);
    const session = await firstEverBarbellSession();
    const screen = await render(<TrainScreen />);
    const dialog = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(dialog.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toHaveValue(45);
    // At the bar there's no warm-up to show (only the plate line), and the reps are his to type.
    await expect.element(dialog.getByText("45 lb = the bar")).toBeVisible();
    expect(document.querySelectorAll(".gym-mode__hint")).toHaveLength(1);
    await dialog.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("5");
    await dialog.getByRole("button", { name: "DONE SET" }).click();

    await expect.element(dialog.getByRole("button", { name: "Fix set 1", exact: true })).toHaveTextContent("45 lb × 5");
    expect((await getPerformedSets(session.id)).map((s) => [s.setNumber, s.weight, s.reps])).toEqual([[1, 45, 5]]);
    // The next set starts from the set just done, as before: only the first-ever set starts at the bar.
    await expect.element(dialog.getByRole("spinbutton", { name: "Set 2 weight in pounds" })).toHaveValue(45);

    const ring = dialog.getByRole("region", { name: "Rest" });
    await expect.element(ring).toBeVisible();
    const fill = document.querySelector<SVGCircleElement>(".rest-ring__fill")!;
    expect(getComputedStyle(fill).stroke).not.toBe("rgb(208, 20, 27)");
    // The whole dial sits above the Next bar, not half under it.
    await expect.poll(() => {
      const dial = document.querySelector(".rest-ring__dial")!.getBoundingClientRect();
      const content = document.querySelector(".gym-mode__content")!.getBoundingClientRect();
      return dial.top >= content.top && dial.bottom <= content.bottom;
    }).toBe(true);
  });

  it("a machine lift done for the first time still starts empty", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    const dialog = screen.getByRole("dialog", { name: "Workout" });
    await expect.element(dialog.getByRole("button", { name: "DONE SET" })).toBeVisible();
    await expect.element(dialog.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toHaveValue(null);
  });
});
