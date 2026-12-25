import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { importActivitySnapshot } from "../../src/application/externalActivityCommands";
import { getBriskMinutes, getBriskToday, getBriskWeek } from "../../src/application/measuredQueries";
import { getBodyDashboardExtras } from "../../src/application/bodyDashboardQueries";
import { ACTIVITY_IMPORT_FORMAT } from "../../src/domain/health/activityImport";
import { GARMIN_ORIGIN } from "../../src/domain/health/sleepImport";
import { writeBriskSettings } from "../../src/application/briskPrefs";

beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(async () => { localStorage.clear(); await db.delete(); });

const H = 3600_000;
const start = Date.parse("2026-12-07T22:30:00Z"); // Monday 16:30 Chicago
const iso = (t: number) => new Date(t).toISOString().replace(".000Z", "Z");
const day = (i: number, workContext: "WORK" | "OFF") => ({ id: `day-${i}`, startedAt: iso(start + i * 24 * H), timezoneId: "America/Chicago", workContext,
  status: "ENDED" as const, createdAt: iso(start + i * 24 * H), updatedAt: iso(start + i * 24 * H) });
/** Synthetic only. One counted hour per lived day, `minutes[i]` brisk at 100 a minute (null: an older file's hour). */
function file(minutes: (number | null)[], schemaVersion: 2 | 3 = 3) {
  const hours = minutes.map((m, i) => {
    const t = Date.parse("2026-12-08T00:00:00Z") + i * 24 * H;
    return { startTime: iso(t), endTime: iso(t + H), zoneOffsetSeconds: -21600, steps: 2000, heartRateMinBpm: null, heartRateAvgBpm: null, heartRateMaxBpm: null,
      totalCaloriesKcal: null, activeCaloriesKcal: null,
      ...(schemaVersion === 3 ? { briskMinutesAt: m === null ? null : [m + 2, m, Math.max(0, m - 5), 0, 0], stepsTooCoarse: m === null ? 2000 : 100 } : {}) };
  });
  return { format: ACTIVITY_IMPORT_FORMAT, schemaVersion, producer: { name: "BEYOND Health Bridge", version: "0.18.0" }, source: GARMIN_ORIGIN,
    exportedAt: iso(start + 8 * 24 * H), window: { startTime: iso(start), endTime: iso(start + 8 * 24 * H) }, hours, restingHeartRate: [] };
}

