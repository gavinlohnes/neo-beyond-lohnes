import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { addHomeItem, editHomeItem, getHomeView, removeHomeItem, repeatOf, repeatRule, undoHomeItemEdit, undoHomeItemRemove } from "../../src/application/homeCommands";
import { addPersonDate, editPersonDate, getPeopleView, personDateOf, removePersonDate, undoPersonDateEdit, undoPersonDateRemove } from "../../src/application/peopleCommands";
import { createObligation, modifyObligation, releaseObligation, reopenReleasedObligation, satisfyObligation } from "../../src/application/intentCommands";
import { getObligationHistory } from "../../src/application/intentQueries";
import { getRecordMismatches } from "../../src/application/recordIntegrityQueries";
import { editPlaceFact, removePlaceFact, undoPlaceFact } from "../../src/application/placeFacts";
import { getMemories } from "../../src/application/alfred/alfredMemory";
import { getMemoryFacts } from "../../src/application/memory";
import { applyRestore } from "../../src/persistence/backup";

/** GRAYSON-HOME-PEOPLE-EDIT-001. Invented house and people details only. Saturday 31 October 2026. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 31, 17));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

const open = async () => (await db.obligations.toArray()).filter((o) => o.status === "OPEN");

describe("home jobs", () => {
  it("EDIT changes the open job itself, keeps the Home: prefix and rebuilds the repeat from the new date; UNDO puts it back", async () => {
    const { reminder } = await addHomeItem({ item: "Furnace filter", details: "16x25x1", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-11-15" }, remindAt: "09:00" });
    expect(repeatOf(reminder!.recurrence!.rrule)).toEqual({ every: 3, unit: "MONTHS" });
    const undo = await editHomeItem(reminder!.id, { item: "Furnace filter (big)", details: "20x25x1", every: 2, unit: "MONTHS", nextDue: "2026-11-20" });
    const after = await open();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: reminder!.id, title: "Home: Furnace filter (big)", description: "20x25x1", dueAt: "2026-11-20", recurrence: { rrule: repeatRule(2, "MONTHS", "2026-11-20") } });
    expect(after[0]!.remindAt).toBeUndefined();
    // The next one comes from the new rule.
    await satisfyObligation(reminder!.id);
    expect((await open())[0]).toMatchObject({ title: "Home: Furnace filter (big)", dueAt: "2027-01-20" });

    // UNDO on another job puts every field back.
    const second = (await addHomeItem({ item: "Gutters", details: "Front and back", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-01" }, remindAt: "10:00" })).reminder!;
    const edit = await editHomeItem(second.id, { item: "Gutters and downspouts", details: "All of them", every: 1, unit: "YEARS", nextDue: "2027-04-01" });
    await undoHomeItemEdit(edit);
    expect(await db.obligations.get(second.id)).toMatchObject({ title: "Home: Gutters", description: "Front and back", dueAt: "2026-12-01", remindAt: "10:00", recurrence: { rrule: second.recurrence!.rrule } });
    expect(undo.before).toMatchObject({ title: "Home: Furnace filter", remindAt: "09:00" });
  });

  it("REMOVE releases the job so no next one is made; UNDO reopens it with its date and repeat; integrity stays clean", async () => {
    const { reminder } = await addHomeItem({ item: "Smoke alarms", repeat: { every: 1, unit: "MONTHS", firstDue: "2026-11-05" } });
    await removeHomeItem(reminder!.id);
    expect(await open()).toHaveLength(0);
    expect((await getHomeView()).due).toHaveLength(0);
    await undoHomeItemRemove(reminder!.id);
    const back = await db.obligations.get(reminder!.id);
    expect(back).toMatchObject({ status: "OPEN", dueAt: "2026-11-05", recurrence: reminder!.recurrence });
    expect(back).not.toHaveProperty("resolvedAt");
    expect(back).not.toHaveProperty("resolutionNote");
    expect((await getObligationHistory(reminder!.id)).map((e) => e.type)).toEqual(["OBLIGATION_CREATED", "OBLIGATION_RELEASED", "OBLIGATION_REOPENED"]);
    expect((await getRecordMismatches()).filter((m) => m.area === "INTENT")).toEqual([]);
    expect((await getHomeView()).due).toHaveLength(1);
  });

  it("reopen is refused for a release made elsewhere, after a later change, or for a reminder that isn't released", async () => {
    const elsewhere = await createObligation({ title: "Call the bank", dueAt: "2026-11-02" });
    await releaseObligation(elsewhere.id, "Not needed");
    await expect(reopenReleasedObligation(elsewhere.id)).rejects.toThrow("REOPEN_NOT_ALLOWED");
    const plain = await createObligation({ title: "Plain", dueAt: "2026-11-02" });
    await releaseObligation(plain.id);
    await expect(reopenReleasedObligation(plain.id)).rejects.toThrow("REOPEN_NOT_ALLOWED");
    const job = (await addHomeItem({ item: "Dryer vent", repeat: { every: 1, unit: "YEARS", firstDue: "2027-01-10" } })).reminder!;
    await expect(reopenReleasedObligation(job.id)).rejects.toThrow("INVALID_OBLIGATION_TRANSITION");
    await removeHomeItem(job.id);
    await reopenReleasedObligation(job.id);
    // A second UNDO finds nothing released.
    await expect(reopenReleasedObligation(job.id)).rejects.toThrow("INVALID_OBLIGATION_TRANSITION");
    // A change after the removal: the removal is no longer the latest change, so it can't be undone.
    await removeHomeItem(job.id);
    await modifyObligation(job.id, { dueAt: "2027-02-10" });
    await expect(reopenReleasedObligation(job.id)).rejects.toThrow("REOPEN_NOT_ALLOWED");
  });

  it("a rule the form can't rebuild reads as null, so EDIT isn't offered", () => {
    expect(repeatOf("DTSTART:20261101T000000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,TH")).toBeNull();
    expect(repeatOf("DTSTART:20261101T000000Z\nRRULE:FREQ=DAILY")).toBeNull();
    expect(repeatOf(undefined)).toBeNull();
    expect(repeatOf("nonsense")).toBeNull();
    expect(repeatOf(repeatRule(1, "YEARS", "2027-01-01"))).toEqual({ every: 1, unit: "YEARS" });
  });
});

describe("guards from review", () => {
  it("UNDO after an edit refuses when the reminder changed since; emptied details or note are refused, not silently kept", async () => {
    const job = (await addHomeItem({ item: "Gutters", details: "Front and back", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-01" } })).reminder!;
    const undo = await editHomeItem(job.id, { item: "Gutters", details: "Front only", every: 6, unit: "MONTHS", nextDue: "2026-12-02" });
    vi.setSystemTime(new Date(2026, 9, 31, 17, 5));
    await modifyObligation(job.id, { dueAt: "2026-12-09" });
    await expect(undoHomeItemEdit(undo)).rejects.toThrow("CHANGED_SINCE");
    expect(await db.obligations.get(job.id)).toMatchObject({ dueAt: "2026-12-09", description: "Front only" });
    await expect(editHomeItem(job.id, { item: "Gutters", details: "", every: 6, unit: "MONTHS", nextDue: "2026-12-02" })).rejects.toThrow("DETAILS_CANNOT_BE_EMPTIED");

    const sam = (await addPersonDate({ person: "Sam", occasion: "Birthday", month: 3, day: 14, note: "Likes gardening" })).reminder;
    await expect(editPersonDate(sam.id, { person: "Sam", occasion: "Birthday", month: 3, day: 15 })).rejects.toThrow("NOTE_CANNOT_BE_EMPTIED");
    const dateUndo = await editPersonDate(sam.id, { person: "Sam", occasion: "Birthday", month: 3, day: 15, note: "Likes gardening" });
    vi.setSystemTime(new Date(2026, 9, 31, 17, 10));
    await modifyObligation(sam.id, { description: "Likes roses" });
    await expect(undoPersonDateEdit(dateUndo)).rejects.toThrow("CHANGED_SINCE");
  });

  it("a person's date whose rule isn't plain yearly reads as not editable and refuses an edit", async () => {
    const twoYears = await createObligation({ title: "Robin's checkup", dueAt: "2027-05-01", recurrence: { rrule: "DTSTART:20270501T000000Z\nRRULE:FREQ=YEARLY;INTERVAL=2" } });
    expect(personDateOf(twoYears)).toBeNull();
    await expect(editPersonDate(twoYears.id, { person: "Robin", occasion: "Checkup", month: 5, day: 2 })).rejects.toThrow("PERSON_DATE_NOT_EDITABLE");
    expect((await db.obligations.get(twoYears.id))!.recurrence!.rrule).toMatch(/INTERVAL=2/);
    // REMOVE still works for it.
    await removePersonDate(twoYears.id);
    expect((await getPeopleView()).upcoming).toHaveLength(0);
  });
});

describe("people dates", () => {
  it("EDIT fixes a birthday's day: the same reminder moves and keeps a yearly rule; UNDO puts it back", async () => {
    const { reminder } = await addPersonDate({ person: "Sam", occasion: "Birthday", month: 3, day: 14, note: "Likes gardening" });
    expect(personDateOf(reminder)).toEqual({ person: "Sam", occasion: "Birthday", month: 3, day: 14, note: "Likes gardening" });
    const undo = await editPersonDate(reminder.id, { person: "Sam", occasion: "Birthday", month: 3, day: 15, note: "Likes gardening" });
    expect(await open()).toHaveLength(1);
    expect(await db.obligations.get(reminder.id)).toMatchObject({ title: "Sam's birthday", dueAt: "2027-03-15" });
    expect((await db.obligations.get(reminder.id))!.recurrence!.rrule).toMatch(/FREQ=YEARLY/);
    expect((await getPeopleView()).upcoming.map((u) => u.reminder.dueAt)).toEqual(["2027-03-15"]);
    await undoPersonDateEdit(undo);
    expect(await db.obligations.get(reminder.id)).toMatchObject({ title: "Sam's birthday", dueAt: "2027-03-14", recurrence: reminder.recurrence });
  });

  it("REMOVE takes a date away and UNDO brings it back", async () => {
    const { reminder } = await addPersonDate({ person: "Jo", occasion: "Anniversary", month: 6, day: 2 });
    await removePersonDate(reminder.id);
    expect((await getPeopleView()).upcoming).toHaveLength(0);
    await undoPersonDateRemove(reminder.id);
    expect((await getPeopleView()).upcoming.map((u) => u.reminder.title)).toEqual(["Jo's anniversary"]);
    await expect(removePersonDate((await addHomeItem({ item: "Gutters", repeat: { every: 1, unit: "YEARS", firstDue: "2027-01-01" } })).reminder!.id)).rejects.toThrow("PERSON_DATE_NOT_FOUND");
  });
});

describe("facts", () => {
  it("EDIT rewords a fact with its topic kept; REMOVE stops it; UNDO restores it, and UNDO after EDIT puts the old words back", async () => {
    const { memory } = await addHomeItem({ item: "Water heater", details: "Model AB-40" });
    const edit = await editPlaceFact(memory!, "Water heater: Model AB-50");
    expect((await getHomeView()).facts.map((f) => f.text)).toEqual(["Water heater: Model AB-50"]);
    await undoPlaceFact(edit);
    expect((await getHomeView()).facts.map((f) => f.text)).toEqual(["Water heater: Model AB-40"]);
    const current = (await getHomeView()).facts[0]!;
    const removed = await removePlaceFact(current);
    expect((await getHomeView()).facts).toHaveLength(0);
    expect((await getMemoryFacts())[0]!.status).toBe("IRRELEVANT");
    await undoPlaceFact(removed);
    expect((await getHomeView()).facts.map((f) => f.text)).toEqual(["Water heater: Model AB-40"]);
    await expect(editPlaceFact((await getHomeView()).facts[0]!, " ")).rejects.toThrow("FACT_EMPTY");
  });

  it("an old Delta entry converts and changes in one write; REMOVE on one converts and stops it; nothing is deleted", async () => {
    await db.alfredMemories.bulkAdd([
      { id: "old-1", text: "Sam: likes black coffee", topic: "PERSON", savedAt: new Date(2026, 9, 1).toISOString() },
      { id: "old-2", text: "Jo: allergic to cats", topic: "PERSON", savedAt: new Date(2026, 9, 2).toISOString() },
    ]);
    const [first, second] = (await getPeopleView()).facts.slice().reverse();
    expect(first!.reference?.source).toBe("ALFRED_MEMORY");
    const edit = await editPlaceFact(first!, "Sam: likes black coffee, no sugar");
    await removePlaceFact(second!);
    expect((await getPeopleView()).facts.map((f) => f.text)).toEqual(["Sam: likes black coffee, no sugar"]);
    expect(await db.alfredMemories.count()).toBe(2);
    const facts = await getMemoryFacts();
    expect(facts.find((f) => f.origin?.id === "old-1")).toMatchObject({ statement: "Sam: likes black coffee, no sugar", topic: "PERSON", status: "ACTIVE" });
    expect(facts.find((f) => f.origin?.id === "old-2")).toMatchObject({ status: "IRRELEVANT" });
    // An UNDO whose fact changed again since refuses.
    await expect(undoPlaceFact({ ...edit, revision: "stale" })).rejects.toThrow("changed again");
    expect((await getMemories()).filter((m) => m.reference?.source === "ALFRED_MEMORY")).toHaveLength(0);
  });

  it("edits and removals round-trip through a native backup", async () => {
    const job = (await addHomeItem({ item: "Fridge coils", details: "Behind the fridge", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-01" } }));
    await removeHomeItem(job.reminder!.id);
    await undoHomeItemRemove(job.reminder!.id);
    await removePlaceFact(job.memory!);
    const backup = new File([await db.export()], "home.json");
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(backup);
    const view = await getHomeView();
    expect(view.due.map((d) => d.reminder.title)).toEqual(["Home: Fridge coils"]);
    expect(view.facts).toHaveLength(0);
    expect((await getRecordMismatches()).filter((m) => m.area === "INTENT")).toEqual([]);
  });
});
