import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn, setPlannedWork } from "../../src/application/commands";
import {
  abandonWorkout,
  completeRecoverySession,
  completeWorkout,
  logSet,
  startWorkout,
} from "../../src/application/trainCommands";
import { archiveCustomExercise, createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { getActiveDay } from "../../src/application/queries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";
import { holdToConfirm } from "./helpers/hold";
import { openTrainOptions, openExerciseList, openExerciseSheet, openTrainRow } from "./helpers/trainLayout";
import { db } from "../../src/persistence/db";

/**
 * BEYOND FIELD ALPHA Phase 2 — first real-browser acceptance layer for
 * TRAIN. There was no browser-level UI coverage for this screen before
 * this checkpoint (only pure copy tests in tests/ui/trainCopy.test.ts
 * and application-layer integration tests in
 * tests/integration/trainWorkout.test.ts / trainProgression.test.ts) —
 * this file exercises the actually-rendered screen through the same
 * real Dexie/real-Chromium stack TodayScreen.test.tsx uses, driving
 * everything through the real UI controls (never hand-constructed DOM
 * fixtures) so it protects both the presentation contract this
 * checkpoint changed and the underlying workout behavior it didn't.
 */

const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
const RED: CheckInValues = { energy: 1, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };

afterEach(() => {
  cleanup();
});

describe("TrainScreen (real browser) — no active session", () => {
  it("is usable with no day/check-in yet: NO CHECK-IN banner + a reachable suggested workout", async () => {
    const screen = await render(<TrainScreen />);

    await expect.element(screen.getByText("Check in for a suggested session.", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "QUICK CHECK-IN (ALL GOOD)" })).toBeVisible();
    // GRAYSON-TRAIN-LAYOUT-001: the default routine is picked in A · B · C; START is reachable.
    await expect.element(screen.getByRole("group", { name: "Routine" }).getByRole("button", { name: "Workout A" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "Workout A", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: /exercises · about .* min/ }).click();
    const bodyAreas = document.querySelector("#train-preview > p")!;
    expect(bodyAreas.textContent).toMatch(/^[A-Z][^A-Z]*$/);
    expect(getComputedStyle(bodyAreas).textTransform).not.toBe("capitalize");
  });

  it("quick check-in clears the NO CHECK-IN banner", async () => {
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "QUICK CHECK-IN (ALL GOOD)" }).click();

    await expect.poll(() => screen.getByText("Check in for a suggested session.", { exact: true }).elements().length).toBe(0);
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });

  it("the pre-session picker is the one dominant surface (.command-surface), not a plain card", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    expect(document.querySelectorAll(".command-surface")).toHaveLength(1);
    expect(document.querySelectorAll(".card--action, .corner-flag")).toHaveLength(0);
  });

  // VISUAL-002: useRedCapacityOverrideGate is shared by TODAY and TRAIN —
  // proving the real-panel/danger-action/secondary-cancel fix on TRAIN's
  // own STANDARD-under-RED call site (handleStart -> guard), the same
  // shared hook TodayScreen's decline-under-RED test proves it on.
  it("starting a STANDARD workout under RED capacity shows the real warning panel and gates START WORKOUT until PROCEED ANYWAY", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, RED);
    const screen = await render(<TrainScreen />);

    await screen.getByRole("button", { name: "START WORKOUT" }).click();

    const panel = document.querySelector(".card--warning");
    expect(panel).not.toBeNull();
    await expect.element(screen.getByText("CONFIRM OVERRIDE", { exact: true })).toBeVisible();
    // Not started yet — still showing the pre-session picker underneath.
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();

    const proceed = screen.getByRole("button", { name: "PROCEED ANYWAY" }).element();
    expect(proceed.className).toContain("btn-danger");
    const cancel = screen.getByRole("button", { name: "CANCEL" }).element();
    expect(cancel.className).toContain("btn-secondary");

    await screen.getByRole("button", { name: "PROCEED ANYWAY" }).click();
    await expect.element(screen.getByText("Exercise 1 of", { exact: false })).toBeVisible();
  });

  it("the suggestion rationale is reachable behind disclosure, not permanently occupying GLANCE depth", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    // <details> keeps its content in the DOM while closed (native
    // show/hide, not a conditional React render), so this checks
    // visibility rather than DOM presence.
    // GRAYSON-TRAIN-LAYOUT-001: one row of TRAIN's list away ("Variant and why"), not on the start screen.
    expect(screen.getByText(/STANDARD: the full session/).elements()).toHaveLength(0);
    await openTrainRow(screen, "Variant and why");
    await expect.element(screen.getByText(/STANDARD: the full session/)).toBeVisible();
  });
});

/**
 * TRAIN-003 (Performance Brief): read-only derived intelligence shown
 * only pre-workout, subordinate to the pre-session .command-surface
 * picker above it (never a second dominant surface — see the "at most
 * one .command-surface" assertions below and in the active-session
 * describe block further down, which is unchanged by this Drop).
 */
/**
 * TODAY-QUICKACTIONS-001 (item 1): PLANNED-WORK-001 shipped
 * PLANNED_WORK_SET's one real affordance on TODAY only — a real gap for
 * the operator whose actual decision moment is opening TRAIN directly on
 * a night shift, never visiting TODAY first. Proves TrainScreen's own
 * PlannedWorkCard calls the exact same setPlannedWork command TODAY uses
 * (never a parallel path), so a declaration made from TRAIN is the same
 * fact a check-in's own evaluate() call sees, regardless of which screen
 * the operator was on when they made it.
 */
