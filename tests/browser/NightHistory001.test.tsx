import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { logEvent, newId, startDay, submitCheckIn } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import type { NightBlock } from "../../src/domain/nightPlan";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-NIGHT-HISTORY-001 (DN-1): tonight's draft from his like nights, with made-up plans. Tue Oct 27 is a second
 * work night of the default 2-2-3 rotation; Oct 3, 8, 17 and 22 were too. VITE_NIGHT_HISTORY_SHOTS=<dir> (inside the
 * repo) saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_NIGHT_HISTORY_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
const blk = (kind: NightBlock["kind"], name: string, start: Date, minutes: number): NightBlock =>
  ({ id: crypto.randomUUID(), kind, name, start: start.toISOString(), minutes, fixed: ["SHIFT", "TRAVEL", "GET_READY", "SLEEP"].includes(kind), source: "made up" });

/** A saved plan on a past second night: a 20-minute rice bowl at `meal`, 40 minutes' travel. */
async function savePast(d: number, meal: [number, number]) {
  const day = (await db.beyondDays.toArray()).find((x) => new Date(x.startedAt).getDate() === d && new Date(x.startedAt).getMonth() === 9)!;
  const blocks = [blk("MEAL", "Rice bowl", t(d, ...meal), 20), blk("GET_READY", "Get ready", t(d, 17), 20), blk("TRAVEL", "Travel to work", t(d, 17, 20), 40),
    blk("SHIFT", "Shift", t(d, 18), 720), blk("SLEEP", "Sleep", t(d + 1, 6, 45), 420)];
  const commandId = newId();
  await logEvent(day.id, "NIGHT_PLAN_SET", { commandId, action: "COMMIT", plan: { beyondDayId: day.id, blocks, contextKey: "made-up" } }, "USER", commandId);
}

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  const day = await startDay();
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

async function openPlan() {
  await cleanup();
  await page.viewport(360, 900);
  vi.setSystemTime(t(27, 16, 36));
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "PLAN TONIGHT ›" }).click();
  const sheet = screen.getByRole("dialog", { name: "TONIGHT'S PLAN" });
  await expect.element(sheet.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeVisible();
  return sheet;
}

it("4 saved second nights draft from his medians and say which nights; tapping the line lists them", async () => {
  await savePast(3, [16, 30]); await savePast(8, [16, 40]); await savePast(17, [16, 40]); await savePast(22, [16, 50]);
  const sheet = await openPlan();
  const line = sheet.getByText("Drafted from your last 4 second nights.");
  await expect.element(line).toBeVisible();
  const meal = sheet.getByRole("listitem").filter({ hasText: "Meal ·" });
  await expect.element(meal.getByText(/^16:40–17:00$/)).toBeVisible();
  await expect.element(meal.getByText("your last 4 second nights", { exact: false })).toBeVisible();
  await expect.element(sheet.getByRole("listitem").filter({ hasText: "Travel ·" }).getByText(/^17:20–18:00$/)).toBeVisible();
  await line.click();
  await expect.element(sheet.getByText("Thu, Oct 22 · second night")).toBeVisible();
  await expect.element(sheet.getByText("Sat, Oct 3 · second night")).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) {
    line.element().scrollIntoView({ block: "center" });
    await page.screenshot({ path: `${SHOTS}/night-history-drafted-360.png` });
  }
});

it("with 2 saved, the defaults stay and the line says 2 of 3", async () => {
  await savePast(17, [16, 40]); await savePast(22, [16, 50]);
  const sheet = await openPlan();
  await expect.element(sheet.getByText("Defaults: 2 of 3 second nights saved so far.")).toBeVisible();
  await expect.element(sheet.getByRole("listitem").filter({ hasText: "Meal ·" }).getByText(/your last/)).not.toBeInTheDocument();
  await expect.element(sheet.getByRole("listitem").filter({ hasText: "Travel ·" }).getByText("Travel · default, change it")).toBeVisible();
  if (SHOTS) {
    sheet.getByText(/^Defaults: 2 of 3/).element().scrollIntoView({ block: "center" });
    await page.screenshot({ path: `${SHOTS}/night-history-defaults-360.png` });
  }
});
