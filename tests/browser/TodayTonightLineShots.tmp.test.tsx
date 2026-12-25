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

const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shots of the tonight line", async () => {
  vi.setSystemTime(new Date(2026, 10, 18, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 10, 18, 16, 45));
  await render(<TodayScreen />);
  await expect.poll(() => document.querySelector("[data-tonight-line]")).not.toBeNull();
  await todaySettled();
  window.scrollTo(0, 0);
  shout("sweep-1-tonight-line-first-screen-360x800", await page.screenshot({ save: false }));
  shout("sweep-1-tonight-line-hero-360", await page.screenshot({ save: false, element: document.querySelector<HTMLElement>(".mode-header")! }));
});
