import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/persistence/db";
import { applyRestore } from "../../src/persistence/backup";
import { correctSleep } from "../../src/application/commands";
import { importSleepSnapshot, setGarminSleepOverride, undoGarminSleepOverride } from "../../src/application/externalSleepCommands";
import { getGarminNights, getImportedSleep, getImportedSleepAsRecorded, getUnfiledGarminSleep } from "../../src/application/externalSleepQueries";
import { getSleepEntries } from "../../src/application/queries";
import { getMeasuredSnapshot } from "../../src/application/measuredQueries";
import { sleepDurations } from "../../src/domain/health/sleepImport";
import { syntheticSleep } from "../helpers/syntheticSleep";

/**
 * GRAYSON-SLEEP-WRONG-001: NOT RIGHT? on a Garmin night. Set aside leaves it out everywhere; his own times replace it
 * everywhere; USE GARMIN AGAIN and UNDO put Garmin's night back. His own entry or correction always wins.
 */
beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
afterEach(async () => { await db.delete(); });
const day = { id: "day-1", startedAt: "2026-10-17T21:30:00Z", timezoneId: "America/Chicago", workContext: "OFF" as const, status: "ACTIVE" as const, createdAt: "2026-10-17T21:30:00Z", updatedAt: "2026-10-17T21:30:00Z" };
function sleep(id: string, start: string, end: string, modified = "2026-10-18T12:00:00Z") {
  const s = syntheticSleep();
  s.records = [{ ...s.records[0]!, id, startTime: start, endTime: end, lastModifiedTime: modified, stages: [] }];
  s.window.endTime = s.exportedAt = "2026-10-20T00:00:00Z";
  return s;
}
const entries = async () => (await getSleepEntries(day.id)).map((e) => [e.kind, e.effectiveDurationMinutes, e.fromGarmin]);
const night = async () => (await getGarminNights())[0]!;
const own = { startTime: "2026-10-18T08:00:00Z", endTime: "2026-10-18T13:00:00Z", asleepMinutes: 270 };

async function filedNight() {
  await db.beyondDays.add(day);
  await importSleepSnapshot(sleep("night", "2026-10-18T07:00:00Z", "2026-10-18T13:00:00Z"));
  expect(await entries()).toEqual([["PRIMARY", 360, true]]);
  return (await night()).revision.recordKey;
}

describe("I DIDN'T SLEEP THEN", () => {
  it("withdraws Garmin's entry and leaves the night out of every reader, and USE GARMIN AGAIN puts it back", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "SET_ASIDE");
    expect(await entries()).toEqual([]);
    expect(await getImportedSleep()).toEqual([]);
    expect(await getImportedSleepAsRecorded()).toHaveLength(1);
    expect((await night()).mark).toMatchObject({ mode: "SET_ASIDE" });
    expect((await getUnfiledGarminSleep()).size).toBe(0);
    const marked = (await db.events.where("type").equals("GARMIN_SLEEP_OVERRIDE_SET").toArray())[0]!;
    expect(marked.source).toBe("USER");
    expect(marked.beyondDayId).toBeFalsy();

    await setGarminSleepOverride(key, "GARMIN");
    expect(await entries()).toEqual([["PRIMARY", 360, true]]);
    expect(await getImportedSleep()).toHaveLength(1);
    expect((await night()).mark).toBeNull();
  });

  it("UNDO puts Garmin's entry back as it was", async () => {
    const key = await filedNight();
    const done = await setGarminSleepOverride(key, "SET_ASIDE");
    expect(done.before).toEqual({ mode: "GARMIN" });
    await undoGarminSleepOverride(done);
    expect(await entries()).toEqual([["PRIMARY", 360, true]]);
    const events = await db.events.where("type").equals("GARMIN_SLEEP_OVERRIDE_SET").toArray();
    const undone = events.find((e) => e.id !== done.eventId)!;
    expect(undone.causationId).toBe(done.eventId);
    expect(undone.payload).toMatchObject({ mode: "GARMIN", undoesEventId: done.eventId });
  });

  it("keeps his mark when Garmin sends a newer version of that night, and says Garmin changed it", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "SET_ASIDE");
    await importSleepSnapshot(sleep("night", "2026-10-18T07:00:00Z", "2026-10-18T13:30:00Z", "2026-10-18T14:00:00Z"));
    expect(await entries()).toEqual([]);
    expect(await getImportedSleep()).toEqual([]);
    expect(await night()).toMatchObject({ mark: { mode: "SET_ASIDE" }, changedSinceMark: true });
  });

  it("leaves an entry he corrected himself as it is", async () => {
    const key = await filedNight();
    const entry = (await getSleepEntries(day.id))[0]!;
    await correctSleep(day.id, entry.headEventId, 400);
    await setGarminSleepOverride(key, "SET_ASIDE");
    expect(await entries()).toEqual([["PRIMARY", 400, true]]);
    expect(await getImportedSleep()).toEqual([]);
  });
});

