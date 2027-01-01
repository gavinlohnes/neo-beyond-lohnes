import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHomeItem, editHomeItem, getHomeView, repeatRule, undoHomeItemEdit, type HomeItemInput } from "../../src/application/homeCommands";
import { describeNextFromDone, nextFromDone } from "../../src/application/homeRepeat";
import { satisfyObligation } from "../../src/application/intentCommands";
import { getObligation } from "../../src/application/intentQueries";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-FROM-DONE-001. Invented house details only. Runs under TZ=UTC and TZ=America/Chicago. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2027, 0, 2, 18));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

const open = async () => (await db.obligations.toArray()).filter((o) => o.status === "OPEN");
const add = async (repeat: NonNullable<HomeItemInput["repeat"]>, more: Partial<HomeItemInput> = {}) => (await addHomeItem({ item: "Furnace filter", repeat, ...more })).reminder!;
async function doneAt(id: string, at: Date) { vi.setSystemTime(at); await satisfyObligation(id); const left = await open(); expect(left).toHaveLength(1); return left[0]!; }

describe("the next one, counted from when he does it", () => {
  it.each([
    ["late", new Date(2027, 0, 24, 18), "2027-04-24"],
    ["on its due date", new Date(2027, 0, 10, 18), "2027-04-10"],
    ["early", new Date(2027, 0, 5, 18), "2027-04-05"],
    ["at 03:00, which is still the night before", new Date(2027, 0, 24, 3), "2027-04-23"],
    ["at 16:29", new Date(2027, 0, 24, 16, 29), "2027-04-23"],
    ["at 16:30", new Date(2027, 0, 24, 16, 30), "2027-04-24"],
  ])("done %s", async (_name, at, due) => {
    const job = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-10", countsFrom: "DONE" });
    expect(await doneAt(job.id, at)).toMatchObject({ dueAt: due, recurrence: { rrule: repeatRule(3, "MONTHS", due), from: "DONE" } });
  });

  it.each([
    ["monthly from Jan 31", 1, "MONTHS", new Date(2027, 0, 31, 18), "2027-02-28"],
    ["monthly from Jan 31 in a leap year", 1, "MONTHS", new Date(2028, 0, 31, 18), "2028-02-29"],
    ["monthly across the year", 2, "MONTHS", new Date(2027, 11, 31, 18), "2028-02-29"],
    ["yearly from Feb 29", 1, "YEARS", new Date(2028, 1, 29, 18), "2029-02-28"],
    ["weekly across the clock change", 4, "WEEKS", new Date(2027, 2, 1, 18), "2027-03-29"],
  ] as const)("%s", async (_name, every, unit, at, due) => {
    const job = await add({ every, unit, firstDue: "2027-01-10", countsFrom: "DONE" });
    expect((await doneAt(job.id, at)).dueAt).toBe(due);
  });

  it("keeps the details, alert time, early days and the setting, and the one after counts from its own done", async () => {
    const job = await add({ every: 1, unit: "MONTHS", firstDue: "2027-01-10", countsFrom: "DONE" }, { details: "16x25x1", remindAt: "09:00", leadDays: 7 });
    const second = await doneAt(job.id, new Date(2027, 0, 31, 18));
    expect(second).toMatchObject({ title: "Home: Furnace filter", description: "16x25x1", remindAt: "09:00", leadDays: 7, dueAt: "2027-02-28" });
    expect(await doneAt(second.id, new Date(2027, 2, 15, 18))).toMatchObject({ dueAt: "2027-04-15", recurrence: { from: "DONE" } });
  });

  it("a job left on its due date makes exactly the dates and rule it made before", async () => {
    const job = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-10" });
    expect(job.recurrence).toEqual({ rrule: repeatRule(3, "MONTHS", "2027-01-10") });
    const next = await doneAt(job.id, new Date(2027, 0, 24, 18));
    expect(next.dueAt).toBe("2027-04-10");
    expect(next.recurrence).toEqual(job.recurrence);
  });

  it("a repeat that isn't a plain one keeps counting from its due date", () => {
    expect(nextFromDone({ rrule: "DTSTART:20270110T000000Z\nRRULE:FREQ=MONTHLY;COUNT=4", from: "DONE" }, new Date())).toBeNull();
    expect(nextFromDone({ rrule: "DTSTART:20270110T000000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO", from: "DONE" }, new Date())).toBeNull();
  });
});

