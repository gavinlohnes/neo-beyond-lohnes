import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { logWater, startDay, updateSchedulePattern } from "../../src/application/commands";
import { getHydrationEntries } from "../../src/application/queries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import { LOG_HOLD_MS, LOG_HOLD_SEEN_KEY } from "../../src/ui/components/QuickLogRow";

/**
 * GRAYSON-POLISH-001 P-LOG b: a ~450 ms hold on +LOG opens the quick row (Water at his last amount, Weigh-in, Delta)
 * instead of the sheet; a quick water log shows its time and night with a 5 s UNDO that removes exactly that entry.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let dayId: string;
beforeEach(async () => {
  localStorage.removeItem(LOG_HOLD_SEEN_KEY);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 16, 40));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  dayId = (await startDay()).id;
  vi.setSystemTime(new Date(2026, 9, 14, 4, 22));
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem(LOG_HOLD_SEEN_KEY); });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const logButton = () => document.querySelector<HTMLButtonElement>('.shell-nav [aria-label="Open LOG"]')!;
function pointer(type: string, target = logButton()) {
  // React builds onPointerLeave from pointerout with the element left for.
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: "touch", isPrimary: true, relatedTarget: document.body }));
}
/** A real press: down, held for `ms`, up, then the click the browser fires on release. */
async function press(ms: number) {
  pointer("pointerdown");
  await wait(ms);
  pointer("pointerup");
  logButton().click();
}
async function app() {
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect.poll(() => logButton()).toBeTruthy();
  return screen;
}

it("a hold opens the quick row and never the sheet; a short tap still opens the sheet", async () => {
  const screen = await app();
  await press(LOG_HOLD_MS + 150);
  const row = screen.getByRole("group", { name: "Quick log", exact: true });
  await expect.element(row).toBeVisible();
  expect(screen.getByRole("dialog", { name: "LOG", exact: true }).elements()).toHaveLength(0);
  // No water yet: Design 1's default amount.
  await expect.element(row.getByRole("button", { name: "Water +8 oz", exact: true })).toBeEnabled();
  await expect.element(row.getByRole("button", { name: "Weigh-in", exact: true })).toBeVisible();
  await expect.element(row.getByRole("button", { name: "Delta", exact: true })).toBeVisible();
  for (const button of row.element().querySelectorAll<HTMLElement>("button")) expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect((await axe.run(row.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log/log-hold-row-360.png` });
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => screen.getByRole("group", { name: "Quick log" }).elements().length).toBe(0);

  // After a hold whose release lands on the scrim (no click on the button), a keyboard press of +LOG still opens the sheet.
  pointer("pointerdown");
  await wait(LOG_HOLD_MS + 150);
  pointer("pointerup");
  await expect.element(screen.getByRole("group", { name: "Quick log", exact: true })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => screen.getByRole("group", { name: "Quick log" }).elements().length).toBe(0);
  logButton().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(screen.getByRole("dialog", { name: "LOG", exact: true })).toBeVisible();
  await screen.getByRole("dialog", { name: "LOG", exact: true }).getByRole("button", { name: "CLOSE", exact: true }).click();
  await expect.poll(() => screen.getByRole("dialog", { name: "LOG" }).elements().length).toBe(0);

  await press(30);
  await expect.element(screen.getByRole("dialog", { name: "LOG", exact: true })).toBeVisible();
  expect(screen.getByRole("group", { name: "Quick log" }).elements()).toHaveLength(0);
});

it("letting go off the button before the hold lands cancels it; the scrim closes the row", async () => {
  const screen = await app();
  pointer("pointerdown");
  await wait(100);
  pointer("pointerout");
  await wait(LOG_HOLD_MS + 100);
  expect(screen.getByRole("group", { name: "Quick log" }).elements()).toHaveLength(0);
  // A finger that moves enough to scroll cancels the press too.
  pointer("pointerdown");
  await wait(100);
  pointer("pointercancel");
  await wait(LOG_HOLD_MS + 100);
  expect(screen.getByRole("group", { name: "Quick log" }).elements()).toHaveLength(0);
  expect(screen.getByRole("dialog").elements()).toHaveLength(0);

  await press(LOG_HOLD_MS + 150);
  await expect.element(screen.getByRole("group", { name: "Quick log", exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "Close quick buttons", exact: true }).click();
  await expect.poll(() => screen.getByRole("group", { name: "Quick log" }).elements().length).toBe(0);
  expect(await db.events.where("type").equals("WATER_LOGGED").count()).toBe(0);
});

it("Water logs his last amount in one tap with its time and night, and UNDO removes exactly that entry", async () => {
  vi.setSystemTime(new Date(2026, 9, 14, 2, 0));
  await logWater(dayId, 16);
  vi.setSystemTime(new Date(2026, 9, 14, 4, 22));
  const screen = await app();
  await press(LOG_HOLD_MS + 150);
  await screen.getByRole("button", { name: "Water +16 oz", exact: true }).click();
  const toast = screen.getByRole("status").filter({ hasText: "Water 16 oz" });
  await expect.element(toast).toHaveTextContent("Water 16 oz · 04:22 · Work night Tue, Oct 13");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/log/log-hold-water-undo-360.png` });
  await expect.poll(async () => (await getHydrationEntries(dayId)).length).toBe(2);
  // The screen under it reads again: TODAY's night strip counts the new log.
  await expect.element(screen.getByText("THE NIGHT SO FAR · 2", { exact: false })).toBeVisible();
  // Never a confirm: the log is saved and the row is gone.
  expect(screen.getByRole("group", { name: "Quick log" }).elements()).toHaveLength(0);
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await getHydrationEntries(dayId)).map((e) => e.effectiveAmountOz)).toEqual([16]);
  expect(await db.events.where("type").equals("WATER_LOG_VOIDED").count()).toBe(1);
  await expect.element(screen.getByText("Water 16 oz removed.", { exact: true })).toBeVisible();
});

it("Weigh-in and Delta open their sheets; the LOG sheet's foot line shows until the hold is used once", async () => {
  const screen = await app();
  await press(30);
  const sheet = screen.getByRole("dialog", { name: "LOG", exact: true });
  await expect.element(sheet.getByText("Hold +LOG on any tab for quick buttons.", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "CLOSE", exact: true }).click();
  await expect.poll(() => screen.getByRole("dialog", { name: "LOG" }).elements().length).toBe(0);

  await press(LOG_HOLD_MS + 150);
  await screen.getByRole("button", { name: "Weigh-in", exact: true }).click();
  await expect.element(screen.getByRole("spinbutton", { name: "Weight (lbs)", exact: true })).toBeVisible();
  await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
  await expect.poll(() => screen.getByRole("dialog").elements().length).toBe(0);

  await press(LOG_HOLD_MS + 150);
  await screen.getByRole("button", { name: "Delta", exact: true }).click();
  await expect.element(screen.getByRole("dialog", { name: "ALFRED", exact: true })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => screen.getByRole("dialog", { name: "ALFRED" }).elements().length).toBe(0);

  await press(30);
  await expect.element(screen.getByRole("dialog", { name: "LOG", exact: true })).toBeVisible();
  expect(screen.getByText("Hold +LOG on any tab for quick buttons.", { exact: true }).elements()).toHaveLength(0);
});
