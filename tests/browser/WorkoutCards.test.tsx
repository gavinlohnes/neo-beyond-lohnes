/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getActiveWorkoutSession } from "../../src/application/trainQueries";
import { createCustomTemplate } from "../../src/application/customTemplateCommands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";
import { openTrainRow } from "./helpers/trainLayout";

/**
 * GRAYSON-WORKOUT-CARDS-001: every workout as a card, and "I have 25 minutes". Workouts opens from TRAIN's list (and
 * its shortcut row); 25 min hides a 45-minute routine; START on a card starts that routine through its usual start.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves the PR's 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
const settle = (ms = 150) => new Promise<void>((r) => setTimeout(r, ms));
type Screen = Awaited<ReturnType<typeof render>>;

// TEMPORARY (one CI run): print the PR's 360 px shots into the CI log, since the builder's machine has no Chromium.
const PRINT_SHOTS = true;

async function shot(name: string, element?: Element) {
  if (PRINT_SHOTS) {
    await settle(250);
    console.log(`WORKOUT-CARDS-SHOT ${name} ${await page.screenshot({ save: false })}`);
    if (element) {
      await page.viewport(360, 1500);
      await settle(250);
      console.log(`WORKOUT-CARDS-SHOT ${name}-tall ${await page.screenshot({ save: false })}`);
      await page.viewport(360, 740);
    }
  }
  if (!SHOTS) return;
  await settle(250);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** No sideways scroll, every visible button at least 44 px tall, axe clean, at 320, 360 and 412 px. */
async function checks(label: string, root: Element) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 740);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const small = [...root.querySelectorAll<HTMLElement>("button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44)
      .map((b) => b.textContent);
    expect(small, `${label} small targets at ${width}`).toEqual([]);
    const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
  }
  await page.viewport(360, 740);
}

/** Five lifts of four sets: about 45 min with the 90 s rest. */
const LONG_DAY = ["leg-press", "lat-pulldown", "machine-chest-press", "seated-cable-row", "leg-curl"].map((exerciseId) => ({
  exerciseId, name: exerciseId, sets: 4, repRangeLow: 8, repRangeHigh: 12, incrementLbs: 5,
}));

async function seed() {
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  // C finished tonight, so A is next (START's pick) and C reads "Done tonight".
  const past = await startWorkout(day.id, "C", "STANDARD");
  await logSet(day.id, past.id, "machine-shoulder-press", 1, 60, 10);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  await createCustomTemplate({ name: "Long day", exercises: LONG_DAY });
  return day;
}

const workouts = (screen: Screen) => screen.getByRole("region", { name: "Workouts", exact: true });
const card = (key: string) => document.querySelector<HTMLElement>(`[data-workout-card="${key}"]`);
const shownCards = () => [...document.querySelectorAll<HTMLElement>("[data-workout-card]")].map((c) => c.querySelector(".workout-card__name span")?.textContent);

beforeEach(async () => { await page.viewport(360, 740); localStorage.clear(); });
afterEach(async () => { await cleanup(); });

