import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, submitCheckIn, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { closedHeadsUps, getHeadsUp } from "../../src/application/headsUpQueries";
import type { HeadsUp } from "../../src/application/headsUp";

/**
 * GRAYSON-HEADS-UP-001 (DN-4): one heads-up line above tonight's plan on TODAY, the records a tap away, GOT IT closing
 * that item. The cases themselves are tested on fixed dates in tests/headsUp.test.ts; here the read is held to each
 * case's made-up result. VITE_HEADS_UP_SHOTS=<dir> (inside the repo) saves 360 px screenshots.
 */
vi.mock("../../src/application/headsUpQueries", async (original) => {
  const actual = await original<typeof import("../../src/application/headsUpQueries")>();
  return { ...actual, getHeadsUp: vi.fn(actual.getHeadsUp) };
});
const SHOTS = import.meta.env.VITE_HEADS_UP_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);

const CASES: HeadsUp[] = [
  { kind: "SHORT_SLEEP", key: "sleep:2026-10-29", at: 0, line: "Two short sleeps before Thursday's 3-night run.",
    records: ["Mon, Oct 26: slept 5h10; your usual is 6h40.", "Sun, Oct 25: slept 5h25; your usual is 6h40.", "Work nights from Thu, Oct 29: 3 in a row."] },
  { kind: "DUE_ON_WORK", key: "due:o1:2026-10-30", at: 0, line: "\"Call the bank\" is due during Thursday's shift.", records: ["Due Fri, Oct 30 at 02:00.", "Shift 18:00–06:00."] },
  { kind: "NO_ROOM", key: "room:2026-10-29:Workout B", at: 0, line: "Workout B on Thursday has no 180-minute gap outside your shift and sleep.",
    records: ["Thu, Oct 29: Workout B, about 180 minutes.", "Shift 18:00–06:00, with 50 minutes to get ready and travel.", "Sleep 06:45–13:45.", "Longest free stretch: 165 minutes."] },
];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(t(27, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  const day = await startDay();
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.mocked(getHeadsUp).mockReset();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("each case is one amber line above tonight's plan; tapping it shows the records behind it", async () => {
  await page.viewport(360, 900);
  for (const c of CASES) {
    await cleanup();
    vi.mocked(getHeadsUp).mockResolvedValue(c);
    vi.setSystemTime(t(27, 16, 40));
    const screen = await render(<App />);
    const note = screen.getByRole("note", { name: "Heads-up" });
    await expect.element(note.getByText(c.line)).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "PLAN TONIGHT ›" })).toBeVisible();
    await note.getByText(c.line).click();
    await expect.element(note.getByText(c.records.at(-1)!)).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect((await axe.run(note.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    if (SHOTS) {
      // TODAY scrolls inside its own frame, so the shot is of tonight's part of it, heads-up first.
      await page.screenshot({ element: note.element().closest(".console-guidance") as HTMLElement, path: `${SHOTS}/heads-up-${c.kind.toLowerCase().replace(/_/g, "-")}-360.png` });
    }
  }
});

it("GOT IT closes that item on this phone; nothing shows when the read finds nothing", async () => {
  vi.mocked(getHeadsUp).mockResolvedValue(CASES[1]!);
  vi.setSystemTime(t(27, 16, 40));
  const screen = await render(<App />);
  const note = screen.getByRole("note", { name: "Heads-up" });
  await note.getByRole("button", { name: "GOT IT" }).click();
  await expect.element(screen.getByRole("note", { name: "Heads-up" })).not.toBeInTheDocument();
  expect([...closedHeadsUps()]).toEqual(["due:o1:2026-10-30"]);
  await cleanup();
  vi.mocked(getHeadsUp).mockResolvedValue(null);
  const again = await render(<App />);
  await expect.element(again.getByRole("button", { name: "PLAN TONIGHT ›" })).toBeVisible();
  await expect.element(again.getByRole("note", { name: "Heads-up" })).not.toBeInTheDocument();
});
