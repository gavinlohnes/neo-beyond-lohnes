import { beforeEach as optionalToolFixture } from "vitest";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
optionalToolFixture(() => { for (const feature of ["minimumDay", "smallSteps", "foodLookup"] as const) setHiddenFeature(feature, true); });
import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { repeatRule } from "../../src/application/homeCommands";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { DailyControls as TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-COMING-UP-001: Show it early on the People and Home forms at phone width, and TODAY saying "Coming up"
 * for an item inside its own lead time. Invented people and house details only.
 */
beforeEach(async () => { await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); });
// The brief asks for 320 px with Show it early open; 360 is the usual phone width. Both are checked.
// Part 2 added People's "New dates show early" fold, so the check reads one group's chips only.
const chipsFit = async (group: Element) => {
  for (const width of [320, 360]) {
    await page.viewport(width, 800);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(document.documentElement.scrollWidth, `width ${width}`).toBeLessThanOrEqual(width);
    const chips = group.querySelectorAll<HTMLElement>(".show-early__chips .chip");
    expect(chips.length).toBe(5);
    for (const chip of chips) {
      const r = chip.getBoundingClientRect();
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(r.right, `width ${width}`).toBeLessThanOrEqual(width);
    }
  }
};
const noAxe = async (el: Element) => expect((await axe.run(el, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);

it("People: a new date starts at 2 weeks early; picking 1 week saves it and the list says so", async () => {
  const screen = await render(<PeoplePanel active />);
  const early = screen.getByRole("group", { name: "Show it early" });
  await expect.element(early.getByRole("button", { name: "2 weeks" })).toHaveAttribute("aria-pressed", "true");
  await expect.element(early.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "false");
  await chipsFit(early.element());
  await noAxe(early.element());
  await screen.getByRole("textbox", { name: "Who" }).fill("Sam");
  await screen.getByRole("combobox", { name: "Month" }).selectOptions("3");
  await screen.getByRole("spinbutton", { name: "Day" }).fill("14");
  await early.getByRole("button", { name: "1 week" }).click();
  await expect.element(early.getByRole("button", { name: "1 week" })).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("button", { name: "SAVE DATE" }).click();
  await expect.element(screen.getByText("Saved: Sam's birthday, March 14. It repeats every year and shows 1 week early.")).toBeVisible();
  await expect.poll(async () => (await db.obligations.toArray()).find((o) => o.title === "Sam's birthday")?.leadDays).toBe(7);
  await expect.element(screen.getByText(/shows 1 week early/).first()).toBeVisible();
  // The form is back to its starting value for the next date.
  await expect.element(screen.getByRole("group", { name: "Show it early" }).getByRole("button", { name: "2 weeks" })).toHaveAttribute("aria-pressed", "true");
});

it("Home: Show it early appears with a repeat, starts at None, and Other takes 3 to 60 days before SAVE is allowed", async () => {
  const screen = await render(<HomePanel active />);
  await expect.element(screen.getByRole("textbox", { name: "What" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Show it early" }).elements()).toHaveLength(0);
  await screen.getByRole("textbox", { name: "What" }).fill("Gutters");
  await screen.getByRole("spinbutton", { name: "Repeat every (optional)" }).fill("6");
  const next = new Date(); next.setDate(next.getDate() + 30);
  await screen.getByLabelText("Next due").fill(formatLocalDate(next));
  const early = screen.getByRole("group", { name: "Show it early" });
  await expect.element(early.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
  await chipsFit(early.element());
  await early.getByRole("button", { name: "Other" }).click();
  await early.getByRole("spinbutton", { name: "Days early (3 to 60)" }).fill("2");
  await expect.element(early.getByText("Use a whole number of days, 3 to 60.")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "SAVE", exact: true })).toBeDisabled();
  await early.getByRole("spinbutton", { name: "Days early (3 to 60)" }).fill("10");
  await expect.element(early.getByText("It shows on TODAY 10 days early, reading “Coming up”. The due date stays the same.")).toBeVisible();
  await noAxe(early.element());
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByText(/^Saved: Gutters, every 6 months from .+, shows 10 days early\.$/)).toBeVisible();
  await expect.poll(async () => (await db.obligations.toArray()).find((o) => o.title === "Home: Gutters")?.leadDays).toBe(10);
  await expect.element(screen.getByText(/in 30 days · shows 10 days early/)).toBeVisible();
});

it("Home: EDIT opens with the job's Show it early chosen and None takes it off", async () => {
  const next = new Date(); next.setDate(next.getDate() + 40);
  await createObligation({ title: "Home: Furnace filter", dueAt: formatLocalDate(next), leadDays: 14, recurrence: { rrule: repeatRule(3, "MONTHS", formatLocalDate(next)) } });
  const screen = await render(<HomePanel active />);
  await screen.getByRole("button", { name: "Edit Furnace filter", exact: true }).click();
  const form = screen.getByRole("group", { name: "Edit Furnace filter" });
  const early = form.getByRole("group", { name: "Show it early" });
  await expect.element(early.getByRole("button", { name: "2 weeks" })).toHaveAttribute("aria-pressed", "true");
  await early.getByRole("button", { name: "None" }).click();
  await form.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect.poll(async () => (await db.obligations.toArray()).find((o) => o.title === "Home: Furnace filter")?.leadDays ?? "none").toBe("none");
});

it("TODAY: a date inside its own lead time reads Coming up, calm, and a plain one ten days out stays quiet", async () => {
  const ten = new Date(); ten.setDate(ten.getDate() + 10);
  await createObligation({ title: "Plain thing", dueAt: formatLocalDate(ten) });
  await createObligation({ title: "Ana's birthday", dueAt: formatLocalDate(ten), leadDays: 14 });
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TodayScreen />);
  const row = screen.getByRole("button", { name: "Open COMMITMENT" });
  await expect.element(row.getByText(/Ana's birthday · Coming up: due /)).toBeVisible();
  expect(row.element().textContent).not.toMatch(/Plain thing|[Oo]verdue/);
  await row.click();
  await expect.element(screen.getByText(/^Coming up: due [A-Z][a-z]{2} \d{1,2}$/)).toBeVisible();
});