describe("TrainScreen (real browser) — PLANNED WORK (TODAY-QUICKACTIONS-001)", () => {
  it("renders the PLANNED WORK toggle pre-session, unanswered, with no day/check-in yet", async () => {
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Planned work");

    await expect.element(screen.getByText("Planning to train today?", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "TRAIN TODAY" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "NOT TODAY" })).toBeVisible();
  });

  it("declaring TRAIN TODAY from TRAIN (never having visited TODAY) records the same PLANNED_WORK_SET fact TODAY's own toggle would", async () => {
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Planned work");

    await screen.getByRole("button", { name: "TRAIN TODAY" }).click();
    // Answered -> the toggle collapses to its settled-state summary row.
    await expect.element(screen.getByText("Training today.", { exact: true })).toBeVisible();

    const day = await getActiveDay();
    expect(day).toBeDefined();
    const { recommendation } = await submitCheckIn(day!.id, GREEN);
    expect(recommendation.kind).toBe("EXECUTE_PLANNED_WORK");
  });

  it("declaring NOT TODAY from TRAIN means a subsequent GREEN check-in does not resolve EXECUTE_PLANNED_WORK", async () => {
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Planned work");

    await screen.getByRole("button", { name: "NOT TODAY" }).click();
    await expect.element(screen.getByText("Not training today.", { exact: true })).toBeVisible();

    const day = await getActiveDay();
    expect(day).toBeDefined();
    const { recommendation } = await submitCheckIn(day!.id, GREEN);
    expect(recommendation.kind).not.toBe("EXECUTE_PLANNED_WORK");
  });

  it("reflects an existing TODAY-made declaration on reload from TRAIN, already collapsed", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    await setPlannedWork(day.id, true);

    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Planned work");
    await expect.element(screen.getByText("Training today.", { exact: true })).toBeVisible();
    expect(screen.getByText("Planning to train today?", { exact: true }).elements()).toHaveLength(0);
  });
});

describe("TrainScreen (real browser) — Performance Brief", () => {
  it("is calm and present with no strength history yet, and does not compete with the dominant picker", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    // FIELD-001: Performance Brief is real Inspect-tier depth, collapsed
    // by default behind the same CollapsibleRow primitive RESET/SHIFT
    // DOWN already use — it does not compete with the dominant picker's
    // own footprint until explicitly opened.
    // GRAYSON-TRAIN-LAYOUT-001: TRAINING SUMMARY folds into History, one row of TRAIN's list away.
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    expect(screen.getByText("TRAINING SUMMARY", { exact: true }).elements()).toHaveLength(0);
    expect(document.querySelectorAll(".command-surface")).toHaveLength(1);

    await openTrainRow(screen, "History");
    await screen.getByText("TRAINING SUMMARY", { exact: true }).click();
    await expect.element(screen.getByText(/Training history will appear here/)).toBeVisible();
    await expect.element(screen.getByText(/Recent training will appear here/)).toBeVisible();
    await expect.element(screen.getByText(/No exercise history yet/)).toBeVisible();
    // Never a dominant surface of its own.
    expect(document.querySelector("details.train-summary .command-surface")).toBeNull();
  });

  it("reports LAST from a real COMPLETED STANDARD session — template, status, working-set count, duration", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const session = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, session.id, "machine-chest-press", 1, 135, 10);
    await logSet(day.id, session.id, "machine-chest-press", 2, 135, 10);
    await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");

    const screen = await render(<TrainScreen />);
    // GRAYSON-TRAIN-LAYOUT-001: History's row names the last session; its full sentence is in TRAINING SUMMARY.
    await openTrainOptions(screen);
    await expect.element(screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: /^History\s*A · / })).toBeVisible();
    await openTrainRow(screen, "History");
    await screen.getByText("TRAINING SUMMARY", { exact: true }).click();
    await expect.element(screen.getByText(/Template A — Completed · 2 working sets/)).toBeVisible();
  });

  it("a RECOVERY session never appears as LAST or in RECENT", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const recovery = await startWorkout(day.id, null, "RECOVERY");
    await completeRecoverySession(day.id, recovery.id, 15);

    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "History");
    await screen.getByText("TRAINING SUMMARY", { exact: true }).click();
    await expect.element(screen.getByText(/Training history will appear here/)).toBeVisible();
    await expect.element(screen.getByText(/Recent training will appear here/)).toBeVisible();
  });

  it("an ABANDONED session appears in RECENT under its own real status, but never as LAST", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const session = await startWorkout(day.id, "A", "STANDARD");
    await abandonWorkout(day.id, session.id, "STANDARD");

    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "History");
    await screen.getByText("TRAINING SUMMARY", { exact: true }).click();
    // Not eligible as LAST — still the calm empty-history copy.
    await expect.element(screen.getByText(/Training history will appear here/)).toBeVisible();
    // But visible, honestly, in RECENT.
    await expect.element(screen.getByText(/Template A — Abandoned/)).toBeVisible();
  });

  it("PROGRESSION exercise detail is reachable behind disclosure and does not collapse Template A and C's shared exercise", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const session = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, session.id, "triceps-pressdown", 1, 50, 12);
    await logSet(day.id, session.id, "triceps-pressdown", 2, 50, 12);
    await completeWorkout(day.id, session.id, "STANDARD", "COMPLETED");

    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "History");
    await screen.getByText("TRAINING SUMMARY", { exact: true }).click();
    await expect.element(screen.getByText("Template A", { exact: true })).not.toBeVisible();
    await screen.getByText("Exercise detail", { exact: true }).click();

    await expect.element(screen.getByText("Template A", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Template C", { exact: true })).toBeVisible();
    // Same exercise, two separate per-template lines — never merged into one.
    const tricepsLines = screen.getByText(/Triceps Pressdown —/).elements();
    expect(tricepsLines.length).toBe(2);
  });

  it("GRAYSON-POLISH-001 R1 and R8: no shortcut repeats START; History and Records go back with ‹ TRAIN between workouts", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    const shortcuts = screen.getByRole("group", { name: "Training shortcuts" });
    await expect.element(shortcuts).toBeVisible();
    for (const gone of ["Home workouts", "Stretch routines", "Running plan"]) {
      expect(shortcuts.getByRole("button", { name: gone, exact: true }).elements(), gone).toHaveLength(0);
    }
    // Home workouts still opens, from OPTIONS' list.
    await openTrainRow(screen, "Home workouts");
    await expect.element(screen.getByRole("region", { name: "Home workouts" })).toBeVisible();
    await screen.getByRole("button", { name: "Back to TRAIN" }).click();
    for (const view of ["History", "Records"] as const) {
      await openTrainRow(screen, view);
      await expect.element(screen.getByRole("heading", { name: view, exact: true })).toBeVisible();
      expect(screen.getByRole("button", { name: "BACK TO WORKOUT" }).elements(), view).toHaveLength(0);
      await screen.getByRole("button", { name: "Back to TRAIN", exact: true }).click();
      await expect.element(screen.getByRole("button", { name: "OPTIONS", exact: true })).toBeVisible();
    }
  });

  it("the Performance Brief is not shown once a workout is active", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();

    expect(screen.getByText("TRAINING SUMMARY", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByRole("navigation", { name: "Training" }).elements()).toHaveLength(0);
  });
});

