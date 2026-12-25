import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { completeShiftDown, markWorkEnded, startDay, startShiftDown, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/** INSIDE-004: one good moment at the Close, under LOOKING BACK. Same invented night as DayClose; placeholder text only. */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
let dayId = "";

beforeEach(async () => {
  localStorage.removeItem("beyond.close.done.v1");
  localStorage.removeItem("beyond.close.prompts.v1");
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  dayId = (await startDay(at(14, 16, 30).toISOString())).id;
  vi.setSystemTime(at(15, 6, 5));
  await markWorkEnded(dayId);
  vi.setSystemTime(at(15, 6, 30));
  const started = await startShiftDown(dayId, 10);
  vi.setSystemTime(at(15, 6, 40));
  await completeShiftDown(dayId, started);
  vi.setSystemTime(at(15, 6, 45));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

for (const width of [320, 412]) {
  it(`${width} px: a good moment alone saves as its own private entry, not in the Daily Note`, async () => {
    await page.viewport(width, 900);
    const screen = await render(<TodayScreen onOpenLife={() => {}} />);
    const close = screen.getByRole("region", { name: "Close the day" });
    await close.getByText(/^LOOKING BACK/).click();
    const field = close.getByLabelText("One good moment, if one comes to mind");
    await expect.element(field).toBeVisible();
    await expect.element(close.getByText("Kept on YOU · INSIDE. Delta doesn't read it.")).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(close.element(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await field.fill("Placeholder moment");
    await close.getByRole("button", { name: "SAVE TO NOTE" }).click();
    await expect.poll(async () => (await db.insideEntries.toArray()).map((e) => [e.moment, e.goodMoment])).toEqual([["CLOSE", "Placeholder moment"]]);
    expect(await db.dailyNotes.get(dayId)).toBeUndefined();
    await expect.poll(() => document.querySelector("[aria-label='Close the day']")).toBeNull();
  });
}

it("SKIP saves no good moment", async () => {
  const screen = await render(<TodayScreen onOpenLife={() => {}} />);
  const close = screen.getByRole("region", { name: "Close the day" });
  await close.getByText(/^LOOKING BACK/).click();
  await close.getByLabelText("One good moment, if one comes to mind").fill("Placeholder moment");
  await close.getByRole("button", { name: "SKIP" }).click();
  await expect.poll(() => document.querySelector("[aria-label='Close the day']")).toBeNull();
  expect(await db.insideEntries.count()).toBe(0);
});
