import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { getAdvisoryNotes } from "../../src/application/advisoryQueries";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";

/**
 * GRAYSON-TODAY-LATE-READ-001: TODAY can re-read itself while an earlier re-read is still going. The advisory notes are
 * read after the check-in, so holding that read keeps an older refresh's "no check-in" in hand while a newer one lands.
 */
vi.mock("../../src/application/advisoryQueries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/application/advisoryQueries")>()),
  getAdvisoryNotes: vi.fn(async () => []),
}));
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 12, 17, 10)); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.mocked(getAdvisoryNotes).mockClear(); });

const shown = () => document.querySelector(".redesign-today")?.textContent ?? "";

it("an older refresh that finishes late never puts back what TODAY read before a saved check-in", async () => {
  const notes = vi.mocked(getAdvisoryNotes);
  const day = await startDay();
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let finished = false;
  notes.mockImplementationOnce(async () => { await held; finished = true; return []; });
  await render(<TodayScreen />);
  await expect.poll(() => notes.mock.calls.length).toBe(1);

  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 3, alcoholUrge: 0 });
  // A newer refresh (coming back to the app) reads the check-in and lands first.
  document.dispatchEvent(new Event("visibilitychange"));
  await expect.poll(() => notes.mock.calls.length).toBe(2);
  await expect.poll(() => shown()).toContain("Nothing needs you.");
  expect(shown()).not.toContain("Not checked in.");

  release();
  await expect.poll(() => finished).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 400)); // the rest of the older refresh's reads
  expect(shown()).toContain("Nothing needs you.");
  expect(shown()).not.toContain("Not checked in.");
});

it("with three overlapping refreshes, the one that owns the day still shows it while the newest is slow", async () => {
  const notes = vi.mocked(getAdvisoryNotes);
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 3, alcoholUrge: 0 });
  const releases: (() => void)[] = [];
  const hold = async () => { await new Promise<void>((resolve) => { releases.push(resolve); }); return []; };
  // 1, the mount refresh, owns the day and is held. 2 and 3 start together, so 2 is superseded and lands; 3 is held.
  notes.mockImplementationOnce(hold).mockImplementationOnce(async () => []).mockImplementationOnce(hold);
  await render(<TodayScreen />);
  await expect.poll(() => notes.mock.calls.length).toBe(1);
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pageshow"));
  await expect.poll(() => notes.mock.calls.length).toBe(3);
  await new Promise((resolve) => setTimeout(resolve, 400)); // the rest of refresh 2's reads

  releases[0]!();
  await expect.poll(() => shown()).toContain("Nothing needs you.");
  releases[1]!();
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(shown()).toContain("Nothing needs you.");
});