describe("TrainScreen (real browser) — active STANDARD session", () => {
  async function startStandardWorkout() {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: exercise names now show before START, so callers can't use them to know the
    // session started. Wait for the live set, or the start write can land in the next test's database.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    return screen;
  }
  type S = Awaited<ReturnType<typeof startStandardWorkout>>;
  /** GRAYSON-TRAIN-LAYOUT-001: type the set's numbers, then DONE SET. */
  async function logSetWith(screen: S, n: number, weight: string, reps: string) {
    await screen.getByRole("spinbutton", { name: `Set ${n} weight in pounds` }).fill(weight);
    await screen.getByRole("spinbutton", { name: `Set ${n} repetitions` }).fill(reps);
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: `Fix set ${n}` })).toBeVisible();
  }
  /** SKIP SET lives in the exercise sheet now (⋯). */
  async function skipSet(screen: S, exercise: string, n: number) {
    const sheet = await openExerciseSheet(screen, exercise);
    await sheet.getByRole("button", { name: `SKIP SET ${n}` }).click();
    await expect.element(screen.getByRole("button", { name: `Fix set ${n}` })).toHaveTextContent("skipped");
  }

  it("the active exercise is unmistakable: name, set position, and target are visible", async () => {
    const screen = await startStandardWorkout();

    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toBeVisible();
    await expect.element(screen.getByText("Exercise 1 of 4", { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/Set 1 of 3/)).toBeVisible();
  });

  it("exactly one dominant surface is present during active execution — the current exercise, not the whole session", async () => {
    const screen = await startStandardWorkout();
    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toBeVisible();

    // GRAYSON-TRAIN-LAYOUT-001: the workout is Gym Mode, one exercise full screen; no second surface competes.
    expect(document.querySelectorAll(".gym-mode")).toHaveLength(1);
    expect(document.querySelectorAll(".gym-mode .command-surface")).toHaveLength(0);
    expect(document.querySelectorAll(".card--action, .corner-flag, .exercise-focus")).toHaveLength(0);
  });

  it("logging a set performs the real mutation: weight/reps entered, DONE SET tapped, the set shows as logged", async () => {
    const screen = await startStandardWorkout();
    await logSetWith(screen, 1, "135", "10");

    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
  });

  it("FRICTION-001: the PARTIAL rotation note appears once a set is logged, not before", async () => {
    const screen = await startStandardWorkout();
    let list = await openExerciseList(screen);
    expect(list.getByText(/stay on this workout next time/).elements()).toHaveLength(0);
    // GRAYSON-POLISH-001 R5: between rests the sheet holds the one lock-screen switch, above the Finish heading.
    expect(document.querySelectorAll("[data-lockscreen-switch]")).toHaveLength(1);
    const sheetSwitch = list.element().querySelector("[data-lockscreen-switch]");
    expect(sheetSwitch).not.toBeNull();
    expect(sheetSwitch!.nextElementSibling?.textContent).toBe("Finish");
    await list.getByRole("button", { name: "CLOSE" }).click();
    await skipSet(screen, "Machine Chest Press", 1); // a skip alone doesn't make PARTIAL a real choice
    list = await openExerciseList(screen);
    expect(list.getByText(/stay on this workout next time/).elements()).toHaveLength(0);
    await list.getByRole("button", { name: "CLOSE" }).click();
    await logSetWith(screen, 2, "135", "10");
    list = await openExerciseList(screen);
    await expect.element(list.getByText("PARTIAL finishes early, and you stay on this workout next time.", { exact: true })).toBeVisible();
    // Resting now: the switch is under the rest ring, so the sheet doesn't show a second one,
    // and the Finish heading sits right on the finish buttons.
    await expect.poll(() => document.querySelector(".rest-ring")).not.toBeNull();
    expect(list.element().querySelectorAll("[data-lockscreen-switch]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-lockscreen-switch]")).toHaveLength(1);
    const finishHeading = [...document.querySelectorAll(".section-label")].find((e) => e.textContent === "Finish");
    expect(finishHeading?.nextElementSibling?.classList.contains("live-finish")).toBe(true);
  });

  it("skipping a set records it as SKIPPED, not as a logged weight", async () => {
    const screen = await startStandardWorkout();
    await skipSet(screen, "Machine Chest Press", 1);
    expect(screen.getByRole("button", { name: "Fix set 1" }).element().textContent).not.toMatch(/×/);
  });

  it("the exercise list (Next peek) shows session progression without competing with the execution surface", async () => {
    const screen = await startStandardWorkout();
    await expect.element(screen.getByText(/^Next: Pec Deck/)).toBeVisible();
    const list = await openExerciseList(screen);
    await expect.element(list.getByRole("button", { name: /Machine Chest Press — 0 of 3 sets/ })).toBeVisible();
    await expect.element(list.getByRole("button", { name: /Pec Deck — 0 of 3 sets/ })).toBeVisible();
  });

  it("tapping a different exercise in the list focuses it", async () => {
    const screen = await startStandardWorkout();
    const list = await openExerciseList(screen);
    await list.getByRole("button", { name: /Pec Deck — 0 of 3 sets/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Pec Deck", exact: true })).toBeVisible();
    await expect.element(screen.getByText("Exercise 2 of 4", { exact: true })).toBeVisible();
  });

  it("COULDN'T START stops immediately with nothing logged (no destructive confirm for a no-op)", async () => {
    const screen = await startStandardWorkout();
    const list = await openExerciseList(screen);
    await expect.element(list.getByRole("button", { name: "COULDN'T START" })).toBeVisible();

    await list.getByRole("button", { name: "COULDN'T START" }).click();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });

  it("STOP WORKOUT requires confirmation once something has actually been logged", async () => {
    const screen = await startStandardWorkout();
    await skipSet(screen, "Machine Chest Press", 1);
    const list = await openExerciseList(screen);

    await expect.element(list.getByRole("button", { name: "STOP WORKOUT" })).toBeVisible();
    await list.getByRole("button", { name: "STOP WORKOUT" }).click();
    await expect.element(list.getByText(/won't count as a completed workout/)).toBeVisible();
    await expect.element(list.getByRole("button", { name: "KEEP GOING" })).toBeVisible();

    await list.getByRole("button", { name: "KEEP GOING" }).click();
    expect(screen.getByText(/won't count as a completed workout/).elements()).toHaveLength(0);
  });

  it("PARTIAL produces a completion summary, dismissible back to the picker", async () => {
    const screen = await startStandardWorkout();
    await skipSet(screen, "Machine Chest Press", 1);

    const list = await openExerciseList(screen);
    await holdToConfirm(list.getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
    await expect.element(screen.getByRole("heading", { name: /^Workout A saved, partial/ })).toBeVisible();
    // GRAYSON-POLISH-001 R3: a live workout's end card shows the time the timer ran, at least a minute, never
    // "time not recorded". R4: the feel chips read in plain words, no hashtags.
    await expect.element(screen.getByRole("heading", { name: /^Workout A saved, partial · 1 min$/ })).toBeVisible();
    const feel = screen.getByRole("group", { name: "How did it feel" });
    await expect.element(feel.getByRole("button", { name: "Felt strong", exact: true })).toBeVisible();
    expect(feel.element().textContent).not.toContain("#");

    await screen.getByRole("button", { name: "DONE", exact: true }).click();
    expect(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true }).elements()).toHaveLength(0);
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });

  /**
   * SUIT-002 (TRAIN INPUT VELOCITY): direct weight/reps entry made a
   * first-class interaction. Each test below exercises one required
   * behavior from the Drop's test plan against the real rendered DOM —
   * never a hand-constructed fixture — so a regression here means a real
   * device would show it too.
   */
  it("weight and reps inputs expose accessible names identifying set number, weight, and reps, with mobile keyboard hints", async () => {
    const screen = await startStandardWorkout();

    const weightInput = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });
    const repsInput = screen.getByRole("spinbutton", { name: "Set 1 repetitions" });
    await expect.element(weightInput).toBeVisible();
    await expect.element(repsInput).toBeVisible();

    expect(weightInput.element().getAttribute("inputmode")).toBe("decimal");
    expect(repsInput.element().getAttribute("inputmode")).toBe("numeric");
  });

  it("a prefilled weight value can be replaced directly after focus, without deleting it first", async () => {
    const screen = await startStandardWorkout();
    await logSetWith(screen, 1, "135", "10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();

    // Set 2 prefills from the just-logged Set 1 (same exercise, this
    // session) — a populated field, not an empty one.
    const weightInput = screen.getByRole("spinbutton", { name: "Set 2 weight in pounds" });
    await expect.element(weightInput).toHaveValue(135);

    // Real keystrokes via userEvent.type (not .fill): focusing selects the prefilled value, so typing replaces it.
    await userEvent.type(weightInput, "77");
    await expect.element(weightInput).toHaveValue(77);
  });

  it("typing into weight/reps does not log a set automatically", async () => {
    const screen = await startStandardWorkout();
    const weightInput = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });
    const repsInput = screen.getByRole("spinbutton", { name: "Set 1 repetitions" });

    await userEvent.type(weightInput, "185");
    await userEvent.type(repsInput, "8");

    expect(screen.getByRole("button", { name: "Fix set 1" }).elements()).toHaveLength(0);
    await expect.element(screen.getByText(/Set 1 of 3/)).toBeVisible();
  });

  it("DONE SET records the entered weight and reps exactly once", async () => {
    const screen = await startStandardWorkout();
    const weightInput = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });
    const repsInput = screen.getByRole("spinbutton", { name: "Set 1 repetitions" });

    await userEvent.type(weightInput, "185");
    await userEvent.type(repsInput, "8");
    await screen.getByRole("button", { name: "DONE SET" }).click();

    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("185 lb × 8");
    expect(screen.getByRole("button", { name: "Fix set 1" }).elements()).toHaveLength(1);
    const session = await db.workoutSessions.filter((x) => x.status === "ACTIVE").first();
    expect((await db.performedSets.where("sessionId").equals(session!.id).toArray()).map((x) => [x.weight, x.reps])).toEqual([[185, 8]]);
  });

  it("the -/+ steppers still adjust weight and reps (secondary precision controls preserved)", async () => {
    const screen = await startStandardWorkout();
    const repsInput = screen.getByRole("spinbutton", { name: "Set 1 repetitions" });

    await screen.getByRole("button", { name: "Increase set 1 repetitions" }).click();
    await expect.element(repsInput).toHaveValue(1);
    await screen.getByRole("button", { name: "Increase set 1 repetitions" }).click();
    await expect.element(repsInput).toHaveValue(2);
    await screen.getByRole("button", { name: "Decrease set 1 repetitions" }).click();
    await expect.element(repsInput).toHaveValue(1);
  });

  it("repeating last time's set stays one tap: the numbers are prefilled and DONE SET logs them exactly", async () => {
    const screen = await startStandardWorkout();
    await logSetWith(screen, 1, "135", "10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();

    // GRAYSON-TRAIN-LAYOUT-001: SAME AS LAST TIME becomes the prefill; the one tap is DONE SET.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 2 weight in pounds" })).toHaveValue(135);
    await expect.element(screen.getByRole("spinbutton", { name: "Set 2 repetitions" })).toHaveValue(10);
    await screen.getByRole("button", { name: "DONE SET" }).click();

    await expect.element(screen.getByRole("button", { name: "Fix set 2" })).toHaveTextContent("135 lb × 10");
    await expect.element(screen.getByText(/Set 3 of 3/)).toBeVisible();
  });

  it("clearing a field to empty mid-entry does not create a false set", async () => {
    const screen = await startStandardWorkout();
    const weightInput = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });

    await userEvent.type(weightInput, "185");
    await expect.element(weightInput).toHaveValue(185);

    await userEvent.clear(weightInput);
    await expect.element(weightInput).not.toHaveValue();

    expect(screen.getByRole("button", { name: "Fix set 1" }).elements()).toHaveLength(0);
    await expect.element(screen.getByText(/Set 1 of 3/)).toBeVisible();
  });

  /**
   * VISUAL-001 (Hybrid Foundation): the one earned-salience moment this
   * Drop adds to active TRAIN. Ordinary repeated logging (every set here
   * except the one just logged) must stay exactly as quiet as before.
   */
  it("the set just logged this session earns a one-shot salience flash — earlier logged sets do not", async () => {
    const screen = await startStandardWorkout();
    await logSetWith(screen, 1, "135", "10");
    const set1Row = screen.getByRole("button", { name: "Fix set 1" }).element();
    expect(set1Row.className).toContain("set-earned");

    // Logging set 2 moves the earned flash — set 1 is no longer "just logged."
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 2" })).toHaveTextContent("135 lb × 10");

    expect(screen.getByRole("button", { name: "Fix set 1" }).element().className).not.toContain("set-earned");
    expect(screen.getByRole("button", { name: "Fix set 2" }).element().className).toContain("set-earned");
  });

  /**
   * VISUAL-001 review correction: jumping to another exercise unmounts the previous exercise's set rows entirely and
   * remounts whichever exercise is selected; the one-shot flash must not replay for a set that wasn't just logged.
   */
  it("navigating away and back to an exercise does not replay the flash on an already-logged set", async () => {
    const screen = await startStandardWorkout();
    await logSetWith(screen, 1, "135", "10");
    expect(screen.getByRole("button", { name: "Fix set 1" }).element().className).toContain("set-earned");

    // Navigate away via the exercise list — Machine Chest Press's rows unmount while Pec Deck is focused.
    let list = await openExerciseList(screen);
    await list.getByRole("button", { name: /Pec Deck — 0 of 3 sets/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Pec Deck", exact: true })).toBeVisible();

    // Navigate back — the logged row remounts fresh.
    list = await openExerciseList(screen);
    await list.getByRole("button", { name: /Machine Chest Press — 1 of 3 sets/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 10");
    expect(screen.getByRole("button", { name: "Fix set 1" }).element().className).not.toContain("set-earned");
  });

  it("a SKIPPED set never earns the salience flash", async () => {
    const screen = await startStandardWorkout();
    await skipSet(screen, "Machine Chest Press", 1);
    expect(screen.getByRole("button", { name: "Fix set 1" }).element().className).not.toContain("set-earned");
  });

  it("the dominant execution surface carries the one earned structural cut, not the list rows", async () => {
    const screen = await startStandardWorkout();
    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toBeVisible();

    // The Next peek and the ghost set carry the foundation's cut corners; the list rows stay plain.
    expect(getComputedStyle(document.querySelector(".gym-mode__peek")!).clipPath).not.toBe("none");
    const list = await openExerciseList(screen);
    expect(getComputedStyle(list.element().querySelector(".live-list__row")!).clipPath).toBe("none");
  });

  it("DONE SET is filled with the red accent token (LAUNCH-VISION-001), and stays the most visually prominent control", async () => {
    const screen = await startStandardWorkout();
    const done = screen.getByRole("button", { name: "DONE SET" });
    // The advisory read settles a moment after the live set shows: wait for DONE SET to be enabled.
    await expect.element(done).toBeEnabled();
    const doneBg = getComputedStyle(done.element()).backgroundColor;
    expect(doneBg).not.toBe("rgb(242, 242, 242)"); // was the VISUAL-001 neutral fill
    expect(doneBg).toBe("rgb(208, 20, 27)"); // var(--accent) = HUD-001's one red

    // EXIT and the steppers stay dark and quiet beside it.
    expect(getComputedStyle(screen.getByRole("button", { name: "EXIT" }).element()).backgroundColor).not.toBe(doneBg);
    expect(getComputedStyle(screen.getByRole("button", { name: "Increase set 1 weight" }).element()).backgroundColor).not.toBe(doneBg);
  });
});

/**
 * TRAIN-CREATE-003: the operator's saved CustomExercise library is now
 * offered as a substitution quick-pick, alongside (never replacing) the
 * existing recent-substitution history — substitutedName stays a plain
 * free-text string either way.
 */
describe("TrainScreen (real browser) — CustomExercise substitution suggestions (TRAIN-CREATE-003)", () => {
  async function startStandardWorkout() {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // GRAYSON-TRAIN-LAYOUT-001: substitution lives in the exercise sheet (⋯).
    await openExerciseSheet(screen, "Machine Chest Press");
    await screen.getByText("Progression and substitution", { exact: true }).click();
    return screen;
  }

  it("a saved CustomExercise appears as a substitution suggestion", async () => {
    await createCustomExercise({
      name: "Chest Supported Row",
      muscleGroup: "Back",
      equipment: "Machine",
      repRangeLow: 8,
      repRangeHigh: 12,
    });

    const screen = await startStandardWorkout();
    await expect.element(screen.getByRole("heading", { name: "Machine Chest Press", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Chest Supported Row" })).toBeVisible();
  });

  it("tapping a CustomExercise suggestion fills the substitution field", async () => {
    await createCustomExercise({
      name: "Chest Supported Row",
      muscleGroup: "Back",
      equipment: "Machine",
      repRangeLow: 8,
      repRangeHigh: 12,
    });

    const screen = await startStandardWorkout();
    await screen.getByRole("button", { name: "Chest Supported Row" }).click();
    await expect.element(screen.getByPlaceholder("Substitute exercise (optional)")).toHaveValue("Chest Supported Row");
  });

  it("an archived CustomExercise does not appear as a suggestion", async () => {
    const exercise = await createCustomExercise({
      name: "Chest Supported Row",
      muscleGroup: "Back",
      equipment: "Machine",
      repRangeLow: 8,
      repRangeHigh: 12,
    });
    await archiveCustomExercise(exercise.id);

    const screen = await startStandardWorkout();
    await expect.element(screen.getByRole("textbox", { name: "Substitute exercise (optional)" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Chest Supported Row" }).elements()).toHaveLength(0);
  });

  it("a CustomExercise name already present in recent substitutions is not duplicated", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const firstSession = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, firstSession.id, "machine-chest-press", 1, 100, 10, "Chest Supported Row");
    await completeWorkout(day.id, firstSession.id, "STANDARD", "PARTIAL");
    await createCustomExercise({
      name: "Chest Supported Row",
      muscleGroup: "Back",
      equipment: "Machine",
      repRangeLow: 8,
      repRangeHigh: 12,
    });

    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    await openExerciseSheet(screen, "Machine Chest Press");
    await screen.getByText("Progression and substitution", { exact: true }).click();
    await expect.poll(() => screen.getByRole("button", { name: "Chest Supported Row" }).elements().length).toBe(1);
  });
});

describe("TrainScreen (real browser) — TRAIN-WAVE-A: Persistent Rest + Set Commit Choreography", () => {
  async function startStandardWorkout() {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: exercise names now show before START, so callers can't use them to know the
    // session started. Wait for the live set, or the start write can land in the next test's database.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    return screen;
  }

  async function logFirstSet(screen: Awaited<ReturnType<typeof startStandardWorkout>>) {
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("135");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 10");
  }
  /** GRAYSON-TRAIN-LAYOUT-001: SKIP SET is in the exercise sheet. */
  async function skipFirstSet(screen: Awaited<ReturnType<typeof startStandardWorkout>>) {
    const sheet = await openExerciseSheet(screen, "Machine Chest Press");
    await sheet.getByRole("button", { name: "SKIP SET 1" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("skipped");
  }

  it("committing a set automatically starts a real, counting-down rest timer", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);

    await expect.element(screen.getByText("RESTING", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "SKIP REST" })).toBeVisible();
  });

  it("skipping a set does not start rest", async () => {
    const screen = await startStandardWorkout();
    await skipFirstSet(screen);

    expect(screen.getByText("RESTING", { exact: true }).elements()).toHaveLength(0);
  });

  /** Reads the rest widget's current "M:SS" readout as a total-seconds number. */
  function readRestSeconds(screen: Awaited<ReturnType<typeof startStandardWorkout>>): number {
    const text = screen.getByText(/^\d+:\d{2}$/).first().element().textContent ?? "";
    const [minutes, seconds] = text.split(":").map(Number);
    return minutes! * 60 + seconds!;
  }

  it("± adjusts the remaining rest time", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    await expect.element(screen.getByText(/^\d+:\d{2}$/).first()).toBeVisible();
    // Deltas, not absolute values — wall-clock time elapsed since the
    // rest timer started (real seconds pass between each step in a real
    // browser) makes an exact absolute "M:SS" assertion timing-sensitive
    // in exactly the way this Drop's own CI-flake investigation warns
    // against. A tolerance of 1s absorbs a render landing right on a
    // seconds-boundary without weakening what's actually being proven.
    const beforeAdd = readRestSeconds(screen);

    await screen.getByRole("button", { name: "Add 15 seconds to rest" }).click();
    await expect.poll(() => readRestSeconds(screen)).toBeGreaterThanOrEqual(beforeAdd + 14);
    const afterAdd = readRestSeconds(screen);
    expect(afterAdd).toBeLessThanOrEqual(beforeAdd + 16);

    await screen.getByRole("button", { name: "Subtract 15 seconds from rest" }).click();
    await screen.getByRole("button", { name: "Subtract 15 seconds from rest" }).click();
    await expect.poll(() => readRestSeconds(screen)).toBeLessThanOrEqual(afterAdd - 28);
    expect(readRestSeconds(screen)).toBeGreaterThanOrEqual(afterAdd - 32);
  });

  it("SKIP REST ends rest immediately", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    await expect.element(screen.getByText("RESTING", { exact: true })).toBeVisible();

    await screen.getByRole("button", { name: "SKIP REST" }).click();
    await expect.element(screen.getByText("RESTING", { exact: true })).not.toBeInTheDocument();
    await expect.element(screen.getByRole("button", { name: "SKIP REST" })).not.toBeInTheDocument();
  });

  it("removing the just-logged set (its row, REMOVE SET) clears its rest, and the input is ready for re-entry", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    await expect.element(screen.getByText("RESTING", { exact: true })).toBeVisible();

    // GRAYSON-TRAIN-LAYOUT-001: routine logs are quiet; the row opens the fix sheet, where REMOVE SET and its Undo live.
    await screen.getByRole("button", { name: "Fix set 1" }).click();
    await holdToConfirm(screen.getByRole("button", { name: "REMOVE SET" }));
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).not.toBeInTheDocument();
    await expect.element(screen.getByText("RESTING", { exact: true })).not.toBeInTheDocument();
    await expect.element(screen.getByText(/Set 1 of 3/)).toBeVisible();

    // Re-entry works exactly as it would for a set never logged.
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("140");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("8");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("140 lb × 8");
  });

  it("routine logs stay quiet: no UNDO after a set; every logged set, not only the last, is one tap to fix", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    expect(screen.getByRole("button", { name: "UNDO" }).elements()).toHaveLength(0);

    await screen.getByRole("button", { name: "DONE SET" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 2" })).toHaveTextContent("135 lb × 10");

    expect(screen.getByRole("button", { name: "UNDO" }).elements()).toHaveLength(0);
    // The earlier set still opens its fix sheet in one tap.
    await screen.getByRole("button", { name: "Fix set 1" }).click();
    await expect.element(screen.getByRole("button", { name: "REMOVE SET" })).toBeVisible();
  });

  it("the rest ring keeps its controls in reach the whole rest (it no longer compresses after inactivity)", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    await expect.element(screen.getByRole("button", { name: "SKIP REST" })).toBeVisible();

    // GRAYSON-TRAIN-LAYOUT-001: the ring replaced the compressing widget; 9 s later −15, +15 and SKIP are still there.
    await new Promise((r) => setTimeout(r, 9000));
    for (const name of ["SKIP REST", "Add 15 seconds to rest", "Subtract 15 seconds from rest"]) {
      await expect.element(screen.getByRole("button", { name })).toBeVisible();
    }
    expect(screen.getByRole("button", { name: "Expand rest timer controls" }).elements()).toHaveLength(0);
    await expect.element(screen.getByRole("region", { name: "Rest" })).toBeVisible();
  });

  it("the expanded rest widget passes real WCAG AA color-contrast (rule enabled, not exempted)", async () => {
    const screen = await startStandardWorkout();
    await logFirstSet(screen);
    await expect.element(screen.getByRole("button", { name: "SKIP REST" })).toBeVisible();

    const el = document.querySelector(".rest-ring");
    expect(el).not.toBeNull();
    const results = await axe.run(el!, { runOnly: ["color-contrast"] });
    expect(results.violations).toEqual([]);
  });

  it("a COMPLETED closure gets the distinguished Workout Secured treatment", async () => {
    const screen = await startStandardWorkout();
    await skipFirstSet(screen);
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "COMPLETE" }));
    await expect.element(screen.getByText("WORKOUT COMPLETE", { exact: true })).toBeInTheDocument();
    await expect.element(screen.getByRole("heading", { name: /^Workout A done/ })).toBeVisible();
    expect(document.querySelector(".workout-secured")).not.toBeNull();
  });

  it("a PARTIAL closure does not get the distinguished Workout Secured treatment", async () => {
    const screen = await startStandardWorkout();
    await skipFirstSet(screen);
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
    expect(document.querySelector(".workout-secured")).toBeNull();
  });
});

