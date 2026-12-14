import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { importActivitySnapshot } from "../../src/application/externalActivityCommands";
import { getMeasuredSnapshot } from "../../src/application/measuredQueries";
import { parseActivitySnapshot } from "../../src/domain/health/activityImport";
import { syntheticActivity } from "../helpers/syntheticActivity";

beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(async () => { await db.delete(); });

/** Synthetic only: a schema 3 file from Health Bridge 0.18.0 (GRAYSON-BRISK-001 slice A). */
function v3(exportedAt = "2026-10-19T00:00:00Z") {
  const s = syntheticActivity(exportedAt);
  return {
    ...s, schemaVersion: 3 as const, producer: { name: "BEYOND Health Bridge" as const, version: "0.18.0" },
    hours: s.hours.map((h, i) => ({
      ...h, totalCaloriesKcal: 100 + i, activeCaloriesKcal: 20 + i,
      briskMinutesAt: i === 0 ? [14, 12, 6, 0, 0] : null,
      stepsTooCoarse: i === 0 ? 150 : i === 1 ? 300 : null,
    })),
  };
}
const parse = (value: unknown) => parseActivitySnapshot(JSON.stringify(value));

describe("GRAYSON-BRISK-001 slice A: brisk minutes in the activity file (schema 3)", () => {
  it("imports a schema 3 file and keeps brisk minutes on the stored hour", async () => {
    await importActivitySnapshot(v3());
    expect(await db.externalActivityHours.get("2026-10-17T22:00:00Z")).toMatchObject({
      steps: 1200, totalCaloriesKcal: 100, briskMinutesAt: [14, 12, 6, 0, 0], stepsTooCoarse: 150 });
    // Not judged (every record too long) and not read are both kept as null, never as zero.
    expect(await db.externalActivityHours.get("2026-10-18T03:00:00Z")).toMatchObject({ briskMinutesAt: null, stepsTooCoarse: 300 });
    expect(await db.externalActivityHours.get("2026-10-18T23:00:00Z")).toMatchObject({ briskMinutesAt: null, stepsTooCoarse: null });
  });
  it("totals steps and calories from a schema 3 file exactly as from schema 2", async () => {
    await importActivitySnapshot(v3());
    const measured = await getMeasuredSnapshot(Date.parse("2026-10-20T06:00:00Z"));
    expect(measured.anyCalories).toBe(true);
    expect(measured.garminAsOf).toBe(Date.parse("2026-10-19T00:00:00Z"));
  });
  it("round-trips the file it parses", () => {
    expect(parse(parse(v3()))).toEqual(parse(v3()));
    expect(parse(v3()).hours[0]).toMatchObject({ briskMinutesAt: [14, 12, 6, 0, 0], stepsTooCoarse: 150 });
  });
  it("still imports schema 1 and 2 files, which carry no brisk minutes", async () => {
    const v2 = { ...v3(), schemaVersion: 2 as const, hours: v3().hours.map(({ briskMinutesAt: _a, stepsTooCoarse: _c, ...h }) => h) };
    expect("briskMinutesAt" in parse(v2).hours[0]!).toBe(false);
    await importActivitySnapshot(syntheticActivity());
    expect("briskMinutesAt" in (await db.externalActivityHours.get("2026-10-17T22:00:00Z"))!).toBe(false);
  });
  it("refuses a file whose brisk fields are out of bounds, misplaced or missing", () => {
    const broken = (change: (hour: Record<string, unknown>) => void, schemaVersion = 3) => {
      const file = { ...v3(), schemaVersion }; change(file.hours[0] as unknown as Record<string, unknown>); return file;
    };
    for (const file of [
      broken((h) => { h.briskMinutesAt = [61, 0, 0, 0, 0]; }),
      broken((h) => { h.briskMinutesAt = [5, 6, 0, 0, 0]; }), // more minutes at a faster cadence
      broken((h) => { h.briskMinutesAt = [5, 5, 5, 5]; }),
      broken((h) => { h.briskMinutesAt = [5, 5, 5, 5, 2.5]; }),
      broken((h) => { h.briskMinutesAt = [5, 5, 5, 5, null]; }),
      broken((h) => { h.briskMinutesAt = "5"; }),
      broken((h) => { h.stepsTooCoarse = null; }), // judged minutes without the hour's too-coarse steps
      broken((h) => { h.stepsTooCoarse = -1; }),
      broken((h) => { h.stepsTooCoarse = 100_001; }),
      broken((h) => { delete h.briskMinutesAt; }),
      broken((h) => { delete h.stepsTooCoarse; }),
      broken(() => {}, 2), // brisk fields in a schema 2 file
      broken(() => {}, 4),
    ]) expect(() => parse(file)).toThrow();
  });
  it("keeps stored brisk minutes when a newer file could not read step records, and only then", async () => {
    await importActivitySnapshot(v3());
    const later = v3("2026-10-20T00:00:00Z");
    // Newer file: hour 0 unread (both null), hour 1 counted fresh, everything else as before.
    later.hours[0] = { ...later.hours[0]!, briskMinutesAt: null, stepsTooCoarse: null, totalCaloriesKcal: null as unknown as number };
    later.hours[1] = { ...later.hours[1]!, briskMinutesAt: [3, 2, 0, 0, 0], stepsTooCoarse: 0 };
    await importActivitySnapshot(later);
    expect(await db.externalActivityHours.get("2026-10-17T22:00:00Z")).toMatchObject({
      briskMinutesAt: [14, 12, 6, 0, 0], stepsTooCoarse: 150, totalCaloriesKcal: 100, exportedAt: "2026-10-20T00:00:00Z" });
    expect(await db.externalActivityHours.get("2026-10-18T03:00:00Z")).toMatchObject({ briskMinutesAt: [3, 2, 0, 0, 0], stepsTooCoarse: 0 });
    // A newest file that read the steps but found them too coarse replaces the earlier count.
    const coarse = v3("2026-10-21T00:00:00Z");
    coarse.hours[1] = { ...coarse.hours[1]!, briskMinutesAt: null, stepsTooCoarse: 900 };
    await importActivitySnapshot(coarse);
    expect(await db.externalActivityHours.get("2026-10-18T03:00:00Z")).toMatchObject({ briskMinutesAt: null, stepsTooCoarse: 900 });
    // And a still newer file that couldn't read the steps keeps that "too coarse" reading rather than forgetting it.
    const unread = v3("2026-10-22T00:00:00Z");
    unread.hours[1] = { ...unread.hours[1]!, briskMinutesAt: null, stepsTooCoarse: null };
    await importActivitySnapshot(unread);
    expect(await db.externalActivityHours.get("2026-10-18T03:00:00Z")).toMatchObject({ briskMinutesAt: null, stepsTooCoarse: 900 });
  });
  it("keeps stored brisk minutes when an older helper's schema 2 file arrives later", async () => {
    await importActivitySnapshot(v3());
    const s = syntheticActivity("2026-10-20T00:00:00Z");
    await importActivitySnapshot({ ...s, schemaVersion: 2 as const,
      hours: s.hours.map((h) => ({ ...h, totalCaloriesKcal: 50, activeCaloriesKcal: 10 })) });
    expect(await db.externalActivityHours.get("2026-10-17T22:00:00Z")).toMatchObject({
      briskMinutesAt: [14, 12, 6, 0, 0], stepsTooCoarse: 150, totalCaloriesKcal: 50 });
  });
});
