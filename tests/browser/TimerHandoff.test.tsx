import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { writePlanSent } from "../../src/application/bridgePlan";
import { bridgeLinks, currentBridgePlan } from "../../src/ui/bridgeHandoff";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { captureDesignSurface } from "./helpers/designAudit";

/**
 * Dry run, Dec 26 (M3): START FAST started BEYOND's timer, but none reached the lock screen. The hand-off runs after the
 * save, and Chrome may hold an app launch no recent tap started. When the page doesn't leave for the Bridge, the screen
 * offers UPDATE TIMER, a link he taps, which hands over the same plan. The same line serves TODAY's Eating Window card.
 */
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel) Chrome/141 Mobile";
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() };
let opened: string[] = [];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await saveEatingWindowSettings(on);
  await startDay(at(14, 16, 30).toISOString());
  vi.setSystemTime(at(14, 20));
  opened = [];
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
  writePlanSent(await currentBridgePlan());
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });

async function openRow() {
  const screen = await render(<DailyChecksScreen active />);
  await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
  return { screen, row: screen.getByRole("listitem", { name: "Eating Window" }) };
}

describe("the fast timer reaches the phone", () => {
  for (const width of [320, 360]) {
    it(`offers UPDATE TIMER when the Bridge didn't open, and its tap hands over the plan, at ${width} px`, async () => {
      await page.viewport(width, 900);
      vi.spyOn(bridgeLinks, "open").mockImplementation((url: string) => { opened.push(url); });
      const { screen, row } = await openRow();
      await row.getByRole("button", { name: "START FAST" }).click();
      await expect.poll(() => opened.length).toBe(1);
      const line = screen.getByText("Health Bridge didn't open, so the lock screen timer isn't updated.", { exact: false });
      await expect.element(line).toBeVisible();
      const update = screen.getByRole("link", { name: "UPDATE TIMER" });
      expect(update.element().getAttribute("href")).toMatch(/^intent:\/\/plan\?plan=/);
      expect(update.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      const held = document.querySelector("[data-timer-held]")!;
      expect((await axe.run(held, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
      if (width === 360) await captureDesignSurface("YOU · Daily checks, the fast timer didn't reach the phone", held);
      await update.click();
      expect(opened).toHaveLength(2);
      expect(opened[1]).toBe(opened[0]);
      await expect.element(screen.getByRole("link", { name: "UPDATE TIMER" })).not.toBeInTheDocument();
    });
  }

  it("says nothing when the Bridge opens over the page", async () => {
    await page.viewport(360, 900);
    let state: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => state);
    vi.spyOn(bridgeLinks, "open").mockImplementation((url: string) => {
      opened.push(url);
      state = "hidden"; document.dispatchEvent(new Event("visibilitychange"));
      setTimeout(() => { state = "visible"; document.dispatchEvent(new Event("visibilitychange")); }, 50);
    });
    const { screen, row } = await openRow();
    await row.getByRole("button", { name: "START FAST" }).click();
    await expect.poll(() => opened.length).toBe(1);
    await new Promise((r) => setTimeout(r, 2000));
    expect(screen.getByRole("link", { name: "UPDATE TIMER" }).elements()).toHaveLength(0);
  });
});
