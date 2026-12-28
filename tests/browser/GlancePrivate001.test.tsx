import { afterEach, describe, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import { startDay, submitCheckIn, updateSchedulePattern } from "../../src/application/commands";
import { createObligation } from "../../src/application/intentCommands";
import { formatLocalDate } from "../../src/engine/scheduledContext";
import { DailyControls as TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import type { CheckInValues } from "../../src/ui/screens/today/checkInFields";

/**
 * GRAYSON D2 (P0 privacy, Gavin 2026-12-27): a reminder titled with a medication and its dose ("Brandname" stands in
 * for a real name) shows as "Shot" on TODAY's glance cards, and its full title only once he opens it.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN: CheckInValues = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 };
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("D2 · TODAY keeps a private health item's name off the glance screen", () => {
  it("the NEXT card says Shot due and COMMITMENT says Shot until opened", async () => {
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 9, 14, 14, 0));
    await updateSchedulePattern({ anchorMonday: "2026-08-17", weeks: [{ workdays: [] }], shiftStartHour: 18, shiftEndHour: 6, postWorkTailHours: 6 });
    await createObligation({ title: "Brandname 2.5 mg", dueAt: formatLocalDate(new Date()) });
    const day = await startDay();
    await submitCheckIn(day.id, GREEN);

    const screen = await render(<TodayScreen />);
    await expect.element(screen.getByRole("button", { name: "Open COMMITMENT" })).toBeVisible();
    await expect.element(screen.getByText("Shot due", { exact: true })).toBeVisible();
    expect(document.body.innerText).not.toMatch(/Brandname|2\.5 mg/);
    if (SHOTS) {
      const card = document.querySelector<HTMLElement>(".console-guidance") ?? document.body;
      for (const width of [320, 360, 412]) {
        await page.viewport(width, 900);
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        await page.screenshot({ path: `${SHOTS}/d2-shot-due-${width}.png`, element: card });
      }
    }

    await screen.getByRole("button", { name: "Open COMMITMENT" }).click();
    await expect.element(screen.getByRole("heading", { name: "Brandname 2.5 mg" })).toBeVisible();
  });
});
