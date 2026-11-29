import { commandResult } from "./helpers/command";
import { afterEach, describe, expect, it } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { recordRecommendation, startDay, submitCheckIn } from "../../src/application/commands";
import { logSet, startWorkout } from "../../src/application/trainCommands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { db } from "../../src/persistence/db";
import { evaluate } from "../../src/engine/evaluate";
import type { StateCheckIn } from "../../src/domain/common/types";
import { holdToConfirm } from "./helpers/hold";
import { openExerciseList } from "./helpers/trainLayout";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * BEYOND Suit Implementation 01 (2026-08-22) — Utility Belt (Part 11).
 * First dedicated browser test for App.tsx's bottom navigation. Proves:
 * stable navigation positions/labels, the new LEVEL 1/STRUCTURAL
 * selected-tab tick (Part 8), that selection communicates through more
 * than color alone, and that touch targets stay at the established
 * 44px minimum.
 */

afterEach(() => {
  cleanup();
  document.querySelectorAll("[data-field-nav-spacer]").forEach((element) => element.remove());
  window.scrollTo(0, 0);
});

describe("Utility Belt (App shell bottom navigation)", () => {
  it("opens new destinations at the top, restores visited positions, and re-taps return to the top", async () => {
    await page.viewport(390, 844);
    await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "MORE", exact: true })).toBeVisible();
    const spacer = document.createElement("div");
    spacer.dataset.fieldNavSpacer = "true";
    spacer.style.height = "3000px";
    document.body.append(spacer);

    for (const destination of ["MORE", "DATA", "TODAY"] as const) {
      window.scrollTo(0, 1400);
      expect(window.scrollY).toBeGreaterThan(0);
      (screen.getByRole("button", { name: destination, exact: true }).element() as HTMLButtonElement).click();
      await expect.poll(() => screen.getByRole("button", { name: destination, exact: true }).element().getAttribute("aria-current")).toBe("page");
      await expect.poll(() => window.scrollY).toBe(destination === "TODAY" ? 1400 : 0);
    }

    window.scrollTo(0, 1400);
    (screen.getByRole("button", { name: "TODAY", exact: true }).element() as HTMLButtonElement).click();
    await expect.poll(() => window.scrollY).toBe(0);
    spacer.remove();
  });

  it("reveals and focuses UPDATE CHECK-IN even when the prior viewport is far below it", async () => {
    await page.viewport(390, 844);
    const day = await startDay();
    await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    const screen = await render(<App />);
    await (await commandResult(screen, "CHECK IN")).click();
    const updateLocator = screen.getByRole("button", { name: "CHECK IN", exact: true });
    await expect.element(updateLocator).toBeVisible();
    const update = updateLocator.element();
    const spacer = document.createElement("div");
    spacer.dataset.fieldNavSpacer = "true";
    spacer.style.height = "3000px";
    document.body.append(spacer);
    window.scrollTo(0, 2400);
    expect(update.getBoundingClientRect().bottom).toBeLessThan(0);

    (update as HTMLButtonElement).click();
    const formLocator = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
    await expect.element(formLocator).toBeVisible();
    const form = formLocator.element();
    await expect.poll(() => form.contains(document.activeElement)).toBe(true);
    await expect.poll(() => form.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    const navTop = document.querySelector(".shell-nav")!.getBoundingClientRect().top;
    expect(form.getBoundingClientRect().top).toBeLessThan(navTop);
    spacer.remove();
  });

  it("re-tapping TRAIN mid-workout returns to the top and keeps the exact next set", async () => {
    await page.viewport(390, 844);
    const day = await startDay();
    const active = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, active.id, "machine-chest-press", 1, 135, 10);
    const screen = await render(<App />);
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    const spacer = document.createElement("div");
    spacer.dataset.fieldNavSpacer = "true";
    spacer.style.height = "3000px";
    document.body.append(spacer);

    window.scrollTo(0, 1400);
    (screen.getByRole("button", { name: "TRAIN", exact: true }).element() as HTMLButtonElement).click();
    await expect.poll(() => window.scrollY).toBe(0);
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();

    // GRAYSON-TRAIN-LAYOUT-001: the workout is full screen; EXIT goes to TRAIN's list and the tabs, nothing lost.
    await screen.getByRole("button", { name: "EXIT" }).click();
    (screen.getByRole("button", { name: "DATA", exact: true }).element() as HTMLButtonElement).click();
    await expect.poll(() => screen.getByRole("button", { name: "DATA", exact: true }).element().getAttribute("aria-current")).toBe("page");
    window.scrollTo(0, 1400);
    (screen.getByRole("button", { name: "TRAIN", exact: true }).element() as HTMLButtonElement).click();
    await expect.poll(() => window.scrollY).toBe(0);
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 × 10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    expect(await db.workoutSessions.filter((row) => row.status === "ACTIVE").count()).toBe(1);
    spacer.remove();
  });

  it("re-entry returns directly to a canonical ACTIVE workout at its exact next set without creating a duplicate", async () => {
    await page.viewport(320, 800);
    const day = await startDay();
    const active = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, active.id, "machine-chest-press", 1, 135, 10);

    const screen = await render(<App />);

    await expect.element(screen.getByText("BEYOND // TRAIN", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("TRAIN", { exact: true }).element().closest("button")?.getAttribute("aria-current")).toBe("page");
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 × 10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    expect(await db.workoutSessions.filter((row) => row.status === "ACTIVE").count()).toBe(1);
    // Match TRAIN's established cross-platform allowance: Linux and
    // Windows Chromium can differ by a few sub-pixel-rounded font
    // advances on this exact active-execution surface.
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(325);

    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
    expect((await db.workoutSessions.get(active.id))?.status).toBe("PARTIAL");
  });

  it("navigation away and return preserves the ACTIVE workout and completed-set state", async () => {
    const day = await startDay();
    const active = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, active.id, "machine-chest-press", 1, 135, 10);
    const screen = await render(<App />);
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();

    await screen.getByRole("button", { name: "EXIT" }).click();
    await screen.getByText("DATA", { exact: true }).click();
    await expect.poll(() => screen.getByRole("button", { name: "DATA", exact: true }).element().getAttribute("aria-current")).toBe("page");
    await screen.getByText("TRAIN", { exact: true }).click();
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();

    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 × 10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    expect((await db.workoutSessions.get(active.id))?.status).toBe("ACTIVE");
  });

  it("keeps an active workout visible and resumable when the operator navigates to TODAY", async () => {
    await page.viewport(320, 800);
    const day = await startDay();
    const active = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, active.id, "machine-chest-press", 1, 135, 10);
    const screen = await render(<App />);
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();

    await screen.getByRole("button", { name: "EXIT" }).click();
    await screen.getByText("TODAY", { exact: true }).click();
    await expect.element(screen.getByText("Resume your active workout", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "RESUME WORKOUT" })).toBeVisible();
    expect(screen.getByText("No action required", { exact: true }).elements()).toHaveLength(0);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);

    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await expect.element(screen.getByRole("button", { name: "Fix set 1" })).toHaveTextContent("135 × 10");
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    expect(await db.workoutSessions.filter((row) => row.status === "ACTIVE").count()).toBe(1);

    await screen.getByRole("button", { name: "EXIT" }).click();
    await screen.getByText("TODAY", { exact: true }).click();
    await screen.getByRole("button", { name: "RESUME WORKOUT" }).click();
    await expect.element(screen.getByText(/Set 2 of 3/)).toBeVisible();
    expect(await db.workoutSessions.filter((row) => row.status === "ACTIVE").count()).toBe(1);
  });

  it("shows all four stable territories, TODAY selected by default", async () => {
    const screen = await render(<App />);
    for (const label of ["TODAY", "TRAIN", "DATA", "MORE"]) {
      await expect.element(screen.getByText(label, { exact: true })).toBeVisible();
    }
    const todayButton = screen.getByText("TODAY", { exact: true }).element().closest("button")!;
    expect(todayButton.getAttribute("aria-current")).toBe("page");
  });

  it("DAILY-EXPERIENCE-001: switching tabs retains an open meal correction", async () => {
    const day = await startDay();
    const dinner = await createSavedMeal({ name: "Dinner", calories: 650, proteinG: 45, carbsG: 50, fatG: 20 });
    await logMeal(day.id, dinner.id);
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "DATA", exact: true }).click();
    await screen.getByRole("button", { name: "Open Dinner", exact: true }).click();
    await screen.getByRole("spinbutton", { name: "Corrected calories" }).fill("999");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await screen.getByRole("button", { name: "DATA", exact: true }).click();
    await screen.getByRole("button", { name: "Open Dinner", exact: true }).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Corrected calories" })).toHaveValue(999);
    expect(await db.events.where("type").equals("MEAL_LOG_CORRECTED").count()).toBe(0);
  });

  it("switching territories updates aria-current and keeps a non-color (bold) cue on the selected tab", async () => {
    const screen = await render(<App />);
    await screen.getByText("TRAIN", { exact: true }).click();

    const trainButton = screen.getByText("TRAIN", { exact: true }).element().closest("button")!;
    const todayButton = screen.getByText("TODAY", { exact: true }).element().closest("button")!;
    expect(trainButton.getAttribute("aria-current")).toBe("page");
    expect(todayButton.getAttribute("aria-current")).toBeNull();
    // Non-color cue: selected tab is bold (700), unselected is not —
    // this alone would still distinguish selection in grayscale.
    expect(getComputedStyle(trainButton).fontWeight).toBe("700");
    expect(getComputedStyle(todayButton).fontWeight).not.toBe("700");
  });

  it("every nav button meets the 44px minimum touch-target height", async () => {
    const screen = await render(<App />);
    for (const label of ["TODAY", "TRAIN", "DATA", "MORE"]) {
      await expect.element(screen.getByText(label, { exact: true })).toBeVisible();
      const button = screen.getByText(label, { exact: true }).element().closest("button")!;
      expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("Recommendation-to-Action Handoff (App shell)", () => {
  const YELLOW: Omit<StateCheckIn, "id" | "beyondDayId" | "recordedAt" | "seq"> = {
    energy: 3, stress: 3, mood: 3, soreness: 4, alcoholUrge: 0,
  };

  it("opens TRAIN with RECOVERY selected but does not start until the existing START WORKOUT action", async () => {
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, YELLOW);
    await recordRecommendation(day.id, recommendation);
    const screen = await render(<App />);

    await screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true }).click();
    const trainTab = screen.getByText("TRAIN", { exact: true }).element().closest("button")!;
    expect(trainTab.getAttribute("aria-current")).toBe("page");
    // GRAYSON-TRAIN-LAYOUT-001: RECOVERY is chosen (title and the Variant row say so) and focus waits on START.
    await expect.element(screen.getByRole("heading", { name: "Recovery session" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /^Variant and why\s*RECOVERY/ })).toBeVisible();
    const start = screen.getByRole("button", { name: "START WORKOUT" }).element();
    await expect.poll(() => document.activeElement).toBe(start);
    expect(await db.workoutSessions.where("beyondDayId").equals(day.id).count()).toBe(0);

    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByText("RECOVERY — IN PROGRESS", { exact: true })).toBeVisible();
    const sessions = await db.workoutSessions.where("beyondDayId").equals(day.id).toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.sessionType).toBe("RECOVERY");
  });

  it("a TODAY button that opens TRAIN starts TRAIN at the top, not at TODAY's scroll position", async () => {
    await page.viewport(390, 844);
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, YELLOW);
    await recordRecommendation(day.id, recommendation);
    const screen = await render(<App />);
    await expect.element(screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true })).toBeVisible();
    const spacer = document.createElement("div");
    spacer.dataset.fieldNavSpacer = "true";
    spacer.style.height = "3000px";
    document.body.append(spacer);
    window.scrollTo(0, 1400);

    (screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true }).element() as HTMLElement).click();
    await expect.element(screen.getByRole("heading", { name: "Recovery session" })).toBeVisible();
    const start = screen.getByRole("button", { name: "START WORKOUT" });
    await expect.poll(() => document.activeElement).toBe(start.element());
    expect(window.scrollY).toBe(0);
    expect(start.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    spacer.remove();
  });

  it("returns directly to an existing active workout instead of showing the stale one-use RECOVERY handoff", async () => {
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, YELLOW);
    await recordRecommendation(day.id, recommendation);
    const active = await startWorkout(day.id, "A", "REDUCED");
    const screen = await render(<App />);

    await expect.element(screen.getByText("WORKOUT A · REDUCED", { exact: true })).toBeVisible();
    expect(screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true }).elements()).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "Recovery session" }).elements()).toHaveLength(0);
    expect((await db.workoutSessions.get(active.id))?.status).toBe("ACTIVE");
    // SPEED-UNDER-FATIGUE-001: resume goes to the current exercise, not the top header.
    const exercise = screen.getByRole("heading", { name: "Machine Chest Press", exact: true });
    await expect.poll(() => document.activeElement).toBe(exercise.element());
    await expect.poll(() => exercise.element().getBoundingClientRect().top).toBeLessThan(window.innerHeight / 3);
    expect(await db.performedSets.where("sessionId").equals(active.id).count()).toBe(0);
  });

  it("reload/remount returns to TODAY with the accepted handoff and never auto-starts", async () => {
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, YELLOW);
    await recordRecommendation(day.id, recommendation);
    let screen = await render(<App />);
    await expect.element(screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true })).toBeVisible();

    await screen.rerender(<></>);
    await screen.rerender(<App />);
    await expect.element(screen.getByText("TODAY", { exact: true })).toBeVisible();
    expect(screen.getByText("TODAY", { exact: true }).element().closest("button")!.getAttribute("aria-current")).toBe("page");
    await expect.element(screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true })).toBeVisible();
    expect(await db.workoutSessions.where("beyondDayId").equals(day.id).count()).toBe(0);
  });

  it("defensively opens ordinary TRAIN for an imported EXECUTE_PLANNED_WORK record", async () => {
    const day = await startDay();
    const checkIn: StateCheckIn = {
      id: crypto.randomUUID(), beyondDayId: day.id, recordedAt: new Date().toISOString(),
      energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0,
    };
    await db.checkIns.add(checkIn);
    const recommendation = evaluate({ beyondDayId: day.id, checkIn, hasPlannedWork: true, hasUnresolvedPostShift: false, hasEligibleObligationDueOrOverdue: false });
    await db.recommendations.add(recommendation);
    await recordRecommendation(day.id, recommendation);
    const screen = await render(<App />);

    await screen.getByText("OPEN WORKOUT ON TRAIN", { exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
    await expect.poll(() => document.activeElement).toBe(screen.getByText("BEYOND // TRAIN", { exact: true }).element());
    expect(await db.workoutSessions.where("beyondDayId").equals(day.id).count()).toBe(0);
  });

  it("keeps the accepted handoff usable without horizontal overflow at narrow-phone width", async () => {
    await page.viewport(320, 800);
    const day = await startDay();
    const { recommendation } = await submitCheckIn(day.id, YELLOW);
    await recordRecommendation(day.id, recommendation);
    const screen = await render(<App />);

    const handoffLocator = screen.getByText("OPEN RECOVERY ON TRAIN", { exact: true });
    await expect.element(handoffLocator).toBeVisible();
    const handoff = handoffLocator.element();
    expect(handoff.getBoundingClientRect().right).toBeLessThanOrEqual(320);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });
});

