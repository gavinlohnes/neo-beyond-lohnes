import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { EXPORT_AREAS, getRecordsExport, toCsv } from "../../src/application/recordsExport";
import { correctSleep, logSleep, startDay, voidSleepLog } from "../../src/application/commands";
import { addHomeItem } from "../../src/application/homeCommands";
import { addWorkRecord, removeWorkRecord } from "../../src/application/workRecords";

/** GRAYSON-EXPORT-ALL-001 slice 1: Sleep, Home and Work record as CSV files. Synthetic records only. */
beforeEach(async () => { await db.delete(); await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });

it("lists the new areas after the existing ones, which are unchanged, the private ones last", () => {
  expect(EXPORT_AREAS.map(([id]) => id)).toEqual(["days", "weight", "meals", "workouts", "garmin-workouts", "measurements", "sleep", "home", "work", "shots", "check-ins", "journal", "notes", "people"]);
});

it("Sleep: one row per counted sleep at its corrected length, naps marked, undone ones left out; nothing is written", async () => {
  vi.setSystemTime(new Date(2026, 10, 10, 18));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 11, 14, 5));
  const main = await logSleep(day.id, 400);
  await correctSleep(day.id, main, 420);
  vi.setSystemTime(new Date(2026, 10, 11, 15, 30));
  await logSleep(day.id, 30, "SUPPLEMENTAL");
  const gone = await logSleep(day.id, 50, "SUPPLEMENTAL");
  await voidSleepLog(day.id, gone);
  const before = await db.events.count();
  const sleep = await getRecordsExport("sleep");
  expect(sleep.header).toEqual(["lived_day", "kind", "start", "end", "minutes", "source", "corrected", "logged_at"]);
  expect(sleep.rows).toEqual([
    ["2026-11-10", "main", null, null, 420, "you", "yes", "2026-11-11 14:05"],
    ["2026-11-10", "nap", null, null, 30, "you", "", "2026-11-11 15:30"],
  ]);
  expect(sleep).toMatchObject({ from: "2026-11-10", to: "2026-11-10" });
  expect(await db.events.count()).toBe(before);
});

