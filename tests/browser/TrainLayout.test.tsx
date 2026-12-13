import { captureDesignSurface } from "./helpers/designAudit";
import { openTrainOptions } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { startRunningAtLevel } from "../../src/application/runningCommands";
import { getActiveWorkoutSession, getPerformedSets } from "../../src/application/trainQueries";
import { db } from "../../src/persistence/db";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";
import { holdToConfirm } from "./helpers/hold";

/**
 * GRAYSON-TRAIN-LAYOUT-001: TRAIN in three clean moments. Before (A · B · C and one red START, "Or start" under it,
 * one list), during (Gym Mode is the workout: one exercise, prefilled numbers, one red DONE SET), after (one end card),
 * and the library as one list. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots (the acceptance steps at 360 px,
 * and each screen at 320, 360 and 412 px).
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
const settle = (ms = 150) => new Promise<void>((r) => setTimeout(r, ms));
type Screen = Awaited<ReturnType<typeof render>>;

async function shot(name: string) {
  if (!SHOTS) return;
  await settle(250);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** No sideways scroll, every visible control at least 44 px tall, axe clean, at each phone width. */
async function checks(label: string, root: Element = document.body, name?: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 740);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const small = [...root.querySelectorAll<HTMLElement>("button")].filter((b) => b.checkVisibility() && !b.closest("[hidden]") && b.getBoundingClientRect().height < 44)
      .map((b) => b.textContent);
    expect(small, `${label} small targets at ${width}`).toEqual([]);
    const layoutRows = [...root.querySelectorAll<HTMLElement>(".train-list__row, .train-start-row__acts button, .live-list__row")];
    const shortRows = layoutRows.filter((row) => row.checkVisibility() && row.getBoundingClientRect().height < 48);
    expect(shortRows.map((row) => row.textContent), `${label} rows at ${width}`).toEqual([]);
    const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
    if (name) await shot(`${width}-${name}`);
  }
  await page.viewport(360, 740);
}

/** Red buttons a person can see right now (one red per screen, FIELD-AUTHORITY-001). */
const visibleRed = (root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(".btn-primary")].filter((b) => b.checkVisibility() && !b.closest("[hidden]"))
  .map((b) => b.textContent?.trim());

/** A finished earlier session: Machine Chest Press 135 × 10, logged under C so A is suggested next. */
async function seedHistory() {
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  const past = await startWorkout(day.id, "C", "STANDARD");
  await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
  await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
  return day;
}

async function startA(screen: Screen) {
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeVisible();
}

