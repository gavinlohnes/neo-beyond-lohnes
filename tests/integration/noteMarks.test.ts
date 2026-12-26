import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "dexie-export-import";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { addTalkTopic, getSessionNotes, saveSessionNote, setTopicTalked } from "../../src/application/sessionNoteCommands";
import { searchNotes } from "../../src/application/insideNoteSearch";
import { buildSessionSummary } from "../../src/domain/sessionSummary";
import { cleanNoteMarks, fieldNotesLine } from "../../src/domain/inside";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { readOperatorContext } from "../../src/application/operatorContext";
import { buildAlfredContext } from "../../src/application/alfred/alfredContext";
import { searchRecords } from "../../src/application/alfred/alfredSearch";

/** INSIDE-011: notes with marks, words, search and topics. Invented placeholder text only. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 3, 17));
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => { vi.useRealTimers(); });

it("an old note reads as it was, and an edit that sends no marks keeps the ones it has", async () => {
  const old = await saveSessionNote({ sessionOn: "2026-11-01", text: "Placeholder old" });
  expect(old.marks).toBeUndefined();
  expect(old.words).toBeUndefined();
  const marked = await saveSessionNote({ sessionOn: "2026-11-01", text: "Placeholder old", marks: { bringUp: true }, words: ["Word1"] }, old.id);
  vi.setSystemTime(new Date(2026, 10, 3, 18));
  const kept = await saveSessionNote({ sessionOn: "2026-11-01", text: "Placeholder old, edited" }, old.id);
  expect(kept.marks).toEqual(marked.marks);
  expect(kept.words).toEqual(["Word1"]);
  const cleared = await saveSessionNote({ sessionOn: "2026-11-01", text: "Placeholder old, edited", marks: {}, words: [] }, old.id);
  expect(cleared.marks).toBeUndefined();
  expect(cleared.words).toBeUndefined();
});

it("a note with only a Field Notes page and two words saves, and search finds it by a word or the page", async () => {
  await expect(saveSessionNote({ sessionOn: "2026-11-02", text: "", marks: { fieldNotes: { book: " ", pages: "" } } })).rejects.toThrow(/^SESSION_NOTE_EMPTY/);
  const n = await saveSessionNote({ sessionOn: "2026-11-02", text: "", words: ["Word1", "Word2"], marks: { fieldNotes: { book: "1", pages: "14-15" } } });
  expect(n.marks).toEqual({ fieldNotes: { book: "1", pages: "14-15" } });
  expect(fieldNotesLine(n.marks!.fieldNotes!)).toBe("Field Notes, book 1, p. 14-15");
  await saveSessionNote({ sessionOn: "2026-11-03", text: "Placeholder other" });
  const notes = await getSessionNotes();
  expect(searchNotes(notes, "word2").map((x) => x.id)).toEqual([n.id]);
  expect(searchNotes(notes, "book 1 p. 14").map((x) => x.id)).toEqual([n.id]);
  expect(searchNotes(notes, "p.14").map((x) => x.id)).toEqual([n.id]);
  expect(searchNotes(notes, "").length).toBe(2);
  expect(searchNotes(notes, "nothing-like-this")).toEqual([]);
});

it("marks keep the time first set; ADD TOPIC, TALKED and UNDO work with ids-only events and no count", async () => {
  const a = await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder", marks: { aboutUs: true } });
  const firstAt = a.marks!.aboutUs!.at;
  vi.setSystemTime(new Date(2026, 10, 4, 9));
  const b = await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder", marks: { aboutUs: true } }, a.id);
  expect(b.marks!.aboutUs!.at).toBe(firstAt);
  const topic = await addTalkTopic("  Placeholder topic  ", "2026-11-04");
  expect(topic).toMatchObject({ text: "Placeholder topic", sessionOn: "2026-11-04", marks: { talk: { at: expect.any(String) } } });
  await expect(addTalkTopic("   ", "2026-11-04")).rejects.toThrow(/^SESSION_NOTE_EMPTY/);
  await setTopicTalked(topic.id, true);
  expect((await db.sessionNotes.get(topic.id))!.marks!.talk!.doneAt).toBeTruthy();
  await setTopicTalked(topic.id, false);
  expect((await db.sessionNotes.get(topic.id))!.marks!.talk).toEqual({ at: topic.marks!.talk!.at });
  const payloads = (await db.events.where("type").equals("INSIDE_NOTE_SAVED").toArray()).map((e) => JSON.stringify(e.payload));
  expect(payloads.join(" ")).not.toMatch(/Placeholder|talk|aboutUs/);
  expect(cleanNoteMarks({ talk: { at: 5 }, bringUp: "yes", fieldNotes: { book: 3 } })).toEqual({});
});

it("only the encrypted (whole) backup carries the marks and words; the plain file leaves the notes out", async () => {
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholder marked", words: ["Word1"], marks: { fieldNotes: { book: "2", pages: "3" }, aboutUs: true } });
  const plain = await (await exportNativeBackup(true, { inner: "leave-out" })).text();
  expect(plain).not.toMatch(/Placeholder marked|fieldNotes|aboutUs|Word1/);
  const whole = await exportNativeBackup(false);
  await db.sessionNotes.clear();
  await applyRestore(new File([await whole.text()], "backup.json", { type: "application/json" }));
  expect((await getSessionNotes())[0]).toMatchObject({ words: ["Word1"], marks: { fieldNotes: { book: "2", pages: "3" }, aboutUs: { at: expect.any(String) } } });
});

it("the summary leaves marked notes out unless 'Notes marked about us' is ticked, and Delta sees none of it", async () => {
  await startDay();
  const before = [(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()];
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholderplain", marks: { fieldNotes: { book: "1", pages: "4" } }, words: ["Word1"] });
  await saveSessionNote({ sessionOn: "2026-11-02", text: "Placeholderus", marks: { aboutUs: true } });
  await addTalkTopic("Placeholdertopic", "2026-11-02");
  const notes = await getSessionNotes();
  const summary = (parts: ("notes" | "aboutUs")[]) => buildSessionSummary({ from: "2026-11-01", to: "2026-11-05", parts: new Set(parts), entries: [], notes, toolUses: [], dayOf: (i) => i.slice(0, 10) });
  expect(summary(["notes"])).toContain("Placeholderplain");
  expect(summary(["notes"])).toContain("- Field Notes, book 1, p. 4");
  expect(summary(["notes"])).toContain("- Words with this note: Word1");
  expect(summary(["notes"])).not.toMatch(/Placeholderus|Placeholdertopic/);
  expect(summary(["aboutUs"])).toMatch(/Placeholderus[\s\S]*Placeholdertopic|Placeholdertopic[\s\S]*Placeholderus/);
  expect(summary(["aboutUs"])).not.toContain("Placeholderplain");
  expect([(await readOperatorContext({ purpose: "conversation", includePersonal: true })).text, await buildAlfredContext()]).toEqual(before);
  for (const q of ["Placeholderplain", "Placeholderus", "Placeholdertopic", "Word1"]) expect(await searchRecords(q, 30, true)).toContain("No records match");
});