it("Home: each open job with its next due date and how often, then each kept fact with the day it was saved", async () => {
  vi.setSystemTime(new Date(2026, 10, 12, 18));
  await addHomeItem({ item: "Furnace filter", details: "Size 16x25, on the shelf", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-01" } });
  await addHomeItem({ item: "Smoke alarms", repeat: { every: 1, unit: "MONTHS", firstDue: "2026-11-20" } });
  const home = await getRecordsExport("home", Date.now());
  expect(home.header).toEqual(["kind", "title", "next_due", "how_often", "status", "saved", "kept_in"]);
  expect(home.rows.filter((r) => r[0] === "job")).toEqual([
    ["job", "Smoke alarms", "2026-11-20", "every month", "open", null, null],
    ["job", "Furnace filter", "2026-12-01", "every 3 months", "open", null, null],
  ]);
  const facts = home.rows.filter((r) => r[0] === "fact");
  expect(facts).toHaveLength(1);
  expect(facts[0]![1]).toContain("Size 16x25, on the shelf");
  expect(facts[0]![5]).toBe("2026-11-12");
  expect(["memory", "older store"]).toContain(facts[0]![6]);
  expect(home).toMatchObject({ from: "2026-11-12", to: "2026-12-01" });
  // A comma in his words stays in one cell.
  expect(toCsv(home.header, home.rows)).toContain('"');
});

it("Work record: each item he kept, by date; a removed one isn't in the file", async () => {
  vi.setSystemTime(new Date(2026, 10, 12, 18));
  await addWorkRecord({ kind: "TRAINING", title: "Defensive tactics", date: "2026-11-03", hours: 4, note: "Range day, then classroom" });
  await addWorkRecord({ kind: "CERTIFICATION", title: "CPR card", earnedOn: "2025-06-01", expiresOn: "2027-06-01" });
  const gone = await addWorkRecord({ kind: "WORK_DATE", title: "Court", date: "2026-11-20", time: "09:00", workType: "COURT" });
  await removeWorkRecord(gone.id);
  const work = await getRecordsExport("work");
  expect(work.header).toEqual(["date", "kind", "title", "hours", "earned", "expires", "time", "status", "note"]);
  expect(work.rows).toEqual([
    ["2026-11-03", "Training hours", "Defensive tactics", 4, null, null, null, "active", "Range day, then classroom"],
    ["2027-06-01", "Certification", "CPR card", null, "2025-06-01", "2027-06-01", null, "active", null],
  ]);
  expect(work).toMatchObject({ from: "2026-11-03", to: "2027-06-01" });
});

import { submitCheckIn } from "../../src/application/commands";
import { correctCheckIn } from "../../src/application/checkInCorrectionCommands";
import { createDecisionJournalEntry } from "../../src/application/journalCommands";
import { saveDailyNote } from "../../src/application/dailyNoteCommands";
import { addPersonDate } from "../../src/application/peopleCommands";
import { PRIVATE_AREAS } from "../../src/application/recordsExport";

it("the private areas are check-ins, journal, daily notes and people", () => {
  expect([...PRIVATE_AREAS]).toEqual(["check-ins", "journal", "notes", "people"]);
});

it("Check-ins: the corrected answers, at the time he checked in, marked corrected", async () => {
  vi.setSystemTime(new Date(2026, 10, 10, 18, 10));
  const day = await startDay();
  const { checkIn } = await submitCheckIn(day.id, { energy: 2, stress: 4, mood: 3, soreness: 1, alcoholUrge: 2 });
  vi.setSystemTime(new Date(2026, 10, 10, 19));
  await correctCheckIn(checkIn.id, { energy: 3, stress: 4, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(new Date(2026, 10, 11, 2, 30));
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 0, alcoholUrge: 0 });
  const out = await getRecordsExport("check-ins");
  expect(out.header).toEqual(["lived_day", "time", "energy", "stress", "mood", "soreness", "alcohol_urge", "corrected"]);
  // In the order he checked in, though 02:30 is the next calendar day of the same lived day.
  expect(out.rows).toEqual([
    ["2026-11-10", "18:10", 3, 4, 3, 1, 0, "yes"],
    ["2026-11-10", "02:30", 4, 2, 4, 0, 0, ""],
  ]);
});

it("Journal: each entry with its decision, reason and status", async () => {
  vi.setSystemTime(new Date(2026, 10, 12, 18));
  await createDecisionJournalEntry({ title: "Rest day", decision: "Skip the gym tonight", reasoning: "Short on sleep, sore" });
  const out = await getRecordsExport("journal");
  expect(out.header).toEqual(["date", "title", "decision", "reason", "expected", "status", "outcome", "lesson", "missed", "reviewed"]);
  expect(out.rows).toEqual([["2026-11-12", "Rest day", "Skip the gym tonight", "Short on sleep, sore", null, "open", null, null, null, null]]);
});

it("Daily notes: a note with a comma, a quote and a line break stays one cell", async () => {
  vi.setSystemTime(new Date(2026, 10, 10, 18));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 10, 21, 15));
  const text = 'Quiet night, "mostly"\nSecond line';
  await saveDailyNote(day.id, text);
  const out = await getRecordsExport("notes");
  expect(out.header).toEqual(["lived_day", "last_changed", "note"]);
  expect(out.rows).toEqual([["2026-11-10", "2026-11-10 21:15", text]]);
  const csv = toCsv(out.header, out.rows);
  expect(csv).toBe(`lived_day,last_changed,note\r\n2026-11-10,2026-11-10 21:15,"Quiet night, ""mostly""\nSecond line"\r\n`);
});

it("People: each yearly date with its next date", async () => {
  vi.setSystemTime(new Date(2026, 10, 12, 18));
  await addPersonDate({ person: "Sam", occasion: "Birthday", month: 3, day: 14 });
  const out = await getRecordsExport("people", Date.now());
  expect(out.header).toEqual(["kind", "title", "next_date", "saved", "kept_in"]);
  const dates = out.rows.filter((r) => r[0] === "date");
  expect(dates).toHaveLength(1);
  expect(dates[0]![1]).toContain("Sam");
  expect(dates[0]![2]).toBe("2027-03-14");
  expect(out.from).toBe("2026-11-12");
});