beforeEach(async () => { await page.viewport(360, 740); localStorage.clear(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("GRAYSON-TRAIN-LAYOUT-001 before a workout", { timeout: 90_000 }, () => {
  it("leaves Tab navigation available while the mounted workout is hidden", async () => {
    await seedHistory();
    const screen = await render(<main>
      <button type="button">First visible action</button>
      <button type="button">Second visible action</button>
      <div id="hidden-workout-test"><TrainScreen /></div>
    </main>);
    await startA(screen);
    const workout = document.getElementById("hidden-workout-test")!;
    workout.hidden = true;
    const first = screen.getByRole("button", { name: "First visible action" });
    const second = screen.getByRole("button", { name: "Second visible action" });
    (first.element() as HTMLElement).focus();
    await userEvent.keyboard("{Tab}");
    await expect.poll(() => document.activeElement).toBe(second.element());
  });

  it("opens on A · B · C, the routine and red start controls with Options collapsed; a tap picks another", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    const pick = screen.getByRole("group", { name: "Routine" });
    await expect.element(pick.getByRole("button", { name: "Workout A" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toHaveTextContent("START");
    // Above the fold at 360 × 740: the pick, START and "Or start"; the list starts below.
    const start = screen.getByRole("button", { name: "START WORKOUT" }).element().getBoundingClientRect();
    expect(start.bottom).toBeLessThanOrEqual(740);
    expect(visibleRed()).toEqual(["START", "HOME", "RUN", "STRETCH", "EMPTY"]);
    const options = screen.getByRole("button", { name: "OPTIONS", exact: true });
    await expect.element(options).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("navigation", { name: "Training" }).elements()).toHaveLength(0);
    await checks("start", document.body, "start");
    await options.click();
    expect(screen.getByRole("group", { name: "Training views" }).elements()).toHaveLength(0);
    for (const row of ["Routines", "This week", "Variant and why", "History", "Records", "Progress", "Library"]) {
      await expect.element(screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: new RegExp(`^${row}`) })).toBeVisible();
    }
    await shot("360-options-open");
    await options.click();
    await expect.element(options).toHaveAttribute("aria-expanded", "false");

    // Tap B, then START: one tap each.
    await pick.getByRole("button", { name: "Workout B" }).click();
    await expect.element(pick.getByRole("button", { name: "Workout B" })).toHaveAttribute("aria-pressed", "true");
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();
    await expect.element(screen.getByText("WORKOUT B", { exact: true })).toBeVisible();
    expect((await getActiveWorkoutSession())?.templateId).toBe("B");
  });

  it("the count unfolds the exercise list in place, and looking never starts a session", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    const count = screen.getByRole("button", { name: /exercises · about .* min/ });
    await expect.element(count).toHaveAttribute("aria-expanded", "false");
    await count.click();
    await expect.element(screen.getByRole("list", { name: "Today's exercises" })).toBeVisible();
    await expect.element(screen.getByRole("list", { name: "Today's exercises" }).getByText("Machine Chest Press")).toBeVisible();
    expect(await getActiveWorkoutSession()).toBeUndefined();
  });

  it("Or start: HOME, RUN, STRETCH and EMPTY sit under START in red; EMPTY and RUN each start in one tap", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    const row = screen.getByRole("group", { name: "Or start" });
    for (const name of ["Set up a home workout", "Start the next run", /^Stretch/, "Start an empty workout"]) {
      await expect.element(row.getByRole("button", { name })).toBeVisible();
    }
    expect([...row.element().querySelectorAll("button")].every((b) => b.classList.contains("btn-primary"))).toBe(true);
    expect(visibleRed()).toEqual(["START", "HOME", "RUN", "STRETCH", "EMPTY"]);
    // EMPTY: one tap, a workout with no routine.
    await createCustomExercise({ name: "Cable Curl", muscleGroup: "Arms", equipment: "Cable", repRangeLow: 10, repRangeHigh: 15 });
    await row.getByRole("button", { name: "Start an empty workout" }).click();
    await expect.poll(async () => (await getActiveWorkoutSession())?.templateId ?? null).toBe("");
    await screen.getByRole("button", { name: "ADD EXERCISE", exact: true }).click();
    await screen.getByRole("button", { name: /^Cable Curl/ }).first().click();
    await expect.element(screen.getByRole("dialog", { name: "Workout" }).getByRole("button", { name: "DONE SET" })).toBeVisible();
  });

  it("RUN starts the next planned run in one tap (RunningPanel's own start)", async () => {
    await seedHistory();
    await startRunningAtLevel(null); // GRAYSON-RUN-LEVEL-001: his level is answered, so RUN starts in one tap
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("button", { name: "Start the next run" })).toBeEnabled();
    await screen.getByRole("button", { name: "Start the next run" }).click();
    await expect.poll(async () => (await db.runningSessions.toArray()).some((s) => s.status === "ACTIVE")).toBe(true);
  });

  it("HOME with no home routine yet opens the HOME setup one tap deeper; TRAIN comes back", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "Set up a home workout" }).click();
    await expect.element(screen.getByRole("region", { name: "Home workouts" })).toBeVisible();
    await screen.getByRole("button", { name: "Back to TRAIN" }).click();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });

  it("every row of the list opens its view and comes back to TRAIN, focus on the row", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await openTrainOptions(screen);
    const list = () => screen.getByRole("navigation", { name: "Training" });
    const back = async (name: RegExp | string) => {
      const buttons = screen.getByRole("button", { name });
      await buttons.first().click();
    };
    const visits: [string, () => Promise<void>, () => Promise<void>][] = [
      ["Routines", async () => { await expect.element(screen.getByRole("heading", { name: /Routines/i }).first()).toBeVisible(); }, () => back(/^(CLOSE|BACK|DONE)/)],
      ["This week", async () => { await expect.element(screen.getByText(/week/i).first()).toBeVisible(); }, () => back(/^(CLOSE|BACK|DONE)/)],
      ["Variant and why", async () => { await expect.element(screen.getByRole("group", { name: "Variant" })).toBeVisible(); }, () => back("Back to TRAIN")],
      // GRAYSON-POLISH-001 R8: with no workout running, History and Records go back with ‹ TRAIN.
      ["History", async () => { await expect.element(screen.getByText("TRAINING SUMMARY")).toBeVisible(); }, () => back("Back to TRAIN")],
      ["Records", async () => { await settle(); }, () => back("Back to TRAIN")],
      ["Progress", async () => { await settle(); }, () => back("Back to TRAIN")],
      ["Library", async () => { await expect.element(screen.getByRole("searchbox", { name: "Search exercises" })).toBeVisible(); }, () => back("Back to TRAIN")],
    ];
    for (const [row, opened, close] of visits) {
      await list().getByRole("button", { name: new RegExp(`^${row}`) }).click();
      await opened();
      await shot(`step7-${row.toLowerCase().replace(/\W+/g, "-")}`);
      await close();
      await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
      await expect.poll(() => document.activeElement?.textContent ?? "").toMatch(new RegExp(`^${row}`));
    }
  });
});

