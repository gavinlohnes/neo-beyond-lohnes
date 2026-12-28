import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { endDay, logSleep, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { getObligations } from "../../src/application/intentQueries";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-DAY-OFF-SHAPE-001 on TODAY, with the LIFE-STATE-003 run (Wed and Thu Nov 18-19 2026 shifts): on RUN OVER
 * (Fri Nov 20) one Shape today? card carries the recovery contract, with no second card; on a later day off it shows
 * on its own; never on a work day; nothing is written without KEEP THIS.
 */
beforeEach(async () => {
  localStorage.clear();
  await page.viewport(390, 844);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 1, 12));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  for (const [d, sleep] of [[18, 330], [19, 360]] as const) {
    vi.setSystemTime(new Date(2026, 10, d, 16, 35));
    const day = await startDay();
    vi.setSystemTime(new Date(2026, 10, d, 16, 40)); await logSleep(day.id, sleep);
    vi.setSystemTime(new Date(2026, 10, d + 1, 16, 25)); await endDay(day.id);
  }
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

it("on RUN OVER: one Shape today? card with the recovery contract, below the next card, and no second contract card", async () => {
  vi.setSystemTime(new Date(2026, 10, 20, 18));
  await startDay();
  const events = await db.events.count();
  const screen = await render(<TodayScreen onOpenLife={() => {}} />);
  const shape = screen.getByRole("region", { name: "Shape today" });
  await expect.element(shape).toBeVisible();
  for (const title of ["Sleep first", "Easy training or rest", "Keep the day light"]) await expect.element(shape.getByRole("checkbox", { name: title })).toBeChecked();
  expect(screen.getByRole("region", { name: "Recovery contract" }).elements()).toHaveLength(0);
  const next = document.querySelector("[aria-label='Next action']"), after = document.querySelector("[aria-label='After the run']");
  expect(!!next && !!after && !!(next.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  expect(await db.events.count()).toBe(events);
  expect((await axe.run(shape.element(), { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  await userEvent.click(shape.getByRole("checkbox", { name: "Easy training or rest" }));
  await userEvent.click(shape.getByRole("button", { name: "KEEP THIS" }));
  await expect.element(screen.getByText("Kept for Sat: Sleep first, Keep the day light.")).toBeVisible();
  const planned = (await getObligations()).filter((o) => o.plannedAt === "2026-11-21").map((o) => o.title).sort();
  expect(planned).toEqual(["Keep the day light", "Sleep first"]);
  // UNDO brings the card back with the contract's rows, so he can keep it again (review note #1078).
  await userEvent.click(shape.getByRole("button", { name: "UNDO" }));
  await expect.element(screen.getByRole("region", { name: "Shape today" }).getByRole("checkbox", { name: "Sleep first" })).toBeVisible();
});

it("on a later day off it shows on its own when there's something to shape; NOT TODAY hides it; never on a work day", async () => {
  // A home job due tomorrow, so the card has a row.
  const { addHomeItem } = await import("../../src/application/homeCommands");
  vi.setSystemTime(new Date(2026, 10, 22, 10));
  await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-11-23" } });
  await startDay();
  const screen = await render(<TodayScreen onOpenLife={() => {}} />);
  const shape = screen.getByRole("region", { name: "Shape today" });
  await expect.element(shape.getByRole("checkbox", { name: "Furnace filter" })).toBeChecked();
  await userEvent.click(shape.getByRole("button", { name: "NOT TODAY" }));
  await expect.element(screen.getByRole("region", { name: "Shape today" })).not.toBeInTheDocument();
  await cleanup();
  // A work day (Mon Nov 23, Week A, its day started): no card.
  localStorage.clear();
  const open = (await db.beyondDays.toArray()).find((d) => d.status === "ACTIVE");
  if (open) { vi.setSystemTime(new Date(2026, 10, 23, 16, 25)); await endDay(open.id); }
  vi.setSystemTime(new Date(2026, 10, 23, 16, 35));
  await startDay();
  vi.setSystemTime(new Date(2026, 10, 23, 17));
  const work = await render(<TodayScreen onOpenLife={() => {}} />);
  await expect.element(work.getByText(/RUN|SHIFT|Shift/).first()).toBeVisible();
  await new Promise((r) => setTimeout(r, 300));
  expect(work.getByRole("region", { name: "Shape today" }).elements()).toHaveLength(0);
});
