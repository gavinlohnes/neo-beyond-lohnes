import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { getInsideEntries, recordInside } from "../../src/application/insideCommands";
import { getToolCards, saveToolCard } from "../../src/application/toolCardCommands";
import { getSessionNotes, saveSessionNote } from "../../src/application/sessionNoteCommands";
import { applyRestore, exportNativeBackup, INNER_TABLES, previewRestore, safetyBackupInner, shareBackup } from "../../src/persistence/backup";
import { previewAnyRestore } from "../../src/persistence/restore";
import { checkBackupFile } from "../../src/application/autoBackupQueries";

/**
 * Wellbeing export guard (owner's pick, Dec 22): a plain backup exported or shared from the phone leaves inner records
 * out and says so; restoring it keeps the ones on this phone; the encrypted Drive backup still carries them whole.
 * Invented placeholder data only.
 */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Every inner table this build has: Inside entries, and tool cards once that table exists. */
const innerHere = () => INNER_TABLES.filter((name) => db.tables.some((t) => t.name === name));
const asFile = async (blob: Blob) => new File([await blob.text()], "backup.json", { type: "application/json" });
const tableRows = (json: { data: { tables: { name: string; rowCount: number }[]; data: { tableName: string; rows: unknown[] }[] } }, name: string) =>
  ({ listed: json.data.tables.find((t) => t.name === name), rows: json.data.data.find((t) => t.tableName === name)?.rows ?? [] });

it("leaves inner records out of a plain export, names what it left out, and keeps everything else", async () => {
  const day = await startDay();
  await recordInside("START", { anxiety: 2 });
  await saveToolCard({ kind: "STEPS", name: "Card A", items: ["Line 1"] });
  await saveSessionNote({ sessionOn: "2026-11-01", text: "Placeholder note" });
  const plain = JSON.parse(await (await exportNativeBackup(true, { inner: "leave-out" })).text());
  expect(tableRows(plain, "sessionNotes")).toEqual({ listed: undefined, rows: [] });
  expect(JSON.stringify(plain)).not.toContain("Placeholder note");
  expect(tableRows(plain, "toolCards")).toEqual({ listed: undefined, rows: [] });
  expect(JSON.stringify(plain)).not.toContain("Card A");
  expect(plain.beyondInnerLeftOut).toEqual(innerHere());
  expect(plain.beyondInnerLeftOut).toEqual(["insideEntries", "toolCards", "sessionNotes", "insideSessions"]);
  expect(tableRows(plain, "insideEntries")).toEqual({ listed: undefined, rows: [] });
  expect(JSON.stringify(plain)).not.toContain("anxiety");
  expect(tableRows(plain, "beyondDays").rows).toHaveLength(1);
  expect(plain.beyondSettings).toBeTruthy();
  expect(plain.formatName).toBe("dexie");
  // The whole backup, as the encrypted Drive backup takes it, still carries them.
  const whole = JSON.parse(await (await exportNativeBackup(false)).text());
  expect(whole.beyondInnerLeftOut).toBeUndefined();
  expect(tableRows(whole, "insideEntries").rows).toHaveLength(1);
  expect(tableRows(whole, "toolCards").rows).toHaveLength(1);
  expect(tableRows(whole, "sessionNotes").rows).toHaveLength(1);
  expect(day.id).toBeTruthy();
});

it("restoring a plain file replaces his other data but keeps the inner records on this phone", async () => {
  await startDay();
  const plain = await asFile(await exportNativeBackup(true, { inner: "leave-out" }));
  // After the export: a new entry and a second day exist only on the phone.
  vi.setSystemTime(new Date(2026, 10, 2, 17));
  await recordInside("START", { anxiety: 1 });
  await saveToolCard({ kind: "STEPS", name: "Card A", items: ["Line 1"] });
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder kept" });
  await db.beyondDays.put({ ...(await db.beyondDays.toArray())[0]!, id: "later-day" });
  expect(await previewRestore(plain)).toMatchObject({ innerKept: innerHere() });
  await applyRestore(plain);
  expect(await db.beyondDays.get("later-day")).toBeUndefined();
  expect((await getInsideEntries()).map((e) => e.ratings)).toEqual([{ anxiety: 1 }]);
  expect((await getToolCards()).map((c) => c.name)).toEqual(["Card A"]);
  expect((await getSessionNotes()).map((n) => n.text)).toEqual(["Placeholder kept"]);
});

it("a whole backup still replaces inner records, and a file can't use the mark to keep any other table", async () => {
  await startDay();
  await recordInside("START", { anxiety: 3 });
  const whole = await asFile(await exportNativeBackup(false));
  await recordInside("START", { anxiety: 0 });
  expect(await previewRestore(whole)).toMatchObject({ innerKept: [] });
  await applyRestore(whole);
  expect((await getInsideEntries()).map((e) => e.ratings)).toEqual([{ anxiety: 3 }]);

  const forged = JSON.parse(await (await exportNativeBackup(false)).text());
  forged.beyondInnerLeftOut = ["events", "beyondDays", 7, "insideEntries"];
  forged.data.data = forged.data.data.map((t: { tableName: string; rows: unknown[] }) => t.tableName === "beyondDays" ? { ...t, rows: [] } : t);
  forged.data.tables = forged.data.tables.map((t: { name: string; rowCount: number }) => t.name === "beyondDays" ? { ...t, rowCount: 0 } : t);
  const file = new File([JSON.stringify(forged)], "forged.json", { type: "application/json" });
  expect(await previewRestore(file)).toMatchObject({ innerKept: innerHere() });
  await applyRestore(file);
  expect(await db.beyondDays.count()).toBe(0);
});

it("the share sheet gets the plain file with inner records left out", async () => {
  await startDay();
  await recordInside("START", { anxiety: 4 });
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...navigator, canShare: () => true, share });
  expect(await shareBackup()).toEqual({ shared: true });
  const sent = JSON.parse(await (share.mock.calls[0]![0] as { files: File[] }).files[0]!.text());
  expect(sent.beyondInnerLeftOut).toContain("insideEntries");
  expect(JSON.stringify(sent)).not.toContain("anxiety");
});

it("the copy taken before a restore is whole unless the restore keeps every inner record", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  const plain = await previewAnyRestore(await asFile(await exportNativeBackup(true, { inner: "leave-out" })));
  const whole = await previewAnyRestore(await asFile(await exportNativeBackup(true)));
  expect(plain.format === "NATIVE" && safetyBackupInner(plain.innerKept)).toBe("leave-out");
  expect(whole.format === "NATIVE" && safetyBackupInner(whole.innerKept)).toBe("include");
  // A historical (legacy) backup replaces inner records too, so its safety copy is whole.
  expect(safetyBackupInner(null)).toBe("include");
});

it("the monthly restore check doesn't count left-out inner records as a difference", async () => {
  await startDay();
  await recordInside("START", { anxiety: 2 });
  expect(await checkBackupFile(await asFile(await exportNativeBackup(true, { inner: "leave-out" })))).toMatchObject({ kind: "MATCH" });
  expect(await checkBackupFile(await asFile(await exportNativeBackup(true)))).toMatchObject({ kind: "MATCH" });
  await recordInside("START", { anxiety: 1 });
  const stale = await asFile(await exportNativeBackup(true, { inner: "leave-out" }));
  expect(await checkBackupFile(stale)).toMatchObject({ kind: "MATCH" });
});
