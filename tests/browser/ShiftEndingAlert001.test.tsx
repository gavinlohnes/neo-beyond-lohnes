import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { updateSchedulePattern } from "../../src/application/commands";
import { getKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { elementShot } from "./helpers/elementShot";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-SHIFT-ENDING-ALERT-001: Shift ending, the heads-up before the shift ends. Off until he turns it on; ON picks 15
 * minutes, the time saves, OFF clears it. Sat Nov 14 2026 is a Week A work night. 320/360/412 px with axe.
 * VITE_SHIFT_ENDING_SHOTS=<dir> (inside the repo) saves a screenshot.
 */
const SHOTS = import.meta.env.VITE_SHIFT_ENDING_SHOTS as string | undefined;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 17));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await page.viewport(320, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("Shift ending is off; ON picks 15 minutes and says when it comes; the time saves; OFF clears it; fits 320 to 412", async () => {
  const screen = await render(<KeyMomentAlerts />);
  const toggle = screen.getByRole("button", { name: "Shift ending alert" });
  await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
  await expect.element(screen.getByRole("combobox", { name: "Shift ending alert lead time" })).not.toBeInTheDocument();
  await expect.element(screen.getByText(/It never pushes out a task or shot reminder/)).toBeVisible();
  await toggle.click();
  const lead = screen.getByRole("combobox", { name: "Shift ending alert lead time" });
  await expect.element(lead).toHaveValue("15");
  await expect.poll(async () => (await getKeyMomentAlerts()).shiftEndingMinutes).toBe(15);
  // The next one, from the same plan the phone gets: 05:45 on Sun Nov 15, before the 06:00 end.
  await expect.element(screen.getByText(/05:45/).first()).toBeVisible();
  await lead.selectOptions("30");
  await expect.poll(async () => (await getKeyMomentAlerts()).shiftEndingMinutes).toBe(30);
  const card = toggle.element().closest(".card")!;
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 900);
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const control of card.querySelectorAll<HTMLElement>("button, select")) {
      if (control.getClientRects().length) expect(control.getBoundingClientRect().height, control.outerHTML.slice(0, 60)).toBeGreaterThanOrEqual(44);
    }
  }
  expect((await axe.run(card, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  // Listed where it ranks: right after Task due, before Up for the shift.
  const titles = [...document.querySelectorAll(".card-title")].map((h) => h.textContent);
  expect(titles.indexOf("Shift ending")).toBe(titles.indexOf("Task due") + 1);
  expect(titles.indexOf("Up for the shift")).toBe(titles.indexOf("Shift ending") + 1);
  if (SHOTS) await elementShot(`${SHOTS}/shift-ending-on-360.png`, card as HTMLElement);
  await toggle.click();
  await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await getKeyMomentAlerts()).shiftEndingMinutes).toBeUndefined();
}, 120_000);
