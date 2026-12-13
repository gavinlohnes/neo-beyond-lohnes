import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { startDay } from "../../src/application/commands";
import type { ShiftRecoveryBrief } from "../../src/application/rotationProjection";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";
import { todaySettled } from "./helpers/todaySettled";

/**
 * Flaky-test hunt, Dec 2026, item 1: the proof that todaySettled() waits for a late TODAY section, not only TONIGHT'S
 * ENERGY. The shift recovery brief (one of four sections above the tiles that read their own data and render nothing
 * until it lands) is held back here for 1.5 s, long after the energy read. The old helper returned before it arrived,
 * so a tile found then could be pushed down before the tap (MetricPage002's WEIGHT after #836). The helper must not
 * return until the brief is on the page and the tiles have stopped moving.
 */
const LATE_MS = 1500;
const BRIEF: ShiftRecoveryBrief = { kind: "DAY_OFF", label: "Day off", headline: "A late section", detail: "Held back on purpose.", evidence: null };
vi.mock("../../src/application/shiftRecoveryQueries", () => ({
  getShiftRecoveryBrief: vi.fn(() => new Promise((resolve) => setTimeout(() => resolve(BRIEF), LATE_MS))),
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
  const started = performance.now();
  await render(<TodayScreen />);
  await todaySettled();
  expect(performance.now() - started).toBeGreaterThanOrEqual(LATE_MS);
  expect(document.querySelector(".redesign-today .shift-recovery-brief")).not.toBeNull();
  const top = tilesTop();
  expect(top).toBeDefined();
  await frames(30);
  expect(tilesTop()).toBe(top);
});
