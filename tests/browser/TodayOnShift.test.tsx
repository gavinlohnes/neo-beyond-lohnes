import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * GRAYSON-POLISH-001 T6: on shift TODAY is the hero, the quick logs and the next action; the rest waits behind MORE
 * TODAY, closed. Off shift the page is as it was. Sat Nov 14 2026 is a Week A work night (18:00 to 06:00).
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const more = () => document.querySelector<HTMLElement>(".redesign-today #today-more");
const toggle = () => document.querySelector<HTMLButtonElement>(".redesign-today .today-more__toggle");
const shown = (el: Element | null | undefined) => !!el && el.getClientRects().length > 0;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  await page.viewport(360, 800);
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  localStorage.clear();
  localStorage.setItem("beyond.orientation.v1", "seen");
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay(at(14, 16, 30).toISOString());
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("on shift: the hero, NOW and NEXT, LOG MEAL, the numbers and the next action show; the rest waits behind MORE TODAY", async () => {
  vi.setSystemTime(at(15, 2, 10));
  const screen = await render(<TodayScreen onOpenLife={() => {}} onOpenRecord={() => {}} />);
  await todaySettled();
  await expect.poll(toggle).not.toBeNull();
  expect(toggle()!.getAttribute("aria-expanded")).toBe("false");
  expect(more()!.hidden).toBe(true);
  await expect.element(screen.getByRole("region", { name: "Day mode" })).toBeVisible();
  await expect.element(screen.getByRole("region", { name: "Next action" })).toBeVisible();
  await expect.element(screen.getByRole("region", { name: "Today's numbers" })).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "LOG MEAL", exact: true })).toBeVisible();
  expect(shown(document.querySelector("[aria-label='Operating state']"))).toBe(true); // NOW and NEXT stay out front
  // The rest is on the page (so lines that report their presence still count) but not shown until he opens it.
  const note = document.querySelector("#today-more .today-note-shortcut button");
  expect(note).not.toBeNull();
  expect(shown(note)).toBe(false);
  // Still one red at most, and never one hidden behind MORE TODAY.
  const reds = () => [...document.querySelectorAll<HTMLElement>(".redesign-today .btn-primary")].filter((b) => shown(b)).map((b) => b.textContent);
  expect(reds().length).toBeLessThanOrEqual(1);
  expect(document.querySelector("#today-more .btn-primary")).toBeNull();
  expect(Math.round(toggle()!.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await screen.getByRole("button", { name: "MORE TODAY", exact: true }).click();
  await expect.poll(() => toggle()!.getAttribute("aria-expanded")).toBe("true");
  await expect.poll(() => shown(note)).toBe(true);
  for (const w of [320, 360, 412]) { await page.viewport(w, 800); expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(w); }
  expect((await axe.run(document.querySelector(".redesign-today")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  expect(reds().length).toBeLessThanOrEqual(1);
  // TODAY stays mounted between tabs: leaving and coming back closes MORE TODAY again.
  await screen.rerender(<TodayScreen active={false} onOpenLife={() => {}} onOpenRecord={() => {}} />);
  await screen.rerender(<TodayScreen active onOpenLife={() => {}} onOpenRecord={() => {}} />);
  await expect.poll(() => toggle()?.getAttribute("aria-expanded")).toBe("false");
  expect(more()!.hidden).toBe(true);
});

it("off shift TODAY has no MORE TODAY: the page is as it was", async () => {
  vi.setSystemTime(at(14, 17, 0));
  const screen = await render(<TodayScreen onOpenLife={() => {}} onOpenRecord={() => {}} />);
  await todaySettled();
  await expect.element(screen.getByRole("button", { name: "LOG MEAL", exact: true })).toBeVisible();
  expect(toggle()).toBeNull();
  expect(more()!.hidden).toBe(false);
  expect(shown(document.querySelector(".redesign-today .today-note-shortcut button"))).toBe(true);
});
