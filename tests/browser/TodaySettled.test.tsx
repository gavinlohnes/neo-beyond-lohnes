import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { BRIDGE_TAPS_EVENT } from "../../src/ui/bridgeTaps";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * Flaky-test hunt, Dec 2026, item 1: the proof that todaySettled() waits for a TODAY section that lands after
 * TONIGHT'S ENERGY, not only for the energy section. The Eating Window card sits between the energy section and the
 * tiles and renders nothing until its own read finds the window on. Here the window is turned on, with the card's own
 * refresh event, ON_AFTER frames after the energy section appears, so the card lands a few frames later and pushes
 * the tiles down. The old helper (energy, then two frames) returned before the card arrived, so a tile found then
 * could be pushed down before the tap. The helper must not return until the card is on the page and the tiles have
 * stopped moving. Real code throughout: no module is mocked.
 *
 * The limit, on purpose: the helper waits for movement to stop, so it catches a section that lands within a few frames
 * of the last one (TODAY's reads are local and start together at mount). A section held back for longer than the
 * helper's still window would not be caught; the hunt's "stronger later fix" (a pending-reads mark on TODAY) is for that.
 *
 * Set-up as EatingWindow.test.tsx: Sat Nov 14 2026 is a Week A work night, read at 00:05.
 */
const ON_AFTER = 3;
const ENERGY = '.redesign-today [aria-label="Tonight\'s energy"]';

/** Turns the Eating Window on ON_AFTER frames after the energy section appears, then asks the card to read again. */
function turnWindowOnLate(): void {
  let after = -1;
  let left = 600; // never loops past the test
  const step = () => {
    if (left-- <= 0) return;
    if (after < 0 && document.querySelector(ENERGY)) after = 0;
    if (after >= 0 && after++ >= ON_AFTER) {
      void saveEatingWindowSettings({ enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() })
        .then(() => window.dispatchEvent(new Event(BRIDGE_TAPS_EVENT)));
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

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
  vi.setSystemTime(at(15, 0, 5));
  localStorage.setItem("beyond.orientation.v1", "seen");
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("todaySettled waits for a section that lands after TONIGHT'S ENERGY, and the tiles then hold still", async () => {
  turnWindowOnLate();
  await render(<TodayScreen onOpenLife={() => {}} />);
  expect(card(), "the card waits until the window is turned on").toBeNull();
  await todaySettled();
  expect(card(), "the Eating Window card is on the page when todaySettled returns").not.toBeNull();
  const top = tilesTop();
  expect(top).toBeDefined();
  await frames(30);
  expect(tilesTop()).toBe(top);
});