describe("TrainScreen (real browser) — GRAYSON-TRAIN-LAYOUT-001 A · B · C replaces CHANGE (amends DECLUTTER-001)", () => {
  it("shows the current choice and START WORKOUT with nothing to unfold first; the variant and why are one row away", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    await expect.element(screen.getByRole("group", { name: "Routine" }).getByRole("button", { name: "Workout A" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    expect(screen.getByRole("button", { name: "CHANGE", exact: true }).elements()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "RECOVERY", exact: true }).elements()).toHaveLength(0);

    // START comes before TRAIN's list, where "Variant and why" lives.
    const start = screen.getByRole("button", { name: "START WORKOUT" }).element();
    await openTrainOptions(screen);
    const why = screen.getByRole("button", { name: /^Variant and why/ }).element();
    expect(start.compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a tap on B and a variant choice update what START WORKOUT starts", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    await screen.getByRole("group", { name: "Routine" }).getByRole("button", { name: "Workout B" }).click();
    await openTrainRow(screen, "Variant and why");
    await screen.getByRole("button", { name: "REDUCED", exact: true }).click();
    await screen.getByRole("button", { name: "Back to TRAIN" }).click();

    await expect.element(screen.getByRole("button", { name: /exercises · about .* min · REDUCED/ })).toBeVisible();
    await openTrainOptions(screen);
    await expect.element(screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: /^Variant and why\s*REDUCED/ })).toBeVisible();
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByText("WORKOUT B · REDUCED", { exact: true })).toBeVisible();
  });
});

