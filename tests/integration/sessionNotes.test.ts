import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { getSessionNotes, saveSessionNote, undoVoidSessionNote, voidSessionNote } from "../../src/application/sessionNoteCommands";
import { SESSION_NOTE_MAX, SESSION_PHOTOS_MAX, cleanSessionDate } from "../../src/domain/inside";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";
import { applyAnyRestore } from "../../src/persistence/restore";

/** INSIDE-005: notes between sessions. Invented placeholder text only. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 3, 17)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("saves a dated note, edits it in place, and lists newest session first", async () => {
  const a = await saveSessionNote({ sessionOn: "2026-11-02", text: "  Placeholder one  " });
  expect(a).toMatchObject({ sessionOn: "2026-11-02", text: "Placeholder one", photos: [], schemaVersion: 1 });
  vi.setSystemTime(new Date(2026, 10, 3, 18));
  await saveSessionNote({ sessionOn: "2026-11-09", text: "Placeholder two" });
  expect((await getSessionNotes()).map((n) => n.text)).toEqual(["Placeholder two", "Placeholder one"]);
  vi.setSystemTime(new Date(2026, 10, 3, 19));
  const edited = await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder one, more" }, a.id);
  expect(edited).toMatchObject({ id: a.id, createdAt: a.createdAt, text: "Placeholder one, more" });
  expect(edited.updatedAt > a.updatedAt).toBe(true);
  expect(await db.sessionNotes.count()).toBe(2);
});

it("refuses a note with no date or nothing in it, bounds the text, and keeps at most four photos", async () => {
  await expect(saveSessionNote({ sessionOn: "", text: "Placeholder" })).rejects.toThrow(/^SESSION_NOTE_INVALID/);
  await expect(saveSessionNote({ sessionOn: "2026-02-30", text: "Placeholder" })).rejects.toThrow(/^SESSION_NOTE_INVALID/);
  await expect(saveSessionNote({ sessionOn: "2026-11-02", text: "   " })).rejects.toThrow(/^SESSION_NOTE_EMPTY/);
  await expect(saveSessionNote({ sessionOn: "2026-11-02", text: "x" }, "missing")).rejects.toThrow(/^SESSION_NOTE_NOT_FOUND/);
  expect((await saveSessionNote({ sessionOn: "2026-11-02", text: "y".repeat(SESSION_NOTE_MAX + 10) })).text.length).toBe(SESSION_NOTE_MAX);
  const photo = () => ({ image: new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" }), width: 10, height: 10 });
  const withPhotos = await saveSessionNote({ sessionOn: "2026-11-02", text: "", photos: Array.from({ length: 6 }, photo) });
  expect(withPhotos.photos.length).toBe(SESSION_PHOTOS_MAX);
  expect(new Set(withPhotos.photos.map((p) => p.id)).size).toBe(SESSION_PHOTOS_MAX);
  expect(cleanSessionDate("2026-11-31")).toBeNull();
  expect(cleanSessionDate("2026-12-31")).toBe("2026-12-31");
});

it("taking a note out keeps it; UNDO brings it back; events hold the id only", async () => {
  const n = await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder kept" });
  await voidSessionNote(n.id);
  expect(await getSessionNotes()).toEqual([]);
  expect(await db.sessionNotes.get(n.id)).toBeDefined();
  await undoVoidSessionNote(n.id);
  expect((await getSessionNotes()).map((x) => x.id)).toEqual([n.id]);
  const events = await db.events.where("type").anyOf(["INSIDE_NOTE_SAVED", "INSIDE_NOTE_VOIDED", "INSIDE_NOTE_VOID_UNDONE"]).toArray();
  expect(events.map((e) => e.type)).toEqual(["INSIDE_NOTE_SAVED", "INSIDE_NOTE_VOIDED", "INSIDE_NOTE_VOID_UNDONE"]);
  expect(JSON.stringify(events.map((e) => e.payload))).not.toMatch(/Placeholder/);
  expect(events.map((e) => describeEvent(e, {}))).toEqual(["Session note saved.", "Session note taken out.", "Session note put back."]);
});

it("Delta never sees a note", async () => {
  await startDay();
  const before = [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholdersession words" });
  expect([(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()]).toEqual(before);
  expect(await searchRecords("Placeholdersession", 30, true)).toContain("No records match");
  expect(await searchRecords("INSIDE_NOTE_SAVED", 30, true)).toContain("No records match");
});

it("travels in the phone's own backup with its photo, and a legacy restore clears them (replace-only)", async () => {
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder", photos: [{ image: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" }), width: 2, height: 2 }] });
  const blob = await exportNativeBackup(false);
  await db.sessionNotes.clear();
  await applyRestore(new File([await blob.text()], "backup.json", { type: "application/json" }));
  const [back] = await getSessionNotes();
  expect(back).toMatchObject({ text: "Placeholder", sessionOn: "2026-11-02" });
  expect(back!.photos[0]!.image.size).toBe(4);
  expect(back!.photos[0]!.image.type).toBe("image/jpeg");
  const legacy = { format: "BEYOND_BACKUP", formatVersion: 1, exportedAt: "2026-10-19T00:00:00Z", appVersion: "synthetic", dataSchemaVersion: 3,
    payload: { meta: [], beyondDays: [], events: [], recommendations: [], outcomes: [], workoutSessions: [], performedSets: [] } };
  await applyAnyRestore(new File([JSON.stringify(legacy)], "synthetic-legacy.json"));
  expect(await db.sessionNotes.count()).toBe(0);
});
