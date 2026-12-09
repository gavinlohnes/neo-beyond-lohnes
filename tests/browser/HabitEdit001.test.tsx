import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { createHabit, setHabitAnswer } from "../../src/application/habitCommands";
import { logCleanDay, removeCleanDay, saveQuitHabit } from "../../src/application/quitCommands";
import { HistoryScreen } from "../../src/ui/screens/history/HistoryScreen";
import { db } from "../../src/persistence/db";
import { HabitsPanel } from "../../src/ui/components/HabitsPanel";
import { QuitTracker } from "../../src/ui/screens/body/QuitTracker";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-HABIT-EDIT-001 (L16a): the brief's phone checks at 320 px. EDIT a habit, rename it and change 3 times a week
 * to 4: this week reads "of 4", the history is unchanged, UNDO puts both back. Put a habit away and BRING BACK. Log a
 * clean day, REMOVE it, UNDO.
 */
const at = (day: number) => new Date(2026, 11, day, 17).toISOString();
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(320, 900); });
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

function fits() {
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  for (const control of document.querySelectorAll<HTMLElement>(".habits-panel button, .habits-panel input, .habits-panel select")) {
    expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
}

describe("GRAYSON-HABIT-EDIT-001", () => {
  it("EDIT: rename and 3 a week to 4; this week reads of 4, the history is unchanged; UNDO puts both back", async () => {
    vi.setSystemTime(new Date(2026, 11, 7, 20));
    const habit = await createHabit({ name: "Lfit", kind: "TIMES_A_WEEK", perWeek: 3 });
    const monday = await startDay(at(7));
    await setHabitAnswer(habit.id, "DONE", monday.id);
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await startDay(at(9));
    const screen = await render(<HabitsPanel active />);
    await expect.element(screen.getByText("1 of 3 this week · 1 in 4 weeks", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "EDIT", exact: true }).click();
    const form = screen.getByRole("group", { name: "Edit Lfit" });
    await expect.element(form.getByRole("textbox", { name: "Habit name" })).toHaveValue("Lfit");
    await expect.element(form.getByRole("combobox", { name: "Times each week (Monday to Sunday)" })).toHaveValue("3");
    await expect.element(form.getByText("A new schedule counts from today. Earlier days keep the schedule they had.")).toBeVisible();
    fits();
    expect((await axe.run(form.element())).violations).toEqual([]);

    await form.getByRole("textbox", { name: "Habit name" }).fill("Lift");
    await form.getByRole("combobox", { name: "Times each week (Monday to Sunday)" }).selectOptions("4");
    await form.getByRole("button", { name: "SAVE CHANGES" }).click();
    await expect.element(screen.getByText("1 of 4 this week · 1 in 4 weeks", { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("article", { name: "Lift" })).toBeVisible();
    await expect.element(screen.getByText("Changes saved.")).toBeVisible();
    expect((await db.habits.get(habit.id))!.name).toBe("Lift");
    // Monday's Done is still there.
    await expect.element(screen.getByRole("button", { name: /^Mon, Dec 7 · Done/ })).toBeVisible();
    fits();

    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText("1 of 3 this week · 1 in 4 weeks", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Change undone.")).toBeVisible();
    expect(await db.habits.get(habit.id)).toMatchObject({ name: "Lfit", schedule: { kind: "TIMES_A_WEEK", perWeek: 3 } });
  });

  it("PUT AWAY then Put away (1) · BRING BACK: the habit is back with its history; UNDO after PUT AWAY too", async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    const habit = await createHabit({ name: "Walk", kind: "ANY_DAY" });
    const day = await startDay(at(9));
    await setHabitAnswer(habit.id, "DONE", day.id);
    const screen = await render(<HabitsPanel active />);
    await screen.getByRole("button", { name: "PUT AWAY" }).click();
    await expect.element(screen.getByText("Walk put away.")).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText("Habit back.")).toBeVisible();
    await screen.getByRole("button", { name: "PUT AWAY" }).click();
    await screen.getByRole("button", { name: "Put away (1)" }).click();
    const list = screen.getByRole("list", { name: "Put away habits" });
    expect((await axe.run(list.element())).violations).toEqual([]);
    await list.getByRole("button", { name: "BRING BACK" }).click();
    await expect.element(screen.getByText("Walk is back, with its history.")).toBeVisible();
    await expect.element(screen.getByText("1 this week · 1 in 4 weeks", { exact: true })).toBeVisible();
    fits();
  });

  it("the quit tracker: log a clean day, REMOVE it (the count drops), UNDO (it's back); a past day from the 28-day list", async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 20));
    await saveQuitHabit({ name: "Drinking" });
    await logCleanDay((await startDay(at(8))).id);
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await logCleanDay((await startDay(at(9))).id);
    const screen = await render(<QuitTracker initiallyOpen />);
    await expect.element(screen.getByText("2 in total")).toBeVisible();
    await screen.getByRole("button", { name: "Remove today's clean day" }).click();
    await expect.element(screen.getByText("Clean day removed.")).toBeVisible();
    await expect.element(screen.getByText("1 in total")).toBeVisible();
    await screen.getByRole("button", { name: "UNDO", exact: true }).click();
    await expect.element(screen.getByText("2 in total")).toBeVisible();
    await expect.element(screen.getByText("Today is logged as clean.")).toBeVisible();

    await screen.getByRole("button", { name: "CLEAN DAYS, LAST 28 DAYS (2)" }).click();
    const list = screen.getByRole("list", { name: "Clean days, last 28 days" });
    expect((await axe.run(list.element())).violations).toEqual([]);
    await list.getByRole("button", { name: "Remove the clean day on Tue, Dec 8" }).click();
    await expect.element(screen.getByText("1 in total")).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    expect(document.body.textContent).not.toMatch(/streak|slip|relapse|missed/i);
  });

  it("History: a removed clean day's PUT IT BACK says so plainly when the day was logged clean again since", async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await saveQuitHabit({ name: "Drinking" });
    const day = await startDay(at(9));
    await removeCleanDay(await logCleanDay(day.id));
    await logCleanDay(day.id);
    const screen = await render(<HistoryScreen />);
    await screen.getByRole("button", { name: "SHOW" }).first().click();
    await expect.element(screen.getByText("Clean day removed.", { exact: true })).toBeVisible();
    await screen.getByRole("button", { name: /^Put back the entry/ }).first().click();
    await expect.element(screen.getByText("Nothing to put back. It already counts.")).toBeVisible();
    expect(document.body.textContent).not.toContain("It counts again everywhere.");
  });
});
