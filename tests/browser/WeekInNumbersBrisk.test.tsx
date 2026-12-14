import { afterEach, beforeEach, expect, it } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { WeekInNumbers } from "../../src/ui/screens/review/WeekInNumbers";
import { getWeeklyDashboard } from "../../src/application/weeklyDashboardQueries";
import { importActivitySnapshot } from "../../src/application/externalActivityCommands";
import { ACTIVITY_IMPORT_FORMAT } from "../../src/domain/health/activityImport";
import { GARMIN_ORIGIN } from "../../src/domain/health/sleepImport";
import { db } from "../../src/persistence/db";
import { captureDesignSurface } from "./helpers/designAudit";

beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(cleanup);
const H = 3600_000;
const iso = (t: number) => new Date(t).toISOString().replace(".000Z", "Z");
/** Synthetic only: one hour a day with `minutes[i]` brisk at 100 a minute, through the week under review. */
async function importBrisk(weekStart: number, minutes: number[]) {
  const hours = minutes.map((m, i) => {
    const t = Math.ceil((weekStart + i * 24 * H + 2 * H) / H) * H;
    return { startTime: iso(t), endTime: iso(t + H), zoneOffsetSeconds: -21600, steps: 2000, heartRateMinBpm: null, heartRateAvgBpm: null, heartRateMaxBpm: null,
      totalCaloriesKcal: null, activeCaloriesKcal: null, briskMinutesAt: [m, m, 0, 0, 0], stepsTooCoarse: 0 };
  });
  const end = Math.ceil((weekStart + 8 * 24 * H) / H) * H;
  await importActivitySnapshot({ format: ACTIVITY_IMPORT_FORMAT, schemaVersion: 3, producer: { name: "BEYOND Health Bridge", version: "0.18.0" },
    source: GARMIN_ORIGIN, exportedAt: iso(end), window: { startTime: iso(Math.floor(weekStart / H) * H), endTime: iso(end) }, hours, restingHeartRate: [] });
}

it("adds the brisk goal line once Health Bridge counts brisk minutes, at 320 and 360 px", async () => {
  const dashboard = await getWeeklyDashboard(0, new Date(2026, 10, 2, 17));
  await importBrisk(Date.parse(dashboard.week.start), [12, 3, 10, 0, 15, 11]);
  const before = await db.events.count();
  for (const width of [320, 360]) {
    await page.viewport(width, 800);
    const screen = await render(<WeekInNumbers dashboard={dashboard} />);
    await expect.element(screen.getByText(/reached on 4 of 7 days/)).toBeVisible();
    expect(screen.container.textContent).toContain("Brisk 10 reached on 4 of 7 days. From Garmin steps at 100 a minute or faster; 6 of 7 days measured.");
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (width === 360) await captureDesignSurface("Weekly review · Week in numbers with brisk minutes");
    cleanup();
  }
  expect(await db.events.count()).toBe(before);
});

it("says nothing about brisk minutes before Health Bridge sends them", async () => {
  await page.viewport(360, 800);
  const dashboard = await getWeeklyDashboard(0, new Date(2026, 10, 2, 17));
  const screen = await render(<WeekInNumbers dashboard={dashboard} />);
  await expect.element(screen.getByText("SLEEP / AVERAGE", { exact: true })).toBeVisible();
  await expect.element(screen.getByText(/Not enough logged data in both weeks/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Brisk");
});
