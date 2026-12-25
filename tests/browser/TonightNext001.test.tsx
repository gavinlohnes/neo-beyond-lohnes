import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { markWorkStarted, setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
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
  // As in the app: read before tonight's shift ends, the plan is tonight's; read after, it has moved on to the next
  // shift (Nov 19 18:00), whose sleep is the next morning's.
  getShiftSleepPlan: async (now: Date = new Date()) => {
    if (!fixed.plan) return null;
    const next = now.getTime() >= new Date(2026, 10, 19, 6).getTime();
    const d = next ? 19 : 18;
    return {
      shift: { date: `2026-11-${d}`, start: new Date(2026, 10, d, 18).toISOString(), end: new Date(2026, 10, d + 1, 6).toISOString(), overnight: true, firstOfRun: !next, lastOfRun: false },
      cards: [],
      windows: [{ kind: "SLEEP", start: new Date(2026, 10, d + 1, 7, 30).toISOString(), end: new Date(2026, 10, d + 1, 14, 15).toISOString(), basis: "RHYTHM" }],
      caffeine: { hours: 6, setBy: "DEFAULT" },
      caffeineAt: new Date(2026, 10, d + 1, 1, 30).toISOString(),
      trainWindow: null,
    };
  },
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

it("on shift: the list waits behind MORE TODAY (T6), first inside it, and the started shift leaves", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 10, 18, 22));
  const screen = await render(<TodayScreen />);
  await expect.poll(() => document.querySelector(".today-next")).not.toBeNull();
  await todaySettled();
  const section = document.querySelector(".today-next")!;
  // Behind the closed MORE TODAY row, so not out front on shift.
  expect(section.closest("#today-more")).not.toBeNull();
  expect(section.closest("#today-more")!.hasAttribute("hidden")).toBe(true);
  expect(section.getClientRects().length).toBe(0);
  // The first thing inside MORE TODAY: nothing of the rest sits before it.
  expect(document.querySelector("#today-more")!.firstElementChild).toBe(section);
  await screen.getByRole("button", { name: /^MORE TODAY/ }).click();
  await expect.element(screen.getByRole("region", { name: "What's next tonight" })).toBeVisible();
  expect(rowText()).toEqual(["01:30Last caffeine", "06:00Shift ends", "07:30–14:15SleepLOCKED"]);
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

it("after the shift ends, tonight's sleep keeps its row: the plan is read for the lived day, not for now", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 10, 19, 9));
  const screen = await render(<TodayScreen />);
  await expect.element(screen.getByRole("region", { name: "What's next tonight" })).toBeVisible();
  await todaySettled();
  expect(rowText()).toEqual(["NOW–14:15SleepLOCKED"]);
});

it("on a day changed to OFF, the standing schedule's shift, sleep and caffeine rows don't show", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); const day = await startDay();
  await setWorkContext(day.id, "OFF", "MANUAL");
  vi.setSystemTime(new Date(2026, 10, 18, 16, 45));
  await render(<TodayScreen />);
  await expect.poll(() => document.querySelector('[data-today-next="none"]')).not.toBeNull();
  await todaySettled();
  expect(document.querySelector(".today-next")).toBeNull();
});

it("a day opened early (13:00, EARLY-DAY-START-001) shows tonight, not last night", async () => {
  vi.setSystemTime(new Date(2026, 10, 17, 16, 31)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 13)); await startDay(new Date(2026, 10, 18, 16, 30).toISOString());
  const screen = await render(<TodayScreen />);
  await expect.element(screen.getByRole("region", { name: "What's next tonight" })).toBeVisible();
  await todaySettled();
  expect(rowText()).toEqual(["18:00Shift starts", "01:30Last caffeine", "06:00Shift ends", "07:30–14:15SleepLOCKED"]);
});

