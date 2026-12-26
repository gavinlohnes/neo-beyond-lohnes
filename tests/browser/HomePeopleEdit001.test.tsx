import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { addHomeItem, repeatRule } from "../../src/application/homeCommands";
import { addPersonDate } from "../../src/application/peopleCommands";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: the brief's phone checks at phone width. On Home, EDIT a job's repeat from 3 to 2
 * months; REMOVE it and UNDO. On People, fix a birthday's day. EDIT a fact's words; REMOVE another and UNDO.
 * Invented house and people details only. Saturday 31 October 2026.
 */
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 31, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const fits = (width: number) => {
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const b of document.querySelectorAll<HTMLElement>(".place-actions button, .place-undo button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
};

it("HOME-PEOPLE-EDIT-001: Home's EDIT changes a job's repeat and date in place; REMOVE takes it away; UNDO brings it back", async () => {
  const { reminder } = await addHomeItem({ item: "Furnace filter", details: "16x25x1", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-11-15" } });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit Furnace filter", exact: true }).click();
  const form = screen.getByRole("group", { name: "Edit Furnace filter" });
  await expect.element(form.getByRole("spinbutton", { name: "Repeat every" })).toHaveValue(3);
  await expect.element(form.getByLabelText("Next due")).toHaveValue("2026-11-15");
  await form.getByRole("spinbutton", { name: "Repeat every" }).fill("2");
  await form.getByLabelText("Next due").fill("2026-11-20");
  await form.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByText("Saved: Furnace filter, every 2 months, next 2026-11-20.")).toBeVisible();
  const saved = await db.obligations.get(reminder!.id);
  expect(saved).toMatchObject({ status: "OPEN", dueAt: "2026-11-20", recurrence: { rrule: repeatRule(2, "MONTHS", "2026-11-20") } });
  expect(await db.obligations.count()).toBe(1);

  await screen.getByRole("button", { name: "Remove Furnace filter", exact: true }).click();
  await expect.element(screen.getByText("Removed: Furnace filter. It won't come round again.")).toBeVisible();
  await expect.element(screen.getByText("No repeating home jobs yet.")).toBeVisible();
  fits(360);
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "Remove Furnace filter", exact: true })).toBeVisible();
  expect(await db.obligations.get(reminder!.id)).toMatchObject({ status: "OPEN", dueAt: "2026-11-20" });
});

it("HOME-PEOPLE-EDIT-001: a fact's EDIT rewords it; another's REMOVE takes it away and UNDO restores it", async () => {
  await addHomeItem({ item: "Water heater", details: "Model AB-40" });
  await addHomeItem({ item: "Plumber", details: "Ace Plumbing" });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit: Water heater: Model AB-40" }).click();
  const form = screen.getByRole("group", { name: "Edit the fact: Water heater: Model AB-40" });
  await form.getByRole("textbox", { name: "Fact" }).fill("Water heater: Model AB-50");
  await form.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByText("Water heater: Model AB-50", { exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "Remove: Plumber: Ace Plumbing" }).click();
  await expect.element(screen.getByText("Removed. Delta won't use it.")).toBeVisible();
  await expect.element(screen.getByText("Plumber: Ace Plumbing", { exact: true })).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(screen.getByText("Plumber: Ace Plumbing", { exact: true })).toBeVisible();
});

it("HOME-PEOPLE-EDIT-001: People's EDIT fixes a birthday's day; the list shows the new date", async () => {
  const { reminder } = await addPersonDate({ person: "Sam", occasion: "Birthday", month: 11, day: 14, note: "Likes gardening" });
  const screen = await render(<PeoplePanel active />);
  await screen.getByRole("button", { name: "Edit Sam's birthday", exact: true }).click();
  const form = screen.getByRole("group", { name: "Edit Sam's birthday" });
  await expect.element(form.getByRole("spinbutton", { name: "Day" })).toHaveValue(14);
  await form.getByRole("spinbutton", { name: "Day" }).fill("15");
  await form.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.element(screen.getByText("Saved: Sam's birthday, Nov 15.")).toBeVisible();
  await expect.element(screen.getByText("Sun, Nov 15", { exact: false })).toBeVisible();
  expect(await db.obligations.get(reminder.id)).toMatchObject({ dueAt: "2026-11-15", description: "Likes gardening" });
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(screen.getByText("Sat, Nov 14", { exact: false })).toBeVisible();
});

it("HOME-PEOPLE-EDIT-001: both pages with a form open fit 320 px, keep 44 px buttons and pass axe", async () => {
  await page.viewport(320, 800);
  await addHomeItem({ item: "Smoke alarm batteries", details: "9V", repeat: { every: 1, unit: "YEARS", firstDue: "2027-01-01" } });
  const home = await render(<HomePanel active />);
  await home.getByRole("button", { name: "Edit Smoke alarm batteries", exact: true }).click();
  await expect.element(home.getByRole("group", { name: "Edit Smoke alarm batteries" })).toBeVisible();
  fits(320);
  expect((await axe.run(home.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  await cleanup();
  await addPersonDate({ person: "Robin", occasion: "Anniversary", month: 2, day: 3 });
  const people = await render(<PeoplePanel active />);
  await people.getByRole("button", { name: "Edit Robin's anniversary", exact: true }).click();
  await expect.element(people.getByRole("group", { name: "Edit Robin's anniversary" })).toBeVisible();
  fits(320);
  expect((await axe.run(people.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});