describe("TrainScreen (real browser) — DECLUTTER-001 one set at a time", () => {
  it("only the current set has inputs and a DONE SET button; logging advances", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();

    expect(screen.getByRole("button", { name: "DONE SET" }).elements()).toHaveLength(1);
    expect(screen.getByRole("spinbutton", { name: "Set 2 weight in pounds" }).elements()).toHaveLength(0);
    await expect.element(screen.getByText(/^Set 1 of 3/)).toBeVisible();

    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("135");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET" }).click();

    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 10");
    await expect.element(screen.getByText(/^Set 2 of 3/)).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).elements()).toHaveLength(0);
    expect(screen.getByRole("spinbutton", { name: "Set 3 weight in pounds" }).elements()).toHaveLength(0);
  });
});

describe("TrainScreen (real browser) — RECOVERY session", () => {
  it("starting RECOVERY shows the duration control, and ending it returns to the picker", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);

    await openTrainRow(screen, "Variant and why");
    await screen.getByRole("button", { name: "RECOVERY", exact: true }).click();
    await screen.getByRole("button", { name: "Back to TRAIN" }).click();
    await screen.getByRole("button", { name: "START WORKOUT" }).click();

    await expect.element(screen.getByText("RECOVERY — IN PROGRESS", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "END RECOVERY" })).toBeVisible();

    await screen.getByRole("button", { name: "END RECOVERY" }).click();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  });
});

