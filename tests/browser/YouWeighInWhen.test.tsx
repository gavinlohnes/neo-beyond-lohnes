/**
 * Polish audit W5 (YOU sprint, 2026-12-14): the weigh-in sheet says which night and time the weigh-in lands on, and
 * has the WHEN row the water and meal sheets use, so a weigh-in from before work can go on its own time.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import "../../src/ui/styles/global.css";

beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("1 H AGO puts the weigh-in an hour back, shows that time first, then returns to NOW", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 19, 10));
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  const when = screen.getByRole("group", { name: "When", exact: true }).last();
  await expect.element(when).toBeVisible();
  const line = () => [...document.querySelectorAll(".weigh-in__when")].at(-1)?.textContent ?? "";
  expect(line()).toMatch(/· 19:10$/);
  await when.getByRole("button", { name: "1 H AGO", exact: true }).click();
  await expect.poll(line).toMatch(/· 18:10$/);
  await screen.getByRole("spinbutton", { name: "Weight (lbs)" }).last().fill("182.4");
  await screen.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).last().click();
  await expect.poll(() => db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(1);
  const [event] = await db.events.where("type").equals("BODYWEIGHT_LOGGED").toArray();
  expect(new Date(event!.occurredAt).getHours()).toBe(18);
  expect(new Date(event!.occurredAt).getMinutes()).toBe(10);
  await expect.element(when.getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const chip of when.element().querySelectorAll("button")) expect(chip.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

it("a time that hasn't come yet is refused with a reason, and nothing is logged", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 19, 10));
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  await screen.getByRole("group", { name: "When", exact: true }).last().getByLabelText("Pick a time").fill("23:00");
  await screen.getByRole("spinbutton", { name: "Weight (lbs)" }).last().fill("182.4");
  await screen.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).last().click();
  await expect.element(screen.getByRole("alert").filter({ hasText: "That time hasn't come yet. Pick now or earlier." })).toBeVisible();
  expect(await db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(0);
});

it("a typed time from before the night began says so, and nothing is logged", async () => {
  vi.setSystemTime(new Date(2026, 11, 14, 18, 0));
  await startDay();
  vi.setSystemTime(new Date(2026, 11, 14, 19, 10));
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  await screen.getByRole("group", { name: "When", exact: true }).last().getByLabelText("Pick a time").fill("16:00");
  await screen.getByRole("spinbutton", { name: "Weight (lbs)" }).last().fill("182.4");
  await screen.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).last().click();
  await expect.element(screen.getByRole("alert").filter({ hasText: "That's before this night started at 16:30. Pick a later time." })).toBeVisible();
  expect(await db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(0);
});
