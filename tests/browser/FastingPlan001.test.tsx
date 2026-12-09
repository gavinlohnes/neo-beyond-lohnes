import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { getDayMarks, getEatingWindowSettings, saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { EatingWindowSetup } from "../../src/ui/screens/body/EatingWindowSetup";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 L16d · the fasting plan. One tap starts a fast from Daily checks; a past day's fast is fixed
 * with UNDO; Night shift fills every kind; the lift-day rule and what breaks a fast are his; PAUSE and RESUME keep the
 * plan; MOVE TODAY moves one day and SAVE AS MY PLAN keeps it. Sat Nov 14 2026 is a Week A work night. 320/360/412 px
 * with axe. VITE_WALKTHROUGH_SHOTS=<dir> saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await page.viewport(320, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

async function fits(root: Element, width: number, selector: string) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const control of root.querySelectorAll<HTMLElement>(selector)) {
    if (!control.getClientRects().length) continue;
    expect(control.getBoundingClientRect().height, control.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(root, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
}
async function shot(name: string, width: number) {
  if (!SHOTS) return;
  await page.viewport(width, Math.ceil(document.documentElement.scrollHeight));
  await new Promise((r) => setTimeout(r, 200));
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  await page.viewport(width, 900);
}

describe("Daily checks: the Eating Window row", () => {
  it("START FAST in one tap, UNDO; a past day's fast added and fixed with UNDO; PAUSE and RESUME; fits 320 to 412", async () => {
    await saveEatingWindowSettings(on);
    const first = await startDay(at(14, 16, 30).toISOString());
    vi.setSystemTime(at(15, 16, 31));
    await startDay(at(15, 16, 30).toISOString());
    vi.setSystemTime(at(15, 20));
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    const row = screen.getByRole("listitem", { name: "Eating Window" });
    await expect.element(row.getByText("Opens at 14:00, closes at 00:00.")).toBeVisible();
    await row.getByRole("button", { name: "START FAST" }).click();
    await expect.element(screen.getByText("Fast started.")).toBeVisible();
    await expect.element(row.getByRole("button", { name: "END FAST" })).toBeVisible();
    await expect.element(row.getByText(/^Fasting for 0 h 0 min/)).toBeVisible();
    for (const width of [320, 360, 412]) await fits(document.querySelector(".daily-checks")!, width, ".daily-checks button, .daily-checks input");
    await shot("l16d-checks-fast", 360);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(row.getByRole("button", { name: "START FAST" })).toBeVisible();

    // Yesterday: add when the fast started, fix it, UNDO.
    await screen.getByRole("button", { name: "Previous day" }).click();
    await expect.element(row.getByText("No fast times recorded on this day.")).toBeVisible();
    await row.getByRole("button", { name: "ADD A FAST TIME" }).click();
    await row.getByLabelText("Time").fill("23:10");
    await row.getByRole("button", { name: "SAVE TIME" }).click();
    await expect.element(row.getByText("Fast started at 23:10")).toBeVisible();
    await row.getByRole("button", { name: "Fix: Fast started at 23:10" }).click();
    await row.getByLabelText("Time").fill("01:00");
    await row.getByRole("button", { name: "SAVE TIME" }).click();
    await expect.element(row.getByText("Fast started at 01:00")).toBeVisible();
    expect((await getDayMarks(first.id)).map((m) => m.at)).toEqual([at(15, 1).toISOString()]);
    for (const width of [320, 360, 412]) await fits(document.querySelector(".daily-checks")!, width, ".daily-checks button, .daily-checks input");
    await shot("l16d-checks-past", 360);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(row.getByText("Fast started at 23:10")).toBeVisible();

    // Pause the checks and the window together, then resume.
    await screen.getByRole("button", { name: "Next day" }).click();
    await screen.getByText("Pause", { exact: true }).click();
    await screen.getByRole("button", { name: "PAUSE 3 DAYS" }).click();
    await expect.element(screen.getByText("Paused through Tue, Nov 17.").first()).toBeVisible();
    await expect.element(row.getByText("Paused through Tue, Nov 17.")).toBeVisible();
    expect((await getEatingWindowSettings())!.pauses).toHaveLength(1);
    await screen.getByRole("button", { name: "RESUME" }).click();
    await expect.element(screen.getByText(/^Resumed\. Your checks are back as they were\./)).toBeVisible();
    await expect.element(row.getByRole("button", { name: "END FAST" })).toBeVisible();
  });
});

describe("FUEL › Eating window", () => {
  it("Night shift fills every kind, a lift-day rule and his own allowed list save, and PAUSE / RESUME keep the plan", async () => {
    await saveEatingWindowSettings(on);
    await startDay(at(14, 16, 30).toISOString());
    const screen = await render(<EatingWindowSetup active />);
    await screen.getByText(/EATING WINDOW · ON · 14:10/).click();
    await screen.getByRole("button", { name: "NIGHT SHIFT" }).click();
    await expect.element(screen.getByLabelText("Work night")).toHaveValue("16:00");
    await expect.element(screen.getByLabelText("Flip day")).toHaveValue("12:00");
    await screen.getByText("On lift days, open around the workout").click();
    await screen.getByRole("radio", { name: "CUSTOM" }).click();
    await screen.getByLabelText("Add an item by name").fill("Energy shot");
    await screen.getByRole("button", { name: "ADD" }).click();
    await expect.element(screen.getByText("Follow any medication directions first.")).toBeVisible();
    for (const width of [320, 360, 412]) await fits(document.querySelector(".eating-setup")!, width, ".eating-setup button, .eating-setup input:not([type=checkbox]), .eating-setup select");
    await shot("l16d-setup", 360);
    await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
    await expect.element(screen.getByText("Eating window is on. It shows on TODAY.")).toBeVisible();
    const saved = (await getEatingWindowSettings())!;
    expect(saved.opensAt).toEqual({ WORK: "16:00", RECOVERY: "14:00", OFF: "10:00", FLIP: "12:00" });
    expect(saved.hoursByKind).toEqual({ WORK: 10, RECOVERY: 10, OFF: 10, FLIP: 10 });
    expect(saved.liftDay).toEqual({ on: true, beforeHours: 2, afterHours: 2 });
    expect(saved.breaksFast).toEqual({ mode: "CUSTOM", allowed: ["Energy shot"] });

    await screen.getByRole("button", { name: "TODAY" }).click();
    await expect.element(screen.getByText(/Paused for today\. No timer or window alerts/)).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    expect((await getEatingWindowSettings())!.pauses).toBeUndefined();
    await screen.getByRole("button", { name: "UNTIL I RESUME" }).click();
    await screen.getByRole("button", { name: "RESUME" }).click();
    await expect.element(screen.getByText(/^Resumed\. Your plan is back exactly as it was\./)).toBeVisible();
    const back = (await getEatingWindowSettings())!;
    expect({ ...back, setAt: "", pauses: [] }).toEqual({ ...saved, setAt: "", pauses: [] });
  });
});

describe("TODAY: MOVE TODAY", () => {
  for (const width of [320, 360, 412]) {
    it(`${width} px: moves only today's window, SAVE AS MY PLAN keeps it; no guilt words, no red`, async () => {
      await saveEatingWindowSettings(on);
      await startDay(at(14, 16, 30).toISOString());
      await page.viewport(width, 900);
      vi.setSystemTime(at(15, 0, 5));
      localStorage.setItem("beyond.orientation.v1", "seen");
      const screen = await render(<TodayScreen onOpenLife={() => {}} />);
      const card = screen.getByRole("region", { name: "Eating window" });
      await card.getByRole("button", { name: "MOVE TODAY" }).click();
      await card.getByLabelText("Today it opens at").fill("12:30");
      await card.getByRole("button", { name: "MOVE TODAY" }).click();
      await expect.element(card.getByText("Today's plan: eat 12:30–22:30.")).toBeVisible();
      await expect.element(card.getByText(/Moved for today: opens 12:30\./)).toBeVisible();
      expect((await getEatingWindowSettings())!.opensAt.WORK).toBe("14:00");
      expect(card.element().textContent).not.toMatch(/broke|cheat|fail|success|streak/i);
      expect([...card.element().querySelectorAll("button")].some((b) => getComputedStyle(b).backgroundColor === "rgb(208, 20, 27)")).toBe(false);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      expect((await axe.run(card.element(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
      await shot("l16d-today-moved", width);
      await card.getByRole("button", { name: "UNDO" }).click();
      await expect.element(card.getByText("Today's plan: eat 14:00–00:00.")).toBeVisible();
      await card.getByRole("button", { name: "MOVE TODAY" }).click();
      await card.getByLabelText("Today it opens at").fill("12:30");
      await card.getByRole("button", { name: "MOVE TODAY" }).click();
      await card.getByRole("button", { name: "SAVE AS MY PLAN" }).click();
      await expect.poll(async () => (await getEatingWindowSettings())!.opensAt.WORK).toBe("12:30");
      // The move is the plan now, so the "Moved for today" line goes; UNDO puts the plan back.
      await expect.element(card.getByText(/^Saved to your plan: Work night opens at 12:30\./)).toBeVisible();
      await expect.element(card.getByText(/Moved for today/)).not.toBeInTheDocument();
      await card.getByRole("button", { name: "UNDO" }).click();
      await expect.poll(async () => (await getEatingWindowSettings())!.opensAt.WORK).toBe("14:00");
    });
  }
});