/**
 * ROLLOVER-ON-RESUME (direct owner mission, 2026-09-21): App.tsx's new
 * visibilitychange/pageshow listener, proven against the real, unmocked
 * mechanism — real events dispatched at a real, rendered <App/>, real
 * Dexie state checked afterward. Backdating relative to `Date.now()`
 * (rather than a fixed calendar date) keeps both cases deterministic
 * regardless of the actual current wall-clock time: a day started
 * moments before render can never have crossed a boundary yet (every
 * boundary instant is always at-or-before "now," by construction — see
 * engine/dayRollover.ts), and a day backdated two real days into the
 * past is guaranteed to have crossed at least one.
 */
describe("App shell — rollover on resume (ROLLOVER-ON-RESUME)", () => {
  it("resuming (visibilitychange) when the active day hasn't crossed its own boundary yet leaves it unchanged", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();

    document.dispatchEvent(new Event("visibilitychange"));
    // No expected state change to poll toward — settle past any async
    // handler tick, then assert nothing moved.
    await new Promise((resolve) => setTimeout(resolve, 100));

    const stillActive = await db.beyondDays.get(day.id);
    expect(stillActive?.status).toBe("ACTIVE");
    expect(await db.beyondDays.count()).toBe(1);
  });

  it("resuming (visibilitychange) after the boundary has elapsed since mount rolls the day over, even though the mount-time check found nothing due", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();
    // Confirms the mount-time check genuinely found nothing due — this
    // rollover, once it happens below, is provably the resume listener's
    // own doing, not a residual effect from mount.
    expect((await db.beyondDays.get(day.id))?.status).toBe("ACTIVE");

    // Simulate time having passed while the app sat backgrounded: the
    // day's own boundary has now elapsed.
    await db.beyondDays.update(day.id, { startedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString() });

    document.dispatchEvent(new Event("visibilitychange"));
    await expect.poll(async () => (await db.beyondDays.get(day.id))?.status).toBe("ENDED");

    const closed = await db.beyondDays.get(day.id);
    expect((await db.events.where("beyondDayId").equals(day.id).toArray()).some(
      (e) => e.type === "DAY_ENDED" && (e.payload as { reason?: string }).reason === "AUTO_CLOSED_DAY_ROLLOVER",
    )).toBe(true);
    const newActive = await db.beyondDays.filter((d) => d.status === "ACTIVE").last();
    expect(newActive).toBeDefined();
    expect(newActive!.id).not.toBe(closed!.id);
  });

  it("resuming via pageshow (not only visibilitychange) also rolls an elapsed day over", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();
    await db.beyondDays.update(day.id, { startedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString() });

    window.dispatchEvent(new Event("pageshow"));
    await expect.poll(async () => (await db.beyondDays.get(day.id))?.status).toBe("ENDED");
  });

  it("two resume events firing together (visibilitychange and pageshow, as a real browser can for one resume) still produce only one rollover", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();
    await db.beyondDays.update(day.id, { startedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString() });

    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
    await expect.poll(async () => (await db.beyondDays.get(day.id))?.status).toBe("ENDED");
    // Give any second, redundant in-flight-guarded call a moment to also
    // settle before counting rows.
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(await db.beyondDays.count()).toBe(2); // the original + exactly one new one, never two new ones
  });

  it("a later, separate resume after a rollover already happened does nothing — the same boundary never fires twice", async () => {
    const day = await startDay();
    const screen = await render(<App />);
    await expect.element(screen.getByRole("button", { name: "Open LOG", exact: true })).toBeVisible();
    await db.beyondDays.update(day.id, { startedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString() });

    document.dispatchEvent(new Event("visibilitychange"));
    await expect.poll(async () => (await db.beyondDays.get(day.id))?.status).toBe("ENDED");
    const rolledInto = await db.beyondDays.filter((d) => d.status === "ACTIVE").last();
    expect(rolledInto).toBeDefined();

    // Background + reopen again, well after the first resume's call has
    // fully resolved (not the in-flight-guard case above).
    await new Promise((resolve) => setTimeout(resolve, 100));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(await db.beyondDays.count()).toBe(2);
    expect((await db.beyondDays.get(rolledInto!.id))?.status).toBe("ACTIVE");
    const rolloverEnds = (await db.events.toArray()).filter(
      (e) => e.type === "DAY_ENDED" && (e.payload as { reason?: string }).reason === "AUTO_CLOSED_DAY_ROLLOVER",
    );
    expect(rolloverEnds).toHaveLength(1);
  });

  it("resuming with a workout in progress does not roll the day over; ending the workout then does", async () => {
    const day = await startDay();
    const active = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, active.id, "machine-chest-press", 1, 135, 10);
    const screen = await render(<App />);
    await expect.element(screen.getByRole("dialog", { name: "Workout" })).toBeVisible();
    await db.beyondDays.update(day.id, { startedAt: new Date(Date.now() - TWO_DAYS_MS).toISOString() });

    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect((await db.beyondDays.get(day.id))?.status).toBe("ACTIVE");
    expect(await db.beyondDays.count()).toBe(1);
    expect((await db.workoutSessions.get(active.id))?.status).toBe("ACTIVE");

    // The block is only while the workout runs: finishing it performs
    // the deferred rollover.
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL", { exact: true })).toBeInTheDocument();
    await expect.poll(async () => (await db.beyondDays.get(day.id))?.status).toBe("ENDED");
    expect(await db.beyondDays.count()).toBe(2);
  });

  it("Drop 1.6a: tapping MORE again inside Weekly goes back to the MORE menu", async () => {
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "MORE", exact: true }).click();
    await (await commandResult(screen, "WEEKLY CHECK-IN")).click();
    await expect.element(screen.getByText("MORE // WEEKLY CHECK-IN", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "MORE", exact: true }).click();
    await expect.element((await commandResult(screen, "WEEKLY CHECK-IN"))).toBeVisible();
    expect(screen.getByText("MORE // WEEKLY CHECK-IN", { exact: true }).elements()).toHaveLength(0);
  });
});
