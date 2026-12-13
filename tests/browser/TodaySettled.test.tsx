import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * Flaky-test hunt, Dec 2026, item 1: the proof that todaySettled() waits for a TODAY section that lands after
 * TONIGHT'S ENERGY, not only for the energy section. The Eating Window card sits between the energy section and the
 * tiles and renders nothing until its own read lands. Here its real read is held back until LATE_FRAMES frames after
 * the energy section appears. The old helper (energy, then two frames) returned before the card arrived, so a tile
 * found then could be pushed down before the tap. The helper must not return until the card is on the page and the
 * tiles have stopped moving.
 *
 * The limit, on purpose: the helper waits for movement to stop, so it catches a section that lands within a few frames
 * of the last one (TODAY's reads are local and start together at mount). A section held back for longer than the
 * helper's still window would not be caught; the hunt's "stronger later fix" (a pending-reads mark on TODAY) is for that.
 *
 * Set-up as EatingWindow.test.tsx: Sat Nov 14 2026 is a Week A work night, the window on, read at 00:05.
 */
const LATE_FRAMES = 6;
vi.mock("../../src/application/eatingWindow", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../src/application/eatingWindow")>();
  return {
    ...real,
    getEatingWindowView: vi.fn(async (...args: Parameters<typeof real.getEatingWindowView>) => {
      const view = await real.getEatingWindowView(...args);
      await new Promise<void>((resolve) => {
        let after = -1;
        const step = () => {
          if (after < 0 && document.querySelector('.redesign-today [aria-label="Tonight\'s energy"]')) after = 0;
          if (after >= 0 && after++ >= LATE_FRAMES) { resolve(); return; }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      return view;
    }),
  };
});

const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const frames = (n: number) => new Promise<void>((resolve) => {
  const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
  step(n);
});
const tilesTop = () => document.querySelector(".redesign-today .cc-fuel")?.getBoundingClientRect().top;
const card = () => document.querySelector(".redesign-today [aria-label='Eating window']");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  await page.viewport(360, 800);
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  localStorage.clear();
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay(at(14, 16, 30).toISOString());
  await saveEatingWindowSettings({ enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() });
  vi.setSystemTime(at(15, 0, 5));
  localStorage.setItem("beyond.orientation.v1", "seen");
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("todaySettled waits for a section that lands after TONIGHT'S ENERGY, and the tiles then hold still", async () => {
  await render(<TodayScreen onOpenLife={() => {}} />);
  await todaySettled();
  expect(card(), "the Eating Window card is on the page when todaySettled returns").not.toBeNull();
  const top = tilesTop();
  expect(top).toBeDefined();
  await frames(30);
  expect(tilesTop()).toBe(top);
});
