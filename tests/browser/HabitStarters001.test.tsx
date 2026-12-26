import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import { readTravellingSettings } from "../../src/persistence/settingsTransfer";
import { HabitsPanel } from "../../src/ui/components/HabitsPanel";
import { HABIT_STARTERS_KEY } from "../../src/ui/components/habitStarters";
import "../../src/ui/screens/more/operator.css";

// GRAYSON-STARTER-HABITS-001: one-tap starters in Add a habit. Wednesday 18 November 2026, evening of its lived day.
beforeEach(async () => {
  localStorage.removeItem(HABIT_STARTERS_KEY);
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 18, 20));
  await page.viewport(360, 800);
  await startDay(new Date(2026, 10, 18, 17).toISOString());
});
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); localStorage.removeItem(HABIT_STARTERS_KEY); });

const starters = () => document.querySelectorAll<HTMLButtonElement>(".habit-starters .habit-starter__name");
const starterNames = () => [...starters()].map((n) => n.textContent);
const habit = (id: string, name: string, status: "ACTIVE" | "ARCHIVED" = "ACTIVE") => db.habits.add({
  id, name, schedule: { kind: "ANY_DAY" }, status, createdAt: new Date(2026, 10, 1).toISOString(), updatedAt: new Date(2026, 10, 1).toISOString(),
});

it("STARTER-HABITS-001: Drink-free day fills Times a week, 3, with the NHS line; a tap saves nothing; SAVE at 4 saves it", async () => {
  const screen = await render(<HabitsPanel active />);
  await expect.element(screen.getByRole("group", { name: "Habit starters" })).toBeVisible();
  expect(starterNames()).toEqual(["Drink-free day", "Evening walk", "Stretch", "Lights out on time"]);

  await screen.getByRole("button", { name: /^Drink-free day/ }).click();
  const name = screen.getByRole("textbox", { name: "Habit name", exact: true });
  await expect.element(name).toHaveValue("Drink-free day");
  await expect.element(name).toHaveFocus();
  await expect.element(screen.getByRole("combobox", { name: "When", exact: true })).toHaveValue("TIMES_A_WEEK");
  const times = screen.getByRole("combobox", { name: "Times each week (Monday to Sunday)", exact: true });
  await expect.element(times).toHaveValue("3");
  await expect.element(screen.getByText("The NHS suggests at least 3 days off drinking a week.", { exact: true })).toBeVisible();
  expect(await db.habits.count()).toBe(0);

  await times.selectOptions("4");
  await screen.getByRole("button", { name: "SAVE HABIT", exact: true }).click();
  await expect.element(screen.getByText("0 of 4 this week · 0 in 4 weeks", { exact: true })).toBeVisible();
  const saved = await db.habits.toArray();
  expect(saved).toHaveLength(1);
  expect(saved[0]!.name).toBe("Drink-free day");
  expect(saved[0]!.schedule).toEqual({ kind: "TIMES_A_WEEK", perWeek: 4 });
  // The Drink-free day starter is now gone from the row, and the NHS line went with the cleared form.
  await expect.poll(starterNames).toEqual(["Evening walk", "Stretch", "Lights out on time"]);
  expect(document.body.textContent).not.toContain("The NHS suggests");
});

it("STARTER-HABITS-001: each starter fills its name and schedule, and he can change them before saving", async () => {
  const screen = await render(<HabitsPanel active />);
  const name = screen.getByRole("textbox", { name: "Habit name", exact: true });
  const when = screen.getByRole("combobox", { name: "When", exact: true });
  for (const [starter, kind] of [["Evening walk", "ANY_DAY"], ["Stretch", "DAYS_OFF"], ["Lights out on time", "WORK_DAYS"]] as const) {
    await screen.getByRole("button", { name: new RegExp(`^${starter}`) }).click();
    await expect.element(name).toHaveValue(starter);
    await expect.element(when).toHaveValue(kind);
  }
  expect(document.body.textContent).not.toContain("The NHS suggests");
  expect(await db.habits.count()).toBe(0);

  await name.fill("Lights out by 8");
  await when.selectOptions("DAYS_OFF");
  await screen.getByRole("button", { name: "SAVE HABIT", exact: true }).click();
  await expect.poll(async () => (await db.habits.toArray()).map((h) => [h.name, h.schedule.kind])).toEqual([["Lights out by 8", "DAYS_OFF"]]);
});

it("STARTER-HABITS-001: an active habit of the same name hides its starter; a put-away one doesn't", async () => {
  await habit("h1", "evening WALK");
  await habit("h2", "Stretch", "ARCHIVED");
  await render(<HabitsPanel active />);
  await expect.poll(starterNames).toEqual(["Drink-free day", "Stretch", "Lights out on time"]);
});

it("STARTER-HABITS-001: the switch hides the row and travels in the backup's settings", async () => {
  const screen = await render(<HabitsPanel active />);
  await expect.element(screen.getByRole("group", { name: "Habit starters" })).toBeVisible();
  const toggle = screen.getByRole("checkbox", { name: "Show habit starters", exact: true });
  await expect.element(toggle).toBeChecked();
  await toggle.click();
  await expect.element(toggle).not.toBeChecked();
  expect(document.querySelector(".habit-starters")).toBeNull();
  expect(readTravellingSettings().values[HABIT_STARTERS_KEY]).toBe("off");
  await toggle.click();
  await expect.element(screen.getByRole("group", { name: "Habit starters" })).toBeVisible();
  expect(readTravellingSettings().values[HABIT_STARTERS_KEY]).toBe("on");
});

it("STARTER-HABITS-001: switched off, the form opens without the row", async () => {
  localStorage.setItem(HABIT_STARTERS_KEY, "off");
  const screen = await render(<HabitsPanel active />);
  await expect.element(screen.getByRole("checkbox", { name: "Show habit starters", exact: true })).not.toBeChecked();
  await expect.element(screen.getByRole("button", { name: "SAVE HABIT", exact: true })).toBeVisible();
  expect(document.querySelector(".habit-starters")).toBeNull();
});

it("STARTER-HABITS-001: the form with the row showing fits 320 px, keeps 44 px targets and passes axe", async () => {
  await page.viewport(320, 800);
  const screen = await render(<HabitsPanel active />);
  await expect.element(screen.getByRole("group", { name: "Habit starters" })).toBeVisible();
  await screen.getByRole("button", { name: /^Drink-free day/ }).click();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  for (const control of document.querySelectorAll<HTMLElement>(".habits-panel button, .habits-panel select, .habits-panel input:not([type=checkbox])")) {
    expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect(document.querySelector<HTMLElement>(".habit-starters-switch")!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect((await axe.run(document.body)).violations).toEqual([]);
});