describe("GRAYSON-TRAIN-LAYOUT-001 during a workout: Gym Mode is the workout", { timeout: 90_000 }, () => {
  it("opens full screen on the first exercise with last time's numbers filled; DONE SET logs in one tap; the row fixes it", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    // Prefilled from the existing suggestion (last time, 135 × 10).
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toHaveValue(135);
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 repetitions" })).toHaveValue(10);
    await expect.element(screen.getByText("Last time 135 lb × 10")).toBeVisible();
    expect(visibleRed(screen.getByRole("dialog", { name: "Workout" }).element())).toEqual(["DONE SET"]);
    await shot("step2-workout-opens");
    await checks("live", screen.getByRole("dialog", { name: "Workout" }).element(), "live");

    // DONE SET: one tap, through handleLogSet. The rest ring starts and the set shows as a row.
    await screen.getByRole("button", { name: "DONE SET" }).click();
    const session = (await getActiveWorkoutSession())!;
    await expect.poll(async () => (await getPerformedSets(session.id)).map((s) => [s.exerciseId, s.setNumber, s.weight, s.reps])).toEqual([["machine-chest-press", 1, 135, 10]]);
    await expect.element(screen.getByRole("region", { name: "Rest" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    await shot("step3-done-set");
    await checks("live resting", screen.getByRole("dialog", { name: "Workout" }).element(), "live-rest");
    const pain = screen.getByRole("button", { name: "PAIN OR SOMETHING WRONG" }).element().getBoundingClientRect();
    expect(pain.top).toBeGreaterThanOrEqual(0);
    expect(pain.bottom).toBeLessThanOrEqual(740);

    // Tap the row and fix the reps; the fix sticks.
    await screen.getByRole("button", { name: "Fix set 1" }).click();
    const reps = screen.getByRole("spinbutton", { name: /reps/i }).first();
    await userEvent.clear(reps);
    await userEvent.type(reps, "12");
    await shot("step4-fix");
    await screen.getByRole("button", { name: /^SAVE/ }).first().click();
    await expect.poll(async () => (await getPerformedSets(session.id))[0]?.reps).toBe(12);
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 12");
  });

  it("keeps keyboard navigation inside Gym until HIDE", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    const gym = screen.getByRole("dialog", { name: "Workout", exact: true });
    const exit = gym.getByRole("button", { name: "HIDE", exact: true });
    const peek = gym.getByRole("button", { name: /Exercises and finish$/ });
    (peek.element() as HTMLElement).focus();
    await userEvent.keyboard("{Tab}");
    await expect.element(exit).toHaveFocus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(peek).toHaveFocus();
  });

  it("the list opens by the Next peek (tap and swipe up), shows every exercise and jumps; ⋯ opens the exercise sheet", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    const peek = screen.getByRole("button", { name: /Exercises and finish$/ });
    // Swipe up on the peek.
    const box = peek.element().getBoundingClientRect();
    const x = box.left + box.width / 2;
    peek.element().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: x, clientY: box.top + 20, pointerId: 7 }));
    peek.element().dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: x, clientY: box.top - 80, pointerId: 7 }));
    const list = screen.getByRole("dialog", { name: "EXERCISES" });
    await expect.element(list).toBeVisible();
    const names = [...list.getByRole("list", { name: "Today's exercises" }).element().querySelectorAll(".live-list__row")].map((b) => b.getAttribute("aria-label")); // the rows, not DO NEXT / DO LAST
    expect(names.length).toBeGreaterThan(2);
    await shot("step5-list");
    await checks("exercise list", list.element(), "list");
    // Jump to the last exercise.
    const last = names.at(-1)!;
    await list.getByRole("button", { name: last }).click();
    await expect.element(screen.getByRole("heading", { level: 2, name: last.split(" — ")[0]! })).toBeVisible();
    // The button path (tap) opens it too, and ⋯ opens the exercise sheet.
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await expect.element(screen.getByRole("dialog", { name: "EXERCISES" })).toBeVisible();
    await screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "CLOSE" }).click();
    await screen.getByRole("button", { name: /^More for / }).click();
    const sheet = screen.getByRole("dialog", { name: last.split(" — ")[0]!.toUpperCase() });
    await expect.element(sheet).toBeVisible();
    for (const label of [/^SWAP/i, / history$/, /^SKIP SET/]) await expect.element(sheet.getByRole("button", { name: label })).toBeVisible();
    await expect.element(sheet.getByText(/^LAST TIME:/)).toBeVisible();
    await expect.element(sheet.getByText(/^BEST:/)).toBeVisible();
    await checks("exercise sheet", sheet.element(), "sheet");
    await captureDesignSurface("TRAIN · exercise options");
  });

  it("hold COMPLETE from the list: the end card shows the time, what went up and Delta, and DONE returns to TRAIN", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await holdToConfirm(screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "COMPLETE" }));
    await expect.element(screen.getByRole("heading", { name: /^Workout A done/ })).toBeVisible();
    await expect.element(screen.getByRole("group", { name: "What went up" })).toBeVisible();
    // Polish audit R3: the only earlier session was C, so this first A has nothing to compare with, and the next routine
    // is named as the end card's title names it ("Workout B", never "Template B").
    await expect.element(screen.getByRole("group", { name: "What went up" })).toHaveTextContent("Nothing earlier to compare with yet. Next time compares with this one.");
    expect(screen.getByText("Same as last time. That counts.").elements()).toHaveLength(0);
    await expect.element(screen.getByText("Next up: Workout B.", { exact: true })).toBeVisible();
    await captureDesignSurface("TRAIN · finish recap");
    // Sets, exercises and the recap sit behind Details.
    await expect.element(screen.getByText("Details ›")).toBeVisible();
    expect(visibleRed()).toEqual([]);
    // No Garmin workout matched: no Garmin line and no placeholder.
    await settle(300);
    expect(document.querySelector("[data-garmin-matched]")).toBeNull();
    expect(screen.getByText("GARMIN", { exact: true }).elements()).toHaveLength(0);
    await shot("step6-end-card");
    await checks("end card", document.body, "end");
    await screen.getByRole("button", { name: "DONE", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: /^START/ }).first()).toBeVisible();
  });

  it("polish audit R3: a second A with nothing heavier still says Same as last time", async () => {
    const day = await seedHistory();
    const earlier = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, earlier.id, "machine-chest-press", 1, 135, 10);
    await completeWorkout(day.id, earlier.id, "STANDARD", "COMPLETED");
    const screen = await render(<TrainScreen />);
    // The rotation now suggests B; pick A again (one tap), then START.
    const pick = screen.getByRole("group", { name: "Routine" });
    await pick.getByRole("button", { name: "Workout A" }).click();
    await expect.element(pick.getByRole("button", { name: "Workout A" })).toHaveAttribute("aria-pressed", "true");
    await startA(screen);
    expect((await getActiveWorkoutSession())?.templateId).toBe("A");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await holdToConfirm(screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "COMPLETE" }));
    await expect.element(screen.getByRole("heading", { name: /^Workout A done/ })).toBeVisible();
    // An earlier A exists, so the comparison line stays as GRAYSON-TRAIN-LAYOUT decided.
    await expect.element(screen.getByRole("group", { name: "What went up" })).toHaveTextContent("Same as last time. That counts.");
  });

  it("PARTIAL and STOP save as before; HIDE keeps the workout running and RESUME WORKOUT comes back", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    await screen.getByRole("button", { name: "HIDE" }).click();
    await expect.element(screen.getByRole("button", { name: "RESUME WORKOUT" })).toBeVisible();
    expect(visibleRed()).toEqual(["RESUME WORKOUT"]);
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await holdToConfirm(screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL")).toBeInTheDocument();
    await expect.element(screen.getByRole("heading", { name: /^Workout A saved, partial/ })).toBeVisible();
  });

  it("STOP asks first and stops the workout", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    const list = screen.getByRole("dialog", { name: "EXERCISES" });
    await list.getByRole("button", { name: "STOP WORKOUT" }).click();
    await expect.element(list.getByText(/won't count as a completed workout/)).toBeVisible();
    await list.getByRole("button", { name: "STOP WORKOUT" }).last().click();
    await expect.poll(async () => (await getActiveWorkoutSession()) ?? null).toBeNull();
  });

  it("PAIN OR SOMETHING WRONG stays one tap away and still stops the movement", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    await screen.getByRole("button", { name: "PAIN OR SOMETHING WRONG" }).click();
    await expect.element(screen.getByRole("group", { name: "Stop this movement" })).toBeVisible();
    await screen.getByRole("button", { name: "SKIP ITS REMAINING SETS" }).click();
    const session = (await getActiveWorkoutSession())!;
    await expect.poll(async () => (await getPerformedSets(session.id)).filter((s) => s.exerciseId === "machine-chest-press" && s.skipped).length).toBe(3);
  });

  it("when every set is logged, COMPLETE (held) takes DONE SET's place, still one red", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const session = await startWorkout(day.id, "A", "STANDARD");
    const { getRoutineViews } = await import("../../src/application/routineEditQueries");
    const a = (await getRoutineViews()).find((r) => r.templateId === "A")!;
    for (const ex of a.exercises) for (let n = 1; n <= ex.sets; n++) await logSet(day.id, session.id, ex.exerciseId, n, 50, 10);
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByText("Every set is logged.")).toBeVisible();
    expect(screen.getByRole("button", { name: "DONE SET" }).elements()).toHaveLength(0);
    expect(visibleRed(screen.getByRole("dialog", { name: "Workout" }).element())).toEqual(["COMPLETE"]);
  });

  it("the end card shows Garmin's heart rate and calories, marked GARMIN, when X5 has matched a Garmin workout", async () => {
    await seedHistory();
    const screen = await render(<TrainScreen />);
    await startA(screen);
    const session = (await getActiveWorkoutSession())!;
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toBeVisible();
    const { importWorkoutSnapshot } = await import("../../src/application/externalWorkouts");
    const { garminRun, garminWorkoutSnapshot } = await import("../helpers/syntheticGarminWorkouts");
    const from = new Date(Date.parse(session.startedAt) - 60_000).toISOString().replace(/\.\d+Z$/, "Z");
    const to = new Date(Date.now() + 120_000).toISOString().replace(/\.\d+Z$/, "Z");
    await importWorkoutSnapshot(garminWorkoutSnapshot([{ ...garminRun("garmin-lift-1", from, to, null), kind: "STRENGTH", exerciseType: 70 }], Date.now() + 180_000));
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await holdToConfirm(screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "COMPLETE" }));
    await expect.element(screen.getByRole("heading", { name: /^Workout A done/ })).toBeVisible();
    const line = screen.getByText(/137 bpm average · 275 kcal/);
    await expect.element(line).toBeVisible();
    await expect.element(line).toHaveTextContent("GARMIN");
  });
});
