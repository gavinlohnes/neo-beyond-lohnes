import { openExerciseSheet } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { TrainingHistory } from "../../src/ui/screens/train/TrainingHistory";
import { WorkoutNotesFold } from "../../src/ui/screens/train/WorkoutNotesFold";
import { readExerciseNote, writeExerciseNote } from "../../src/ui/screens/train/exerciseNotesStore";
import { readRoutineNote } from "../../src/ui/screens/train/routineNotesStore";
import { holdToConfirm } from "./helpers/hold";

/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): the brief's phone check, keyboard and tap. A note on Workout B from the start screen;
 * JUST TODAY on its first exercise (the pinned note unchanged); a workout note on the end card with UNDO; History shows
 * and edits both; the block review's fold lists them. 320 / 360 / 412 px and axe on each. VITE_WALKTHROUGH_SHOTS=<dir>
 * saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const settle = (ms = 150) => new Promise<void>((r) => setTimeout(r, ms));
async function shot(name: string, el?: Element | null) {
  if (!SHOTS) return;
  await settle(250);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, ...(el ? { element: el as HTMLElement } : {}) });
}
async function press(locator: { element: () => Element }) {
  (locator.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
}
async function typeInto(locator: { element: () => Element }, text: string) {
  (locator.element() as HTMLInputElement).focus();
  await userEvent.keyboard("{Control>}a{/Control}{Backspace}");
  if (text) await userEvent.keyboard(text);
}
/** No sideways scroll, visible buttons at least 44 px tall, axe clean, at each phone width. */
async function fits(label: string, root: () => Element | null, name?: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const el = root()!;
    const small = [...el.querySelectorAll<HTMLElement>("button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44).map((b) => b.textContent);
    expect(small, `${label} small targets at ${width}`).toEqual([]);
    const r = await axe.run(el, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
    if (name) await shot(`${width}-${name}`, el);
  }
  await page.viewport(360, 800);
}

beforeEach(async () => { await page.viewport(360, 800); localStorage.clear(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("GRAYSON-WORKOUT-NOTES-001 workout notes", { timeout: 120_000 }, () => {
  it("routine note, JUST TODAY, the end card's note, and History shows and edits both", async () => {
    writeExerciseNote("lat-pulldown", "Seat 3");
    const day = await startDay();
    await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    // An earlier C, so A is next; he picks B.
    const past = await startWorkout(day.id, "C", "STANDARD");
    await logSet(day.id, past.id, "machine-chest-press", 1, 135, 10);
    await completeWorkout(day.id, past.id, "STANDARD", "COMPLETED");

    let screen = await render(<TrainScreen />);
    // Let TRAIN's first read finish (it suggests A) before he picks B, so it can't put A back mid-note.
    await expect.element(screen.getByRole("heading", { name: /^Workout A/ })).toBeVisible();
    await settle(400);
    const pick = screen.getByRole("group", { name: "Routine" });
    await pick.getByRole("button", { name: "Workout B" }).click();
    await expect.element(screen.getByRole("heading", { name: /^Workout B/ })).toBeVisible();
    await expect.element(pick.getByRole("button", { name: "Workout B" })).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector("[data-routine-note]")).toBeNull();
    // START stays above the fold: NOTE sits beside the routine's name.
    expect(screen.getByRole("button", { name: "START WORKOUT" }).element().getBoundingClientRect().bottom).toBeLessThanOrEqual(740);

    // Start screen: NOTE beside Workout B.
    await press(screen.getByRole("button", { name: "Add a note on Workout B" }));
    const routineInput = screen.getByRole("textbox", { name: "Your note on Workout B" });
    await expect.element(routineInput).toHaveFocus();
    await typeInto(routineInput, "Days off only");
    await expect.element(routineInput).toHaveValue("Days off only");
    await expect.element(routineInput).toHaveFocus();
    await shot("360-start-routine-note-editor");
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => document.querySelector("[data-routine-note]")?.textContent).toBe("Days off only");
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Change the note on Workout B");
    await expect.element(screen.getByText("Routine note saved.")).toBeVisible();
    expect(readRoutineNote("B")).toBe("Days off only");
    await fits("start screen with a routine note", () => document.querySelector(".train-start-title")!.closest(".routine-note-block")!.parentElement, "start-routine-note");
    // UNDO, then write it again.
    await screen.getByRole("button", { name: "UNDO" }).click();
    expect(readRoutineNote("B")).toBeNull();
    expect(document.querySelector("[data-routine-note]")).toBeNull();
    await press(screen.getByRole("button", { name: "Add a note on Workout B" }));
    await typeInto(screen.getByRole("textbox", { name: "Your note on Workout B" }), "Days off only");
    await press(screen.getByRole("button", { name: "SAVE", exact: true }));
    await expect.poll(() => document.querySelector("[data-routine-note]")?.textContent).toBe("Days off only");
    // A shows nothing.
    await pick.getByRole("button", { name: "Workout A" }).click();
    await expect.poll(() => document.querySelector("[data-routine-note]")).toBeNull();
    await pick.getByRole("button", { name: "Workout B" }).click();
    await expect.poll(() => document.querySelector("[data-routine-note]")?.textContent).toBe("Days off only");

    // Live workout: the routine note under the title; JUST TODAY on Lat Pulldown.
    await screen.getByRole("button", { name: "START WORKOUT" }).click();
    await expect.element(screen.getByRole("button", { name: "DONE SET" })).toBeVisible();
    await expect.poll(() => document.querySelector(".gym-mode [data-routine-note]")?.textContent).toBe("Days off only");
    await shot("360-live-routine-note");
    await screen.getByRole("button", { name: "DONE SET" }).click();
    const sheet = await openExerciseSheet(screen, "Lat Pulldown");
    await expect.element(sheet.getByText("Your note: Seat 3")).toBeVisible();
    await press(sheet.getByRole("button", { name: "Note for Lat Pulldown" }));
    await expect.element(sheet.getByRole("button", { name: "EVERY TIME" })).toHaveAttribute("aria-pressed", "true");
    await press(sheet.getByRole("button", { name: "JUST TODAY" }));
    await expect.element(sheet.getByRole("button", { name: "JUST TODAY" })).toHaveAttribute("aria-pressed", "true");
    const todayInput = sheet.getByRole("textbox", { name: "Note for today on Lat Pulldown" });
    await expect.element(todayInput).toHaveFocus();
    expect(sheet.getByRole("textbox", { name: "Your note on Lat Pulldown" }).elements()).toHaveLength(0);
    await typeInto(todayInput, "Shoulder tight, went lighter");
    await fits("JUST TODAY editor", () => document.querySelector(".live-sheet"), "live-just-today");
    await press(sheet.getByRole("button", { name: "SAVE", exact: true }));
    await expect.element(sheet.getByText("Today: Shoulder tight, went lighter")).toBeVisible();
    await expect.element(sheet.getByText("Your note: Seat 3")).toBeVisible();
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Note for Lat Pulldown");
    expect(readExerciseNote("lat-pulldown")).toBe("Seat 3");
    await fits("exercise sheet with today's note", () => document.querySelector(".live-sheet"), "live-today-note");
    await sheet.getByRole("button", { name: "CLOSE", exact: true }).click();

    // End card: ADD A NOTE, UNDO, write it again.
    await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
    await holdToConfirm(screen.getByRole("dialog", { name: "EXERCISES" }).getByRole("button", { name: "PARTIAL" }));
    await expect.element(screen.getByText("WORKOUT SAVED — PARTIAL")).toBeInTheDocument();
    // Flaky-test hunt, Dec 25: the end card moves focus to its heading in an effect that can run after the card is in
    // the page. Pressed before then, Enter lands on the heading and ADD A NOTE never opens. Wait for that focus first.
    await expect.poll(() => document.activeElement?.id).toBe("train-end-title");
    await press(screen.getByRole("button", { name: "Add a note on this workout" }));
    const workoutInput = screen.getByRole("textbox", { name: "Note on this workout" });
    await expect.element(workoutInput).toHaveFocus();
    await typeInto(workoutInput, "Short on sleep");
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByText("Note: Short on sleep")).toBeVisible();
    await expect.element(screen.getByText("Note saved.")).toBeVisible();
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Change the note on this workout");
    await fits("end card with a note", () => document.querySelector(".train-end"), "end-card-note");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(() => document.querySelector("[data-workout-note='workout'] .workout-note__text")).toBeNull();
    await press(screen.getByRole("button", { name: "Add a note on this workout" }));
    await typeInto(screen.getByRole("textbox", { name: "Note on this workout" }), "Short on sleep");
    await press(screen.getByRole("button", { name: "SAVE", exact: true }));
    await expect.element(screen.getByText("Note: Short on sleep")).toBeVisible();
    await cleanup();

    // History: both notes under the workout; change today's note, UNDO puts it back.
    screen = await render(<TrainingHistory active customTemplates={[]} onClose={() => {}} workoutRunning={false} />);
    await expect.element(screen.getByText("Note: Short on sleep")).toBeVisible();
    await fits("History row with a note", () => document.querySelector("[data-history-note]")!.closest(".record-card"), "history-row-note");
    await document.querySelector<HTMLElement>("[data-history-note]")!.closest(".record-card")!.querySelector<HTMLElement>(".record-card__open")!.click();
    const record = () => document.querySelector("[aria-labelledby='session-record-heading']");
    await expect.element(screen.getByText("Note: Short on sleep")).toBeVisible();
    await expect.element(screen.getByText("Note: Shoulder tight, went lighter")).toBeVisible();
    await fits("History record with notes", record, "history-record-notes");
    await press(screen.getByRole("button", { name: "Change today's note on Lat Pulldown" }));
    await typeInto(screen.getByRole("textbox", { name: "Note for today on Lat Pulldown" }), "Shoulder fine after all");
    await press(screen.getByRole("button", { name: "SAVE", exact: true }));
    await expect.element(screen.getByText("Note: Shoulder fine after all")).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Note: Shoulder tight, went lighter")).toBeVisible();
    // Another exercise: none yet, one tap to add.
    await expect.element(screen.getByRole("button", { name: "Add a note for today on Lat Pulldown" })).not.toBeInTheDocument();
    expect(readExerciseNote("lat-pulldown")).toBe("Seat 3");
    await cleanup();

    // The block review's fold, on request only.
    const today = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const from = iso(new Date(today.getTime() - 3 * 86_400_000)), through = iso(new Date(today.getTime() + 86_400_000));
    screen = await render(<WorkoutNotesFold from={from} through={through} />);
    const fold = screen.getByText("Your notes this block");
    await expect.element(fold).toBeVisible();
    await fold.click();
    await expect.element(screen.getByText(/Workout B: Short on sleep$/)).toBeVisible();
    await expect.element(screen.getByText(/Workout B · Lat Pulldown: Shoulder tight, went lighter$/)).toBeVisible();
    await shot("360-block-review-notes", document.querySelector("[data-workout-notes-fold]"));
  });
});