describe("TrainScreen (real browser) — narrow phone widths", () => {
  // A few px of tolerance, not zero: the same self-hosted font files can
  // still shape to a slightly different sub-pixel-rounded advance width
  // between platforms' text-rasterizers (observed: this exact suite
  // measured cleanly under width locally on Windows/Chromium but landed
  // a few px over on CI's Linux/Chromium for the busiest active-execution
  // case) — real cross-platform text-shaping variance, not a layout bug
  // or a flaky timing race (expect.poll already retries past any
  // font-swap settle time). Not perceptible as an actual scrollbar/
  // overflow on a real device at this margin.
  const OVERFLOW_TOLERANCE_PX = 5;

  it.each([320, 360, 375, 412])("has no horizontal overflow at %ipx (pre-session picker)", async (width) => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);

    await page.viewport(width, 800);
    const screen = await render(<TrainScreen />);
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();

    await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(width + OVERFLOW_TOLERANCE_PX);
  });

  it.each([320, 360, 375])("has no horizontal overflow at %ipx (active execution, Gym Mode with the Next peek)", async (width) => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);

    await page.viewport(width, 800);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();

    await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(width + OVERFLOW_TOLERANCE_PX);
  });
});

describe("TrainScreen (real browser) — accessibility", () => {
  it("the rendered workout (Gym Mode, the active exercise) passes real WCAG AA color-contrast (rule enabled, not exempted)", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    // .command-surface carries .fade-in (a one-shot mount animation, see
    // global.css's beyond-fade-in keyframes) — settle past --motion-base
    // (220ms) so axe measures steady-state contrast, not a mid-fade frame.
    await new Promise((resolve) => setTimeout(resolve, 300));

    const el = document.querySelector(".gym-mode");
    expect(el).not.toBeNull();
    const results = await axe.run(el!, { runOnly: ["color-contrast"] });
    expect(results.violations).toEqual([]);
  });

  it("the rendered exercise name passes real WCAG AA color-contrast (rule enabled, not exempted)", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 300));

    const el = document.querySelector(".gym-mode__name");
    expect(el).not.toBeNull();
    const results = await axe.run(el!, { runOnly: ["color-contrast"] });
    expect(results.violations).toEqual([]);
  });
});

