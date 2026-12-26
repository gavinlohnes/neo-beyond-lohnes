import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { PlanTodayScreen } from "../../src/ui/screens/more/PlanTodayScreen";
import { IntentScreen } from "../../src/ui/screens/more/IntentScreen";
import { PeoplePanel } from "../../src/ui/components/PeoplePanel";
import { createObligation } from "../../src/application/intentCommands";
import { getObligations } from "../../src/application/intentQueries";
import { addPersonDate } from "../../src/application/peopleCommands";
import { rememberFact } from "../../src/application/alfred/alfredMemory";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-COMING-UP-001 part 2: Show it early on tasks, PLANS's Coming up group with the gift ideas line, and where new
 * People dates start. Invented people and tasks only. Tuesday 1 December 2026.
 */
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 1, 17)); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const fits = (width: number) => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
const noAxe = async (el: Element) => expect((await axe.run(el, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it.each([320, 360])("PLANS: Coming up lists what's inside its lead time, soonest first, with a saved gift idea, at %ipx", async (width) => {
  await page.viewport(width, 900);
  await createObligation({ title: "Car registration", dueAt: "2026-12-07", leadDays: 7 });
  await addPersonDate({ person: "Sam", occasion: "Birthday", month: 12, day: 11, leadDays: 14 }, new Date(2026, 11, 1, 17));
  await rememberFact("Sam: gift idea, a record player", "PERSON", "PEOPLE");
  await createObligation({ title: "Plain later", dueAt: "2026-12-10" });
  const screen = await render(<div className="screen more-operator"><PlanTodayScreen onOpen={() => {}} /></div>);
  const section = screen.getByRole("region", { name: "Coming up" });
  await expect.element(section.getByText("Coming up: due Mon, Dec 7")).toBeVisible();
  await expect.element(section.getByText("Coming up: due Fri, Dec 11")).toBeVisible();
  const titles = [...section.element().querySelectorAll(".plan-task strong")].map((s) => s.textContent);
  expect(titles).toEqual(["Car registration", "Sam's birthday"]);
  await expect.element(section.getByText("Sam's birthday: you saved 1 gift idea for Sam. They're on Sam's page in MORE · People.")).toBeVisible();
  expect(section.element().textContent).not.toMatch(/Plain later|overdue|missed/i);
  fits(width);
  await noAxe(section.element());
});

it("PLANS: a new task with a due date can show early; without a due date the choice isn't offered", async () => {
  await page.viewport(360, 900);
  const screen = await render(<div className="screen more-operator"><PlanTodayScreen onOpen={() => {}} /></div>);
  await screen.getByRole("textbox", { name: "Add a task for today" }).fill("Order Sam's present");
  await screen.getByText("Date, Mission, repeat & estimate").click();
  expect(screen.getByRole("group", { name: "Show it early" }).elements()).toHaveLength(0);
  await screen.getByLabelText("Due date (optional)").fill("2026-12-20");
  const early = screen.getByRole("group", { name: "Show it early" });
  await expect.element(early.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
  // A half-typed Other blocks ADD; clearing the due date takes the choice away and ADD is free again.
  await early.getByRole("button", { name: "Other" }).click();
  await early.getByRole("spinbutton", { name: "Days early (3 to 60)" }).fill("2");
  await expect.element(screen.getByRole("button", { name: "ADD TO TODAY" })).toBeDisabled();
  await screen.getByLabelText("Due date (optional)").fill("");
  await expect.element(screen.getByRole("button", { name: "ADD TO TODAY" })).toBeEnabled();
  await screen.getByLabelText("Due date (optional)").fill("2026-12-20");
  const again = screen.getByRole("group", { name: "Show it early" });
  await expect.element(again.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
  await again.getByRole("button", { name: "2 weeks" }).click();
  await noAxe(again.element());
  await screen.getByRole("button", { name: "ADD TO TODAY" }).click();
  await expect.element(screen.getByText("Added “Order Sam's present” to your plan; it shows 2 weeks early.")).toBeVisible();
  await expect.poll(async () => (await getObligations()).find((o) => o.title === "Order Sam's present")?.leadDays).toBe(14);
});

it("Tasks: EDIT opens with the task's Show it early and None takes it off; the detail line says it", async () => {
  await page.viewport(320, 900);
  await createObligation({ title: "Renew licence", dueAt: "2027-01-20", leadDays: 21 });
  const screen = await render(<IntentScreen />);
  await screen.getByRole("button", { name: "Open Renew licence" }).click();
  await expect.element(screen.getByText(/· shows 3 weeks early/)).toBeVisible();
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  const early = screen.getByRole("group", { name: "Show it early" });
  await expect.element(early.getByRole("button", { name: "Other" })).toHaveAttribute("aria-pressed", "true");
  await expect.element(early.getByRole("spinbutton", { name: "Days early (3 to 60)" })).toHaveValue(21);
  fits(320);
  await early.getByRole("button", { name: "None" }).click();
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(async () => (await getObligations()).find((o) => o.title === "Renew licence")?.leadDays ?? "none").toBe("none");
});

it("People: New dates show early sets where new dates start; dates already saved keep their own", async () => {
  await page.viewport(360, 900);
  await addPersonDate({ person: "Ana", occasion: "Birthday", month: 6, day: 2, leadDays: 14 }, new Date(2026, 11, 1, 17));
  const screen = await render(<PeoplePanel active />);
  await screen.getByText("New dates show early", { exact: true }).click();
  const start = screen.getByRole("group", { name: "New dates start at" });
  await expect.element(start.getByRole("button", { name: "2 weeks" })).toHaveAttribute("aria-pressed", "true");
  await start.getByRole("button", { name: "1 week" }).click();
  await expect.element(screen.getByText("New dates now start 1 week early.")).toBeVisible();
  const add = screen.getByRole("group", { name: "Show it early" });
  await expect.element(add.getByRole("button", { name: "1 week" })).toHaveAttribute("aria-pressed", "true");
  expect(localStorage.getItem("beyond.peopleDateLeadDays")).toBe("7");
  await start.getByRole("button", { name: "None" }).click();
  await expect.element(screen.getByRole("group", { name: "Show it early" }).getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("textbox", { name: "Who" }).fill("Lee");
  await screen.getByRole("combobox", { name: "Month" }).selectOptions("3");
  await screen.getByRole("spinbutton", { name: "Day" }).fill("5");
  await screen.getByRole("button", { name: "SAVE DATE" }).click();
  await expect.element(screen.getByText("Saved: Lee's birthday, March 5. It repeats every year.")).toBeVisible();
  const all = await db.obligations.toArray();
  expect(all.find((o) => o.title === "Lee's birthday")?.leadDays).toBeUndefined();
  expect(all.find((o) => o.title === "Ana's birthday")?.leadDays).toBe(14);
  fits(360);
});
