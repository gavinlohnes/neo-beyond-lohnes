import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHomeItem, restHomeItem, undoHomeItemEdit, type HomeItemInput } from "../../src/application/homeCommands";
import { createObligation, modifyObligation, satisfyObligation } from "../../src/application/intentCommands";
import { db } from "../../src/persistence/db";

/** GRAYSON-HOME-REST-001. Invented house details only. Thursday 31 December 2026. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 31, 18));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());
const add = async (repeat: NonNullable<HomeItemInput["repeat"]>, more: Partial<HomeItemInput> = {}) => (await addHomeItem({ item: "Mow the lawn", repeat, ...more })).reminder!;
const stored = async (id: string) => (await db.obligations.get(id))!;

describe("resting a home job", () => {
  it.each([
    ["weekly", 1, "WEEKS", "2027-01-02", "2027-04-01", "2027-04-03"],
    ["every two weeks, keeping its own weeks", 2, "WEEKS", "2027-01-02", "2027-04-01", "2027-04-10"],
    ["monthly", 1, "MONTHS", "2027-01-15", "2027-04-01", "2027-04-15"],
    ["yearly", 1, "YEARS", "2027-03-10", "2027-04-01", "2028-03-10"],
    ["a day that is already one of its dates", 1, "MONTHS", "2027-01-01", "2027-04-01", "2027-04-01"],
  ] as const)("%s: lands on its first repeat date on or after the day", async (_name, every, unit, firstDue, until, next) => {
    const job = await add({ every, unit, firstDue });
    expect((await restHomeItem(job.id, until)).next).toBe(next);
    const rested = await stored(job.id);
    expect(rested).toMatchObject({ status: "OPEN", dueAt: next, recurrence: job.recurrence });
    expect(await db.obligations.count()).toBe(1);
  });

  it("the one after carries on from there", async () => {
    const job = await add({ every: 1, unit: "WEEKS", firstDue: "2027-01-02" });
    await restHomeItem(job.id, "2027-04-01");
    vi.setSystemTime(new Date(2027, 3, 3, 18));
    await satisfyObligation(job.id);
    expect((await db.obligations.toArray()).filter((o) => o.status === "OPEN").map((o) => o.dueAt)).toEqual(["2027-04-10"]);
  });

  it("a job that counts from when he does it lands on the day itself, and everything on it stays", async () => {
    const job = await add({ every: 3, unit: "MONTHS", firstDue: "2027-01-15", countsFrom: "DONE" }, { details: "Front and back", remindAt: "09:00", leadDays: 7 });
    await restHomeItem(job.id, "2027-04-01");
    const { updatedAt: _a, dueAt, ...rest } = await stored(job.id);
    const { updatedAt: _b, dueAt: _d, ...before } = job;
    expect(dueAt).toBe("2027-04-01");
    expect(rest).toEqual(before);
  });

  it("UNDO puts the job back exactly, a day he planned it for included", async () => {
    const job = await add({ every: 1, unit: "WEEKS", firstDue: "2027-01-02" }, { details: "Front and back", remindAt: "09:00", leadDays: 7 });
    await modifyObligation(job.id, { plannedAt: "2027-01-01" });
    const before = await stored(job.id);
    const { undo } = await restHomeItem(job.id, "2027-04-01");
    expect(await stored(job.id)).not.toHaveProperty("plannedAt");
    await undoHomeItemEdit(undo);
    const { updatedAt: _a, ...back } = await stored(job.id);
    const { updatedAt: _b, ...was } = before;
    expect(back).toEqual(was);
  });

  it("refuses, changing nothing: today or a past day, a date that isn't real, no repeat, an end, or a day before it's due", async () => {
    const weekly = await add({ every: 1, unit: "WEEKS", firstDue: "2027-01-02" });
    const far = await add({ every: 1, unit: "MONTHS", firstDue: "2027-06-05" });
    const plain = await createObligation({ title: "Home: Paint", dueAt: "2027-01-05" });
    const ends = await Promise.all(["COUNT=4", "UNTIL=20271201T000000Z"].map((end) => createObligation({ title: "Home: Hose", dueAt: "2027-01-05", recurrence: { rrule: `DTSTART:20270105T000000Z\nRRULE:FREQ=MONTHLY;${end}` } })));
    const before = await db.obligations.toArray();
    await expect(restHomeItem(weekly.id, "2026-12-31")).rejects.toThrow("INVALID_DATE");
    await expect(restHomeItem(weekly.id, "2027-02-30")).rejects.toThrow("INVALID_DATE");
    await expect(restHomeItem(far.id, "2027-04-01")).rejects.toThrow("ALREADY_LATER");
    await expect(restHomeItem(plain.id, "2027-04-01")).rejects.toThrow("NO_REPEAT");
    for (const job of ends) await expect(restHomeItem(job.id, "2027-04-01")).rejects.toThrow("REPEAT_HAS_END");
    expect(await db.obligations.toArray()).toEqual(before);
  });

  it.each([["YEARS", "2027-03-10", "2027-04-05"], ["MONTHS", "2027-01-15", "2027-04-02"], ["MONTHS", "2027-01-15", "2027-04-01"]] as const)(
    "a %s job from %s that NEW DATE moved to %s isn't pushed further out", async (unit, firstDue, movedTo) => {
      const job = await add({ every: 1, unit, firstDue });
      await modifyObligation(job.id, { dueAt: movedTo });
      const before = await stored(job.id);
      await expect(restHomeItem(job.id, "2027-04-01")).rejects.toThrow("ALREADY_LATER");
      expect(await stored(job.id)).toEqual(before);
    });

  it("a repeat with no due date is refused, since UNDO couldn't take the new date away", async () => {
    const job = await createObligation({ title: "Home: Filter", recurrence: { rrule: "DTSTART:20270104T000000Z\nRRULE:FREQ=MONTHLY" } });
    await expect(restHomeItem(job.id, "2027-04-01")).rejects.toThrow("NO_DATE");
    expect(await stored(job.id)).toEqual(job);
  });

  it("a weekday repeat EDIT can't rebuild can still rest", async () => {
    const job = await createObligation({ title: "Home: Bins", dueAt: "2027-01-04", recurrence: { rrule: "DTSTART:20270104T000000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,TH" } });
    expect((await restHomeItem(job.id, "2027-04-02")).next).toBe("2027-04-05");
  });
});