describe("USE MY TIMES", () => {
  it("gives the day's entry his minutes and every reader his times, and USE GARMIN AGAIN follows Garmin again", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "OWN_TIMES", own);
    expect(await entries()).toEqual([["PRIMARY", 270, true]]);
    const [effective] = await getImportedSleep();
    expect(effective).toMatchObject({ ownerTimes: true, evidence: { startTime: own.startTime, endTime: own.endTime, stages: [] } });
    expect(sleepDurations(effective!.evidence).asleepMinutes).toBe(270);
    expect((await getImportedSleepAsRecorded())[0]!.evidence.startTime).toBe("2026-10-18T07:00:00Z");

    await setGarminSleepOverride(key, "GARMIN");
    expect(await entries()).toEqual([["PRIMARY", 360, true]]);
    expect((await getImportedSleep())[0]!.ownerTimes).toBeUndefined();
  });

  it("goes from set aside to his times, and UNDO goes back to set aside", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "SET_ASIDE");
    const done = await setGarminSleepOverride(key, "OWN_TIMES", own);
    expect(await entries()).toEqual([["PRIMARY", 270, true]]);
    expect(done.before).toEqual({ mode: "SET_ASIDE" });
    await undoGarminSleepOverride(done);
    expect(await entries()).toEqual([]);
    expect((await night()).mark).toMatchObject({ mode: "SET_ASIDE" });
  });

  it("keeps his times across a newer Garmin version", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "OWN_TIMES", own);
    await importSleepSnapshot(sleep("night", "2026-10-18T07:00:00Z", "2026-10-18T13:30:00Z", "2026-10-18T14:00:00Z"));
    expect(await entries()).toEqual([["PRIMARY", 270, true]]);
    expect(await night()).toMatchObject({ mark: { mode: "OWN_TIMES" }, changedSinceMark: true });
  });

  it("leaves an entry he corrected himself as it is", async () => {
    const key = await filedNight();
    const entry = (await getSleepEntries(day.id))[0]!;
    await correctSleep(day.id, entry.headEventId, 400);
    await setGarminSleepOverride(key, "OWN_TIMES", own);
    expect(await entries()).toEqual([["PRIMARY", 400, true]]);
  });

  it("refuses times that can't be a night, and saves nothing", async () => {
    const key = await filedNight();
    await expect(setGarminSleepOverride(key, "OWN_TIMES", { ...own, endTime: own.startTime })).rejects.toThrow("The end comes after the start.");
    await expect(setGarminSleepOverride(key, "OWN_TIMES", { ...own, asleepMinutes: 400 })).rejects.toThrow("Asleep can't be longer than the night.");
    await expect(setGarminSleepOverride("nope", "SET_ASIDE")).rejects.toThrow("could not be found");
    expect(await db.events.where("type").equals("GARMIN_SLEEP_OVERRIDE_SET").count()).toBe(0);
    expect(await entries()).toEqual([["PRIMARY", 360, true]]);
  });
});

describe("the measured snapshot reads the night as he left it", () => {
  const now = Date.parse("2026-10-18T15:00:00Z");
  it("drops a set-aside night from last night and uses his times when he gave them", async () => {
    const key = await filedNight();
    expect((await getMeasuredSnapshot(now)).lastNight?.startTime).toBe("2026-10-18T07:00:00Z");
    await setGarminSleepOverride(key, "SET_ASIDE");
    expect((await getMeasuredSnapshot(now)).lastNight).toBeNull();
    await setGarminSleepOverride(key, "OWN_TIMES", own);
    expect((await getMeasuredSnapshot(now)).lastNight).toMatchObject({ startTime: own.startTime, ownerAsleepMinutes: 270 });
  });
});

describe("a marked night in a backup", () => {
  it("comes back marked after restore", async () => {
    const key = await filedNight();
    await setGarminSleepOverride(key, "OWN_TIMES", own);
    const backup = new File([await db.export()], "sleep-wrong.json");
    await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
    await applyRestore(backup);
    expect(await entries()).toEqual([["PRIMARY", 270, true]]);
    expect((await getImportedSleep())[0]).toMatchObject({ ownerTimes: true });
    expect((await night()).mark).toMatchObject({ mode: "OWN_TIMES", own });
  });
});