describe("GRAYSON-BRISK-001 slice B: brisk minute queries", () => {
  beforeEach(async () => { await db.beyondDays.bulkPut([0, 1, 2, 3, 4, 5, 6].map((i) => day(i, i % 3 === 2 ? "OFF" : "WORK"))); });

  it("shows the last 7 lived days at his cadence, split by work day and day off", async () => {
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    const brisk = await getBriskMinutes(start + 6 * 24 * H + 2 * H);
    expect(brisk).toMatchObject({ any: true, cadence: 100, goal: 10 });
    expect(brisk.days.map((d) => d.minutes)).toEqual([12, 3, null, 10, 0, 15, 11]);
    expect(brisk.days.map((d) => d.dayKind)).toEqual(["WORK", "WORK", "OFF", "WORK", "WORK", "OFF", "WORK"]);
    expect(brisk.days.at(-1)!.partial).toBe(true);
    expect(brisk.days[2]).toMatchObject({ readSteps: 2000, tooCoarse: 2000 });
    const faster = await getBriskMinutes(start + 6 * 24 * H + 2 * H, { cadence: 110, goal: 10 });
    expect(faster.days.map((d) => d.minutes)).toEqual([7, 0, null, 5, 0, 10, 6]);
  });
  it("marks a lived day with a finished TRAIN run, and not one with an unfinished run", async () => {
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    const run = (id: string, day: number, status: string, completedSeconds: number) => ({ id, beyondDayId: `day-${day}`, status,
      startedAt: iso(start + day * 24 * H + 3 * H), completedSeconds });
    // r4 starts before day 3's 16:30 edge and finishes after it, so it belongs to day 3, the day it finished.
    const r4 = { id: "r4", beyondDayId: "day-2", status: "COMPLETED", startedAt: iso(start + 3 * 24 * H - 10 * 60_000),
      endedAt: iso(start + 3 * 24 * H + 15 * 60_000), completedSeconds: 1500 };
    await db.runningSessions.bulkAdd([run("r1", 1, "COMPLETED", 1500), run("r2", 4, "ACTIVE", 600), run("r3", 5, "PARTIAL", 0), r4] as never);
    const brisk = await getBriskMinutes(start + 6 * 24 * H + 2 * H);
    expect(brisk.days.map((d) => d.ran)).toEqual([false, true, false, true, false, false, false]);
  });
  it("gives YOU's STEPS card this lived day's brisk minutes, and nothing before the update", async () => {
    const now = new Date(start + 6 * 24 * H + 2 * H);
    expect((await getBodyDashboardExtras(null, now)).brisk).toBeNull();
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    expect((await getBodyDashboardExtras(null, now)).brisk).toBe(11);
    // FUEL's dashboards don't show it, so they don't read it.
    expect((await getBodyDashboardExtras(null, now, { brisk: false })).brisk).toBeNull();
  });
  it("reads today's brisk minutes from today's hours alone, matching the 7-day read, at each cadence", async () => {
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    for (const day of [0, 2, 4, 6]) {
      const now = start + day * 24 * H + 2 * H;
      for (const cadence of [90, 100, 110] as const) {
        const week = await getBriskMinutes(now, { cadence, goal: 10 });
        expect(await getBriskToday(now, { cadence, goal: 10 })).toBe(week.days.at(-1)!.minutes);
      }
    }
    expect(await getBriskToday(start - 2 * H)).toBeNull();
  });
  it("says nothing counted yet before Health Bridge sends brisk minutes", async () => {
    await importActivitySnapshot(file([12, 3, 4, 10, 0, 15, 11], 2));
    const brisk = await getBriskMinutes(start + 6 * 24 * H + 2 * H);
    expect(brisk.any).toBe(false);
    expect(brisk.days.every((d) => d.minutes === null)).toBe(true);
    expect(await getBriskWeek(start, start + 7 * 24 * H)).toBeNull();
  });
  it("counts the week's days at or over his goal, out of the days measured", async () => {
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    expect(await getBriskWeek(start, start + 7 * 24 * H, undefined, start + 8 * 24 * H)).toEqual({ cadence: 100, goal: 10, reached: 4, measured: 6, days: 7 });
    expect(await getBriskWeek(start, start + 7 * 24 * H, { cadence: 100, goal: 15 }, start + 8 * 24 * H)).toMatchObject({ reached: 1 });
  });
  it("reads his own goal and pace everywhere once he sets them, and gives today's minutes at each pace", async () => {
    await importActivitySnapshot(file([12, 3, null, 10, 0, 15, 11]));
    const now = start + 6 * 24 * H + 2 * H;
    expect((await getBriskMinutes(now)).todayAt).toEqual([13, 11, 6, 0, 0]);
    writeBriskSettings({ goal: 15, cadence: 110 });
    const brisk = await getBriskMinutes(now);
    expect(brisk).toMatchObject({ cadence: 110, goal: 15, todayAt: [13, 11, 6, 0, 0] });
    expect(brisk.days.map((d) => d.minutes)).toEqual([7, 0, null, 5, 0, 10, 6]);
    expect(await getBriskToday(now)).toBe(6);
    expect((await getBodyDashboardExtras(null, new Date(now))).brisk).toBe(6);
    expect(await getBriskWeek(start, start + 7 * 24 * H, undefined, start + 8 * 24 * H)).toEqual({ cadence: 110, goal: 15, reached: 0, measured: 6, days: 7 });
  });
  it("writes nothing", async () => {
    await importActivitySnapshot(file([12]));
    const before = await db.events.count();
    await getBriskMinutes(start + 2 * H); await getBriskWeek(start, start + 7 * 24 * H);
    expect(await db.events.count()).toBe(before);
  });
});
