import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { markWorkStarted, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * P-TODAY, Layout A item 6 (Gavin, 2026-12-12, "1 A and A"): WHAT'S NEXT TONIGHT on TODAY, the dry run's M1 gap. The
 * shift sleep plan's own numbers are covered in tests/integration/shiftSleepPlan.test.ts; here its read returns a fixed
 * plan, so the rows are known. The Eating Window is off and there's no week plan, so no window or workout rows.
 */
const fixed = vi.hoisted(() => ({ plan: true }));
vi.mock("../../src/application/shiftSleepPlan", async (original) => ({
  ...(await original<typeof import("../../src/application/shiftSleepPlan")>()),
  getShiftSleepPlan: async () => fixed.plan ? ({
    shift: { date: "2026-11-18", start: new Date(2026, 10, 18, 18).toISOString(), end: new Date(2026, 10, 19, 6).toISOString(), overnight: true, firstOfRun: true, lastOfRun: false },
    cards: [],
    windows: [{ kind: "SLEEP", start: new Date(2026, 10, 19, 7, 30).toISOString(), end: new Date(2026, 10, 19, 14, 15).toISOString(), basis: "RHYTHM" }],
    caffeine: { hours: 6, setBy: "DEFAULT" },
    caffeineAt: new Date(2026, 10, 19, 1, 30).toISOString(),
    trainWindow: null,
  }) : null,
}));
beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  fixed.plan = true;
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 1, 12));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const rowText = () => [...document.querySelectorAll(".today-next__row")].map((r) => r.textContent);
const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

it("before the shift: tonight's next things in time order, sleep locked, under the band, read only and with no red", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 16, 45));
  const events = await db.events.count();
  const screen = await render(<TodayScreen />);
  const list = screen.getByRole("region", { name: "What's next tonight" });
  await expect.element(list.getByRole("heading", { name: "WHAT'S NEXT TONIGHT" })).toBeVisible();
  await todaySettled();
  expect(rowText()).toEqual(["18:00Shift starts", "01:30Last caffeine", "06:00Shift ends", "07:30–14:15SleepLOCKED"]);
  const section = document.querySelector(".today-next")!;
  expect(section.querySelector(".today-next__row--locked")!.textContent).toBe("07:30–14:15SleepLOCKED");
  // Layout A: after the four numbers and the band.
  expect(follows(document.querySelector(".today-numbers")!, section)).toBe(true);
  expect(follows(document.querySelector(".today-life-state")!, section)).toBe(true);
  // Read only: no buttons, no red, and reading it saves nothing.
  expect(section.querySelectorAll("button, a").length).toBe(0);
  expect(section.querySelector(".btn-primary")).toBeNull();
  expect(await db.events.count()).toBe(events);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  for (const row of section.querySelectorAll<HTMLElement>(".today-next__row")) expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect((await axe.run(section, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});

it("on shift: the started shift leaves, and the list stays out front, not behind MORE TODAY", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 10, 18, 22));
  const screen = await render(<TodayScreen />);
  await expect.element(screen.getByRole("region", { name: "What's next tonight" })).toBeVisible();
  await todaySettled();
  expect(rowText()).toEqual(["01:30Last caffeine", "06:00Shift ends", "07:30–14:15SleepLOCKED"]);
  const section = document.querySelector(".today-next")!;
  expect(section.closest("#today-more")).toBeNull();
  const more = document.querySelector(".today-more__toggle");
  expect(more).not.toBeNull();
  expect(follows(section, more!)).toBe(true);
});

it("with nothing planned ahead the card hides and leaves only its hidden mark", async () => {
  fixed.plan = false;
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 16, 45));
  await render(<TodayScreen />);
  await expect.poll(() => document.querySelector('[data-today-next="none"]')).not.toBeNull();
  await todaySettled();
  expect(document.querySelector(".today-next")).toBeNull();
});
