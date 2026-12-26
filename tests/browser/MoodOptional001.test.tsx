import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { db } from "../../src/persistence/db";
import type { StateCheckIn } from "../../src/domain/common/types";
import { todaySettled } from "./helpers/todaySettled";

/** INSIDE-015 (owner pick 5b): mood is optional in the check-in. Invented data only. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 11, 26, 19, 0));
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const pick = async (sheet: ReturnType<typeof page.getByRole>, field: string, n: number) =>
  sheet.getByRole("group", { name: field, exact: true }).getByRole("button", { name: String(n), exact: true }).click();

it("SUBMIT needs only four numbers; NOT NOW clears mood; TODAY and the sheet never say it was skipped", async () => {
  await startDay();
  const screen = await render(<TodayScreen />);
  await todaySettled();
  await screen.getByRole("button", { name: "CHECK IN", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "CHECK IN", exact: true });
  await expect.element(sheet.getByText("· optional")).toBeVisible();
  await pick(sheet, "Energy", 2);
  await pick(sheet, "Stress", 2);
  await pick(sheet, "Mood", 3);
  await pick(sheet, "Soreness", 1);
  await pick(sheet, "Alcohol urge", 0);
  await sheet.getByRole("button", { name: "NOT NOW", exact: true }).click();
  await expect.element(sheet.getByRole("group", { name: "Mood", exact: true }).getByRole("button", { name: "3", exact: true })).toHaveAttribute("aria-pressed", "false");
  // Every button that shows (closed details hide some) is at least 44 px tall.
  for (const b of sheet.element().querySelectorAll<HTMLElement>("button")) if (b.getClientRects().length && b.getBoundingClientRect().height > 0) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect((await axe.run(sheet.element(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  await expect.element(sheet.getByRole("button", { name: "SUBMIT CHECK-IN" })).toBeEnabled();
  await sheet.getByRole("button", { name: "SUBMIT CHECK-IN" }).click();
  await expect.poll(async () => (await db.checkIns.count())).toBe(1);
  const saved = (await db.checkIns.toArray())[0] as StateCheckIn;
  expect("mood" in saved).toBe(false);
  expect(saved).toMatchObject({ energy: 2, stress: 2, soreness: 1, alcoholUrge: 0 });
  await expect.poll(() => document.body.textContent ?? "").toMatch(/energy is low/);
  expect(document.body.textContent).not.toMatch(/mood (?:was )?(?:skipped|missing|not given)/i);
});