describe("the words", () => {
  const rule = (every: number, unit: "WEEKS" | "MONTHS" | "YEARS") => ({ rrule: repeatRule(every, unit, "2027-01-10"), from: "DONE" as const });
  it("names the next date, how long it is and the day it counts from", () => {
    expect(describeNextFromDone(rule(3, "MONTHS"), new Date(2027, 0, 24, 18))).toBe("Next one: Apr 24, 3 months from today.");
    expect(describeNextFromDone(rule(3, "MONTHS"), new Date(2027, 0, 24, 10))).toBe("Next one: Apr 23, 3 months from Jan 23, your day until 16:30.");
    expect(describeNextFromDone(rule(1, "YEARS"), new Date(2027, 0, 24, 18))).toBe("Next one: Jan 24, 2028, 1 year from today.");
    expect(describeNextFromDone({ rrule: repeatRule(3, "MONTHS", "2027-01-10") }, new Date())).toBeNull();
    expect(describeNextFromDone(undefined, new Date())).toBeNull();
  });
  it("the date it says is the date it makes, and Last done names the same day", async () => {
    const job = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-10", countsFrom: "DONE" });
    await doneAt(job.id, new Date(2027, 0, 24, 3));
    expect((await getHomeView()).due[0]).toMatchObject({ reminder: { dueAt: "2027-04-23" }, lastDone: { on: "2027-01-23" } });
  });
});

describe("changing and keeping the setting", () => {
  it("EDIT sets it and takes it off, UNDO puts it back, and an edit that doesn't mention it keeps it", async () => {
    const job = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-10" });
    const edit = { item: "Furnace filter", every: 3, unit: "MONTHS" as const, nextDue: "2027-01-12" };
    const on = await editHomeItem(job.id, { ...edit, countsFrom: "DONE" });
    expect((await getObligation(job.id))!.recurrence).toEqual({ rrule: repeatRule(3, "MONTHS", "2027-01-12"), from: "DONE" });
    await undoHomeItemEdit(on);
    expect((await getObligation(job.id))!.recurrence).toEqual(job.recurrence);
    await editHomeItem(job.id, { ...edit, countsFrom: "DONE" });
    await editHomeItem(job.id, { ...edit, every: 2 });
    expect((await getObligation(job.id))!.recurrence!.from).toBe("DONE");
    const off = await editHomeItem(job.id, { ...edit, countsFrom: "DUE" });
    expect((await getObligation(job.id))!.recurrence).not.toHaveProperty("from");
    await undoHomeItemEdit(off);
    expect((await getObligation(job.id))!.recurrence!.from).toBe("DONE");
  });

  it("a backup keeps it; a job without it comes back unchanged; a malformed one is dropped, never the job", async () => {
    const withIt = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-10", countsFrom: "DONE" });
    const without = (await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2027-02-10" } })).reminder!;
    const bad = (await addHomeItem({ item: "Vent", repeat: { every: 1, unit: "YEARS", firstDue: "2027-03-10" } })).reminder!;
    await db.obligations.update(bad.id, { recurrence: { rrule: bad.recurrence!.rrule, from: "LATER" as never } });
    const backup = new File([await db.export()], "home.json");
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(backup);
    expect((await getObligation(withIt.id))!.recurrence).toEqual(withIt.recurrence);
    expect((await getObligation(without.id))!.recurrence).toEqual(without.recurrence);
    const read = (await getObligation(bad.id))!;
    expect(read.recurrence!.rrule).toBe(bad.recurrence!.rrule);
    expect(read.recurrence!.from).toBeUndefined();
  });
});
