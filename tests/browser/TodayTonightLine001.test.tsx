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
 * Sweep #1 (Gavin, 2026-12-25, "All your picks"): at 16:30 TODAY's first screen shows tonight's plan with no scroll, as
 * one line under the shift header; the full WHAT'S NEXT TONIGHT list stays where it is. Setup as TonightNext001:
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

const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const line = () => document.querySelector<HTMLElement>("[data-tonight-line]");

it("16:45 before the shift: the tonight line sits under the shift header, on the first screen, and the list stays below", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 16, 45));
  const events = await db.events.count();
  await render(<TodayScreen />);
  await expect.poll(() => line()?.textContent).toBe("TONIGHT 18:00 shift · 01:30 last caffeine · 06:00 shift ends · 07:30–14:15 sleep");
  await todaySettled();
  const el = line()!;
  // Under the mode name, inside the hero, and fully on the first 360 x 800 screen with no scroll.
  expect(el.closest(".mode-header")).not.toBeNull();
  expect(follows(document.querySelector(".mode-header__name")!, el)).toBe(true);
  expect(window.scrollY).toBe(0);
  expect(el.getBoundingClientRect().bottom).toBeLessThanOrEqual(800);
  // The full list is still there, below.
  expect(follows(el, document.querySelector(".today-next")!)).toBe(true);
  // A sentence at 16 px, read only, no red, nothing saved, no sideways scroll.
  expect(getComputedStyle(el).fontSize).toBe("16px");
  expect(el.querySelectorAll("button, a").length).toBe(0);
  expect(el.closest(".btn-primary")).toBeNull();
  const rgb = getComputedStyle(el).color.match(/\d+/g)!.map(Number);
  expect(rgb[0]! - Math.max(rgb[1]!, rgb[2]!)).toBeLessThan(40);
  expect(await db.events.count()).toBe(events);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(el.closest(".mode-header")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});

it("on shift: the line drops the started shift; with no plan and nothing left, there is no line", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 10, 18, 22));
  await render(<TodayScreen />);
  await expect.poll(() => line()?.textContent).toBe("TONIGHT 01:30 last caffeine · 06:00 shift ends · 07:30–14:15 sleep");
  await cleanup();
  fixed.plan = false;
  await render(<TodayScreen />);
  await todaySettled();
  expect(line()).toBeNull();
});
