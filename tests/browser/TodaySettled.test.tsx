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
 * tiles and renders nothing until its own read finds the window on. Once the energy section is on the page, the test
 * turns the window on ON_AFTER frames later and asks the card to read again with its own refresh event; the card lands
 * a few frames after that and pushes the tiles down. The old helper (energy, then two frames) returned before the
 * window was even turned on, so a tile found then could be pushed down before the tap. The helper must not return
 * until the card is on the page and the tiles have stopped moving. Real code throughout: no module is mocked.
 *
 * Counting from the call, not from a poll, keeps the timing fixed: the helper's energy check passes at once, so it
 * can return no sooner than STILL_FRAMES (20) frames later, and the card has to land inside that, ON_AFTER (2) frames
 * plus the save, the card's re-read and a render. That is the limit of the helper itself, on purpose: it waits for
 * movement to stop, so it catches a section that lands within a few frames of the last one (TODAY's reads are local
 * and start together at mount), not one held back past its still window. The hunt's "stronger later fix" (a
 * pending-reads mark on TODAY) is for that. The failure message gives the frames the card took, to read a red run.
 *
 * Set-up as EatingWindow.test.tsx: Sat Nov 14 2026 is a Week A work night, read at 00:05.
 */
const ON_AFTER = 2;
// The energy section, or (too few sleeps to draw it: polish T5) the hidden mark that its read has landed.
const ENERGY = '.redesign-today [aria-label="Tonight\'s energy"], .redesign-today [data-today-energy="none"]';
const WINDOW_ON = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" } } as const;

/** Turns the Eating Window on ON_AFTER frames from now, asks the card to read again, and counts frames until it shows. */
function turnWindowOnSoon(): { framesToCard: () => number | null; failed: () => string | null } {
  let frame = 0;
  let landed: number | null = null;
  let failed: string | null = null;
  const step = () => {
    frame += 1;
    if (frame === ON_AFTER) {
      saveEatingWindowSettings({ ...WINDOW_ON, safetyCheckedAt: at(14, 16).toISOString() })
        .then(() => window.dispatchEvent(new Event(BRIDGE_TAPS_EVENT)), (e: unknown) => { failed = String(e); });
    }
    if (card()) { landed = frame; return; }
    if (frame < 120 && !failed) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return { framesToCard: () => landed, failed: () => failed };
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
  await render(<TodayScreen onOpenLife={() => {}} />);
  await expect.poll(() => document.querySelector(ENERGY)).not.toBeNull();
  expect(card(), "the card waits until the window is turned on").toBeNull();
  const late = turnWindowOnSoon();
  await todaySettled();
  expect(late.failed(), "turning the window on").toBeNull();
  expect(card(), `the Eating Window card is on the page when todaySettled returns (it took ${late.framesToCard() ?? "more"} frames)`).not.toBeNull();
  const top = tilesTop();
  expect(top).toBeDefined();
  await frames(30);
  expect(tilesTop()).toBe(top);
});
