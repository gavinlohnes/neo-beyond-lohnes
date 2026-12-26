import { captureDesignSurface } from "./helpers/designAudit";
import { openTrainRow } from "./helpers/trainLayout";
import { holdToConfirm } from "./helpers/hold";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { endDay, startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { createCustomTemplateSet } from "../../src/application/customTemplateCommands";
import { saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { buildSequenceProgramme, getProgrammeView } from "../../src/application/trainingProgrammeQueries";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";

/**
 * GRAYSON-OLD-RECORDS-001 L9b: remove a finished workout, or change its start, end and lived day, from its History
 * record; UNDO for 8 seconds, PUT IT BACK after. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 * November 2026: the 16th is a Monday, the 17th a Tuesday.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const CHEST = "machine-chest-press";
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);

async function settle(ms = 120) { await new Promise<void>((r) => setTimeout(r, ms)); }
async function shot(name: string, el: Element | null) {
  if (!SHOTS || !el) return;
  await settle();
  await page.screenshot({ path: `${SHOTS}/${name}.png`, element: el as HTMLElement });
}
async function axeClean(label: string, root: Element | null) {
  expect(root, label).not.toBeNull();
  const r = await axe.run(root!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}
async function noOverflow(label: string, root: () => Element | null, name?: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    for (const el of root()?.querySelectorAll("button, select, input") ?? []) {
      const box = el.getBoundingClientRect();
      if (box.width > 0) expect(box.right, `${label}: ${el.textContent || el.getAttribute("aria-label")} at ${width}`).toBeLessThanOrEqual(width);
    }
    if (name) await shot(`${width}-${name}`, root());
  }
  await page.viewport(360, 900);
}
const record = () => document.querySelector('[aria-labelledby="session-record-heading"]');
const sheet = () => document.querySelector("[data-workout-fix-sheet]");

/** A finished A workout Monday 18:00–18:30 (sets at :01, :03, :05); Tuesday's lived day open, now Tuesday 22:00. */
async function pastWorkout(templateId = "A") {
  vi.setSystemTime(at(16, 16, 30));
  const d = await startDay(at(16, 16, 30).toISOString());
  await submitCheckIn(d.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(at(16, 18));
  const s = await startWorkout(d.id, templateId, "STANDARD", { overrideConfirmed: true });
  const exercise = templateId === "A" ? CHEST : WORKOUT_TEMPLATES.A!.exercises[0]!.exerciseId;
  for (const [i, minute] of [1, 3, 5].entries()) { vi.setSystemTime(at(16, 18, minute)); await logSet(d.id, s.id, exercise, i + 1, 135, 10); }
  vi.setSystemTime(at(16, 18, 30));
  await completeWorkout(d.id, s.id, "STANDARD", "COMPLETED");
  vi.setSystemTime(at(17, 16, 29));
  await endDay(d.id);
  vi.setSystemTime(at(17, 16, 30));
  await startDay(at(17, 16, 30).toISOString());
  vi.setSystemTime(at(17, 22));
  return s;
}
async function openRecord() {
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "History");
  await screen.getByRole("list").getByRole("button").first().click();
  await expect.poll(() => record()?.querySelector(".workout-fix")).not.toBeNull();
  await expect.poll(() => document.activeElement?.id).toBe("session-record-heading");
  return screen;
}

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(17, 22));
  localStorage.clear();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

describe("GRAYSON-OLD-RECORDS-001 L9b edit or remove a workout", () => {
  it("removes a workout with a hold, undoes it, and puts it back from History after the window", async () => {
    await pastWorkout();
    const screen = await openRecord();
    await axeClean("record with workout fixes", record());
    await captureDesignSurface("TRAIN · past workout correction");
    await noOverflow("record", record, "workout-record");
    // A quick tap removes nothing.
    await screen.getByRole("button", { name: "REMOVE WORKOUT" }).click();
    await expect.element(screen.getByText("Press and hold to remove it. You can undo.")).toBeVisible();
    // REMOVE is never red text.
    const remove = screen.getByRole("button", { name: "REMOVE WORKOUT" }).element();
    expect(getComputedStyle(remove).color).not.toMatch(/rgb\((2[0-5]\d|1\d\d), ([0-6]?\d), ([0-6]?\d)\)/);

    await holdToConfirm(screen.getByRole("button", { name: "REMOVE WORKOUT" }));
    await expect.element(screen.getByText("Workout removed.")).toBeVisible();
    await expect.element(screen.getByText("This workout is no longer in your history.")).toBeVisible();
    await shot("360-workout-removed", record());
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByRole("button", { name: "REMOVE WORKOUT" })).toBeVisible();

    await holdToConfirm(screen.getByRole("button", { name: "REMOVE WORKOUT" }));
    await expect.element(screen.getByText("This workout is no longer in your history.")).toBeVisible();
    await screen.getByRole("button", { name: "BACK TO HISTORY" }).click();
    await expect.element(screen.getByText("Finished and stopped strength sessions will appear here.")).toBeVisible();
    await screen.getByText("Removed workouts", { exact: true }).click();
    await shot("360-removed-workouts", document.querySelector(".workout-fix-removed"));
    await axeClean("removed workouts", document.querySelector(".workout-fix-removed"));
    await screen.getByRole("button", { name: /^Put back the workout of / }).click();
    await expect.poll(() => document.querySelectorAll(".record-cards .record-card").length).toBe(1);
    expect(document.querySelector(".workout-fix-removed")).toBeNull();
  });

  it("moves a workout to another day and time, refuses one that would cut a set, marks it moved, and puts it back", async () => {
    await pastWorkout();
    const screen = await openRecord();
    await screen.getByRole("button", { name: "EDIT WORKOUT" }).click();
    await expect.element(screen.getByRole("heading", { name: "Edit workout" })).toBeVisible();
    await expect.poll(() => (document.activeElement as HTMLElement).textContent).toBe("Edit workout");
    await expect.element(screen.getByText("Now: Mon, Nov 16, 18:00 to 18:30")).toBeVisible();
    await axeClean("edit sheet", sheet());
    await noOverflow("edit sheet", sheet, "edit-workout");

    await screen.getByRole("combobox", { name: "Day" }).selectOptions("Tue, Nov 17");
    await screen.getByLabelText("Start").fill("19:00");
    await screen.getByLabelText("End").fill("19:02");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Your last set was at 19:05. Set the end at or after it.");

    await screen.getByLabelText("End").fill("19:40");
    await screen.getByRole("button", { name: "SAVE" }).click();
    await expect.element(screen.getByText("Workout now Tue, Nov 17, 19:00 to 19:40.")).toBeVisible();
    await expect.element(screen.getByText(/· edited$/)).toBeVisible();
    await shot("360-workout-moved", record());
    await axeClean("moved record", record());

    // After the window: PUT IT BACK.
    await screen.getByRole("button", { name: "Put this workout's time and day back" }).click();
    await expect.poll(() => [...(record()?.querySelectorAll("p") ?? [])].some((p) => /· edited$/.test(p.textContent ?? ""))).toBe(false);
    await screen.getByRole("button", { name: "BACK TO HISTORY" }).click();
    // History labels a workout by his lived day with its clock time (Gavin, 2026-12-13), back on Monday at 18:00.
    await expect.element(screen.getByText(/Mon, Nov 16 · 18:00$/)).toBeVisible();
  });

  it("A, B, C: says when removing would move his next workout, keeps it by default, and can make it A", async () => {
    vi.setSystemTime(at(16, 12));
    const templates = await createCustomTemplateSet(["A", "B", "C"].map((key) => ({ name: `Synthetic ${key}`, exercises: WORKOUT_TEMPLATES[key]!.exercises })));
    await saveTrainingProgramme(buildSequenceProgramme([templates[0]!.id, templates[1]!.id, templates[2]!.id], templates), null);
    await pastWorkout(templates[0]!.id);
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
    const screen = await openRecord();
    await expect.element(screen.getByText("Next is B. Removing this would make it A.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "KEEP B NEXT" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "MAKE IT A" })).toHaveAttribute("aria-pressed", "false");
    await axeClean("next-workout choice", record());
    await noOverflow("next-workout choice", record, "remove-keep-next");

    // MAKE IT A, then UNDO: back to B, and no programme change was written.
    await screen.getByRole("button", { name: "MAKE IT A" }).click();
    await holdToConfirm(screen.getByRole("button", { name: "REMOVE WORKOUT" }));
    await expect.element(screen.getByText("Workout removed.")).toBeVisible();
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("A");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Next is B. Removing this would make it A.")).toBeVisible();
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");

    // KEEP B NEXT (the default again on a fresh look): B stays next, and stays next after UNDO.
    await expect.element(screen.getByRole("button", { name: "KEEP B NEXT" })).toHaveAttribute("aria-pressed", "true");
    await holdToConfirm(screen.getByRole("button", { name: "REMOVE WORKOUT" }));
    await expect.element(screen.getByText("Workout removed. B is still next.")).toBeVisible();
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByRole("button", { name: "REMOVE WORKOUT" })).toBeVisible();
    expect((await getProgrammeView()).sequence?.nextMember?.key).toBe("B");
  });
});
