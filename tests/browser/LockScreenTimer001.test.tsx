import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { getDayMarks, saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { getKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { takeBridgeTapsFromUrl } from "../../src/ui/bridgeTaps";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 L16f · the window-closing alert (off until he turns it on, lead editable), the Lock screen
 * timer switch (on until he turns it off), and END FAST / CLOSE WINDOW tapped on the lock screen arriving on a Health
 * Bridge link: written once at the tap's time, said on TODAY's card, still there after a reload. Sat Nov 14 2026 is a
 * Week A work night; its window opens 14:00 on Nov 15. 320/360/412 px with axe.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
async function shot(name: string, width: number) {
  if (!SHOTS) return;
  await page.viewport(width, Math.ceil(document.documentElement.scrollHeight));
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  await page.viewport(width, 900);
}
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "14:00" }, safetyCheckedAt: at(1, 16).toISOString() };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 17));
  localStorage.setItem("beyond.orientation.v1", "seen");
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await page.viewport(320, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.bridgeTaps.handled.v1"); sessionStorage.removeItem("beyond.bridgeTaps.line"); window.scrollTo(0, 0); window.history.replaceState(null, "", window.location.pathname); });

async function fits(root: Element, width: number) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const control of root.querySelectorAll<HTMLElement>("button, select")) {
    if (!control.getClientRects().length) continue;
    expect(control.getBoundingClientRect().height, control.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(root, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
}

describe("L16f · KEY-MOMENT ALERTS", () => {
  it("the closing alert is off; ON picks 30, the lead saves, OFF clears it; the timer switch saves off and back on; fits 320 to 412", async () => {
    const screen = await render(<KeyMomentAlerts />);
    const close = screen.getByRole("button", { name: "Eating window closes alert" });
    await expect.element(close).toHaveAttribute("aria-pressed", "false");
    await expect.element(screen.getByRole("combobox", { name: "Eating window closing alert lead time" })).not.toBeInTheDocument();
    await close.click();
    await expect.element(screen.getByRole("combobox", { name: "Eating window closing alert lead time" })).toHaveValue("30");
    await expect.poll(async () => (await getKeyMomentAlerts()).windowCloseMinutes).toBe(30);
    await screen.getByRole("combobox", { name: "Eating window closing alert lead time" }).selectOptions("60");
    await expect.poll(async () => (await getKeyMomentAlerts()).windowCloseMinutes).toBe(60);
    const timer = screen.getByRole("button", { name: "Lock screen timer" });
    await expect.element(timer).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText(/It never buzzes/)).toBeVisible();
    for (const width of [320, 360, 412]) await fits(screen.container, width);
    await shot("l16f-alerts", 360);
    await timer.click();
    await expect.poll(async () => (await getKeyMomentAlerts()).lockScreenTimer).toBe(false);
    await timer.click();
    await expect.poll(async () => (await getKeyMomentAlerts()).lockScreenTimer).toBeUndefined();
    await close.click();
    await expect.poll(async () => (await getKeyMomentAlerts()).windowCloseMinutes).toBeUndefined();
  });
});

describe("L16f · a lock screen tap reaching BEYOND", () => {
  it("CLOSE WINDOW at 17:05 lands once at 17:05, TODAY says so, the address drops it, and a second link writes nothing", async () => {
    await saveEatingWindowSettings(on);
    const day = await startDay(at(14, 16, 30).toISOString());
    const tap = at(14, 17, 5).getTime();
    vi.setSystemTime(at(14, 17, 20));
    window.history.replaceState(null, "", `${window.location.pathname}?bm=C${tap}`);
    const screen = await render(<TodayScreen onOpenLife={() => {}} />);
    await takeBridgeTapsFromUrl();
    expect(new URL(window.location.href).searchParams.get("bm")).toBeNull();
    const card = screen.getByRole("region", { name: "Eating window" });
    await expect.element(card.getByText("From your lock screen: window closed at 17:05.")).toBeVisible();
    // TODAY follows the mark: a fast in progress, END FAST to end it.
    await expect.element(card.getByRole("button", { name: "END FAST" })).toBeVisible();
    for (const width of [320, 360, 412]) await fits(card.element(), width);
    await shot("l16f-today-tap", 360);
    expect((await getDayMarks(day.id)).map((m) => [m.boundary, Date.parse(m.at)])).toEqual([["CLOSED", tap]]);
    // The Bridge adds the same tap to the next page it opens, until a plan tells it BEYOND has it.
    window.history.replaceState(null, "", `${window.location.pathname}?bm=C${tap}`);
    await takeBridgeTapsFromUrl();
    expect(await getDayMarks(day.id)).toHaveLength(1);
    // After a reload the mark is still read from the record.
    await cleanup();
    const again = await render(<TodayScreen onOpenLife={() => {}} />);
    await expect.element(again.getByRole("region", { name: "Eating window" }).getByRole("button", { name: "END FAST" })).toBeVisible();
  });
});