describe("TrainScreen (real browser) — Drop 4 live PRs, summary, hold-to-finish", () => {
  afterEach(() => {
    cleanup();
  });

  /**
   * A finished earlier session with Machine Chest Press 135 lb x 10. It's
   * logged under template C so the rotation suggests A (which opens on that
   * exercise) next — records compare by exercise, whatever the template.
   */
  async function seedHistoryAndStart() {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    const past = await startWorkout(day.id, "C", "STANDARD");
    await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
    await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    // REAL-DATA-001: the exercise names show before START too; wait for the live set instead.
    await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
    return screen;
  }

  async function logSetViaInputs(screen: Awaited<ReturnType<typeof render>>, weight: string, reps: string) {
    const weightInput = screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" });
    const repsInput = screen.getByRole("spinbutton", { name: "Set 1 repetitions" });
    await userEvent.clear(weightInput);
    await userEvent.type(weightInput, weight);
    await userEvent.clear(repsInput);
    await userEvent.type(repsInput, reps);
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
  }

  it("a heavier set than ever shows a quiet outlined PR tag right under it, with no sound and no PR-specific vibration", async () => {
    const vibrate = vi.fn();
    const realVibrate = navigator.vibrate;
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    const play = vi.spyOn(HTMLMediaElement.prototype, "play");
    try {
      const screen = await seedHistoryAndStart();
      await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeVisible();
      expect(vibrate).toHaveBeenCalledExactlyOnceWith(20);
      vibrate.mockClear();
      await logSetViaInputs(screen, "145", "6");
      await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("145 lb × 6");
      await expect.element(screen.getByText("heaviest yet (145 lb)", { exact: true })).toBeVisible();
      // PR-CARDS-001: a 1px red outline, no fill.
      const tag = document.querySelector(".pr-line .pr-tag")!;
      expect(tag.textContent).toBe("PR");
      const style = getComputedStyle(tag);
      expect(style.borderTopWidth).toBe("1px");
      expect(style.borderTopColor).toBe("rgb(208, 20, 27)");
      expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
      expect(document.querySelector("audio")).toBeNull();
      // FEEL-001: every logged set taps once (the DONE SET haptic); a PR adds nothing of its own.
      expect(vibrate).toHaveBeenCalledOnce();
      expect(vibrate).toHaveBeenCalledWith(20);
      expect(play).not.toHaveBeenCalled();
    } finally {
      play.mockRestore();
      Object.defineProperty(navigator, "vibrate", { value: realVibrate, configurable: true });
    }
  });

  it("matching the best so far is not a PR, and says nothing about it", async () => {
    const screen = await seedHistoryAndStart();
    await logSetViaInputs(screen, "135", "10");
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 lb × 10");
    expect(document.querySelector(".pr-line")).toBeNull();
  });

  it("removing the set (its row, REMOVE SET) removes the PR line with it", async () => {
    const screen = await seedHistoryAndStart();
    await logSetViaInputs(screen, "135", "12");
    await expect.element(screen.getByText("most reps at 135 lb (12)", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Fix set 1" }).click();
    await holdToConfirm(screen.getByRole("button", { name: "REMOVE SET" }));
    await expect.poll(() => document.querySelector(".pr-line")).toBeNull();
  });

  it("the finish summary lists the session's PRs and total volume", async () => {
    const screen = await seedHistoryAndStart();
    await logSetViaInputs(screen, "145", "6");
    await expect.element(screen.getByText("heaviest yet (145 lb)", { exact: true })).toBeVisible();
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "PARTIAL" }));

    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
    // GRAYSON-TRAIN-LAYOUT-001: the record leads under WHAT WENT UP; volume is behind Details.
    await expect.element(screen.getByRole("group", { name: "What went up" }).getByText("Record: Machine Chest Press: heaviest yet (145 lb)")).toBeVisible();
    await screen.getByText("Details ›", { exact: true }).click();
    await expect.element(screen.getByText("Total lifted: 870 lb", { exact: true })).toBeVisible();
  });

  it("REDESIGN-001: TRAIN → RECORDS leads with each exercise best and retains every PR in history", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);
    for (const [weight, reps] of [[135, 10], [145, 6], [145, 8]] as const) {
      const s = await startWorkout(day.id, "C", "STANDARD");
      await logSet(day.id, s.id, "machine-chest-press", 1, weight, reps);
      await completeWorkout(day.id, s.id, "STANDARD", "COMPLETED");
    }
    const screen = await render(<TrainScreen />);
    await openTrainRow(screen, "Records");
    await expect.element(screen.getByRole("heading", { name: "Records" })).toBeVisible();
    await expect
      .poll(() => [...document.querySelectorAll(".record-card .card-body")].map((el) => el.textContent))
      .toEqual(["Most reps at 145 lb: 8"]);
    await screen.getByText("Every personal record · 2", { exact: true }).click();
    await expect.element(screen.getByRole("button", { name: /Machine Chest Press · Heaviest: 145 lb × 6/ })).toBeVisible();
    expect(document.querySelectorAll(".record-card .pr-tag")).toHaveLength(1);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await screen.getByRole("button", { name: "Back to TRAIN", exact: true }).click();
    await openTrainOptions(screen);
    await expect.element(screen.getByRole("navigation", { name: "Training" }).getByRole("button", { name: /^Records/ })).toBeVisible();
  });

  it("Drop 1.6a: DONE SET with empty boxes asks for reps and saves nothing", async () => {
    const day = await startDay();
    await startWorkout(day.id, "A", "STANDARD");
    const screen = await render(<TrainScreen />);
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await expect.element(screen.getByText("Enter your reps first — or SKIP if you didn't do this set.", { exact: true })).toBeVisible();
    expect(await db.performedSets.count()).toBe(0);
  });

  it("a quick tap on COMPLETE finishes nothing and says to hold", async () => {
    const screen = await seedHistoryAndStart();
    await (await openExerciseList(screen)).getByRole("button", { name: "COMPLETE" }).click();
    await expect.element(screen.getByText("Hold to finish.", { exact: true }).first()).toBeVisible();
    expect(screen.getByText("WORKOUT COMPLETE", { exact: true }).elements()).toHaveLength(0);
    expect(await db.workoutSessions.filter((s) => s.status === "ACTIVE").count()).toBe(1);
  });
});
