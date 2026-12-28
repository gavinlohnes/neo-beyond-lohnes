import { describe, expect, it } from "vitest";
import { createObligation, modifyObligation, satisfyObligation } from "../../src/application/intentCommands";
import { getObligations } from "../../src/application/intentQueries";
import { addHomeItem, editHomeItem, undoHomeItemEdit } from "../../src/application/homeCommands";
import { addPersonDate, editPersonDate, personDateOf, undoPersonDateEdit } from "../../src/application/peopleCommands";
import { db } from "../../src/persistence/db";
import { applyAnyRestore } from "../../src/persistence/restore";
import { classifyObligation, hasObligationRequiringArbitration, hasObligationRequiringAttention } from "../../src/engine/obligationRelevance";
import { describeLead, isValidLeadDays } from "../../src/domain/intent/leadDays";
import { describeObligationRelevance } from "../../src/ui/screens/today/commitmentsCopy";
import type { Obligation } from "../../src/domain/intent/types";

/**
 * GRAYSON-COMING-UP-001 (C3.2): "Show it early". A task, home job or person's date can read as due soon from its own
 * lead time (3 to 60 days) instead of the usual two days. The due date stays true, a repeat keeps it, and the
 * Engine's arbitration (overdue and due today only) never changes.
 */
const TODAY = "2026-12-01";
const plus = (days: number) => { const d = new Date(`${TODAY}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const item = (over: Partial<Obligation> = {}): Obligation => ({ id: "o1", title: "Car registration", status: "OPEN", source: "USER", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...over });

describe("COMING-UP-001: the due-soon window", () => {
  it("opens on the item's own lead time and closes as before on the due day", () => {
    const week = (due: string) => classifyObligation(item({ dueAt: due, leadDays: 7 }), TODAY);
    expect(week(plus(8))).toBe("QUIET");
    expect(week(plus(7))).toBe("DUE_SOON");
    expect(week(plus(3))).toBe("DUE_SOON");
    expect(week(plus(2))).toBe("DUE_SOON");
    expect(week(plus(1))).toBe("DUE_SOON");
    expect(week(plus(0))).toBe("DUE_TODAY");
    expect(week(plus(-1))).toBe("OVERDUE");
    const sixty = (due: string) => classifyObligation(item({ dueAt: due, leadDays: 60 }), TODAY);
    expect(sixty(plus(60))).toBe("DUE_SOON");
    expect(sixty(plus(61))).toBe("QUIET");
  });

  it("with no lead time, or a malformed one, behaves exactly as before", () => {
    for (const leadDays of [undefined, 2, 61, 4.5, -3] as (number | undefined)[]) {
      const at = (due: string) => classifyObligation(item({ dueAt: due, ...(leadDays !== undefined ? { leadDays } : {}) }), TODAY);
      expect(at(plus(3))).toBe("QUIET");
      expect(at(plus(2))).toBe("DUE_SOON");
      expect(at(plus(1))).toBe("DUE_SOON");
    }
  });

  it("earns TODAY's attention but never the Engine's arbitration", () => {
    for (const leadDays of [3, 7, 14, 60]) {
      const early = [item({ dueAt: plus(Math.min(leadDays, 10)), leadDays })];
      expect(hasObligationRequiringAttention(early, TODAY)).toBe(true);
      expect(hasObligationRequiringArbitration(early, TODAY)).toBe(false);
    }
    expect(hasObligationRequiringArbitration([item({ dueAt: TODAY, leadDays: 14 })], TODAY)).toBe(true);
  });

  it("says Coming up inside the lead time, and Due within the usual two days", () => {
    expect(describeObligationRelevance("DUE_SOON", item({ dueAt: "2026-12-09", leadDays: 14 }), TODAY)).toBe("Coming up: due Dec 9");
    expect(describeObligationRelevance("DUE_SOON", item({ dueAt: "2026-12-03", leadDays: 14 }), TODAY)).toBe("Due Dec 3");
    expect(describeObligationRelevance("DUE_SOON", item({ dueAt: "2026-12-03" }), TODAY)).toBe("Due Dec 3");
    expect(describeObligationRelevance("DUE_TODAY", item({ dueAt: TODAY, leadDays: 14 }), TODAY)).toBe("Due today");
  });

  it("checks lead times and says them plainly", () => {
    for (const ok of [3, 7, 14, 60]) expect(isValidLeadDays(ok)).toBe(true);
    for (const bad of [2, 61, 0, 3.5, "7", undefined, null]) expect(isValidLeadDays(bad)).toBe(false);
    expect(describeLead(7)).toBe("1 week early");
    expect(describeLead(14)).toBe("2 weeks early");
    expect(describeLead(10)).toBe("10 days early");
  });
});

describe("COMING-UP-001: stored on the item", () => {
  it("validates 3 to 60 whole days on create and modify; null takes it off", async () => {
    const task = await createObligation({ title: "Gift for Sam", dueAt: "2026-12-20", leadDays: 14 });
    expect(task.leadDays).toBe(14);
    for (const bad of [2, 61, 3.5]) await expect(createObligation({ title: "x", leadDays: bad })).rejects.toThrow();
    expect((await modifyObligation(task.id, { leadDays: 7 })).leadDays).toBe(7);
    expect((await modifyObligation(task.id, { title: "Gift for Sam and Ana" })).leadDays).toBe(7);
    expect((await modifyObligation(task.id, { leadDays: null })).leadDays).toBeUndefined();
    await expect(modifyObligation(task.id, { leadDays: 99 })).rejects.toThrow();
  });

  it("refuses to rewrite a resolved item's lead time", async () => {
    const done = await createObligation({ title: "Done one", leadDays: 7 });
    await satisfyObligation(done.id);
    await expect(modifyObligation(done.id, { leadDays: 14 })).rejects.toThrow(/OBLIGATION_ALREADY_RESOLVED/);
  });

  it("carries the lead time to a repeating item's next occurrence, and not to one without", async () => {
    const yearly = await createObligation({ title: "Registration", dueAt: "2026-12-10", leadDays: 21, recurrence: { rrule: "FREQ=YEARLY" } });
    await satisfyObligation(yearly.id);
    const next = (await getObligations()).find((o) => o.title === "Registration" && o.status === "OPEN")!;
    expect(next.leadDays).toBe(21);
    expect(next.dueAt).not.toBe("2026-12-10");
    const plain = await createObligation({ title: "Bins", dueAt: "2026-12-10", recurrence: { rrule: "FREQ=WEEKLY" } });
    await satisfyObligation(plain.id);
    expect((await getObligations()).find((o) => o.title === "Bins" && o.status === "OPEN")?.leadDays).toBeUndefined();
  });

  it("survives a native backup; a malformed restored lead time drops only the lead time", async () => {
    await db.open();
    const task = await createObligation({ title: "Passport", dueAt: "2027-02-01", leadDays: 30 });
    const old = await createObligation({ title: "Old one", dueAt: "2027-02-01" });
    const file = new File([await db.export({ prettyJson: true })], "native-backup.json", { type: "application/json" });
    await modifyObligation(task.id, { leadDays: null });
    await applyAnyRestore(file);
    expect((await getObligations()).find((o) => o.id === task.id)?.leadDays).toBe(30);
    expect((await getObligations()).find((o) => o.id === old.id)?.leadDays).toBeUndefined();
    for (const bad of [1, "a week", 999, 7.5]) {
      await db.obligations.update(task.id, { leadDays: bad as never });
      const read = (await getObligations()).find((o) => o.id === task.id);
      expect(read?.title).toBe("Passport");
      expect(read?.leadDays).toBeUndefined();
    }
  });
});

describe("COMING-UP-001: home jobs and people's dates", () => {
  it("a home job keeps Show it early on add, edit and undo; it needs a repeat", async () => {
    const { reminder } = await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2027-01-15" }, leadDays: 7 });
    expect(reminder!.leadDays).toBe(7);
    await expect(addHomeItem({ item: "Paint colour", details: "Swiss Coffee", leadDays: 7 })).rejects.toThrow(/LEAD_NEEDS_REPEAT/);
    await expect(addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2027-01-15" }, leadDays: 90 })).rejects.toThrow(/INVALID_LEAD/);
    const undo = await editHomeItem(reminder!.id, { item: "Furnace filter", every: 3, unit: "MONTHS", nextDue: "2027-01-15", leadDays: 14 });
    expect((await getObligations()).find((o) => o.id === reminder!.id)?.leadDays).toBe(14);
    await undoHomeItemEdit(undo);
    expect((await getObligations()).find((o) => o.id === reminder!.id)?.leadDays).toBe(7);
    await editHomeItem(reminder!.id, { item: "Furnace filter", every: 3, unit: "MONTHS", nextDue: "2027-01-15", leadDays: null });
    expect((await getObligations()).find((o) => o.id === reminder!.id)?.leadDays).toBeUndefined();
    // Left out, an edit keeps what the job has.
    await modifyObligation(reminder!.id, { leadDays: 3 });
    await editHomeItem(reminder!.id, { item: "Furnace filter", every: 3, unit: "MONTHS", nextDue: "2027-01-20" });
    expect((await getObligations()).find((o) => o.id === reminder!.id)?.leadDays).toBe(3);
  });

  it("a person's date keeps Show it early on add, edit and undo, and reads it back for EDIT", async () => {
    const { reminder } = await addPersonDate({ person: "Sam", occasion: "Birthday", month: 3, day: 14, leadDays: 14 }, new Date(2026, 11, 1));
    expect(reminder.leadDays).toBe(14);
    expect(personDateOf(reminder)?.leadDays).toBe(14);
    const none = await addPersonDate({ person: "Ana", occasion: "Anniversary", month: 6, day: 2 }, new Date(2026, 11, 1));
    expect(none.reminder.leadDays).toBeUndefined();
    await expect(addPersonDate({ person: "Lee", occasion: "Birthday", month: 1, day: 5, leadDays: 1 })).rejects.toThrow(/INVALID_LEAD/);
    const undo = await editPersonDate(reminder.id, { person: "Sam", occasion: "Birthday", month: 3, day: 14, leadDays: 21 }, new Date(2026, 11, 1));
    expect((await getObligations()).find((o) => o.id === reminder.id)?.leadDays).toBe(21);
    await undoPersonDateEdit(undo);
    expect((await getObligations()).find((o) => o.id === reminder.id)?.leadDays).toBe(14);
    await editPersonDate(reminder.id, { person: "Sam", occasion: "Birthday", month: 3, day: 14, leadDays: null }, new Date(2026, 11, 1));
    expect((await getObligations()).find((o) => o.id === reminder.id)?.leadDays).toBeUndefined();
  });
});

describe("COMING-UP-001 part 2: PLANS's Coming up list", () => {
  it("isComingUp is true only inside the lead time and more than two days out", async () => {
    const { isComingUp } = await import("../../src/domain/intent/leadDays");
    expect(isComingUp({ dueAt: plus(10), leadDays: 14 }, TODAY)).toBe(true);
    expect(isComingUp({ dueAt: plus(14), leadDays: 14 }, TODAY)).toBe(true);
    expect(isComingUp({ dueAt: plus(15), leadDays: 14 }, TODAY)).toBe(false);
    expect(isComingUp({ dueAt: plus(3), leadDays: 3 }, TODAY)).toBe(true);
    expect(isComingUp({ dueAt: plus(2), leadDays: 14 }, TODAY)).toBe(false);
    expect(isComingUp({ dueAt: plus(10) }, TODAY)).toBe(false);
    expect(isComingUp({ dueAt: plus(10), leadDays: 99 }, TODAY)).toBe(false);
    expect(isComingUp({ leadDays: 14 }, TODAY)).toBe(false);
  });

  it("lists open items inside their lead time, soonest first, tasks, home jobs and dates alike", async () => {
    const { getTaskSmartLists } = await import("../../src/application/planTodayQueries");
    const now = new Date(2026, 11, 1, 12);
    await createObligation({ title: "Later gift", dueAt: "2026-12-12", leadDays: 14 });
    await createObligation({ title: "Registration", dueAt: "2026-12-06", leadDays: 7 });
    await createObligation({ title: "Too far", dueAt: "2026-12-20", leadDays: 7 });
    await createObligation({ title: "Plain", dueAt: "2026-12-06" });
    await createObligation({ title: "Close", dueAt: "2026-12-02", leadDays: 7 });
    await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-08" }, leadDays: 14 });
    const lists = await getTaskSmartLists(now);
    expect(lists.comingUp.map((o) => o.title)).toEqual(["Registration", "Home: Gutters", "Later gift"]);
  });
});
