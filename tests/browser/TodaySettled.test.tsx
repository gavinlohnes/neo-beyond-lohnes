import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import type { ShiftRecoveryBrief } from "../../src/application/rotationProjection";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * Flaky-test hunt, Dec 2026, item 1: the proof that todaySettled() waits for a TODAY section that lands after
 * TONIGHT'S ENERGY, not only for the energy section. The shift recovery brief (one of four sections above the tiles
 * that read their own data and render nothing until it lands) is held back here until LATE_FRAMES frames after the
 * energy section appears. The old helper (energy, then two frames) returned before it arrived, so a tile found then
 * could be pushed down before the tap (MetricPage002's WEIGHT after #836). The helper must not return until the brief
 * is on the page and the tiles have stopped moving.
 *
 * The limit, on purpose: the helper waits for movement to stop, so it catches a section that lands within a few
 * frames of the last one (the real reads are local and start together at mount). A section held back for longer than
 * the helper's still window would not be caught; the hunt's "stronger later fix" (a pending-reads mark on TODAY) is
 * for that, if it ever happens.
 */
const LATE_FRAMES = 6;
const BRIEF: ShiftRecoveryBrief = { kind: "DAY_OFF", label: "Day off", headline: "A late section", detail: "Held back on purpose.", evidence: null };
vi.mock("../../src/application/shiftRecoveryQueries", () => ({
  getShiftRecoveryBrief: vi.fn(() => new Promise((resolve) => {
    let after = -1;
    const step = () => {
      if (after < 0 && document.querySelector('.redesign-today [aria-label="Tonight\'s energy"]')) after = 0;
      if (after >= 0 && after++ >= LATE_FRAMES) { resolve(BRIEF); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  })),
}));

const frames = (n: number) => new Promise<void>((resolve) => {
  const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
  step(n);
});
const tilesTop = () => document.querySelector(".redesign-today .cc-fuel")?.getBoundingClientRect().top;

beforeEach(async () => {
  await page.viewport(360, 800);
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  try { localStorage.clear(); } catch { /* ignore */ }
});
afterEach(async () => { await cleanup(); });

it("todaySettled waits for a section that lands after TONIGHT'S ENERGY, and the tiles then hold still", async () => {
  await startDay();
  await render(<TodayScreen />);
  await todaySettled();
  expect(document.querySelector(".redesign-today .shift-recovery-brief")).not.toBeNull();
  const top = tilesTop();
  expect(top).toBeDefined();
  await frames(30);
  expect(tilesTop()).toBe(top);
});
