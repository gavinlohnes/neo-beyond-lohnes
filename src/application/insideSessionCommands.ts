import { db } from "../persistence/db";
import { newId } from "./commands";
import { logIntentEvent } from "./intentCommands";
import { writeAtomically } from "./atomicWrite";
import { cleanSessionDate, isBringOpen, type InsideSession, type SessionNote } from "../domain/inside";

/**
 * INSIDE-012: BRING TO SESSION and the dates of his sessions. Only his taps write here. SESSION DONE records a date and
 * clears the marks on the notes he marked to bring (the notes themselves don't change); UNDO puts both back. Events
 * hold ids only (INSIDE_ prefix), and nothing here is counted, reminded about or read by Delta.
 */
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);
const write = <T>(fn: () => Promise<T>) => writeAtomically(["insideSessions", "sessionNotes"], fn);
async function log(type: "INSIDE_SESSION_RECORDED" | "INSIDE_SESSION_VOIDED", sessionId: string) {
  const commandId = newId();
  await logIntentEvent(type, { commandId, sessionId }, "USER", commandId, {});
}
const byMarked = (a: SessionNote, b: SessionNote) => a.sessionOn.localeCompare(b.sessionOn) || a.marks!.bringUp!.at.localeCompare(b.marks!.bringUp!.at);

/** Notes marked BRING TO SESSION that no session has cleared, oldest first. */
export async function getBringNotes(): Promise<SessionNote[]> {
  return (await db.sessionNotes.toArray()).filter(isBringOpen).sort(byMarked);
}

/** The sessions he recorded, newest first. Taken-out ones are left out. */
export async function getInsideSessions(): Promise<InsideSession[]> {
  return (await db.insideSessions.toArray()).filter((s) => !s.voidedAt)
    .sort((a, b) => b.on.localeCompare(a.on) || b.createdAt.localeCompare(a.createdAt));
}

/** SESSION DONE: a session on this date, and the marks on today's BRING TO SESSION list cleared. */
export async function recordSession(on: string): Promise<InsideSession> {
  const day = cleanSessionDate(on);
  if (!day) throw fail("INSIDE_SESSION_INVALID", "Pick the session's date.");
  return write(async () => {
    const createdAt = new Date().toISOString();
    const bring = (await db.sessionNotes.toArray()).filter(isBringOpen);
    const session: InsideSession = { id: newId(), on: day, createdAt, clearedNoteIds: bring.map((n) => n.id) };
    await db.insideSessions.put(session);
    for (const n of bring) await db.sessionNotes.put({ ...n, marks: { ...n.marks, bringUp: { ...n.marks!.bringUp!, clearedAt: createdAt } } });
    await log("INSIDE_SESSION_RECORDED", session.id);
    return session;
  });
}

/** TAKE OUT (or SESSION DONE's UNDO): the date is set aside and the marks it cleared go back on the list. */
export async function voidSession(id: string): Promise<void> {
  await write(async () => {
    const s = await db.insideSessions.get(id);
    if (!s) throw fail("INSIDE_SESSION_NOT_FOUND", "That session is gone.");
    if (s.voidedAt) return;
    await db.insideSessions.put({ ...s, voidedAt: new Date().toISOString() });
    for (const noteId of s.clearedNoteIds) {
      const n = await db.sessionNotes.get(noteId);
      // Only a mark this session cleared: one he took off or set again since stays as it is.
      if (n?.marks?.bringUp?.clearedAt !== s.createdAt) continue;
      const { clearedAt: _c, ...mark } = n.marks.bringUp;
      await db.sessionNotes.put({ ...n, marks: { ...n.marks, bringUp: mark } });
    }
    await log("INSIDE_SESSION_VOIDED", id);
  });
}

/** UNDO after TAKE OUT: the date comes back, and so does the clearing of the marks it had cleared and still could. */
export async function undoVoidSession(id: string): Promise<void> {
  await write(async () => {
    const s = await db.insideSessions.get(id);
    if (!s?.voidedAt) return;
    const { voidedAt: _v, ...kept } = s;
    await db.insideSessions.put(kept);
    for (const noteId of s.clearedNoteIds) {
      const n = await db.sessionNotes.get(noteId);
      if (!n || !isBringOpen(n) || n.marks!.bringUp!.at > s.createdAt) continue;
      await db.sessionNotes.put({ ...n, marks: { ...n.marks, bringUp: { ...n.marks!.bringUp!, clearedAt: s.createdAt } } });
    }
    await log("INSIDE_SESSION_RECORDED", id);
  });
}
