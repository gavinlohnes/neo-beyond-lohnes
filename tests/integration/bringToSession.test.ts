import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";
import { getBringNotes, getInsideSessions, recordSession, undoVoidSession, voidSession } from "../../src/application/insideSessionCommands";
import { readSummarySources, localDayOf } from "../../src/application/sessionSummaryQueries";
import { buildSessionSummary } from "../../src/domain/sessionSummary";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { checkBackupFile } from "../../src/application/autoBackupQueries";
import { runRestoreDrillOnFile } from "../../src/persistence/restoreDrill";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";

/** INSIDE-012: BRING TO SESSION, SESSION DONE with UNDO, MY SESSIONS and the summary since the last one. Invented text only. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 10, 17));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => { vi.useRealTimers(); });

async function twoMarked() {
  const a = await saveSessionNote({ sessionOn: "2026-11-05", text: "Placeholder first", marks: { bringUp: true } });
  vi.setSystemTime(new Date(2026, 10, 10, 17, 5));
  const b = await saveSessionNote({ sessionOn: "2026-11-03", text: "", marks: { bringUp: true, fieldNotes: { book: "2", pages: "7" } } });
  await saveSessionNote({ sessionOn: "2026-11-04", text: "Placeholder unmarked" });
  return { a, b };
}

it("lists marked notes oldest first; SESSION DONE clears the marks, and UNDO puts both the date and the marks back", async () => {
  const { a, b } = await twoMarked();
  expect((await getBringNotes()).map((n) => n.id)).toEqual([b.id, a.id]);
  const before = await db.sessionNotes.toArray();
  const s = await recordSession("2026-11-10");
  expect(await getBringNotes()).toEqual([]);
  expect((await getInsideSessions()).map((x) => x.on)).toEqual(["2026-11-10"]);
  // The notes themselves don't change: only the mark's clearedAt.
  for (const n of await db.sessionNotes.toArray()) {
    const was = before.find((x) => x.id === n.id)!;
    expect({ ...n, marks: n.marks && { ...n.marks, bringUp: n.marks.bringUp && { at: n.marks.bringUp.at } } }).toEqual(was);
  }
  await voidSession(s.id);
  expect((await getBringNotes()).map((n) => n.id)).toEqual([b.id, a.id]);
  expect(await getInsideSessions()).toEqual([]);
  expect(await db.sessionNotes.toArray()).toEqual(before);
  await undoVoidSession(s.id);
  expect(await getBringNotes()).toEqual([]);
  expect((await getInsideSessions()).map((x) => x.id)).toEqual([s.id]);
  const events = await db.events.where("type").anyOf(["INSIDE_SESSION_RECORDED", "INSIDE_SESSION_VOIDED"]).toArray();
  expect(events.map((e) => e.type).sort()).toEqual(["INSIDE_SESSION_RECORDED", "INSIDE_SESSION_RECORDED", "INSIDE_SESSION_VOIDED"]);
  for (const e of events) expect(Object.keys(e.payload as object).sort()).toEqual(["commandId", "sessionId"]);
  await expect(recordSession("not a date")).rejects.toThrow(/^INSIDE_SESSION_INVALID/);
});

it("an edit keeps a cleared mark as a record; ticking it again starts a new mark that a later UNDO leaves alone", async () => {
  const { a } = await twoMarked();
  const s = await recordSession("2026-11-10");
  const edited = await saveSessionNote({ sessionOn: a.sessionOn, text: "Placeholder first, edited", marks: { bringUp: false } }, a.id);
  expect(edited.marks?.bringUp?.clearedAt).toBe(s.createdAt);
  vi.setSystemTime(new Date(2026, 10, 11, 9));
  const again = await saveSessionNote({ sessionOn: a.sessionOn, text: edited.text, marks: { bringUp: true } }, a.id);
  expect(again.marks?.bringUp).toEqual({ at: new Date(2026, 10, 11, 9).toISOString() });
  await voidSession(s.id);
  expect((await db.sessionNotes.get(a.id))!.marks!.bringUp).toEqual(again.marks!.bringUp);
});

it("the summary starts the day after the last session, and the bring part holds only notes still marked", async () => {
  await recordSession("2026-11-01");
  const voided = await recordSession("2026-11-08");
  await voidSession(voided.id);
  const { a, b } = await twoMarked();
  const about = await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder about", marks: { bringUp: true, aboutUs: true } });
  const src = await readSummarySources();
  expect(src.lastSessionOn).toBe("2026-11-01");
  expect(src.hasBring).toBe(true);
  const text = buildSessionSummary({ from: "2026-11-02", to: "2026-11-10", parts: new Set(["bring"]), ...src, dayOf: localDayOf });
  expect(text).toContain("Marked to bring");
  expect(text).toContain("- Note: Placeholder first");
  expect(text).toContain("- Field Notes, book 2, p. 7");
  expect(text).not.toContain("Placeholder about");
  expect(text).not.toContain("Placeholder unmarked");
  expect(text).not.toMatch(/\b\d+ (notes?|sessions?)\b/i);
  const withUs = buildSessionSummary({ from: "2026-11-02", to: "2026-11-10", parts: new Set(["bring", "aboutUs", "notes"]), ...src, dayOf: localDayOf });
  expect(withUs.match(/Placeholder first/g)).toHaveLength(1);
  expect(withUs).toContain("Placeholder about");
  void a; void b; void about;
});

it("sessions travel only in the whole backup, an older backup without the table restores, and Delta sees nothing", async () => {
  await startDay();
  await twoMarked();
  await recordSession("2026-10-21");
  const whole = await exportNativeBackup(false);
  const plain = JSON.parse(await (await exportNativeBackup(true, { inner: "leave-out" })).text());
  expect(plain.data.data.find((t: { tableName: string }) => t.tableName === "insideSessions")?.rows ?? []).toEqual([]);
  // The session's date stays out, and so do its two events (their time would show when he tapped SESSION DONE).
  expect(JSON.stringify(plain)).not.toContain("2026-10-21");
  expect(JSON.stringify(plain)).not.toMatch(/INSIDE_SESSION_/);
  expect(JSON.stringify(plain)).toContain("INSIDE_NOTE_SAVED");
  expect(JSON.parse(await whole.text()).data.data.find((t: { tableName: string }) => t.tableName === "events").rows.some((e: { type: string }) => e.type === "INSIDE_SESSION_RECORDED")).toBe(true);
  // Its events count matches the rows it holds, so a restore check or drill counts it right.
  const ev = plain.data.tables.find((t: { name: string }) => t.name === "events");
  expect(ev.rowCount).toBe(plain.data.data.find((t: { tableName: string }) => t.tableName === "events").rows.length);
  const plainFile = new File([JSON.stringify(plain)], "p.json");
  expect((await checkBackupFile(plainFile)).kind).toBe("MATCH");
  // RESTORE-DRILL-001's trial restore counts the same rows and passes.
  expect((await runRestoreDrillOnFile(plainFile, { freeBytes: async () => 1e12 })).kind).toBe("PASSED");
  // The plain file still restores, and the phone keeps its sessions and their events.
  const sessionEvents = () => db.events.where("type").anyOf(["INSIDE_SESSION_RECORDED", "INSIDE_SESSION_VOIDED"]).count();
  expect(await sessionEvents()).toBe(1);
  await applyRestore(plainFile);
  expect((await getInsideSessions()).map((s) => s.on)).toEqual(["2026-10-21"]);
  expect(await sessionEvents()).toBe(1);
  expect(plain.beyondInnerLeftOut).toContain("insideSessions");
  await db.insideSessions.clear();
  await applyRestore(new File([whole], "w.json"));
  expect((await getInsideSessions()).map((s) => s.on)).toEqual(["2026-10-21"]);
  // An older backup, from before the table, restores and leaves an empty list.
  const older = JSON.parse(await whole.text());
  older.data.data = older.data.data.filter((t: { tableName: string }) => t.tableName !== "insideSessions");
  older.data.tables = older.data.tables.filter((t: { name: string }) => t.name !== "insideSessions");
  older.data.databaseVersion = 34;
  await applyRestore(new File([JSON.stringify(older)], "o.json"));
  expect(await getInsideSessions()).toEqual([]);
  const read = async () => [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  const before = await read();
  await saveSessionNote({ sessionOn: "2026-11-09", text: "Placeholderbring", marks: { bringUp: true } });
  const s = await recordSession("2026-11-09");
  await voidSession(s.id);
  expect(await read()).toEqual(before);
  expect(await searchRecords("Placeholderbring", 30, true)).toContain("No records match");
});
