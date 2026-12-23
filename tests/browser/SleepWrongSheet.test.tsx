/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { SleepMetricSheet } from "../../src/ui/screens/today/SleepMetricSheet";
import { importSleepSnapshot } from "../../src/application/externalSleepCommands";
import { getImportedSleep } from "../../src/application/externalSleepQueries";
import { db } from "../../src/persistence/db";
import { syntheticGarminMonth } from "../helpers/syntheticGarminMonth";
import { captureDesignSurface } from "./helpers/designAudit";

/**
 * GRAYSON-SLEEP-WRONG-001: NOT RIGHT? on a night in the sleep page's Day view (YOU › SLEEP, tap a night). Synthetic only.
 * A night he sets aside leaves the chart but stays listed on its day, so UNDO and USE GARMIN AGAIN stay in reach.
 */
const now = new Date(2026, 9, 21, 22, 10).getTime();
async function seed() {
  const fixture = syntheticGarminMonth(new Date(2026, 8, 22, 16, 30).getTime(), 30, now);
  await db.beyondDays.bulkAdd(fixture.days); await importSleepSnapshot(fixture.sleep);
  return fixture.sleep.records.length;
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(now);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const sheetOf = (screen: Awaited<ReturnType<typeof render>>) => screen.getByRole("dialog", { name: "SLEEP", exact: true });

/** Opens the newest measured night's Day view, as a tap on its bar does. */
async function openLastNight(screen: Awaited<ReturnType<typeof render>>) {
  const sheet = sheetOf(screen);
  await expect.element(sheet.getByText("average a night", { exact: true })).toBeVisible();
  const bars = [...sheet.element().querySelectorAll<SVGGElement>('.measured-bar[role="button"]')].filter((bar) => !bar.getAttribute("aria-label")?.includes("not measured"));
  const bar = bars.at(-1)!; bar.focus(); bar.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await expect.element(sheet.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");
  return sheet;
}

it("sets last night aside from the sleep page and keeps it on its day with UNDO", async () => {
  const all = await seed();
  const screen = await render(<SleepMetricSheet open onClose={() => {}} />);
  const sheet = await openLastNight(screen);
  await sheet.getByRole("button", { name: "NOT RIGHT?" }).first().click();
  await sheet.getByRole("button", { name: "I DIDN'T SLEEP THEN" }).click();
  await expect.element(sheet.getByText("Set aside by you.")).toBeVisible();
  expect(await getImportedSleep()).toHaveLength(all - 1);
  // Still on that night, not sent back to the week.
  await expect.element(sheet.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "UNDO" }).click();
  await expect.poll(() => sheet.getByText("Set aside by you.").elements().length).toBe(0);
  expect(await getImportedSleep()).toHaveLength(all);
  await expect.element(sheet.getByRole("img", { name: /^Sleep stages from/ })).toBeVisible();
});

it("uses his own times for last night from the sleep page", async () => {
  await seed();
  const screen = await render(<SleepMetricSheet open onClose={() => {}} />);
  const sheet = await openLastNight(screen);
  await sheet.getByRole("button", { name: "NOT RIGHT?" }).first().click();
  await sheet.getByRole("button", { name: "USE MY TIMES" }).click();
  const form = sheet.getByRole("form", { name: "Your times for this night" });
  await form.getByLabelText("Minutes asleep").fill("300");
  await form.getByRole("button", { name: "SAVE" }).click();
  await expect.element(sheet.getByText(/^Your times: \d\d:\d\d → \d\d:\d\d, 5h 0m asleep\.$/)).toBeVisible();
  expect((await getImportedSleep()).some((r) => r.ownerTimes)).toBe(true);
  // His times have no stages, and the page says so as his, not as something Garmin left out.
  await expect.element(sheet.getByText("Your times carry no sleep stages.")).toBeVisible();
  expect(sheet.getByText("Garmin sent no sleep stages for this night.").elements()).toHaveLength(0);
});

it("fits 320 and 360 px on the sleep page with the times form open, with no axe violations", async () => {
  await seed();
  for (const width of [320, 360]) {
    await page.viewport(width, 844);
    const screen = await render(<SleepMetricSheet open onClose={() => {}} />);
    const sheet = await openLastNight(screen);
    await sheet.getByRole("button", { name: "NOT RIGHT?" }).first().click();
    await sheet.getByRole("button", { name: "USE MY TIMES" }).click();
    await expect.element(sheet.getByRole("button", { name: "SAVE" })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (width === 360) await captureDesignSurface("YOU · sleep page NOT RIGHT? with own times open");
    expect((await axe.run(document.querySelector("dialog[open]")!)).violations.map((v) => v.id)).toEqual([]);
    await cleanup();
  }
});