describe("GRAYSON-WORKOUT-CARDS-001", { timeout: 90_000 }, () => {
  it("opens from TRAIN's list with every workout as a card: minutes, what it works, last done, START's pick", async () => {
    await seed();
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Workouts");
    const region = workouts(screen);
    await expect.element(region).toBeVisible();
    await expect.element(region.getByText("Long day", { exact: true })).toBeVisible();
    // The row's live detail counted them.
    expect(shownCards()).toEqual(expect.arrayContaining(["Workout A", "Workout B", "Workout C", "Long day"]));

    const a = card("gym:A")!;
    expect(a.textContent).toContain("Suggested");
    expect(a.textContent).toContain("about 25 min");
    expect(a.textContent).toContain("Chest, legs, arms");
    expect(a.textContent).toContain("Not done yet");
    const c = card("gym:C")!;
    expect(c.textContent).toContain("Done tonight");
    expect(c.querySelector(".workout-card__line--done")).not.toBeNull();
    expect(c.textContent).not.toContain("Suggested");
    // His starter stretches are cards too, each with its own minutes.
    expect(document.querySelectorAll('[data-workout-card^="stretch:"]').length).toBeGreaterThan(0);
    await checks("workouts any", region.element());
    await shot("360-workouts-any", region.element());

    // ‹ TRAIN goes back to the list.
    await screen.getByRole("button", { name: "Back to TRAIN", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "OPTIONS", exact: true })).toBeVisible();
    expect(region.elements()).toHaveLength(0);
  });

  it("25 min hides the 45-minute routine; nothing in 15 min names the shortest; the chip starts at Any each time", async () => {
    await seed();
    const screen = await render(<TrainScreen />);
    const shortcuts = screen.getByRole("group", { name: "Training shortcuts" });
    await expect.element(shortcuts).toBeVisible();
    // Workouts leads the shortcut row.
    expect(shortcuts.element().querySelector("button")?.textContent).toBe("Workouts");
    await shot("360-train-shortcuts", shortcuts.element());
    await shortcuts.getByRole("button", { name: "Workouts", exact: true }).click();
    const region = workouts(screen);
    await expect.element(region.getByText("Long day", { exact: true })).toBeVisible();
    expect(card("gym:A")!.textContent).toContain("about 25 min");

    await region.getByRole("button", { name: "25 minutes" }).click();
    await expect.element(region.getByRole("button", { name: "25 minutes" })).toHaveAttribute("aria-pressed", "true");
    expect(shownCards()).not.toContain("Long day");
    expect(shownCards()).toEqual(expect.arrayContaining(["Workout A", "Workout B", "Workout C"]));
    await checks("workouts 25", region.element());
    await shot("360-workouts-25", region.element());

    await region.getByRole("button", { name: "60 minutes" }).click();
    expect(shownCards()).toContain("Long day");

    await screen.getByRole("button", { name: "Back to TRAIN", exact: true }).click();
    await screen.getByRole("group", { name: "Training shortcuts" }).getByRole("button", { name: "Workouts", exact: true }).click();
    await expect.element(workouts(screen).getByRole("button", { name: "Any time" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(workouts(screen).getByText("Long day", { exact: true })).toBeVisible();
  });

  it("15 min shows only what fits in 15 (the nothing-fits line is unit tested)", async () => {
    await seed();
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Workouts");
    const region = workouts(screen);
    await expect.element(region.getByText("Long day", { exact: true })).toBeVisible();
    await region.getByRole("button", { name: "15 minutes" }).click();
    expect(shownCards()).not.toContain("Workout A");
    expect(shownCards()).not.toContain("Long day");
  });

  it("START on a card starts that routine through its usual start", async () => {
    await seed();
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Workouts");
    const region = workouts(screen);
    await expect.element(region.getByText("Long day", { exact: true })).toBeVisible();
    await region.getByRole("button", { name: "25 minutes" }).click();
    await region.getByRole("button", { name: "Start Workout B", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeVisible();
    await expect.poll(async () => (await getActiveWorkoutSession())?.templateId).toBe("B");
    expect((await getActiveWorkoutSession())?.sessionType).toBe("STANDARD");

    // While it runs (HIDE keeps it running), the cards still show and START is off.
    await screen.getByRole("button", { name: "HIDE", exact: true }).click();
    await openTrainRow(screen, "Workouts");
    await expect.element(workouts(screen).getByText("A workout is running.")).toBeVisible();
    await expect.element(workouts(screen).getByText("Long day", { exact: true })).toBeVisible();
    const starts = workouts(screen).getByRole("button", { name: /^Start / }).elements() as HTMLButtonElement[];
    expect(starts.length).toBeGreaterThan(3);
    expect(starts.every((b) => b.disabled)).toBe(true);
  });
});
